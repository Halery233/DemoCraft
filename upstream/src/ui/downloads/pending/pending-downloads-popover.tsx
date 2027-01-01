import React, { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Trans, useLingui } from '@lingui/react/macro';
import { DownloadStatus } from 'csdm/common/types/download-status';
import { RendererClientMessageName } from 'csdm/server/messages/renderer-client-message-name';
import { useWebSocketClient } from 'csdm/ui/hooks/use-web-socket-client';
import { useDispatch } from 'csdm/ui/store/use-dispatch';
import { useGetMapThumbnailSrc } from 'csdm/ui/maps/use-get-map-thumbnail-src';
import { useDownloadFolderPath } from 'csdm/ui/settings/downloads/use-download-folder-path';
import { Tooltip } from 'csdm/ui/components/tooltip';
import { useDownloads } from './use-downloads';
import { useDownloadProgress } from './use-download-progress';
import { useDownloadStatus } from './use-download-status';
import { usePendingDownloadCount } from './use-pending-download-count';
import { abortDownload, abortDownloads } from './pending-actions';

function DownloadTrayIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-16 shrink-0" fill="none" aria-hidden="true">
      <path
        d="M10 3.5V12.5M10 12.5L6.5 9M10 12.5L13.5 9M4 15.5H16"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PendingDownloadsPopover() {
  const { t } = useLingui();
  const client = useWebSocketClient();
  const dispatch = useDispatch();
  const downloads = useDownloads();
  const progressMap = useDownloadProgress();
  const statusMap = useDownloadStatus();
  const pendingCount = usePendingDownloadCount();
  const downloadFolderPath = useDownloadFolderPath();
  const getMapThumbnailSrc = useGetMapThumbnailSrc();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const cancelOne = async (matchId: string) => {
    try {
      await client.send({
        name: RendererClientMessageName.AbortDownload,
        payload: matchId,
      });
      dispatch(abortDownload({ matchId }));
    } catch {
      // Ignore abort errors
    }
  };

  const cancelAll = async () => {
    try {
      await client.send({
        name: RendererClientMessageName.AbortDownloads,
      });
      dispatch(abortDownloads());
    } catch {
      // Ignore abort errors
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <Tooltip
        content={
          pendingCount > 0 ? (
            <Trans>Pending downloads ({pendingCount})</Trans>
          ) : (
            <Trans context="Link">Pending downloads</Trans>
          )
        }
        placement="bottom"
        delay={150}
        renderInPortal={true}
      >
        <button
          type="button"
          aria-label={t`Pending downloads`}
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
          className={clsx(
            'relative inline-flex size-[38px] cursor-pointer items-center justify-center rounded-full transition-all duration-85 active:scale-[0.98] max-xl:size-32',
            open ? 'bg-gray-200 text-gray-900' : 'bg-gray-100 text-gray-700 hover:bg-gray-200 hover:text-gray-900',
          )}
        >
          <DownloadTrayIcon />
          {pendingCount > 0 && (
            <span
              className="pointer-events-none absolute -top-2 -right-2 flex h-16 min-w-16 items-center justify-center rounded-full bg-blue-500 px-4 text-[10px] font-semibold text-gray-50 tabular-nums ring-2 ring-gray-50"
              aria-hidden="true"
            >
              {pendingCount}
            </span>
          )}
        </button>
      </Tooltip>

      {open && (
        <div className="absolute right-0 z-40 mt-8 flex w-[380px] max-w-[90vw] flex-col gap-12 rounded-18 border border-gray-300/60 bg-gray-75 p-16 shadow-2xl max-md:fixed max-md:right-12">
          <div className="flex items-center justify-between gap-8">
            <div className="flex items-center gap-8">
              <p className="text-body-strong text-gray-900">
                <Trans>Download queue</Trans>
              </p>
              {downloads.length > 0 && (
                <span className="rounded-full bg-gray-100 px-8 py-2 text-caption text-gray-700 tabular-nums">
                  {downloads.length}
                </span>
              )}
            </div>
            <div className="flex items-center gap-4">
              {downloadFolderPath && (
                <button
                  type="button"
                  title={t`Open folder`}
                  onClick={() => window.csdm.browseToFolder(downloadFolderPath)}
                  className="cursor-pointer rounded-full bg-gray-100 px-10 py-4 text-caption text-gray-700 transition-colors hover:bg-gray-200 hover:text-gray-900"
                >
                  <Trans>Open folder</Trans>
                </button>
              )}
              {downloads.length > 0 && (
                <button
                  type="button"
                  onClick={() => void cancelAll()}
                  className="cursor-pointer rounded-full bg-gray-100 px-10 py-4 text-caption text-gray-700 transition-colors hover:bg-red-500/15 hover:text-red-500"
                >
                  <Trans>Clear</Trans>
                </button>
              )}
            </div>
          </div>

          {downloads.length === 0 ? (
            <div className="flex flex-col items-center gap-8 rounded-12 bg-gray-100/60 py-24 text-center">
              <div className="flex size-32 items-center justify-center rounded-full bg-gray-200 text-gray-600">
                <DownloadTrayIcon />
              </div>
              <p className="text-caption text-gray-600">
                <Trans>No pending downloads.</Trans>
              </p>
            </div>
          ) : (
            <div className="flex max-h-[360px] flex-col gap-8 overflow-y-auto pr-2">
              {downloads.map((item) => {
                const status = statusMap[item.matchId] ?? DownloadStatus.NotDownloaded;
                const pct = Math.round((progressMap[item.matchId] ?? 0) * 100);
                const isDone = status === DownloadStatus.Downloaded;
                const isDownloading = status === DownloadStatus.Downloading;
                const isError =
                  status === DownloadStatus.Error ||
                  status === DownloadStatus.Expired ||
                  status === DownloadStatus.Corrupted;

                return (
                  <div key={item.matchId} className="flex items-center gap-10 rounded-12 bg-gray-100/70 p-10">
                    <img
                      src={getMapThumbnailSrc(item.match.mapName, item.game)}
                      alt={item.match.mapName}
                      className="h-32 w-[54px] shrink-0 rounded-6 object-cover"
                    />
                    <div className="flex min-w-0 flex-1 flex-col gap-4">
                      <div className="flex items-center justify-between gap-8">
                        <span className="truncate text-body-strong text-gray-900">{item.match.mapName}</span>
                        <span
                          className={clsx(
                            'shrink-0 text-caption tabular-nums',
                            isDone
                              ? 'text-green-500'
                              : isError
                                ? 'text-red-500'
                                : isDownloading
                                  ? 'text-blue-500'
                                  : 'text-gray-600',
                          )}
                        >
                          {isDownloading ? (
                            `${pct}%`
                          ) : isDone ? (
                            <Trans>Done</Trans>
                          ) : status === DownloadStatus.Expired ? (
                            <Trans>Expired</Trans>
                          ) : isError ? (
                            <Trans>Failed</Trans>
                          ) : (
                            <Trans>Queued</Trans>
                          )}
                        </span>
                      </div>
                      {isDownloading && (
                        <div className="h-4 w-full overflow-hidden rounded-full bg-gray-200">
                          <div
                            className="h-full rounded-full bg-blue-500 transition-all duration-150"
                            style={{ width: `${Math.max(4, pct)}%` }}
                          />
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      title={t`Remove`}
                      aria-label={t`Remove`}
                      onClick={() => void cancelOne(item.matchId)}
                      className="flex size-24 shrink-0 cursor-pointer items-center justify-center rounded-full text-gray-600 transition-colors hover:bg-gray-200 hover:text-gray-900"
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
