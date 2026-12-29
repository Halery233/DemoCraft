import fs from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Agent, interceptors, request } from 'undici';
import StreamZip from 'node-stream-zip';
import { getAppFolderPath } from 'csdm/node/filesystem/get-app-folder-path';
import { getDefaultFfmpegInstallationPath } from './ffmpeg-location';
import { fetchLastFfmpegVersion } from './fetch-last-ffmpeg-version';

export type FfmpegInstallEdition = 'framemeld' | 'standard';

export type FfmpegInstallPhase =
  | 'idle'
  | 'resolving'
  | 'downloading'
  | 'extracting'
  | 'completed'
  | 'cancelled'
  | 'error';

export type FfmpegInstallState = {
  phase: FfmpegInstallPhase;
  edition?: FfmpegInstallEdition;
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
  route: string;
  executablePath?: string;
  version?: string;
  error?: string;
};

type DownloadCandidate = {
  route: string;
  url: string;
};

const FRAMEMELD_FALLBACK_TAG = 'V0.1.5';
const STALL_TIMEOUT_MS = 25_000;

let state: FfmpegInstallState = {
  phase: 'idle',
  percent: 0,
  downloadedBytes: 0,
  totalBytes: 0,
  route: '',
};

let activeAbortController: AbortController | null = null;
let activeRunId = 0;

export function getFfmpegInstallState(): FfmpegInstallState {
  return { ...state };
}

export function cancelFfmpegInstall(): FfmpegInstallState {
  if (activeAbortController) {
    activeRunId += 1;
    activeAbortController.abort();
    activeAbortController = null;
  }
  if (state.phase === 'resolving' || state.phase === 'downloading' || state.phase === 'extracting') {
    state = {
      ...state,
      phase: 'cancelled',
      error: undefined,
    };
  }
  return getFfmpegInstallState();
}

function buildMirrorCandidates(originUrl: string): DownloadCandidate[] {
  return [
    { route: 'gh-proxy.com', url: `https://gh-proxy.com/${originUrl}` },
    { route: 'ghfast.top', url: `https://ghfast.top/${originUrl}` },
    { route: 'ghproxy.net', url: `https://ghproxy.net/${originUrl}` },
    { route: 'GitHub', url: originUrl },
  ];
}

