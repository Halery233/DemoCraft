import React, { useState } from 'react';
import { useNavigate } from 'react-router';
import clsx from 'clsx';
import { Trans, useLingui } from '@lingui/react/macro';
import type { MatchTable } from 'csdm/common/types/match-table';
import { isBlankString } from 'csdm/common/string/is-empty-string';
import { useNavigateToMatch } from 'csdm/ui/hooks/use-navigate-to-match';
import { useDispatch } from 'csdm/ui/store/use-dispatch';
import { matchSelected as valveMatchSelected } from 'csdm/ui/downloads/valve/valve-actions';
import { matchSelected as faceitMatchSelected } from 'csdm/ui/downloads/faceit/faceit-actions';
import { matchSelected as fiveEPlayMatchSelected } from 'csdm/ui/downloads/five-eplay/5eplay-actions';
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
  cloudOnlyCount: number;
  platformCounts: {
    all: number;
    Valve: number;
    FACEIT: number;
    '5EPlay': number;
  };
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

export function DemosOverviewBento({ data }: { data: OverviewData }) {
  const { t } = useLingui();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const navigateToMatch = useNavigateToMatch();
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  if (data.totalMatches === 0) {
    return null;
  }

  const getBarValue = (item: CrossPlatformMatchItem) => {
    if (data.chartMode === 'adr') {
      if (item.adr !== undefined && item.adr > 0) return item.adr;
      if (item.kd !== undefined && item.kd > 0) return item.kd * 72;
      return 75;
    }
    if (item.kd !== undefined && item.kd > 0) return item.kd;
    if (item.rating2 !== undefined && item.rating2 > 0) return item.rating2;
    return 1;
  };

  const barValues = data.recent12.map(getBarValue);
  const minVal = barValues.length > 0 ? Math.min(...barValues) : 0;
  const maxVal = barValues.length > 0 ? Math.max(...barValues) : 1;
  const peakItem = data.recent12.reduce<CrossPlatformMatchItem | undefined>(
    (best, current) => (!best || getBarValue(current) > getBarValue(best) ? current : best),
    undefined,
  );
  const activeItem = (hoveredId ? data.recent12.find((i) => i.id === hoveredId) : undefined) ?? peakItem;

  const progressPercent = data.winRate ?? Math.round((data.analyzedCount / Math.max(1, data.totalMatches)) * 100);
  const remainingPercent = Math.max(0, 100 - progressPercent);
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
  const activeScoreA = activeItem?.myScore ?? 0;
  const activeScoreB = activeItem?.enemyScore ?? 0;
  const activeAdrVal = activeItem?.adr !== undefined && activeItem.adr > 0 ? activeItem.adr.toFixed(1) : undefined;
  const activeKdVal = activeItem?.kd !== undefined ? activeItem.kd.toFixed(2) : undefined;
  const activeRatingVal = activeItem?.rating2 !== undefined ? activeItem.rating2.toFixed(2) : undefined;
  const activeMetricLabel = activeAdrVal
    ? t`ADR ${activeAdrVal}`
    : activeKdVal
      ? t`K/D ${activeKdVal}`
      : activeRatingVal
        ? t`Rating ${activeRatingVal}`
        : '';

  const onBarClick = (item: CrossPlatformMatchItem) => {
    if (item.checksum) {
      void navigateToMatch(item.checksum);
    } else if (item.downloadRoute) {
      if (item.cloudMatchId) {
        if (item.platform === 'Valve') dispatch(valveMatchSelected({ matchId: item.cloudMatchId }));
        else if (item.platform === 'FACEIT') dispatch(faceitMatchSelected({ matchId: item.cloudMatchId }));
        else if (item.platform === '5EPlay') dispatch(fiveEPlayMatchSelected({ matchId: item.cloudMatchId }));
      }
      void navigate(item.downloadRoute);
    }
  };

  return (
    <section className="grid grid-cols-1 items-stretch gap-24 lg:grid-cols-12">
      {/* Left: Frameless Hero Metric with compact platform coverage (zero empty hole) */}
      <div className="flex flex-col justify-between gap-16 py-8 lg:col-span-3">
        <div className="flex flex-col gap-12">
          <div>
            <p className="text-caption font-medium text-gray-600">
              {heroUsesRating ? (
                <Trans>Overall performance · Rating 2.0</Trans>
              ) : (
                <Trans>Overall performance · Avg K/D</Trans>
              )}
            </p>
            <div className="mt-12 flex items-baseline gap-10">
              <span className="text-[48px] leading-none font-semibold tracking-tight text-gray-900 tabular-nums">
                {heroPrimaryText}
              </span>
              {!heroUsesRating && kdDeltaText && (
                <span
                  className={clsx(
                    'text-body-strong tabular-nums',
                    (data.kdDelta ?? 0) >= 0 ? 'text-green-400' : 'text-red-400',
                  )}
                >
                  {kdDeltaText}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-8">
            <div className="flex flex-wrap items-center gap-8 text-caption tabular-nums">
              {data.winRate !== null && (
                <>
                  <span className="font-medium text-green-400">
                    <Trans>{wins}W</Trans>
                  </span>
                  <span className="text-gray-500">·</span>
                  <span className="font-medium text-red-400">
                    <Trans>{losses}L</Trans>
                  </span>
                  {ties > 0 && (
                    <>
                      <span className="text-gray-500">·</span>
                      <span className="font-medium text-blue-400">
                        <Trans>{ties}T</Trans>
                      </span>
                    </>
                  )}
                  <span className="text-gray-500">·</span>
                </>
              )}
              <span className="text-gray-600">
                <Trans>{totalMatches} matches total</Trans>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-caption text-gray-600 tabular-nums">
              {data.platformCounts.Valve > 0 && (
                <span className="rounded-full bg-gray-75 px-10 py-2 text-gray-700">
                  Valve {data.platformCounts.Valve}
                </span>
              )}
              {data.platformCounts.FACEIT > 0 && (
                <span className="rounded-full bg-gray-75 px-10 py-2 text-gray-700">
                  FACEIT {data.platformCounts.FACEIT}
                </span>
              )}
              {data.platformCounts['5EPlay'] > 0 && (
                <span className="rounded-full bg-gray-75 px-10 py-2 text-gray-700">
                  5EPlay {data.platformCounts['5EPlay']}
                </span>
              )}
            </div>
          </div>
        </div>

        <div>
          <div className="flex h-10 w-full overflow-hidden rounded-full bg-gray-100">
            <div
              className="h-full rounded-full bg-blue-500 transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(4, progressPercent))}%` }}
            />
          </div>
          <div className="mt-10 flex items-center justify-between text-caption tabular-nums">
            <span className="font-medium text-gray-800">
              {data.winRate !== null ? (
                <Trans>{progressPercent}% win rate</Trans>
              ) : (
                <Trans>{progressPercent}% analyzed</Trans>
              )}
            </span>
            <span className="text-gray-600">{remainingPercent}%</span>
          </div>
        </div>
      </div>

      {/* Center: Single Bento Card — Recent 12 Cross-Platform Matches Layered Hatched Bar Chart */}
      <div className="flex flex-col justify-between rounded-20 border border-gray-300/30 bg-gray-75 p-24 lg:col-span-6">
        <div className="mb-16 flex items-start justify-between gap-12">
          <div className="min-w-0">
            <h2 className="text-[16px] font-medium text-gray-900">
              {data.chartMode === 'adr' ? (
                <Trans>Recent {recentCount} matches ADR</Trans>
              ) : (
                <Trans>Recent {recentCount} matches K/D</Trans>
              )}
            </h2>
            <p className="mt-4 truncate text-caption text-gray-600 tabular-nums">
              {activeItem ? (
                <span>
                  {activeMap} · {activePlatform} · {activeScoreA}:{activeScoreB}
                  {activeMetricLabel ? ` · ${activeMetricLabel}` : ''}
                </span>
              ) : (
                <Trans>Click any bar to inspect match details</Trans>
              )}
            </p>
          </div>
          <button
            type="button"
            title={isBlankString(data.activeSteamId) ? t`Open analytics` : t`My stats`}
            aria-label={isBlankString(data.activeSteamId) ? t`Open analytics` : t`My stats`}
            onClick={() => void navigate(analyticsTargetPath)}
            className="flex size-[36px] shrink-0 cursor-pointer items-center justify-center rounded-full border border-gray-300/40 bg-gray-100 text-gray-700 transition-all duration-85 hover:bg-gray-200 hover:text-gray-900 active:scale-[0.98]"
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

        <div
          className="grid h-[136px] items-end gap-8 pt-4"
          style={{ gridTemplateColumns: `repeat(${Math.max(1, recentCount)}, minmax(0, 1fr))` }}
        >
          {data.recent12.map((item) => {
            const val = getBarValue(item);
            const span = Math.max(0.15, maxVal - minVal);
            const normalized = (val - minVal) / span;
            const totalPct = Math.round(28 + normalized * 70);
            const isPeak = peakItem?.id === item.id;
            const isHovered = hoveredId === item.id;
            const basePct = Math.max(14, Math.round(totalPct * 0.54));
            const midPct = Math.max(8, Math.round(totalPct * 0.24));
            const capPct = Math.max(8, Math.round(totalPct * 0.2));

            return (
              <button
                key={item.id}
                type="button"
                aria-label={`${item.mapName} ${item.platform} ${item.myScore}:${item.enemyScore}`}
                onMouseEnter={() => setHoveredId(item.id)}
                onMouseLeave={() => setHoveredId(null)}
                onFocus={() => setHoveredId(item.id)}
                onBlur={() => setHoveredId(null)}
                onClick={() => onBarClick(item)}
                className={clsx(
                  'flex h-full cursor-pointer flex-col justify-end gap-4 rounded-6 transition-opacity duration-85',
                  isHovered || isPeak ? 'opacity-100' : 'opacity-85 hover:opacity-100',
                )}
              >
                <span
                  className="block w-full rounded-6"
                  style={{
                    height: `${capPct}%`,
                    backgroundImage:
                      'repeating-linear-gradient(-45deg, rgba(56, 189, 248, 0.24) 0px, rgba(56, 189, 248, 0.24) 2px, rgba(255, 255, 255, 0.03) 2px, rgba(255, 255, 255, 0.03) 5px)',
                  }}
                />
                <span
                  className={clsx('block w-full rounded-6', isPeak || isHovered ? 'bg-blue-500/45' : 'bg-blue-500/25')}
                  style={{ height: `${midPct}%` }}
                />
                <span
                  className={clsx('block w-full rounded-6', isPeak || isHovered ? 'bg-blue-500' : 'bg-blue-500/75')}
                  style={{ height: `${basePct}%` }}
                />
              </button>
            );
          })}
        </div>

        <div className="mt-16 grid grid-cols-3 gap-16 border-t border-t-gray-300/30 pt-12">
          <div>
            <div className="flex items-center gap-8 text-caption text-gray-600">
              <span className="size-8 rounded-full bg-blue-500" aria-hidden="true" />
              <Trans>Avg ADR</Trans>
            </div>
            <p className="mt-4 text-[18px] font-semibold text-gray-900 tabular-nums">
              {data.avgAdr !== null ? data.avgAdr.toFixed(1) : '-'}
            </p>
          </div>
          <div>
            <div className="flex items-center gap-8 text-caption text-gray-600">
              <span className="size-8 rounded-full bg-blue-400/55" aria-hidden="true" />
              <Trans>Analyzed demos</Trans>
            </div>
            <p className="mt-4 text-[18px] font-semibold text-gray-900 tabular-nums">
              {analyzedCount}
              <span className="ml-4 text-caption font-normal text-gray-600">/ {totalMatches}</span>
            </p>
          </div>
          <div>
            <div className="flex items-center gap-8 text-caption text-gray-600">
              <span className="size-8 rounded-full bg-gray-500" aria-hidden="true" />
              <Trans>Match time</Trans>
            </div>
            <p className="mt-4 text-[18px] font-semibold text-gray-900 tabular-nums">
              <Trans>{totalHoursText}h</Trans>
            </p>
          </div>
        </div>
      </div>

      {/* Right: Exact 4 Prototype KPIs — Avg K/D, Headshot %, KAST, Multi-kill Highlights */}
      <div className="grid grid-cols-2 gap-16 py-8 lg:col-span-3 lg:flex lg:flex-col lg:justify-between lg:gap-12 lg:pl-16">
        <div>
          <div className="flex items-center gap-8 text-caption text-gray-600">
            <span>
              <Trans>Avg K/D</Trans>
            </span>
            {kdDeltaText && (
              <span className={clsx('tabular-nums', (data.kdDelta ?? 0) >= 0 ? 'text-green-400' : 'text-red-400')}>
                {kdDeltaText}
              </span>
            )}
          </div>
          <p className="mt-4 text-[24px] leading-tight font-semibold text-gray-900 tabular-nums">
            {data.avgKd !== null ? data.avgKd.toFixed(2) : '-'}
          </p>
        </div>

        <div>
          <div className="flex items-center gap-8 text-caption text-gray-600">
            <span>
              <Trans>Headshot rate</Trans>
            </span>
          </div>
          <p className="mt-4 text-[24px] leading-tight font-semibold text-gray-900 tabular-nums">
            {data.avgHsPercent !== null ? `${data.avgHsPercent.toFixed(1)}%` : '-'}
          </p>
        </div>

        <div>
          <div className="flex items-center gap-8 text-caption text-gray-600">
            <span>
              <Trans>KAST</Trans>
            </span>
          </div>
          <p className="mt-4 text-[24px] leading-tight font-semibold text-gray-900 tabular-nums">
            {data.avgKast !== null ? `${data.avgKast.toFixed(1)}%` : '-'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void navigate(window.csdm.isWindows ? RoutePath.StudioSelect : analyticsTargetPath)}
          className="group cursor-pointer text-left transition-opacity hover:opacity-90"
        >
          <div className="flex items-center gap-8 text-caption text-gray-600 group-hover:text-gray-800">
            <span>
              <Trans>Multi-kill rounds (3K+)</Trans>
            </span>
            <span className="text-blue-400">
              <Trans>Highlights</Trans>
            </span>
          </div>
          <p className="mt-4 text-[24px] leading-tight font-semibold text-gray-900 tabular-nums">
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
    <section className="flex flex-col justify-between rounded-20 border border-gray-300/30 bg-gray-75 p-20">
      <div>
        <div className="mb-16 flex items-center justify-between gap-8">
          <h2 className="text-[16px] font-medium text-gray-900">
            <Trans>Map performance</Trans>
          </h2>
          <span className="text-caption text-gray-600">
            <Trans>Top maps</Trans>
          </span>
        </div>

        <div className="flex flex-col gap-10">
          {mapStats.map((item) => {
            const barWidth =
              item.winRate ?? (item.avgKd !== null ? Math.min(100, Math.round((item.avgKd / 2) * 100)) : 50);
            const matchCount = item.total;
            const mapAdrVal = item.avgAdr !== null ? item.avgAdr.toFixed(0) : undefined;
            const mapKdVal = item.avgKd !== null ? item.avgKd.toFixed(2) : undefined;
            return (
              <button
                key={item.mapName}
                type="button"
                onClick={() => onSelectMap(item.mapName)}
                className="group flex cursor-pointer flex-col gap-8 rounded-12 px-10 py-8 text-left transition-colors duration-85 hover:bg-gray-100"
              >
                <div className="flex items-center justify-between gap-10">
                  <div className="flex min-w-0 items-center gap-10">
                    <img
                      src={getMapThumbnailSrc(item.mapName, item.game)}
                      alt={item.mapName}
                      className="h-32 w-[54px] shrink-0 rounded-8 object-cover"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-body-strong text-gray-900">{item.mapName}</p>
                      <p className="text-caption text-gray-600 tabular-nums">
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
                          ? 'text-blue-400'
                          : 'text-gray-700'
                        : 'text-gray-800',
                    )}
                  >
                    {item.winRate !== null ? `${item.winRate}%` : item.avgKd !== null ? item.avgKd.toFixed(2) : '-'}
                  </span>
                </div>
                <div className="h-4 w-full overflow-hidden rounded-full bg-gray-100">
                  <div
                    className="h-full rounded-full bg-blue-500/80 transition-all duration-300 group-hover:bg-blue-500"
                    style={{ width: `${Math.min(100, Math.max(8, barWidth))}%` }}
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
