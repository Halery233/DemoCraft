import React, { useState } from 'react';
import { useNavigate } from 'react-router';
import clsx from 'clsx';
import { Trans, useLingui } from '@lingui/react/macro';
import type { MatchTable } from 'csdm/common/types/match-table';
import { isBlankString } from 'csdm/common/string/is-empty-string';
import { trendMetric } from './match-overview-utils';
import { buildPlayerPath, RoutePath } from 'csdm/ui/routes-paths';
import { useGetMapThumbnailSrc } from 'csdm/ui/maps/use-get-map-thumbnail-src';
import type { CrossPlatformMapStat, CrossPlatformMatchItem } from './use-cross-platform-overview';

export type PlayerMatchOutcome = 'win' | 'loss' | 'tie' | 'unknown';

export function getMatchOutcomeForSteamId(match: MatchTable, steamId: string): PlayerMatchOutcome {
  if (isBlankString(steamId)) {
    return 'unknown';
  }
  const player = match.players.find((item) => item.steamId === steamId);
  if (!player) {
    return 'unknown';
  }
  const isTeamA = player.teamName === match.teamAName;
  const isTeamB = player.teamName === match.teamBName;
  if (!isTeamA && !isTeamB) {
    return 'unknown';
  }
  if (match.teamAScore === match.teamBScore) {
    return 'tie';
  }
  const myScore = isTeamA ? match.teamAScore : match.teamBScore;
  const enemyScore = isTeamA ? match.teamBScore : match.teamAScore;
  return myScore > enemyScore ? 'win' : 'loss';
}

export function getPlayerOrientedScores(
  match: MatchTable,
  steamId: string,
): {
  left: number;
  right: number;
  outcome: PlayerMatchOutcome;
} {
  const outcome = getMatchOutcomeForSteamId(match, steamId);
  if (outcome === 'unknown') {
    return { left: match.teamAScore, right: match.teamBScore, outcome };
  }
  const player = match.players.find((item) => item.steamId === steamId);
  const isTeamB = player?.teamName === match.teamBName && player?.teamName !== match.teamAName;
  if (isTeamB) {
    return { left: match.teamBScore, right: match.teamAScore, outcome };
  }
  return { left: match.teamAScore, right: match.teamBScore, outcome };
}

type OverviewData = {
  activeSteamId: string;
  totalMatches: number;
  analyzedCount: number;
  wins: number;
  losses: number;
  ties: number;
  winRate: number | null;
  avgRating: number | null;
  avgKd: number | null;
  kdDelta: number | null;
  avgHsPercent: number | null;
  avgKast: number | null;
  avgAdr: number | null;
  totalMultiKills: number;
  totalHours: number;
  recent12: CrossPlatformMatchItem[];
  chartMode: 'adr' | 'kd';
};

