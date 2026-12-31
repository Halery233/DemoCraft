import path from 'node:path';
import fs from 'fs-extra';
import { createReadStream, createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { app, BrowserWindow, session } from 'electron';
import { ArchiveFormat } from 'csdm/common/types/archive-format';
import { IPCChannel } from 'csdm/common/ipc-channel';
import { createDecompressStream } from 'csdm/node/demo/create-decompress-stream';
import { getSettings } from 'csdm/node/settings/get-settings';
import { windowManager } from './window-manager';

const FACEIT_PARTITION = 'persist:faceit';
const DEFAULT_FACEIT_URL = 'https://www.faceit.com/en';

let faceitWindow: BrowserWindow | null = null;
let faceitHelperWindow: BrowserWindow | null = null;
let downloadListenerRegistered = false;
let activeDownloadContext: { downloadFolderPath?: string; matchId?: string } = {};

function detectArchiveFormat(fileName: string) {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.dem.zst') || lower.endsWith('.zst')) {
    return ArchiveFormat.Zst;
  }
  if (lower.endsWith('.dem.gz') || lower.endsWith('.gz')) {
    return ArchiveFormat.Gz;
  }
  if (lower.endsWith('.dem.bz2') || lower.endsWith('.bz2')) {
    return ArchiveFormat.Bz2;
  }
  return undefined;
}

function stripArchiveExtension(filePath: string) {
  const withoutArchive = filePath.replace(/\.(zst|gz|bz2)$/i, '');
  return withoutArchive.toLowerCase().endsWith('.dem') ? withoutArchive : `${withoutArchive}.dem`;
}

async function resolveDownloadFolder(preferred?: string) {
  if (preferred) {
    await fs.ensureDir(preferred);
    return preferred;
  }
  try {
    const settings = await getSettings();
    if (settings.download.folderPath) {
      await fs.ensureDir(settings.download.folderPath);
      return settings.download.folderPath;
    }
  } catch (error) {
    logger.warn('Could not read download folder from settings for FACEIT download');
    logger.warn(error);
  }
  const fallback = app.getPath('downloads');
  await fs.ensureDir(fallback);
  return fallback;
}

function ensureDownloadListener() {
  if (downloadListenerRegistered) {
    return;
  }
  downloadListenerRegistered = true;

  const faceitSession = session.fromPartition(FACEIT_PARTITION);
  faceitSession.on('will-download', (_event, item) => {
    const originalFileName = item.getFilename();
    const archiveFormat = detectArchiveFormat(originalFileName);
    const isDemoFile = originalFileName.toLowerCase().endsWith('.dem') || archiveFormat !== undefined;
    if (!isDemoFile) {
      return;
    }

    const contextSnapshot = { ...activeDownloadContext };
    const preferredFolder = contextSnapshot.downloadFolderPath;
    const targetFolder = preferredFolder || app.getPath('downloads');
    const saveFileName =
      contextSnapshot.matchId && archiveFormat
        ? `${contextSnapshot.matchId}.dem.${archiveFormat}`
        : contextSnapshot.matchId && originalFileName.toLowerCase().endsWith('.dem')
          ? `${contextSnapshot.matchId}.dem`
          : originalFileName;
    const tempSavePath = path.join(targetFolder, saveFileName);
    item.setSavePath(tempSavePath);

    item.once('done', (_doneEvent, state) => {
      if (state !== 'completed') {
        return;
      }

      void (async () => {
        try {
          const finalFolder = await resolveDownloadFolder(preferredFolder);
          let finalDemoPath = tempSavePath;

          if (archiveFormat !== undefined) {
            const targetDemName = contextSnapshot.matchId
              ? `${contextSnapshot.matchId}.dem`
              : path.basename(stripArchiveExtension(tempSavePath));
            finalDemoPath = path.join(finalFolder, targetDemName);
            await pipeline(
              createReadStream(tempSavePath),
              createDecompressStream(archiveFormat),
              createWriteStream(finalDemoPath),
            );
            await fs.remove(tempSavePath).catch(() => {});
          } else if (path.dirname(tempSavePath) !== finalFolder) {
            finalDemoPath = path.join(finalFolder, path.basename(tempSavePath));
            await fs.move(tempSavePath, finalDemoPath, { overwrite: true });
          }

          const mainWindow = windowManager.getMainWindow();
          if (mainWindow !== null && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send(IPCChannel.FaceitDemoDownloaded, {
              demoPath: finalDemoPath,
              matchId: contextSnapshot.matchId,
            });
          }
        } catch (error) {
          logger.error('Failed to process downloaded FACEIT demo');
          logger.error(error);
        }
      })();
    });
  });
}

