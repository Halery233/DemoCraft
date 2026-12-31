import React, { type ReactNode } from 'react';
import { Trans } from '@lingui/react/macro';

type Props = {
  left?: ReactNode;
  right?: ReactNode;
  isRefreshing: boolean;
  isFromCache: boolean;
  refreshedCount: number | undefined;
};

export function DownloadPlatformToolbar({ left, right, isRefreshing, isFromCache, refreshedCount }: Props) {
  const statusPill = isRefreshing ? (
    <span className="inline-flex items-center gap-8 px-4 text-caption text-blue-400">
      <span className="size-[6px] animate-pulse rounded-full bg-blue-500" aria-hidden="true" />
      <Trans>Refreshing in background…</Trans>
    </span>
  ) : refreshedCount !== undefined ? (
    <span className="inline-flex items-center gap-8 px-4 text-caption text-green-400 tabular-nums">
      <span className="size-[6px] rounded-full bg-green-500" aria-hidden="true" />
      <Trans>Refreshed ({refreshedCount} matches)</Trans>
    </span>
  ) : isFromCache ? (
    <span className="inline-flex items-center gap-8 px-4 text-caption text-gray-600">
      <span className="size-[6px] rounded-full bg-gray-500" aria-hidden="true" />
      <Trans>Showing cached matches. Click Refresh to fetch latest matches.</Trans>
    </span>
  ) : null;

  return (
    <div className="flex min-h-48 shrink-0 [scrollbar-gutter:stable] items-center bg-gray-50 pt-4 pr-20 pb-8 pl-8">
      <div className="flex w-full flex-wrap items-center justify-between gap-12">
        <div className="flex flex-wrap items-center gap-8">
          {left}
          {statusPill}
        </div>
        <div className="flex flex-wrap items-center gap-8">{right}</div>
      </div>
    </div>
  );
}
