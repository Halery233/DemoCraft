import fs from 'fs-extra';
import { pipeline } from 'node:stream';
import { Client, interceptors } from 'undici';
import unzipper from 'unzipper';
import path from 'node:path';
import util from 'node:util';
import { assertDownloadFolderIsValid } from 'csdm/node/download/assert-download-folder-is-valid';
import { ServerPushMessageName } from 'csdm/server/messages/server-push-message-name';
import { server } from 'csdm/server/server';
import { loadDemoByPath } from 'csdm/node/demo/load-demo-by-path';
import { getSettings } from 'csdm/node/settings/get-settings';
import { getDemoFromFilePath } from 'csdm/node/demo/get-demo-from-file-path';
import type { Download, DownloadDemoProgressPayload } from 'csdm/common/download/download-types';
import { DownloadSource } from 'csdm/common/download/download-types';
import { MatchAlreadyInDownloadQueue } from 'csdm/node/download/errors/match-already-in-download-queue';
import { MatchAlreadyDownloaded } from 'csdm/node/download/errors/match-already-downloaded';
import { DownloadLinkExpired } from 'csdm/node/download/errors/download-link-expired';
import { isDownloadLinkExpired } from 'csdm/node/download/is-download-link-expired';
import { WriteDemoInfoFileError } from 'csdm/node/download/errors/write-info-file-error';
import { insertDownloadHistory } from 'csdm/node/database/download-history/insert-download-history';
import { InvalidDemoHeader } from 'csdm/node/demo/errors/invalid-demo-header';
import { insertDemos } from 'csdm/node/database/demos/insert-demos';
import { ArchiveFormat } from 'csdm/common/types/archive-format';
import { getArchiveFormatFromDemoUrl } from 'csdm/node/download/get-archive-format-from-demo-url';
import { createDecompressStream } from 'csdm/node/demo/create-decompress-stream';
import { glob } from 'csdm/node/filesystem/glob';
import { analysesListener } from 'csdm/server/analyses-listener';
import type { Demo } from 'csdm/common/types/demo';
const streamPipeline = util.promisify(pipeline);

// Stream decompressing the downloaded demo on the fly.
function createDemoTransformStream(demoUrl: string): NodeJS.WritableStream {
  const archiveFormat = getArchiveFormatFromDemoUrl(demoUrl);
  if (archiveFormat === undefined) {
    throw new Error('Unsupported demo archive');
  }

  // Unlike the other formats a .zip may hold several files, only the first one is extracted.
  if (archiveFormat === ArchiveFormat.Zip) {
    return unzipper.ParseOne();
  }

  return createDecompressStream(archiveFormat);
}

class DownloadDemoQueue {
  private downloads: Download[] = [];
  private currentDownload: Download | undefined;
  private currentController: AbortController | undefined;
  private readonly partialExtension = '.csdm-partial';

  public addDownload = async (download: Download) => {
    const downloadFolderPath = await this.getDownloadFolderPath();

    if (this.isMatchAlreadyInQueue(download.matchId)) {
      throw new MatchAlreadyInDownloadQueue();
    }

    if (await this.isMatchAlreadyDownloaded(downloadFolderPath, download)) {
      throw new MatchAlreadyDownloaded();
    }

    const downloadLinkExpired = await isDownloadLinkExpired(download.demoUrl);
    if (downloadLinkExpired) {
      throw new DownloadLinkExpired();
    }

    // Another request may have queued the same match while the URL was being checked.
    if (this.isMatchAlreadyInQueue(download.matchId)) {
      throw new MatchAlreadyInDownloadQueue();
    }
    this.downloads.push(download);

    server.sendPushMessage({
      name: ServerPushMessageName.DownloadsAdded,
      payload: [download],
    });

    void this.loopUntilDownloadsDone();
  };

  public addDownloads = async (downloads: Download[]) => {
    if (downloads.length === 0) {
      return [];
    }

    const downloadFolderPath = await this.getDownloadFolderPath();

    const candidates = new Map<string, Download>();
    for (const download of downloads) {
      if (candidates.has(download.matchId) || this.isMatchAlreadyInQueue(download.matchId)) {
        continue;
      }

      const isAlreadyDownloaded = await this.isMatchAlreadyDownloaded(downloadFolderPath, download);
      if (isAlreadyDownloaded) {
        continue;
      }

      const downloadLinkExpired = await isDownloadLinkExpired(download.demoUrl);
      if (downloadLinkExpired) {
        continue;
      }

      candidates.set(download.matchId, download);
    }

    const validDownloads = [...candidates.values()].filter(({ matchId }) => !this.isMatchAlreadyInQueue(matchId));
    if (validDownloads.length === 0) {
      return [];
    }

    this.downloads.push(...validDownloads);

    server.sendPushMessage({
      name: ServerPushMessageName.DownloadsAdded,
      payload: validDownloads,
    });

    void this.loopUntilDownloadsDone();

    return validDownloads;
  };

