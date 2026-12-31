import React from 'react';
import clsx from 'clsx';
import type { Game, TeamNumber } from 'csdm/common/types/counter-strike';
import { MatchScore } from 'csdm/ui/downloads/sidebar/match-score';
import { MatchDate } from 'csdm/ui/downloads/sidebar/match-date';
import { MatchResultText } from './match-result-text';
import type { MatchResult } from 'csdm/ui/downloads/match-result';
import { MatchDownloadStatus } from './match-download-status';
import type { DownloadStatus } from 'csdm/common/types/download-status';
import { useGetMapThumbnailSrc } from 'csdm/ui/maps/use-get-map-thumbnail-src';
import { useSecondsToFormattedMinutes } from 'csdm/ui/hooks/use-seconds-to-formatted-minutes';

type Props = {
  isSelected: boolean;
  selectMatch: () => void;
  result: MatchResult;
  downloadStatus?: DownloadStatus;
  mapName: string;
  scoreOnTheLeft: number;
  scoreOnTheRight: number;
  sideOnTheLeft?: TeamNumber;
  sideOnTheRight?: TeamNumber;
  date: string;
  duration: number;
  game: Game;
};

export function MatchEntry({
  mapName,
  scoreOnTheLeft,
  scoreOnTheRight,
  sideOnTheLeft,
  sideOnTheRight,
  isSelected,
  selectMatch,
  result,
  downloadStatus,
  date,
  duration,
  game,
}: Props) {
  const getMapThumbnailSrc = useGetMapThumbnailSrc();
  const secondsToFormattedMinutes = useSecondsToFormattedMinutes();

  return (
    <button
      type="button"
      onClick={selectMatch}
      className={clsx(
        'relative flex w-full shrink-0 cursor-pointer items-center gap-10 overflow-hidden rounded-16 p-10 text-left transition-all duration-85 active:scale-[0.99]',
        isSelected ? 'bg-gray-200 ring-1 ring-gray-400/60' : 'bg-gray-75 hover:bg-gray-100',
      )}
    >
      {isSelected && (
        <span
          className="pointer-events-none absolute inset-y-10 left-0 w-[3px] rounded-r-full bg-blue-500"
          aria-hidden="true"
        />
      )}
      <div className="relative shrink-0 overflow-hidden rounded-12" style={{ width: 80, height: 52 }}>
        <img className="size-full object-cover" src={getMapThumbnailSrc(mapName, game)} alt={mapName} />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="flex items-center justify-between gap-8">
          <span className="truncate text-body-strong text-gray-900">{mapName}</span>
          <div className="flex shrink-0 items-center gap-4 tabular-nums">
            <MatchScore teamNumber={sideOnTheLeft} score={scoreOnTheLeft} />
            <span className="text-caption text-gray-500">:</span>
            <MatchScore teamNumber={sideOnTheRight} score={scoreOnTheRight} />
          </div>
        </div>

        <div className="flex items-center gap-4 text-caption text-gray-600 tabular-nums">
          <MatchDate date={date} />
          <span>·</span>
          <span>{secondsToFormattedMinutes(duration, 'short')}</span>
        </div>

        <div className="flex items-center justify-between gap-8">
          <MatchResultText result={result} />
          {downloadStatus !== undefined && <MatchDownloadStatus status={downloadStatus} />}
        </div>
      </div>
    </button>
  );
}
