import React from 'react';
import clsx from 'clsx';
import type { Game, TeamNumber } from 'csdm/common/types/counter-strike';
import { MatchScore } from 'csdm/ui/downloads/sidebar/match-score';
import { MatchDate } from 'csdm/ui/downloads/sidebar/match-date';
import { MatchResultText } from './match-result-text';
import { MatchResult } from 'csdm/ui/downloads/match-result';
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

  const dotClasses = {
    [MatchResult.Defeat]: 'bg-red-500',
    [MatchResult.Victory]: 'bg-green-500',
    [MatchResult.Tied]: 'bg-blue-500',
    [MatchResult.Unplayed]: 'bg-gray-500',
  };

  return (
    <button
      type="button"
      onClick={selectMatch}
      className={clsx(
        'mx-8 my-4 flex w-[256px] cursor-pointer items-center gap-10 rounded-12 p-8 text-left transition-colors duration-85',
        isSelected ? 'bg-blue-600/12' : 'bg-gray-75 hover:bg-gray-100',
      )}
    >
      <div className="relative shrink-0 overflow-hidden rounded-8" style={{ width: 84, height: 54 }}>
        <img className="size-full object-cover" src={getMapThumbnailSrc(mapName, game)} alt={mapName} />
        <span className={clsx('absolute top-4 left-4 size-8 rounded-full', dotClasses[result])} />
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