  public hasDownloads = () => {
    return this.currentDownload !== undefined || this.downloads.length > 0;
  };

  public getDownloads = () => {
    const downloads: Download[] = [];
    for (const download of this.downloads) {
      downloads.push(download);
    }
    if (this.currentDownload !== undefined) {
      downloads.push(this.currentDownload);
    }

    return downloads;
  };

  public abortDownload(matchId: string) {
    this.downloads = this.downloads.filter((download) => download.matchId !== matchId);
    if (this.currentDownload?.matchId === matchId) {
      this.currentController?.abort();
    }
  }

  public abortDownloads() {
    this.downloads = [];
    this.currentController?.abort();
  }

  private async loopUntilDownloadsDone() {
    if (this.downloads.length === 0 || this.currentDownload !== undefined) {
      return;
    }

    const download = this.downloads.shift();
    if (!download) {
      return;
    }
    this.currentDownload = download;
    this.currentController = new AbortController();
    try {
      await this.processCurrentDownload(download, this.currentController.signal);
    } catch (error) {
      if (!this.currentController.signal.aborted) {
        logger.error(error);
        server.sendPushMessage({
          name:
            error instanceof InvalidDemoHeader
              ? ServerPushMessageName.DownloadDemoCorrupted
              : ServerPushMessageName.DownloadDemoError,
          payload: download.matchId,
        });
      }
    } finally {
      this.currentDownload = undefined;
      this.currentController = undefined;
      void this.loopUntilDownloadsDone();
    }
  }

  private readonly processCurrentDownload = async (currentDownload: Download, signal: AbortSignal) => {
    if (!currentDownload.demoUrl) {
      throw new DownloadLinkExpired();
    }

    const downloadFolderPath = await this.getDownloadFolderPath();
    signal.throwIfAborted();

    const demoPath = this.buildDemoPath(downloadFolderPath, currentDownload.fileName);
    const partialDemoPath = this.buildPartialDemoPath(demoPath);
    const infoPath = this.buildDemoInfoFilePath(demoPath);
    let demoCreated = false;
    let infoCreated = false;
    try {
      // Valve can supply a missing .info sidecar for a demo that is already on disk.
      if (currentDownload.source !== DownloadSource.Valve || !(await fs.pathExists(demoPath))) {
        const downloaded = await this.downloadToFile(
          currentDownload,
          signal,
          downloadFolderPath,
          partialDemoPath,
          demoPath,
        );
        if (!downloaded) {
          return;
        }
        demoCreated = true;
      }
      signal.throwIfAborted();
      if (currentDownload.source === DownloadSource.Valve) {
        const { protobufBytes } = currentDownload.match;
        if (protobufBytes !== undefined && !(await fs.pathExists(infoPath))) {
          await this.writeMatchInfoFile(protobufBytes, infoPath);
          infoCreated = true;
        }
      }

      const demo = await getDemoFromFilePath(demoPath);
      demo.source = currentDownload.source;
      // for non-Valve demos, we update the demo's date with the one coming from the third-party API and insert it into
      // the database so that the date will be more accurate.
      // for Valve demos, the date is retrieved from the proto .info file.
      if (currentDownload.source !== DownloadSource.Valve) {
        demo.date = currentDownload.match.date;
        await insertDemos([demo]);
      }
      await insertDownloadHistory(currentDownload.matchId);
      // Once committed, a UI notification or follow-up analysis must not roll the file back.
      demoCreated = false;
      infoCreated = false;

      server.sendPushMessage({
        name: ServerPushMessageName.DownloadDemoSuccess,
        payload: {
          demoChecksum: demo.checksum,
          download: currentDownload,
        },
      });

      const settings = await getSettings();
      const currentDemosFolderPath = settings.demos.currentFolderPath;
      if (currentDemosFolderPath === downloadFolderPath) {
        await this.loadDownloadedDemo(demoPath);
      }

      if (settings.download.analyzeDownloadedDemos) {
        this.analyzeDownloadedDemo(demo);
      }
    } catch (error) {
      await fs.remove(partialDemoPath);
      if (demoCreated) {
        await fs.remove(demoPath);
      }
      if (infoCreated) {
        await fs.remove(infoPath);
      }
      throw error;
    }
  };