export async function getFaceitSessionStatus(): Promise<{ signedIn: boolean }> {
  try {
    const faceitSession = session.fromPartition(FACEIT_PARTITION);
    const [wwwCookies, accountsCookies] = await Promise.all([
      faceitSession.cookies.get({ url: 'https://www.faceit.com' }),
      faceitSession.cookies.get({ url: 'https://accounts.faceit.com' }),
    ]);
    const cookies = [...wwwCookies, ...accountsCookies];
    const now = Date.now() / 1000;
    const hasAuthCookie = cookies.some((cookie) => {
      if (!cookie.value) {
        return false;
      }
      if (cookie.expirationDate !== undefined && cookie.expirationDate <= now) {
        return false;
      }
      const name = cookie.name;
      const lower = name.toLowerCase();
      return (
        name === 't' ||
        name === '__Host-FaceitGatewayAuthorization' ||
        name === '__Host-AuthSession' ||
        name === '__Host-session' ||
        lower === 'session' ||
        lower.includes('authsession') ||
        lower.includes('gatewayauthorization') ||
        lower.includes('faceit_session')
      );
    });
    return { signedIn: hasAuthCookie };
  } catch {
    return { signedIn: false };
  }
}

export async function openFaceitBrowserWindow(options?: {
  url?: string;
  downloadFolderPath?: string;
  matchId?: string;
}) {
  const folder = await resolveDownloadFolder(options?.downloadFolderPath);
  activeDownloadContext = {
    downloadFolderPath: folder,
    matchId: options?.matchId,
  };
  ensureDownloadListener();

  const targetUrl = options?.url || DEFAULT_FACEIT_URL;

  if (faceitWindow !== null && !faceitWindow.isDestroyed()) {
    faceitWindow.show();
    faceitWindow.focus();
    if (options?.url) {
      await faceitWindow.loadURL(targetUrl);
    }
    return;
  }

  faceitWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    title: 'DemoCraft — FACEIT',
    autoHideMenuBar: true,
    webPreferences: {
      partition: FACEIT_PARTITION,
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  faceitWindow.on('closed', () => {
    faceitWindow = null;
  });

  await faceitWindow.loadURL(targetUrl);
}

async function requestSignedUrlViaHelperWindow(demoUrl: string): Promise<string | undefined> {
  try {
    if (faceitHelperWindow === null || faceitHelperWindow.isDestroyed()) {
      faceitHelperWindow = new BrowserWindow({
        width: 800,
        height: 600,
        show: false,
        webPreferences: {
          partition: FACEIT_PARTITION,
          nodeIntegration: false,
          contextIsolation: true,
        },
      });
      faceitHelperWindow.on('closed', () => {
        faceitHelperWindow = null;
      });
    }

    const currentUrl = faceitHelperWindow.webContents.getURL();
    if (!currentUrl.startsWith('https://www.faceit.com/')) {
      await faceitHelperWindow.loadURL(DEFAULT_FACEIT_URL);
    }

    const signedUrl = (await faceitHelperWindow.webContents.executeJavaScript(
      `(async () => {
        try {
          const cookieMatch = document.cookie.match(/(?:^|;\\s*)t=([^;]+)/);
          const token = cookieMatch ? decodeURIComponent(cookieMatch[1]) : (localStorage.getItem('token') || '');
          const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
          if (token) headers['Authorization'] = 'Bearer ' + token;
          const resp = await fetch('https://www.faceit.com/api/download/v2/demos/download-url', {
            method: 'POST',
            credentials: 'include',
            headers,
            body: JSON.stringify({ resource_url: ${JSON.stringify(demoUrl)} }),
          });
          if (!resp.ok) return '';
          const data = await resp.json();
          return (data && data.payload && data.payload.download_url) || '';
        } catch {
          return '';
        }
      })()`,
      true,
    )) as string;

    return signedUrl || undefined;
  } catch (error) {
    logger.warn('FACEIT helper window sign failed');
    logger.warn(error);
    return undefined;
  }
}

export async function downloadFaceitDemoWithSession(options: {
  matchId: string;
  demoUrl?: string;
  matchUrl: string;
  downloadFolderPath?: string;
}): Promise<{ ok: boolean; mode: 'direct' | 'browser'; demoPath?: string; reason?: string }> {
  const folder = await resolveDownloadFolder(options.downloadFolderPath);
  const faceitSession = session.fromPartition(FACEIT_PARTITION);

  if (options.demoUrl) {
    try {
      const cookies = await faceitSession.cookies.get({ url: 'https://www.faceit.com' });
      const tokenCookie = cookies.find((c) => c.name === 't');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Origin: 'https://www.faceit.com',
        Referer: options.matchUrl || DEFAULT_FACEIT_URL,
      };
      if (tokenCookie?.value) {
        headers.Authorization = `Bearer ${tokenCookie.value}`;
      }

      let signedUrl: string | undefined;
      const signResp = await faceitSession.fetch('https://www.faceit.com/api/download/v2/demos/download-url', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ resource_url: options.demoUrl }),
      });

      if (signResp.ok) {
        const json = (await signResp.json()) as { payload?: { download_url?: string } };
        signedUrl = json?.payload?.download_url;
      } else {
        logger.warn(`FACEIT direct sign status=${signResp.status}, trying persist:faceit page context`);
        if (cookies.length > 0) {
          signedUrl = await requestSignedUrlViaHelperWindow(options.demoUrl);
        }
      }

      if (signedUrl) {
        const fileResp = await faceitSession.fetch(signedUrl, { credentials: 'include' });
        if (fileResp.ok && fileResp.body) {
          const archiveFormat = detectArchiveFormat(options.demoUrl);
          const finalDemoPath = path.join(folder, `${options.matchId}.dem`);
          const tempPath = path.join(folder, `${options.matchId}.downloading`);
          const nodeStream = Readable.fromWeb(fileResp.body as never);
          if (archiveFormat !== undefined) {
            await pipeline(nodeStream, createDecompressStream(archiveFormat), createWriteStream(tempPath));
          } else {
            await pipeline(nodeStream, createWriteStream(tempPath));
          }
          await fs.move(tempPath, finalDemoPath, { overwrite: true });

          const mainWindow = windowManager.getMainWindow();
          if (mainWindow !== null && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send(IPCChannel.FaceitDemoDownloaded, {
              demoPath: finalDemoPath,
              matchId: options.matchId,
            });
          }
          return { ok: true, mode: 'direct', demoPath: finalDemoPath };
        }
      }
      logger.warn('FACEIT direct download could not obtain signed URL, falling back to built-in browser');
    } catch (error) {
      logger.warn('FACEIT direct session download failed, falling back to built-in browser');
      logger.warn(error);
    }
  }

  await openFaceitBrowserWindow({
    url: options.matchUrl,
    downloadFolderPath: folder,
    matchId: options.matchId,
  });
  return { ok: false, mode: 'browser', reason: 'fallback-browser' };
}
