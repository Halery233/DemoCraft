export const UpdateSourceMode = {
  Auto: 'auto',
  Direct: 'direct',
  Mirror: 'mirror',
} as const;

export type UpdateSourceMode = (typeof UpdateSourceMode)[keyof typeof UpdateSourceMode];

export const UpdateSourceId = {
  Direct: 'direct',
  MirrorGhProxy: 'mirror-ghproxy',
  MirrorGhFast: 'mirror-ghfast',
  MirrorGhProxyNet: 'mirror-ghproxynet',
} as const;

export type UpdateSourceId = (typeof UpdateSourceId)[keyof typeof UpdateSourceId];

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
  sourceMode: UpdateSourceMode;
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
  activeSourceId?: UpdateSourceId;
  errorMessage?: string;
  lastCheckedAt?: string;
  sourceMode: UpdateSourceMode;
  checkOnStartup: boolean;
  isPackaged: boolean;
};
