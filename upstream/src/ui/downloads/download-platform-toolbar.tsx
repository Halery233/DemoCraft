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
    <span className="inline-flex items-center gap-8 rounded-6 border border-blue-600/25 bg-blue-600/10 px-10 py-4 text-caption text-blue-600">
      <span className="size-[6px] animate-pulse rounded-full bg-blue-600" aria-hidden="true" />
      <Trans>Refreshing in background…</Trans>
    </span>
  ) : refreshedCount !== undefined ? (
    <span className="rounded-6 border border-green-500/25 bg-green-400/10 px-10 py-4 text-caption text-green-700 tabular-nums">
      <Trans>Refreshed ({refreshedCount} matches)</Trans>
    </span>
  ) : isFromCache ? (
    <span className="rounded-6 border border-gray-300/70 bg-gray-100 px-10 py-4 text-caption text-gray-600">
      <Trans>Showing cached matches. Click Refresh to fetch latest matches.</Trans>
    </span>
  ) : null;

  return (
    <div className="shrink-0 border-b border-b-gray-300 bg-gray-50 px-20 py-10">
      <div className="mx-auto flex w-full max-w-[1280px] flex-wrap items-center justify-between gap-12">
        <div className="flex flex-wrap items-center gap-8">
          {left}
          {statusPill}
        </div>
        <div className="flex flex-wrap items-center gap-8">{right}</div>
      </div>
    </div>
  );
}
