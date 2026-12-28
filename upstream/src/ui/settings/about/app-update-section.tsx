import React from 'react';
import clsx from 'clsx';
import { Trans } from '@lingui/react/macro';
import { AppUpdateStatus, UpdateSourceId, UpdateSourceMode } from 'csdm/common/types/app-update';
import { Button, ButtonVariant } from 'csdm/ui/components/buttons/button';
import { Switch } from 'csdm/ui/components/inputs/switch';
import { useAppUpdate } from 'csdm/ui/hooks/use-app-update';

const RELEASES_PAGE_URL = 'https://github.com/Halery233/DemoCraft/releases';

/* oxlint-disable lingui/no-unlocalized-strings */
function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) {
    return '0 MB';
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatSpeed(bytesPerSecond?: number): string {
  if (!bytesPerSecond || bytesPerSecond <= 0) {
    return '';
  }
  if (bytesPerSecond < 1024 * 1024) {
    return `${(bytesPerSecond / 1024).toFixed(0)} KB/s`;
  }
  return `${(bytesPerSecond / (1024 * 1024)).toFixed(1)} MB/s`;
}
/* oxlint-enable lingui/no-unlocalized-strings */

function SourceName({ sourceId }: { sourceId: UpdateSourceId }) {
  switch (sourceId) {
    case UpdateSourceId.Direct:
      return <Trans>GitHub Direct</Trans>;
    case UpdateSourceId.MirrorGhProxy:
      return <Trans>CN Acceleration Mirror 1 (gh-proxy)</Trans>;
    case UpdateSourceId.MirrorGhFast:
      return <Trans>CN Acceleration Mirror 2 (ghfast)</Trans>;
    case UpdateSourceId.MirrorGhProxyNet:
      return <Trans>CN Acceleration Mirror 3 (ghproxy.net)</Trans>;
  }
}

export function AppUpdateSection() {
  const { state } = useAppUpdate();
  const isChecking = state.status === AppUpdateStatus.Checking;
  const isDownloading = state.status === AppUpdateStatus.Downloading;
  const isAvailable = state.status === AppUpdateStatus.Available;
  const isDownloaded = state.status === AppUpdateStatus.Downloaded;
  const isUpToDate = state.status === AppUpdateStatus.NotAvailable;
  const isError = state.status === AppUpdateStatus.Error;
  const percent = Math.round(state.downloadPercent ?? 0);
  const availableVersion = state.availableVersion ?? '';

  const onCheckUpdates = () => {
    void window.csdm.checkForAppUpdates();
  };

  const onDownloadUpdate = () => {
    void window.csdm.downloadAppUpdate();
  };

  const onInstallUpdate = () => {
    window.csdm.installUpdate();
  };

  const onToggleStartupCheck = (checked: boolean) => {
    void window.csdm.updateAppUpdaterPreferences({ checkOnStartup: checked });
  };

  const onSelectSourceMode = (sourceMode: UpdateSourceMode) => {
    void window.csdm.updateAppUpdaterPreferences({ sourceMode });
  };

  return (
    <section className="flex flex-col gap-16 rounded-8 border border-gray-300 bg-gray-75 p-16">
      <div className="flex flex-wrap items-center justify-between gap-12">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-8">
            <h3 className="text-subtitle text-gray-900">
              <Trans>Software updates</Trans>
            </h3>
            <span className="rounded-4 border border-gray-300 bg-gray-100 px-8 py-2 text-caption text-gray-700 tabular-nums">
              v{state.currentVersion}
            </span>
            {isUpToDate && (
              <span className="rounded-4 border border-green-500/30 bg-green-500/10 px-8 py-2 text-caption text-green-400">
                <Trans>Up to date</Trans>
              </span>
            )}
            {isAvailable && (
              <span className="inline-flex items-center gap-4 rounded-4 border border-red-500/30 bg-red-500/10 px-8 py-2 text-caption text-red-400 tabular-nums">
                <span className="size-8 rounded-full bg-red-500" aria-hidden="true" />
                <Trans>New version v{availableVersion}</Trans>
              </span>
            )}
            {isDownloaded && (
              <span className="inline-flex items-center gap-4 rounded-4 border border-green-500/30 bg-green-500/10 px-8 py-2 text-caption text-green-400 tabular-nums">
                <span className="size-8 rounded-full bg-green-500" aria-hidden="true" />
                <Trans>v{availableVersion} ready to install</Trans>
              </span>
            )}
            {isChecking && (
              <span className="rounded-4 border border-blue-500/30 bg-blue-500/10 px-8 py-2 text-caption text-blue-400">
                <Trans>Checking for updates...</Trans>
              </span>
            )}
            {isDownloading && (
              <span className="rounded-4 border border-blue-500/30 bg-blue-500/10 px-8 py-2 text-caption text-blue-400 tabular-nums">
                <Trans>Downloading {percent}%</Trans>
              </span>
            )}
          </div>
          <p className="text-caption text-gray-600">
            <Trans>Supports differential updates from GitHub Releases with automatic China mirror fallback.</Trans>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-8">
          {isDownloaded ? (
            <Button variant={ButtonVariant.Primary} onClick={onInstallUpdate}>
              <Trans>Restart & install update</Trans>
            </Button>
          ) : isAvailable ? (
            <>
              <Button variant={ButtonVariant.Primary} onClick={onDownloadUpdate}>
                <Trans>Download v{availableVersion}</Trans>
              </Button>
              <Button onClick={onCheckUpdates}>
                <Trans>Re-check</Trans>
              </Button>
            </>
          ) : (
            <Button
              variant={isError ? ButtonVariant.Primary : ButtonVariant.Default}
              onClick={onCheckUpdates}
              isDisabled={isChecking || isDownloading}
            >
              {isChecking ? <Trans>Checking...</Trans> : <Trans>Check for updates</Trans>}
            </Button>
          )}
        </div>
      </div>

      {isDownloading && (
        <div className="flex flex-col gap-8 rounded-4 border border-gray-300 bg-gray-100 p-12">
          <div className="h-8 w-full overflow-hidden rounded-full bg-gray-200">
            <div
              className="h-full rounded-full bg-blue-600 transition-all duration-150"
              style={{ width: `${percent}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-8 text-caption text-gray-700 tabular-nums">
            <span>
              {percent}% · {formatBytes(state.transferredBytes)} / {formatBytes(state.totalBytes)}
              {state.bytesPerSecond ? ` · ${formatSpeed(state.bytesPerSecond)}` : ''}
            </span>
            {state.activeSourceId && (
              <span className="text-gray-600">
                <SourceName sourceId={state.activeSourceId} />
              </span>
            )}
          </div>
        </div>
      )}

      {(isAvailable || isDownloaded) && state.releaseNotes && (
        <div className="flex flex-col gap-4">
          <p className="text-caption font-medium text-gray-700">
            <Trans>Release notes</Trans>
          </p>
          <div className="max-h-[160px] selectable overflow-y-auto rounded-4 border border-gray-300 bg-gray-100 p-12 text-caption whitespace-pre-wrap text-gray-800">
            {state.releaseNotes}
          </div>
        </div>
      )}

      {isError && state.errorMessage && (
        <div className="flex flex-wrap items-center justify-between gap-8 rounded-4 border border-red-500/30 bg-red-500/10 px-12 py-8 text-caption text-red-400">
          <span className="selectable">{state.errorMessage}</span>
          <a
            href={RELEASES_PAGE_URL}
            target="_blank"
            rel="noreferrer"
            className="shrink-0 underline hover:text-red-500"
          >
            <Trans>Open Releases page</Trans>
          </a>
        </div>
      )}

      <div className="flex flex-col gap-12 border-t border-t-gray-300 pt-12">
        <div className="flex items-center justify-between gap-16">
          <div className="flex flex-col gap-2">
            <span className="text-body-strong text-gray-900">
              <Trans>Check for updates on startup</Trans>
            </span>
            <span className="text-caption text-gray-600">
              <Trans>Only shows a red dot indicator when an update is found. Never downloads in the background.</Trans>
            </span>
          </div>
          <Switch isChecked={state.checkOnStartup} onChange={onToggleStartupCheck} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-12">
          <div className="flex flex-col gap-2">
            <span className="text-body-strong text-gray-900">
              <Trans>Update download route</Trans>
            </span>
            <span className="text-caption text-gray-600">
              <Trans>Automatically switches to China acceleration mirrors if GitHub is unreachable.</Trans>
            </span>
          </div>
          <div className="flex items-center gap-4 rounded-8 border border-gray-300 bg-gray-100 p-4">
            {(
              [
                { mode: UpdateSourceMode.Auto, label: <Trans>Auto (with CN fallback)</Trans> },
                { mode: UpdateSourceMode.Mirror, label: <Trans>CN mirror first</Trans> },
                { mode: UpdateSourceMode.Direct, label: <Trans>GitHub direct</Trans> },
              ] as const
            ).map((option) => {
              const isSelected = state.sourceMode === option.mode;
              return (
                <button
                  key={option.mode}
                  type="button"
                  onClick={() => onSelectSourceMode(option.mode)}
                  className={clsx(
                    'cursor-pointer rounded-4 px-8 py-4 text-caption transition-colors duration-85 focus-visible:outline-2 focus-visible:outline-blue-600',
                    isSelected ? 'bg-blue-600 text-white' : 'text-gray-700 hover:bg-gray-200 hover:text-gray-900',
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        {(state.activeSourceId || state.lastCheckedAt) && (
          <div className="flex flex-wrap items-center gap-12 text-caption text-gray-600 tabular-nums">
            {state.activeSourceId && (
              <span>
                <Trans>Active route:</Trans> <SourceName sourceId={state.activeSourceId} />
              </span>
            )}
            {state.lastCheckedAt && (
              <span>
                <Trans>Last checked:</Trans> {new Date(state.lastCheckedAt).toLocaleString()}
              </span>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
