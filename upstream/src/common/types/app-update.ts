export const AppUpdateStatus = {
  Idle: 'idle',
  Checking: 'checking',
  Available: 'available',
  NotAvailable: 'not-available',
  Downloading: 'downloading',
  Downloaded: 'downloaded',
  Error: 'error',
} as const;

export type AppUpdateStatus = (typeof AppUpdateStatus)[keyof typeof AppUpdateStatus];

export type AppUpdaterPreferences = {
  checkOnStartup: boolean;
};

export type AppUpdateState = {
  status: AppUpdateStatus;
  currentVersion: string;
  availableVersion?: string;
  releaseNotes?: string;
  releaseDate?: string;
  downloadPercent?: number;
  transferredBytes?: number;
  totalBytes?: number;
  bytesPerSecond?: number;
  errorMessage?: string;
  lastCheckedAt?: string;
  checkOnStartup: boolean;
  isPackaged: boolean;
};