async function resolveLatestFrameMeldTag(signal: AbortSignal): Promise<string> {
  const dispatcher = new Agent({ connectTimeout: 8_000 }).compose(interceptors.redirect({ maxRedirections: 5 }));
  try {
    const res = await request('https://github.com/LiTA8341/FrameMeld/releases/latest', {
      method: 'HEAD',
      dispatcher,
      signal,
      headers: { 'user-agent': 'DemoCraft' },
    });
    await res.body.dump().catch(() => {});
    const history = (res.context as { history?: URL[] } | undefined)?.history;
    const finalUrl = history?.at(-1)?.href ?? '';
    const match = /\/releases\/tag\/([^/?#]+)/i.exec(finalUrl);
    if (match?.[1]) {
      return match[1];
    }
  } catch (err) {
    if (signal.aborted) throw err;
  } finally {
    await dispatcher.close().catch(() => {});
  }
  return FRAMEMELD_FALLBACK_TAG;
}

async function findExecutable(rootDir: string, targetName: string): Promise<string | undefined> {
  const entries = await fs.readdir(rootDir, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    const full = path.join(rootDir, entry.name);
    if (entry.isFile() && entry.name.toLowerCase() === targetName) {
      return full;
    }
    if (entry.isDirectory()) {
      const nested = await findExecutable(full, targetName);
      if (nested) return nested;
    }
  }
  return undefined;
}

async function downloadWithProgress(
  candidate: DownloadCandidate,
  destination: string,
  outerSignal: AbortSignal,
  onProgress: (downloadedBytes: number, totalBytes: number) => void,
): Promise<void> {
  const attemptAbort = new AbortController();
  const onOuterAbort = () => attemptAbort.abort();
  outerSignal.addEventListener('abort', onOuterAbort, { once: true });

  const dispatcher = new Agent({
    connectTimeout: 12_000,
    headersTimeout: 20_000,
    bodyTimeout: 0,
  }).compose(interceptors.redirect({ maxRedirections: 6 }));

  let stallTimer: ReturnType<typeof setTimeout> | undefined;
  let stalled = false;
  const resetStallTimer = () => {
    if (stallTimer) clearTimeout(stallTimer);
    stallTimer = setTimeout(() => {
      stalled = true;
      attemptAbort.abort();
    }, STALL_TIMEOUT_MS);
  };

  try {
    resetStallTimer();
    const res = await request(candidate.url, {
      dispatcher,
      signal: attemptAbort.signal,
      headers: { 'user-agent': 'DemoCraft' },
    });
    if (res.statusCode !== 200) {
      await res.body.dump().catch(() => {});
      throw new Error(`HTTP ${res.statusCode}`);
    }
    const contentType = String(res.headers['content-type'] ?? '').toLowerCase();
    if (contentType.includes('text/html')) {
      await res.body.dump().catch(() => {});
      throw new Error('Mirror returned HTML instead of zip archive');
    }

    const totalBytes = Number(res.headers['content-length'] ?? 0) || 0;
    let downloadedBytes = 0;
    let lastReportTs = 0;
    const writeStream = createWriteStream(destination);

    try {
      for await (const chunk of res.body) {
        if (attemptAbort.signal.aborted) {
          throw new Error(stalled ? 'Download stalled' : 'Cancelled');
        }
        resetStallTimer();
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
        downloadedBytes += buf.length;
        if (!writeStream.write(buf)) {
          await new Promise<void>((resolve, reject) => {
            writeStream.once('drain', resolve);
            writeStream.once('error', reject);
          });
        }
        const now = Date.now();
        if (now - lastReportTs >= 150) {
          lastReportTs = now;
          onProgress(downloadedBytes, totalBytes);
        }
      }
      onProgress(downloadedBytes, totalBytes);
      await new Promise<void>((resolve, reject) => {
        writeStream.end(() => resolve());
        writeStream.once('error', reject);
      });
    } catch (err) {
      writeStream.destroy();
      throw err;
    }

    const info = await fs.stat(destination);
    if (info.size < 1024 * 1024) {
      throw new Error(`Downloaded archive too small (${info.size} bytes)`);
    }
  } finally {
    if (stallTimer) clearTimeout(stallTimer);
    outerSignal.removeEventListener('abort', onOuterAbort);
    await dispatcher.close().catch(() => {});
  }
}

export function startFfmpegInstall(
  edition: FfmpegInstallEdition,
  onCompleted: (executablePath: string, version: string) => Promise<void>,
): { started: boolean; state: FfmpegInstallState } {
  if (state.phase === 'resolving' || state.phase === 'downloading' || state.phase === 'extracting') {
    return { started: false, state: getFfmpegInstallState() };
  }

  const runId = ++activeRunId;
  const controller = new AbortController();
  activeAbortController = controller;

  state = {
    phase: 'resolving',
    edition,
    percent: 0,
    downloadedBytes: 0,
    totalBytes: 0,
    route: '',
  };

  void (async () => {
    const zipPath = path.join(os.tmpdir(), `democraft-${edition}-${Date.now()}.zip`);
    try {
      let version = '';
      let candidates: DownloadCandidate[] = [];
      let installDir = '';

      if (edition === 'framemeld') {
        const tag = await resolveLatestFrameMeldTag(controller.signal);
        version = tag.replace(/^v/i, '');
        const filename = `FrameMeld_ffmpeg-${tag}-windows-x64.zip`;
        const originUrl = `https://github.com/LiTA8341/FrameMeld/releases/download/${tag}/${filename}`;
        candidates = buildMirrorCandidates(originUrl);
        installDir = path.join(getAppFolderPath(), 'framemeld');
      } else {
        const lastVersion = await fetchLastFfmpegVersion();
        version = lastVersion.split('-')[0];
        const archiveName = `ffmpeg-n${lastVersion}-latest-win64-gpl-${lastVersion}`;
        const originUrl = `https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/download/latest/${archiveName}.zip`;
        candidates = buildMirrorCandidates(originUrl);
        installDir = getDefaultFfmpegInstallationPath();
      }

      if (controller.signal.aborted || runId !== activeRunId) return;

      let downloaded = false;
      let lastError: unknown;
      for (const candidate of candidates) {
        if (controller.signal.aborted || runId !== activeRunId) return;
        state = {
          phase: 'downloading',
          edition,
          percent: 0,
          downloadedBytes: 0,
          totalBytes: 0,
          route: candidate.route,
        };
        try {
          await fs.rm(zipPath, { force: true }).catch(() => {});
          await downloadWithProgress(candidate, zipPath, controller.signal, (downloadedBytes, totalBytes) => {
            if (runId !== activeRunId) return;
            const percent =
              totalBytes > 0 ? Math.min(92, Math.max(1, Math.round((downloadedBytes / totalBytes) * 92))) : 0;
            state = {
              ...state,
              phase: 'downloading',
              percent,
              downloadedBytes,
              totalBytes,
            };
          });
          downloaded = true;
          break;
        } catch (err) {
          if (controller.signal.aborted || runId !== activeRunId) return;
          lastError = err;
        }
      }

      if (!downloaded) {
        throw lastError instanceof Error ? lastError : new Error('All download routes failed');
      }
      if (controller.signal.aborted || runId !== activeRunId) return;

      state = {
        ...state,
        phase: 'extracting',
        percent: 95,
      };

      const extractTarget = `${installDir}.staging-${Date.now()}`;
      await fs.rm(extractTarget, { recursive: true, force: true }).catch(() => {});
      await fs.mkdir(extractTarget, { recursive: true });
      const zip = new StreamZip.async({ file: zipPath });
      try {
        await zip.extract(null, extractTarget);
      } finally {
        await zip.close();
      }

      if (controller.signal.aborted || runId !== activeRunId) {
        await fs.rm(extractTarget, { recursive: true, force: true }).catch(() => {});
        return;
      }

      await fs.rm(installDir, { recursive: true, force: true }).catch(() => {});
      await fs.rename(extractTarget, installDir);

      const executablePath = await findExecutable(installDir, 'ffmpeg.exe');
      if (!executablePath) {
        throw new Error('ffmpeg.exe not found inside extracted archive');
      }

      await onCompleted(executablePath, version);

      if (runId !== activeRunId) return;
      state = {
        ...state,
        phase: 'completed',
        percent: 100,
        executablePath,
        version,
        error: undefined,
      };
    } catch (err) {
      if (controller.signal.aborted || runId !== activeRunId) return;
      state = {
        ...state,
        phase: 'error',
        error: err instanceof Error ? err.message : String(err),
      };
    } finally {
      await fs.rm(zipPath, { force: true }).catch(() => {});
      if (activeAbortController === controller) {
        activeAbortController = null;
      }
    }
  })();

  return { started: true, state: getFfmpegInstallState() };
}
