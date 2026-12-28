import path from 'node:path';
import fs from 'fs-extra';
import { app, ipcMain, net } from 'electron';
import { autoUpdater, type ProgressInfo, type UpdateInfo } from 'electron-updater';
import { IPCChannel } from 'csdm/common/ipc-channel';
import {
  AppUpdateStatus,
  UpdateSourceId,
  UpdateSourceMode,
  type AppUpdaterPreferences,
  type AppUpdateState,
} from 'csdm/common/types/app-update';
import { windowManager } from './window-manager';
import { getAppFolderPath } from 'csdm/node/filesystem/get-app-folder-path';

const GITHUB_OWNER = 'Halery233';
const GITHUB_REPO = 'DemoCraft';
const GITHUB_LATEST_DOWNLOAD_BASE = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest/download`;
const GITHUB_LATEST_API_URL = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
const PROBE_TIMEOUT_MS = 8000;
const STARTUP_CHECK_DELAY_MS = 6000;

type FeedCandidate = {
  id: UpdateSourceId;
  url: string;
};

const FEED_CANDIDATES: Record<UpdateSourceId, FeedCandidate> = {
  [UpdateSourceId.Direct]: {
    id: UpdateSourceId.Direct,
    url: GITHUB_LATEST_DOWNLOAD_BASE,
  },
  [UpdateSourceId.MirrorGhProxy]: {
    id: UpdateSourceId.MirrorGhProxy,
    url: `https://gh-proxy.com/${GITHUB_LATEST_DOWNLOAD_BASE}`,
  },
  [UpdateSourceId.MirrorGhFast]: {
    id: UpdateSourceId.MirrorGhFast,
    url: `https://ghfast.top/${GITHUB_LATEST_DOWNLOAD_BASE}`,
  },
  [UpdateSourceId.MirrorGhProxyNet]: {
    id: UpdateSourceId.MirrorGhProxyNet,
    url: `https://ghproxy.net/${GITHUB_LATEST_DOWNLOAD_BASE}`,
  },
};

const DEFAULT_PREFERENCES: AppUpdaterPreferences = {
  checkOnStartup: true,
  sourceMode: UpdateSourceMode.Auto,
};

function getPreferencesFilePath() {
  return path.join(getAppFolderPath(), 'updater-preferences.json');
}

function loadPreferencesSync(): AppUpdaterPreferences {
  try {
    const filePath = getPreferencesFilePath();
    if (!fs.existsSync(filePath)) {
      return { ...DEFAULT_PREFERENCES };
    }
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<AppUpdaterPreferences>;
    const sourceMode =
      parsed.sourceMode === UpdateSourceMode.Direct ||
      parsed.sourceMode === UpdateSourceMode.Mirror ||
      parsed.sourceMode === UpdateSourceMode.Auto
        ? parsed.sourceMode
        : DEFAULT_PREFERENCES.sourceMode;
    return {
      checkOnStartup:
        typeof parsed.checkOnStartup === 'boolean' ? parsed.checkOnStartup : DEFAULT_PREFERENCES.checkOnStartup,
      sourceMode,
    };
  } catch (error) {
    logger.error('Failed to read updater preferences');
    logger.error(error);
    return { ...DEFAULT_PREFERENCES };
  }
}

async function savePreferences(prefs: AppUpdaterPreferences) {
  try {
    await fs.writeJson(getPreferencesFilePath(), prefs, { spaces: 2 });
  } catch (error) {
    logger.error('Failed to save updater preferences');
    logger.error(error);
  }
}

function getOrderedCandidates(sourceMode: UpdateSourceMode): FeedCandidate[] {
  if (sourceMode === UpdateSourceMode.Direct) {
    return [FEED_CANDIDATES[UpdateSourceId.Direct]];
  }
  if (sourceMode === UpdateSourceMode.Mirror) {
    return [
      FEED_CANDIDATES[UpdateSourceId.MirrorGhProxy],
      FEED_CANDIDATES[UpdateSourceId.MirrorGhFast],
      FEED_CANDIDATES[UpdateSourceId.MirrorGhProxyNet],
      FEED_CANDIDATES[UpdateSourceId.Direct],
    ];
  }
  // Auto: try direct (with system proxy) first, then fall back to China-friendly acceleration mirrors.
  return [
    FEED_CANDIDATES[UpdateSourceId.Direct],
    FEED_CANDIDATES[UpdateSourceId.MirrorGhProxy],
    FEED_CANDIDATES[UpdateSourceId.MirrorGhFast],
    FEED_CANDIDATES[UpdateSourceId.MirrorGhProxyNet],
  ];
}

