import React from 'react';
import { Content } from 'csdm/ui/components/content';
import type { MapStats } from 'csdm/common/types/map-stats';
import { roundNumber } from 'csdm/common/math/round-number';
import { Message } from 'csdm/ui/components/message';
import { useGetMapThumbnailSrc } from 'csdm/ui/maps/use-get-map-thumbnail-src';
import { CounterTerroristIcon } from 'csdm/ui/icons/counter-terrorist-icon';
import { TerroristIcon } from 'csdm/ui/icons/terrorist-icon';
import { Trans } from '@lingui/react/macro';

type EntryProps = {
  mapStats: MapStats;
};

function MapEntry({ mapStats }: EntryProps) {
  const getMapThumbnailSrc = useGetMapThumbnailSrc();
  const matchWinRate = mapStats.matchCount > 0 ? roundNumber((mapStats.winCount / mapStats.matchCount) * 100, 1) : 0;
  const roundWinRate =
    mapStats.roundCount > 0 ? roundNumber((mapStats.roundWinCount / mapStats.roundCount) * 100, 1) : 0;
  const ctWinRate =
    mapStats.roundCountAsCt > 0 ? roundNumber((mapStats.roundWinCountAsCt / mapStats.roundCountAsCt) * 100, 1) : 0;
  const tWinRate =
    mapStats.roundCountAsT > 0 ? roundNumber((mapStats.roundWinCountAsT / mapStats.roundCountAsT) * 100, 1) : 0;

  return (
    <article className="flex flex-col gap-12 rounded-16 border border-gray-300/35 bg-gray-75 p-16">
      <div className="flex items-center justify-between gap-12">
        <div className="flex min-w-0 items-center gap-12">
          <img
            className="h-[64px] w-[112px] shrink-0 rounded-8 object-cover"
            src={getMapThumbnailSrc(mapStats.mapName)}
            alt={mapStats.mapName}
          />
          <div className="flex min-w-0 flex-col gap-4">
            <h3 className="selectable truncate text-subtitle text-gray-900">{mapStats.mapName}</h3>
            <div className="flex flex-wrap items-center gap-8 text-caption text-gray-600 tabular-nums">
              <span>
                <Trans>Matches</Trans>: <strong className="text-gray-900">{mapStats.matchCount}</strong>
              </span>
              <span className="text-green-600">
                <Trans>Win</Trans> {mapStats.winCount}
              </span>
              <span className="text-red-500">
                <Trans>Lost</Trans> {mapStats.lostCount}
              </span>
              {mapStats.tiedCount > 0 && (
                <span className="text-gray-600">
                  <Trans>Tie</Trans> {mapStats.tiedCount}
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2 tabular-nums">
          <span className="text-subtitle text-gray-900">{matchWinRate}%</span>
          <span className="text-caption text-gray-500">
            <Trans>Win rate</Trans>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-8 rounded-8 bg-gray-100/70 px-12 py-8 tabular-nums">
        <div className="flex flex-col gap-2">
          <span className="text-caption text-gray-500">
            <Trans>K/D</Trans>
          </span>
          <span className="text-body-strong text-gray-900">{roundNumber(mapStats.killDeathRatio, 2)}</span>
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-caption text-gray-500">
            <Trans>ADR</Trans>
          </span>
          <span className="text-body-strong text-gray-900">{roundNumber(mapStats.averageDamagesPerRound, 1)}</span>
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-caption text-gray-500">
            <Trans>KAST</Trans>
          </span>
          <span className="text-body-strong text-gray-900">{roundNumber(mapStats.kast, 1)}%</span>
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-caption text-gray-500">
            <Trans>HS%</Trans>
          </span>
          <span className="text-body-strong text-gray-900">{roundNumber(mapStats.headshotPercentage, 1)}%</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-10 sm:grid-cols-3">
        <div className="flex flex-col gap-4 tabular-nums">
          <div className="flex items-center justify-between text-caption">
            <span className="text-gray-600">
              <Trans context="Panel title">Rounds</Trans> ({mapStats.roundWinCount}/{mapStats.roundCount})
            </span>
            <span className="text-body-strong text-gray-900">{roundWinRate}%</span>
          </div>
          <div className="h-4 w-full overflow-hidden rounded-full bg-gray-200">
            <div className="h-full rounded-full bg-blue-600" style={{ width: `${Math.min(100, roundWinRate)}%` }} />
          </div>
        </div>

        <div className="flex flex-col gap-4 tabular-nums">
          <div className="flex items-center justify-between text-caption">
            <span className="flex items-center gap-4 text-gray-600">
              <CounterTerroristIcon width={16} />
              <span>CT</span>
            </span>
            <span className="text-body-strong text-gray-900">{ctWinRate}%</span>
          </div>
          <div className="h-4 w-full overflow-hidden rounded-full bg-gray-200">
            <div className="h-full rounded-full bg-ct" style={{ width: `${Math.min(100, ctWinRate)}%` }} />
          </div>
        </div>

        <div className="flex flex-col gap-4 tabular-nums">
          <div className="flex items-center justify-between text-caption">
            <span className="flex items-center gap-4 text-gray-600">
              <TerroristIcon width={16} />
              <span>T</span>
            </span>
            <span className="text-body-strong text-gray-900">{tWinRate}%</span>
          </div>
          <div className="h-4 w-full overflow-hidden rounded-full bg-gray-200">
            <div className="h-full rounded-full bg-terro" style={{ width: `${Math.min(100, tWinRate)}%` }} />
          </div>
        </div>
      </div>
    </article>
  );
}

type Props = {
  mapsStats: MapStats[];
};

export function MapsStats({ mapsStats }: Props) {
  if (mapsStats.length === 0) {
    return <Message message={<Trans>No maps stats found.</Trans>} />;
  }

  return (
    <Content>
      <div className="grid w-full grid-cols-1 gap-16 xl:grid-cols-2">
        {mapsStats.map((mapStats) => {
          return <MapEntry key={mapStats.mapName} mapStats={mapStats} />;
        })}
      </div>
    </Content>
  );
}