export function DemosOverviewBento({
  data,
  onOpen,
}: {
  data: OverviewData;
  onOpen: (item: CrossPlatformMatchItem) => void;
}) {
  const { t } = useLingui();
  const navigate = useNavigate();
  const getMapThumbnailSrc = useGetMapThumbnailSrc();
  const [metric, setMetric] = useState<'adr' | 'kd'>();
  const mode = metric ?? data.chartMode;
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  if (data.totalMatches === 0) {
    return null;
  }

  const samples = data.recent12.map((item) => trendMetric(item, mode));
  const maxVal = Math.max(1, ...samples.map((value) => value ?? 0));
  const latest = data.recent12.at(-1);
  const activeItem = data.recent12.find((item) => item.id === hoveredId) ?? latest;
  const progressPercent = data.winRate ?? Math.round((data.analyzedCount / Math.max(1, data.totalMatches)) * 100);
  const analyticsTargetPath = isBlankString(data.activeSteamId)
    ? RoutePath.Players
    : buildPlayerPath(data.activeSteamId);

  const heroUsesRating = data.avgRating !== null && data.avgRating > 0;
  const heroPrimaryText = heroUsesRating
    ? data.avgRating!.toFixed(2)
    : data.avgKd !== null
      ? data.avgKd.toFixed(2)
      : '-';

  const kdDeltaText =
    data.kdDelta !== null && Math.abs(data.kdDelta) >= 0.02
      ? `${data.kdDelta > 0 ? '+' : ''}${data.kdDelta.toFixed(2)}`
      : null;

  const recentCount = data.recent12.length;
  const totalMatches = data.totalMatches;
  const analyzedCount = data.analyzedCount;
  const totalHoursText = data.totalHours.toFixed(1);
  const multiKillRounds = data.totalMultiKills;
  const { wins, losses, ties } = data;

  const activeMap = activeItem?.mapName ?? '';
  const activePlatform = activeItem ? (activeItem.platform === 'other' ? t`Other` : activeItem.platform) : '';
  const score =
    activeItem?.myScore !== undefined && activeItem.enemyScore !== undefined
      ? ` · ${activeItem.myScore}:${activeItem.enemyScore}`
      : '';
  const activeValue = activeItem && trendMetric(activeItem, mode);
  const activeAdrVal = activeValue?.toFixed(1) ?? '—';
  const activeKdVal = activeValue?.toFixed(2) ?? '—';
  const activeMetricLabel = mode === 'adr' ? t`ADR ${activeAdrVal}` : t`K/D ${activeKdVal}`;

  return (
    <section className="grid grid-cols-1 gap-16 md:grid-cols-12">
      <div className="relative isolate flex flex-col justify-between gap-16 overflow-hidden rounded-16 border border-gray-300/60 bg-gray-75 p-20 md:col-span-5 xl:col-span-3">
        {latest && (
          <img
            alt=""
            src={getMapThumbnailSrc(latest.mapName, latest.game)}
            className="pointer-events-none absolute inset-0 -z-10 size-full mask-b-from-0% mask-b-to-80% object-cover opacity-60"
          />
        )}
        <div className="absolute inset-0 -z-10 bg-linear-to-r from-gray-75 via-gray-75/75 to-transparent" />
        <div className="flex items-start justify-between gap-8">
          <div>
            <p className="text-caption font-medium text-gray-800">
              {heroUsesRating ? (
                <Trans>Overall performance · Rating 2.0</Trans>
              ) : (
                <Trans>Overall performance · Avg K/D</Trans>
              )}
            </p>
            <div className="mt-12 flex items-baseline gap-10">
              <span className="text-match-rating leading-none font-semibold tracking-tight text-gray-900 tabular-nums">
                {heroPrimaryText}
              </span>
              {!heroUsesRating && kdDeltaText && (
                <span
                  className={clsx(
                    'text-body-strong tabular-nums',
                    (data.kdDelta ?? 0) >= 0 ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400',
                  )}
                >
                  {kdDeltaText}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            title={isBlankString(data.activeSteamId) ? t`Open analytics` : t`My stats`}
            aria-label={isBlankString(data.activeSteamId) ? t`Open analytics` : t`My stats`}
            onClick={() => void navigate(analyticsTargetPath)}
            className="flex size-32 shrink-0 cursor-pointer items-center justify-center rounded-full border border-gray-300/40 bg-gray-75/90 text-gray-900 transition-all duration-85 hover:bg-gray-200 hover:text-gray-900 active:scale-[0.98]"
          >
            <svg viewBox="0 0 20 20" className="size-16" fill="none" aria-hidden="true">
              <path
                d="M6.5 13.5L13.5 6.5M8 6.5H13.5V12"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
        <div className="flex flex-col gap-12">
          <div className="flex flex-wrap items-center gap-8 text-caption tabular-nums">
            {data.winRate !== null && (
              <>
                <span className="font-medium text-green-700 dark:text-green-400">
                  <Trans>{wins}W</Trans>
                </span>
                <span className="text-gray-500">·</span>
                <span className="font-medium text-red-700 dark:text-red-400">
                  <Trans>{losses}L</Trans>
                </span>
                {ties > 0 && (
                  <>
                    <span className="text-gray-500">·</span>
                    <span className="font-medium text-blue-700 dark:text-blue-400">
                      <Trans>{ties}T</Trans>
                    </span>
                  </>
                )}
                <span className="text-gray-500">·</span>
              </>
            )}
            <span className="text-gray-700">
              <Trans>{totalMatches} matches total</Trans>
            </span>
          </div>

          <div className="h-8 overflow-hidden rounded-full bg-gray-200">
            <div className="h-full rounded-full bg-blue-500" style={{ width: `${progressPercent}%` }} />
          </div>
          <div className="text-caption tabular-nums">
            <span className="font-medium text-gray-800">
              {data.winRate !== null ? (
                <Trans>{progressPercent}% win rate</Trans>
              ) : (
                <Trans>{progressPercent}% analyzed</Trans>
              )}
            </span>
          </div>
        </div>
      </div>

      <div className="flex min-w-0 flex-col justify-between rounded-16 border border-gray-300/60 bg-gray-75 p-16 md:col-span-7 xl:col-span-6">
        <div className="mb-12 flex items-start justify-between gap-12">
          <div className="min-w-0">
            <h2 className="text-body-strong text-gray-900">
              {mode === 'adr' ? (
                <Trans>Recent {recentCount} matches ADR</Trans>
              ) : (
                <Trans>Recent {recentCount} matches K/D</Trans>
              )}
            </h2>
            <p className="mt-4 truncate text-caption text-gray-700 tabular-nums">
              {activeItem ? (
                <span>
                  {activeMap} · {activePlatform}
                  {score}
                  {activeMetricLabel ? ` · ${activeMetricLabel}` : ''}
                </span>
              ) : (
                <Trans>Click any bar to inspect match details</Trans>
              )}
            </p>
          </div>
          <div className="flex shrink-0 gap-2 rounded-8 bg-gray-100 p-4">
            {(['kd', 'adr'] as const).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={mode === key}
                onClick={() => setMetric(key)}
                className="cursor-pointer rounded-6 px-8 py-4 text-caption font-medium text-gray-700 hover:text-gray-900 aria-pressed:bg-gray-75 aria-pressed:text-blue-700 aria-pressed:shadow-xs dark:aria-pressed:bg-gray-300 dark:aria-pressed:text-blue-400"
              >
                {key === 'kd' ? <Trans>K/D</Trans> : <Trans>ADR</Trans>}
              </button>
            ))}
          </div>
        </div>

        <div className="flex h-match-chart items-end justify-center gap-4 border-b border-gray-300 bg-linear-to-t from-blue-500/5 to-transparent">
          {data.recent12.map((item, index) => {
            const value = samples[index];
            const label = value === null ? '—' : value.toFixed(mode === 'kd' ? 2 : 0);
            const active = item === activeItem;
            return (
              <button
                key={item.id}
                type="button"
                aria-label={[
                  item.mapName,
                  item.platform,
                  item.myScore !== undefined && item.enemyScore !== undefined
                    ? `${item.myScore}:${item.enemyScore}`
                    : '',
                  mode,
                  label,
                ].join(' ')}
                onMouseEnter={() => setHoveredId(item.id)}
                onMouseLeave={() => setHoveredId(null)}
                onFocus={() => setHoveredId(item.id)}
                onBlur={() => setHoveredId(null)}
                onClick={() => onOpen(item)}
                className="flex h-full min-w-0 flex-1 cursor-pointer flex-col items-center justify-end gap-4 rounded-t-6 hover:bg-blue-500/5"
              >
                <span
                  className={clsx(
                    'text-caption tabular-nums',
                    active ? 'font-semibold text-blue-700 dark:text-blue-400' : 'text-gray-700 max-lg:invisible',
                  )}
                >
                  {label}
                </span>
                <span
                  className={clsx(
                    'w-3/4 max-w-48 rounded-t-4',
                    value === null
                      ? 'border-t border-dashed border-gray-500'
                      : active
                        ? 'min-h-2 bg-blue-500'
                        : 'min-h-2 bg-blue-500/50',
                  )}
                  style={{ height: `${value === null ? 0 : (value / maxVal) * 74}%` }}
                />
              </button>
            );
          })}
        </div>
        <div className="mt-12 grid grid-cols-3 gap-8">
          <div>
            <div className="flex items-center gap-8 text-caption text-gray-700">
              <Trans>Avg ADR</Trans>
            </div>
            <p className="mt-4 text-body-strong font-semibold text-gray-900 tabular-nums">
              {data.avgAdr !== null ? data.avgAdr.toFixed(1) : '-'}
            </p>
          </div>
          <div>
            <div className="flex items-center gap-8 text-caption text-gray-700">
              <Trans>Analyzed demos</Trans>
            </div>
            <p className="mt-4 text-body-strong font-semibold text-gray-900 tabular-nums">
              {analyzedCount}
              <span className="ml-4 text-caption font-normal text-gray-700">/ {totalMatches}</span>
            </p>
          </div>
          <div>
            <div className="flex items-center gap-8 text-caption text-gray-700">
              <Trans>Match time</Trans>
            </div>
            <p className="mt-4 text-body-strong font-semibold text-gray-900 tabular-nums">
              <Trans>{totalHoursText}h</Trans>
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-12 *:flex *:flex-col *:justify-center *:gap-4 *:rounded-16 *:border *:border-gray-300/60 *:bg-gray-75 *:p-16 md:col-span-12 md:grid-cols-4 xl:col-span-3 xl:grid-cols-2">
        <div>
          <div className="flex flex-wrap items-center gap-4 text-caption text-gray-700">
            <span>
              <Trans>Avg K/D</Trans>
            </span>
            {kdDeltaText && (
              <span
                className={clsx(
                  'tabular-nums',
                  (data.kdDelta ?? 0) >= 0 ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400',
                )}
              >
                {kdDeltaText}
              </span>
            )}
          </div>
          <p className="mt-4 text-subtitle leading-tight font-semibold text-gray-900 tabular-nums">
            {data.avgKd !== null ? data.avgKd.toFixed(2) : '-'}
          </p>
        </div>

        <div>
          <div className="flex items-center gap-8 text-caption text-gray-700">
            <span>
              <Trans>Headshot rate</Trans>
            </span>
          </div>
          <p className="mt-4 text-subtitle leading-tight font-semibold text-gray-900 tabular-nums">
            {data.avgHsPercent !== null ? `${data.avgHsPercent.toFixed(1)}%` : '-'}
          </p>
        </div>

        <div>
          <div className="flex items-center gap-8 text-caption text-gray-700">
            <span>
              <Trans>KAST</Trans>
            </span>
          </div>
          <p className="mt-4 text-subtitle leading-tight font-semibold text-gray-900 tabular-nums">
            {data.avgKast !== null ? `${data.avgKast.toFixed(1)}%` : '-'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void navigate(window.csdm.isWindows ? RoutePath.StudioSelect : analyticsTargetPath)}
          className="group cursor-pointer text-left transition-colors hover:border-blue-500/60 hover:bg-blue-500/10"
        >
          <div className="flex items-center gap-8 text-caption text-gray-700 group-hover:text-gray-800">
            <span>
              <Trans>Multi-kill rounds (3K+)</Trans>
            </span>
            <svg
              viewBox="0 0 16 16"
              className="size-16 shrink-0 fill-none text-blue-700 dark:text-blue-400"
              stroke="currentColor"
              strokeWidth="1.6"
              aria-hidden="true"
            >
              <path d="m4 12 8-8M4 4h8v8" />
            </svg>
          </div>
          <p className="mt-4 text-subtitle leading-tight font-semibold text-gray-900 tabular-nums">
            <Trans>{multiKillRounds} rounds</Trans>
          </p>
        </button>
      </div>
    </section>
  );
}