function compareSemver(a: string, b: string): number {
  const cleanA = a.replace(/^v/i, '').split('-')[0].split('.').map(Number);
  const cleanB = b.replace(/^v/i, '').split('-')[0].split('.').map(Number);
  const maxLen = Math.max(cleanA.length, cleanB.length);
  for (let i = 0; i < maxLen; i++) {
    const numA = Number.isFinite(cleanA[i]) ? cleanA[i] : 0;
    const numB = Number.isFinite(cleanB[i]) ? cleanB[i] : 0;
    if (numA > numB) return 1;
    if (numA < numB) return -1;
  }
  return 0;
}

function parseLatestYmlMetadata(ymlText: string): { version: string; releaseDate?: string } | null {
  const versionMatch = ymlText.match(/^version:\s*['"]?([^\s'"]+)['"]?/m);
  if (!versionMatch) {
    return null;
  }
  if (!/^files:/m.test(ymlText) && !/^path:/m.test(ymlText)) {
    return null;
  }
  const dateMatch = ymlText.match(/^releaseDate:\s*['"]?([^\r\n'"]+)['"]?/m);
  return {
    version: versionMatch[1].trim(),
    releaseDate: dateMatch?.[1]?.trim(),
  };
}

async function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await net.fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'Cache-Control': 'no-cache',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function probeFeedCandidate(
  candidate: FeedCandidate,
): Promise<{ candidate: FeedCandidate; version: string; releaseDate?: string } | null> {
  const probeUrl = `${candidate.url}/latest.yml?t=${Date.now()}`;
  try {
    const response = await fetchWithTimeout(probeUrl, PROBE_TIMEOUT_MS);
    if (!response.ok) {
      logger.warn(`Update probe failed (${response.status}) for ${candidate.id}`);
      return null;
    }
    const text = await response.text();
    const metadata = parseLatestYmlMetadata(text);
    if (!metadata) {
      logger.warn(`Update probe returned invalid latest.yml for ${candidate.id}`);
      return null;
    }
    return {
      candidate,
      version: metadata.version,
      releaseDate: metadata.releaseDate,
    };
  } catch (error) {
    logger.warn(`Update probe error for ${candidate.id}: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}

async function fetchLatestReleaseNotes(): Promise<string | undefined> {
  try {
    const response = await fetchWithTimeout(GITHUB_LATEST_API_URL, 5000);
    if (!response.ok) {
      return undefined;
    }
    const data = (await response.json()) as { body?: string };
    const body = typeof data.body === 'string' ? data.body.trim() : '';
    return body.length > 0 ? body : undefined;
  } catch {
    return undefined;
  }
}

function normalizeReleaseNotes(notes: UpdateInfo['releaseNotes']): string | undefined {
  if (typeof notes === 'string') {
    return notes.trim() || undefined;
  }
  if (Array.isArray(notes)) {
    const combined = notes
      .map((entry) => entry.note)
      .filter((note): note is string => typeof note === 'string' && note.trim().length > 0)
      .join('\n\n');
    return combined || undefined;
  }
  return undefined;
}

class AppUpdaterController {
  private preferences: AppUpdaterPreferences = DEFAULT_PREFERENCES;
  private state: AppUpdateState;
  private isInitialized = false;
  private isChecking = false;
  private isDownloading = false;
  private currentFeedIndex = 0;
  private activeCandidates: FeedCandidate[] = [];

  constructor() {
    this.state = {
      status: AppUpdateStatus.Idle,
      currentVersion: app.getVersion(),
      sourceMode: DEFAULT_PREFERENCES.sourceMode,
      checkOnStartup: DEFAULT_PREFERENCES.checkOnStartup,
      isPackaged: app.isPackaged,
    };
  }

  public init() {
    if (this.isInitialized) {
      return;
    }
    this.isInitialized = true;
    this.preferences = loadPreferencesSync();
    this.state = {
      ...this.state,
      currentVersion: app.getVersion(),
      sourceMode: this.preferences.sourceMode,
      checkOnStartup: this.preferences.checkOnStartup,
      isPackaged: app.isPackaged,
    };

    autoUpdater.logger = {
      info: (message?: unknown) => logger.log(message),
      warn: (message?: unknown) => logger.warn(message),
      error: (message?: unknown) => logger.error(message),
      debug: (message?: unknown) => logger.log(message),
    };
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.allowPrerelease = false;

    autoUpdater.on('checking-for-update', () => {
      logger.log('autoUpdater: checking for update...');
    });

    autoUpdater.on('update-available', (info: UpdateInfo) => {
      logger.log(`autoUpdater: update available ${info.version}`);
      this.setState({
        status: AppUpdateStatus.Available,
        availableVersion: info.version,
        releaseDate: info.releaseDate,
        releaseNotes: normalizeReleaseNotes(info.releaseNotes) ?? this.state.releaseNotes,
        errorMessage: undefined,
        lastCheckedAt: new Date().toISOString(),
      });
      void this.hydrateReleaseNotesIfEmpty();
    });

    autoUpdater.on('update-not-available', () => {
      logger.log('autoUpdater: no update available');
      this.setState({
        status: AppUpdateStatus.NotAvailable,
        availableVersion: undefined,
        releaseNotes: undefined,
        releaseDate: undefined,
        downloadPercent: undefined,
        transferredBytes: undefined,
        totalBytes: undefined,
        bytesPerSecond: undefined,
        errorMessage: undefined,
        lastCheckedAt: new Date().toISOString(),
      });
    });

    autoUpdater.on('download-progress', (progress: ProgressInfo) => {
      this.setState({
        status: AppUpdateStatus.Downloading,
        downloadPercent: Math.min(100, Math.max(0, progress.percent)),
        transferredBytes: progress.transferred,
        totalBytes: progress.total,
        bytesPerSecond: progress.bytesPerSecond,
        errorMessage: undefined,
      });
    });

    autoUpdater.on('update-downloaded', (info: UpdateInfo) => {
      logger.log(`autoUpdater: update downloaded ${info.version}`);
      this.isDownloading = false;
      this.setState({
        status: AppUpdateStatus.Downloaded,
        availableVersion: info.version,
        releaseDate: info.releaseDate ?? this.state.releaseDate,
        releaseNotes: normalizeReleaseNotes(info.releaseNotes) ?? this.state.releaseNotes,
        downloadPercent: 100,
        errorMessage: undefined,
      });
      this.notifyLegacyUpdateDownloaded();
    });

    autoUpdater.on('error', (error: Error) => {
      logger.error('autoUpdater error');
      logger.error(error);
    });

    this.registerIpcHandlers();

    if (this.preferences.checkOnStartup) {
      setTimeout(() => {
        void this.checkForUpdates({ silent: true });
      }, STARTUP_CHECK_DELAY_MS);
    }
  }

  private registerIpcHandlers() {
    ipcMain.handle(IPCChannel.GetAppUpdateState, () => {
      return this.state;
    });

    ipcMain.handle(IPCChannel.CheckForAppUpdates, async () => {
      return await this.checkForUpdates({ silent: false });
    });

    ipcMain.handle(IPCChannel.DownloadAppUpdate, async () => {
      await this.downloadUpdate();
    });

    ipcMain.handle(IPCChannel.HasUpdateReadyToInstall, () => {
      return this.state.status === AppUpdateStatus.Downloaded;
    });

    ipcMain.handle(IPCChannel.InstallUpdate, () => {
      this.installUpdate();
    });

    ipcMain.handle(IPCChannel.ToggleAutoUpdate, async (_event, isEnabled: boolean) => {
      await this.updatePreferences({ checkOnStartup: isEnabled });
    });

    ipcMain.handle(IPCChannel.UpdateAppUpdaterPreferences, async (_event, partial: Partial<AppUpdaterPreferences>) => {
      return await this.updatePreferences(partial);
    });
  }

  private setState(patch: Partial<AppUpdateState>) {
    this.state = {
      ...this.state,
      ...patch,
    };
    const mainWindow = windowManager.getMainWindow();
    if (mainWindow !== null && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(IPCChannel.AppUpdateStateChanged, this.state);
    }
  }

  private notifyLegacyUpdateDownloaded() {
    const mainWindow = windowManager.getMainWindow();
    if (mainWindow !== null && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(IPCChannel.UpdateDownloaded);
    }
  }

  private async hydrateReleaseNotesIfEmpty() {
    if (this.state.releaseNotes) {
      return;
    }
    const notes = await fetchLatestReleaseNotes();
    if (
      notes &&
      (this.state.status === AppUpdateStatus.Available || this.state.status === AppUpdateStatus.Downloaded)
    ) {
      this.setState({ releaseNotes: notes });
    }
  }

  public async updatePreferences(partial: Partial<AppUpdaterPreferences>): Promise<AppUpdateState> {
    this.preferences = {
      checkOnStartup:
        typeof partial.checkOnStartup === 'boolean' ? partial.checkOnStartup : this.preferences.checkOnStartup,
      sourceMode: partial.sourceMode ?? this.preferences.sourceMode,
    };
    await savePreferences(this.preferences);
    this.setState({
      checkOnStartup: this.preferences.checkOnStartup,
      sourceMode: this.preferences.sourceMode,
    });
    return this.state;
  }

  public async checkForUpdates({ silent }: { silent: boolean }): Promise<AppUpdateState> {
    if (this.isChecking || this.isDownloading) {
      return this.state;
    }
    if (this.state.status === AppUpdateStatus.Downloaded) {
      return this.state;
    }

    this.isChecking = true;
    const previousStatus = this.state.status;
    if (!silent) {
      this.setState({
        status: AppUpdateStatus.Checking,
        errorMessage: undefined,
      });
    }

    try {
      const candidates = getOrderedCandidates(this.preferences.sourceMode);
      this.activeCandidates = candidates;
      let matchedProbe: Awaited<ReturnType<typeof probeFeedCandidate>> = null;
      let matchedIndex = 0;

      for (let i = 0; i < candidates.length; i++) {
        const result = await probeFeedCandidate(candidates[i]);
        if (result !== null) {
          matchedProbe = result;
          matchedIndex = i;
          break;
        }
      }

      if (matchedProbe === null) {
        if (silent) {
          logger.warn('Silent startup update check failed across all update sources');
          this.setState({ status: previousStatus });
        } else {
          this.setState({
            status: AppUpdateStatus.Error,
            errorMessage: 'Unable to reach GitHub or acceleration mirrors. Check your network connection and retry.',
            lastCheckedAt: new Date().toISOString(),
          });
        }
        return this.state;
      }

      this.currentFeedIndex = matchedIndex;
      this.setState({
        activeSourceId: matchedProbe.candidate.id,
      });

      if (!app.isPackaged) {
        const isNewer = compareSemver(matchedProbe.version, app.getVersion()) > 0;
        if (isNewer) {
          this.setState({
            status: AppUpdateStatus.Available,
            availableVersion: matchedProbe.version,
            releaseDate: matchedProbe.releaseDate,
            errorMessage: undefined,
            lastCheckedAt: new Date().toISOString(),
          });
          void this.hydrateReleaseNotesIfEmpty();
        } else if (!silent) {
          this.setState({
            status: AppUpdateStatus.NotAvailable,
            availableVersion: undefined,
            releaseNotes: undefined,
            errorMessage: undefined,
            lastCheckedAt: new Date().toISOString(),
          });
        }
        return this.state;
      }

      autoUpdater.setFeedURL({
        provider: 'generic',
        url: matchedProbe.candidate.url,
      });
      await autoUpdater.checkForUpdates();
      return this.state;
    } catch (error) {
      logger.error('Failed to check for updates');
      logger.error(error);
      if (silent) {
        this.setState({ status: previousStatus });
      } else {
        this.setState({
          status: AppUpdateStatus.Error,
          errorMessage: error instanceof Error ? error.message : String(error),
          lastCheckedAt: new Date().toISOString(),
        });
      }
      return this.state;
    } finally {
      this.isChecking = false;
    }
  }

  public async downloadUpdate() {
    if (this.isDownloading) {
      return;
    }
    if (!app.isPackaged) {
      this.setState({
        status: AppUpdateStatus.Error,
        errorMessage: 'Auto-download is only available in the installed DemoCraft app (not dev mode).',
      });
      return;
    }
    if (this.state.status === AppUpdateStatus.Downloaded) {
      return;
    }

    this.isDownloading = true;
    this.setState({
      status: AppUpdateStatus.Downloading,
      downloadPercent: 0,
      transferredBytes: 0,
      totalBytes: undefined,
      bytesPerSecond: undefined,
      errorMessage: undefined,
    });

    const candidates =
      this.activeCandidates.length > 0 ? this.activeCandidates : getOrderedCandidates(this.preferences.sourceMode);
    let lastError: unknown = null;

    for (let index = this.currentFeedIndex; index < candidates.length; index++) {
      const candidate = candidates[index];
      try {
        if (index > this.currentFeedIndex) {
          logger.warn(`Retrying update download with fallback source: ${candidate.id}`);
          const probe = await probeFeedCandidate(candidate);
          if (probe === null) {
            continue;
          }
          this.setState({
            activeSourceId: candidate.id,
            downloadPercent: 0,
            transferredBytes: 0,
            bytesPerSecond: undefined,
          });
          autoUpdater.setFeedURL({
            provider: 'generic',
            url: candidate.url,
          });
          await autoUpdater.checkForUpdates();
        }

        await autoUpdater.downloadUpdate();
        return;
      } catch (error) {
        lastError = error;
        logger.error(`Update download failed on source ${candidate.id}`);
        logger.error(error);
      }
    }

    this.isDownloading = false;
    this.setState({
      status: AppUpdateStatus.Error,
      errorMessage:
        lastError instanceof Error
          ? lastError.message
          : 'Failed to download update across all available update sources.',
    });
  }

  public installUpdate() {
    if (this.state.status !== AppUpdateStatus.Downloaded) {
      return;
    }
    logger.log('Quitting and installing downloaded update...');
    autoUpdater.quitAndInstall(false, true);
  }
}

const appUpdaterController = new AppUpdaterController();

export function initAppUpdater() {
  appUpdaterController.init();
}
