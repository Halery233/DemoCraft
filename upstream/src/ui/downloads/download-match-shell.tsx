import React, { type ReactNode } from 'react';
import { useFormatDate } from 'csdm/ui/hooks/use-format-date';
import { useSecondsToFormattedMinutes } from 'csdm/ui/hooks/use-seconds-to-formatted-minutes';

type Props = {
  mapName: string;
  scoreLeft: number;
  scoreRight: number;
  date?: string;
  durationSeconds?: number;
  actions: ReactNode;
  children: ReactNode;
};

export function DownloadMatchShell({
  mapName,
  scoreLeft,
  scoreRight,
  date,
  durationSeconds,
  actions,
  children,
}: Props) {
  const formatDate = useFormatDate();
  const secondsToFormattedMinutes = useSecondsToFormattedMinutes();

  const formattedDate = date
    ? formatDate(date, {
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : undefined;
  const formattedDuration =
    durationSeconds !== undefined && durationSeconds > 0 ? secondsToFormattedMinutes(durationSeconds) : undefined;

  return (
    <div className="flex flex-1 [scrollbar-gutter:stable] flex-col overflow-y-auto pt-4 pr-20 pb-16 pl-8">
      <div className="flex w-full flex-col gap-12">
        <header className="flex flex-wrap items-center justify-between gap-12 rounded-18 border border-gray-300/40 bg-gray-75 px-20 py-12">
          <div className="flex flex-wrap items-center gap-12">
            <h2 className="text-subtitle text-gray-900">{mapName}</h2>
            <span className="rounded-full bg-gray-100 px-12 py-4 text-body-strong text-gray-900 tabular-nums">
              {scoreLeft} : {scoreRight}
            </span>
            {(formattedDate || formattedDuration) && (
              <span className="text-caption text-gray-600 tabular-nums">
                {formattedDate}
                {formattedDate && formattedDuration ? ' · ' : ''}
                {formattedDuration}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-8">{actions}</div>
        </header>
        {children}
      </div>
    </div>
  );
}