export function DemosMapPerformanceCard({
  mapStats,
  onSelectMap,
}: {
  mapStats: CrossPlatformMapStat[];
  onSelectMap: (mapName: string) => void;
}) {
  const getMapThumbnailSrc = useGetMapThumbnailSrc();

  if (mapStats.length === 0) {
    return null;
  }

  return (
    <section className="flex flex-col justify-between rounded-16 border border-gray-300/60 bg-gray-75 p-16">
      <div>
        <div className="mb-16 flex items-center justify-between gap-8">
          <h2 className="text-body-strong text-gray-900">
            <Trans>Map performance</Trans>
          </h2>
          <span className="text-caption text-gray-700">
            <Trans>Top maps</Trans>
          </span>
        </div>

        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-1">
          {mapStats.map((item) => {
            const matchCount = item.total;
            const mapAdrVal = item.avgAdr !== null ? item.avgAdr.toFixed(0) : undefined;
            const mapKdVal = item.avgKd !== null ? item.avgKd.toFixed(2) : undefined;
            return (
              <button
                key={item.mapName}
                type="button"
                onClick={() => onSelectMap(item.mapName)}
                className="group flex min-w-0 cursor-pointer flex-col gap-8 rounded-8 p-8 text-left transition-colors duration-85 hover:bg-gray-100"
              >
                <div className="flex items-center justify-between gap-10">
                  <div className="flex min-w-0 items-center gap-10">
                    <img
                      src={getMapThumbnailSrc(item.mapName, item.game)}
                      alt={item.mapName}
                      className="aspect-video h-32 shrink-0 rounded-8 object-cover"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-body-strong text-gray-900">{item.mapName}</p>
                      <p className="text-caption text-gray-700 tabular-nums">
                        <Trans>{matchCount} matches</Trans>
                        {mapAdrVal ? (
                          <>
                            {' · '}
                            <Trans>ADR {mapAdrVal}</Trans>
                          </>
                        ) : mapKdVal ? (
                          <>
                            {' · '}
                            <Trans>K/D {mapKdVal}</Trans>
                          </>
                        ) : null}
                      </p>
                    </div>
                  </div>
                  <span
                    className={clsx(
                      'shrink-0 text-body-strong tabular-nums',
                      item.winRate !== null
                        ? item.winRate >= 50
                          ? 'text-blue-700 dark:text-blue-400'
                          : 'text-gray-700'
                        : 'text-gray-800',
                    )}
                  >
                    {item.winRate !== null ? `${item.winRate}%` : '—'}
                  </span>
                </div>
                <div className="h-4 w-full overflow-hidden rounded-full bg-gray-100">
                  <div
                    className="h-full rounded-full bg-blue-500/80 transition-all duration-300 group-hover:bg-blue-500"
                    style={{ width: `${item.winRate ?? 0}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
