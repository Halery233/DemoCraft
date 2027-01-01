import path from 'node:path';
import fs from 'fs-extra';
import { app, dialog, ipcMain, net } from 'electron';
import { i18n } from '@lingui/core';
import { autoUpdater, type ProgressInfo, type UpdateInfo } from 'electron-updater';
import { IPCChannel } from 'csdm/common/ipc-channel';
import { AppUpdateStatus, type AppUpdaterPreferences, type AppUpdateState } from 'csdm/common/types/app-update';
import { windowManager } from './window-manager';
import { getAppFolderPath } from 'csdm/node/filesystem/get-app-folder-path';
import { readDaemonInfoFile } from 'csdm/node/daemon/daemon-info-file';
import { probeDaemon } from 'csdm/node/daemon/probe-daemon';

const GITHUB_OWNER = 'Halery233';
const GITHUB_REPO = 'DemoCraft';
const GITHUB_LATEST_DOWNLOAD_BASE = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest/download`;
const GITHUB_LATEST_API_URL = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
const PROBE_TIMEOUT_MS = 8000;
const STARTUP_CHECK_DELAY_MS = 6000;

const DEFAULT_PREFERENCES: AppUpdaterPreferences = {
  checkOnStartup: true,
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
    return {
      checkOnStartup:
        typeof parsed.checkOnStartup === 'boolean' ? parsed.checkOnStartup : DEFAULT_PREFERENCES.checkOnStartup,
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

// The installer stops every process of the app, the daemon and what it runs (recordings, exports, analyses) included.
async function isDaemonBusy() {
  const info = await readDaemonInfoFile();
  const daemon = info === null ? null : await probeDaemon(info.port);

  return daemon?.busy === true;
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

async function probeLatestMetadata(): Promise<{ version: string; releaseDate?: string } | null> {
  const probeUrl = `${GITHUB_LATEST_DOWNLOAD_BASE}/latest.yml?t=${Date.now()}`;
  try {
    const response = await fetchWithTimeout(probeUrl, PROBE_TIMEOUT_MS);
    if (!response.ok) {
      logger.warn(`GitHub update probe failed (${response.status})`);
      return null;
    }
    const text = await response.text();
    const metadata = parseLatestYmlMetadata(text);
    if (!metadata) {
      logger.warn('GitHub update probe returned invalid latest.yml');
      return null;
    }
    return metadata;
  } catch (error) {
    logger.warn(`GitHub update probe error: ${error instanceof Error ? error.message : String(error)}`);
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
  private isInstalling = false;

  constructor() {
    this.state = {
      status: AppUpdateStatus.Idle,
      currentVersion: app.getVersion(),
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

    // A downloaded update is installed on quit, except while the daemon works: that work continues after the app quits.
    let canQuit = false;
    app.on('before-quit', (event) => {
      if (canQuit || this.isInstalling || this.state.status !== AppUpdateStatus.Downloaded) {
        return;
      }
      event.preventDefault();
      void isDaemonBusy().then((isBusy) => {
        autoUpdater.autoInstallOnAppQuit = !isBusy;
        canQuit = true;
        app.quit();
      });
    });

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

    ipcMain.handle(IPCChannel.InstallUpdate, async () => {
      await this.installUpdate();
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
    };
    await savePreferences(this.preferences);
    this.setState({
      checkOnStartup: this.preferences.checkOnStartup,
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
      const matchedProbe = await probeLatestMetadata();
      if (matchedProbe === null) {
        if (silent) {
          logger.warn('Silent startup update check failed to reach GitHub');
          this.setState({ status: previousStatus });
        } else {
          this.setState({
            status: AppUpdateStatus.Error,
            errorMessage:
              'Unable to reach GitHub Releases. Please check your network or proxy, or open the Releases page manually.',
            lastCheckedAt: new Date().toISOString(),
          });
        }
        return this.state;
      }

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
        url: GITHUB_LATEST_DOWNLOAD_BASE,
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

    try {
      await autoUpdater.downloadUpdate();
    } catch (error) {
      logger.error('Update download failed');
      logger.error(error);
      this.isDownloading = false;
      this.setState({
        status: AppUpdateStatus.Error,
        errorMessage: error instanceof Error ? error.message : 'Failed to download update from GitHub Releases.',
      });
    }
  }

  public async installUpdate() {
    if (this.state.status !== AppUpdateStatus.Downloaded) {
      return;
    }
    if (await isDaemonBusy()) {
      const { response } = await dialog.showMessageBox(await windowManager.getOrCreateMainWindow(), {
        type: 'warning',
        message: i18n.t({
          id: 'update.workInProgress',
          message: 'A recording, export, analysis or download is in progress. Installing the update now interrupts it.',
        }),
        buttons: [
          i18n.t({ id: 'update.installLater', message: 'Install later' }),
          i18n.t({ id: 'update.installAnyway', message: 'Install anyway' }),
        ],
        defaultId: 0,
        cancelId: 0,
      });
      if (response === 0) {
        return;
      }
    }
    this.isInstalling = true;
    logger.log('Quitting and installing downloaded update...');
    autoUpdater.quitAndInstall(false, true);
  }
}

const appUpdaterController = new AppUpdaterController();

export function initAppUpdater() {
  appUpdaterController.init();
}