  private async downloadToFile(
    currentDownload: Download,
    signal: AbortSignal,
    downloadFolderPath: string,
    partialDemoPath: string,
    demoPath: string,
  ) {
    const url = new URL(currentDownload.demoUrl);
    const client = new Client(url.origin).compose(interceptors.redirect({ maxRedirections: 1 }));
    try {
      await this.removeLeftoverPartialDownloads(downloadFolderPath);
      signal.throwIfAborted();
      const response = await client.request({
        // Keep the query parameters, download links may be signed URLs that require them.
        path: `${url.pathname}${url.search}`,
        signal,
        method: 'GET',
      });
      if (response.statusCode === 404) {
        server.sendPushMessage({
          name: ServerPushMessageName.DownloadDemoExpired,
          payload: currentDownload.matchId,
        });
        return false;
      }

      if (response.statusCode < 200 || response.statusCode >= 300 || !response.body) {
        throw new Error(`Download failed (HTTP ${response.statusCode})`);
      }

      let receivedBytes = 0;
      const totalBytes = Number(response.headers['content-length']);

      let currentProgress = 0;
      response.body.on('data', (chunk) => {
        receivedBytes += chunk.length;
        if (!(totalBytes > 0)) {
          return;
        }
        const progress = Math.min(1, receivedBytes / totalBytes);
        // Send progress messages only every 1% to reduce messages
        if (progress - currentProgress >= 0.01 || progress === 1) {
          const payload: DownloadDemoProgressPayload = {
            matchId: currentDownload.matchId,
            progress,
          };
          server.sendPushMessage({
            name: ServerPushMessageName.DownloadDemoProgress,
            payload,
          });
          currentProgress = progress;
        }
      });

      // The demo is written under a temporary name and renamed once complete so a folder scan running during the
      // download never sees an incomplete .dem file (its checksum depends on the file size and would be wrong).
      const transformStream = createDemoTransformStream(currentDownload.demoUrl);
      const out = fs.createWriteStream(partialDemoPath);

      await streamPipeline(response.body, transformStream, out);
      signal.throwIfAborted();
      await fs.move(partialDemoPath, demoPath, { overwrite: false });
      return true;
    } finally {
      await client.destroy().catch((error: unknown) => logger.error(error));
    }
  }

  // Partial downloads may be left behind if the app has been killed during a download.
  // Downloads are sequential and this runs before the current one creates its file, so no in-progress file is removed.
  private removeLeftoverPartialDownloads = async (downloadFolderPath: string) => {
    try {
      const partialDemoPaths = await glob(`*${this.partialExtension}`, {
        cwd: downloadFolderPath,
        absolute: true,
      });
      for (const partialDemoPath of partialDemoPaths) {
        logger.log(`Removing leftover partial download ${partialDemoPath}`);
        await fs.remove(partialDemoPath);
      }
    } catch (error) {
      logger.error('Error while removing leftover partial downloads');
      logger.error(error);
    }
  };

  private writeMatchInfoFile = async (protobufBytes: Uint8Array, infoFilePath: string) => {
    try {
      // ! Sending an Uint8Array through WebSocket with JSON.stringify() becomes an object.
      // ! The Uint8Array creation is important to write a valid binary file, TS is not aware of this transformation.
      const bytes = new Uint8Array(Object.values(protobufBytes));
      await fs.writeFile(infoFilePath, bytes, { flag: 'wx' });
    } catch (error) {
      logger.error('Error while writing .info file');
      logger.error(error);
      throw new WriteDemoInfoFileError();
    }
  };

  private async getDownloadFolderPath() {
    await assertDownloadFolderIsValid();
    const settings = await getSettings();
    const downloadFolderPath = settings.download.folderPath;

    return downloadFolderPath as string;
  }

  private isMatchAlreadyInQueue(matchId: string): boolean {
    return (
      this.currentDownload?.matchId === matchId ||
      this.downloads.some((download) => {
        return download.matchId === matchId;
      })
    );
  }

  private isMatchAlreadyDownloaded = async (downloadFolderPath: string, download: Download) => {
    const demoPath = this.buildDemoPath(downloadFolderPath, download.fileName);
    const demoFileExists = await fs.pathExists(demoPath);
    if (!demoFileExists) {
      return false;
    }

    if (download.source === DownloadSource.Valve) {
      const infoPath = this.buildDemoInfoFilePath(demoPath);
      const infoFileExists = await fs.pathExists(infoPath);

      return infoFileExists;
    }

    return true;
  };

  private buildDemoPath(downloadFolderPath: string, fileName: string) {
    const demoPath = path.join(downloadFolderPath, `${fileName}.dem`);

    return demoPath;
  }

  private buildDemoInfoFilePath(demoPath: string) {
    return `${demoPath}.info`;
  }

  // Not a .dem extension on purpose: demos folders are scanned with a *.dem glob that must ignore in-progress downloads.
  private buildPartialDemoPath(demoPath: string) {
    return `${demoPath}${this.partialExtension}`;
  }

  // Not awaited on purpose, the next download must not wait for the analysis to be done.
  private analyzeDownloadedDemo = (demo: Demo) => {
    analysesListener.addDemosToAnalyses([demo]).catch((error) => {
      logger.error('Error while adding downloaded demo to analyses');
      logger.error(error);
    });
  };

  private loadDownloadedDemo = async (demoPath: string) => {
    try {
      const demo = await loadDemoByPath(demoPath);
      server.sendPushMessage({
        name: ServerPushMessageName.DownloadDemoInCurrentFolderLoaded,
        payload: demo,
      });
    } catch (error) {
      logger.error('Error while loading downloaded demo');
      logger.error(error);
    }
  };
}

export const downloadDemoQueue = new DownloadDemoQueue();
