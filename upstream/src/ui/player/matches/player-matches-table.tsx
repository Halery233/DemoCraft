import React, { useMemo, useState } from 'react';
import clsx from 'clsx';
import { Trans } from '@lingui/react/macro';
import type { MatchTable } from 'csdm/common/types/match-table';
import { CompetitiveRank } from 'csdm/common/types/counter-strike';
import { Content } from 'csdm/ui/components/content';
import { PremierRank } from 'csdm/ui/components/premier-rank';
import { usePlayer } from '../use-player';
import { useNavigateToMatch } from 'csdm/ui/hooks/use-navigate-to-match';
import { useGetMapThumbnailSrc } from 'csdm/ui/maps/use-get-map-thumbnail-src';
import { useGetDemoSourceName } from 'csdm/ui/demos/use-demo-sources';
import { useGetGameModeTranslation } from 'csdm/ui/hooks/use-get-game-mode-translation';
import { useFormatDate } from 'csdm/ui/hooks/use-format-date';

type MatchOutcome = 'win' | 'loss' | 'tie';

function getPlayerMatchOutcome(match: MatchTable, steamId: string): MatchOutcome {
  const player = match.players.find((item) => item.steamId === steamId);
  if (!player) {
    if (match.teamAScore > match.teamBScore) return 'win';
    if (match.teamAScore < match.teamBScore) return 'loss';
    return 'tie';
  }
  const isTeamA = player.teamName === match.teamAName;
  const teamScore = isTeamA ? match.teamAScore : match.teamBScore;
  const oppScore = isTeamA ? match.teamBScore : match.teamAScore;
  if (teamScore > oppScore) return 'win';
  if (teamScore < oppScore) return 'loss';
  return 'tie';
}

export function PlayerMatchesTable() {
  const { matches, steamId, premierRankHistory, competitiveRankHistory } = usePlayer();
  const navigateToMatch = useNavigateToMatch();
  const getMapThumbnailSrc = useGetMapThumbnailSrc();
  const getDemoSourceName = useGetDemoSourceName();
  const getGameModeTranslation = useGetGameModeTranslation();
  const formatDate = useFormatDate();

  const sortedMatches = useMemo(() => {
    return matches.toSorted((a, b) => Date.parse(b.date) - Date.parse(a.date));
  }, [matches]);

  const rankByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of competitiveRankHistory) {
      if (entry.rank > 0) {
        map.set(entry.matchDate, entry.rank);
      }
    }
    for (const entry of premierRankHistory) {
      if (entry.rank > 0) {
        map.set(entry.matchDate, entry.rank);
      }
    }
    return map;
  }, [premierRankHistory, competitiveRankHistory]);

  const [selectedMode, setSelectedMode] = useState<string>('all');

  const gameModes = useMemo(() => {
    const modes = new Set<string>();
    for (const match of sortedMatches) {
      if (match.gameMode) {
        modes.add(match.gameMode);
      }
    }
    return [...modes];
  }, [sortedMatches]);

  const visibleMatches = useMemo(() => {
    if (selectedMode === 'all') return sortedMatches;
    return sortedMatches.filter((m) => m.gameMode === selectedMode);
  }, [sortedMatches, selectedMode]);

  const siblingChecksums = useMemo(() => visibleMatches.map((m) => m.checksum), [visibleMatches]);
  const totalCount = visibleMatches.length;

  return (
    <Content>
      <section className="flex flex-col gap-12 rounded-16 border border-gray-300/35 bg-gray-75 p-20">
        <div className="flex flex-wrap items-center justify-between gap-12">
          <div className="flex items-center gap-8">
            <h2 className="text-body-strong text-gray-900">
              <Trans>Match history</Trans>
            </h2>
            <span className="rounded-full bg-gray-100 px-10 py-2 text-caption text-gray-600 tabular-nums">
              {totalCount}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 rounded-full bg-gray-100 p-4">
            <button
              type="button"
              onClick={() => setSelectedMode('all')}
              className={clsx(
                'cursor-pointer rounded-full px-12 py-4 text-caption font-medium transition-colors duration-85',
                selectedMode === 'all' ? 'bg-gray-900 text-gray-50' : 'text-gray-700 hover:bg-gray-200',
              )}
            >
              <Trans>All</Trans>
            </button>
            {gameModes.map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setSelectedMode(mode)}
                className={clsx(
                  'cursor-pointer rounded-full px-12 py-4 text-caption font-medium transition-colors duration-85',
                  selectedMode === mode ? 'bg-gray-900 text-gray-50' : 'text-gray-700 hover:bg-gray-200',
                )}
              >
                {getGameModeTranslation(mode as MatchTable['gameMode'])}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-hidden rounded-8">
          <div className="grid grid-cols-[140px_minmax(130px,1.1fr)_minmax(150px,1.2fr)_88px_64px_92px_80px_minmax(96px,0.9fr)] items-center gap-8 bg-gray-100 px-12 py-8 text-caption text-gray-600">
            <span>
              <Trans context="Table header">Date</Trans>
            </span>
            <span>
              <Trans context="Table header">Mode</Trans>
            </span>
            <span>
              <Trans context="Table header">Map</Trans>
            </span>
            <span className="text-center">
              <Trans context="Table header">Score</Trans>
            </span>
            <span className="text-center">
              <Trans context="Table header">Result</Trans>
            </span>
            <span className="text-center">
              <Trans context="Table header">Rank</Trans>
            </span>
            <span className="text-right">
              <Trans context="Table header">HLTV 2.0</Trans>
            </span>
            <span className="text-right">
              <Trans>Highlights</Trans>
            </span>
          </div>

          {visibleMatches.map((match) => {
            const outcome = getPlayerMatchOutcome(match, steamId);
            const rating = match.hltvRating2;
            const ratingColor = rating >= 1.15 ? 'text-green-500' : rating <= 0.85 ? 'text-red-500' : 'text-gray-900';
            const player = match.players.find((item) => item.steamId === steamId);
            const isTeamA = player ? player.teamName === match.teamAName : true;
            const leftScore = isTeamA ? match.teamAScore : match.teamBScore;
            const rightScore = isTeamA ? match.teamBScore : match.teamAScore;
            const matchRank = rankByDate.get(match.date);

            return (
              <button
                key={match.checksum}
                type="button"
                onClick={() => void navigateToMatch(match.checksum, { state: { siblingChecksums } })}
                className="grid w-full cursor-pointer grid-cols-[140px_minmax(130px,1.1fr)_minmax(150px,1.2fr)_88px_64px_92px_80px_minmax(96px,0.9fr)] items-center gap-8 border-b border-b-gray-200 px-12 py-10 text-left text-body transition-colors duration-85 last:border-b-0 hover:bg-gray-100/80"
              >
                <span className="truncate text-caption text-gray-700 tabular-nums">
                  {formatDate(match.date, { timeZone: 'UTC' })}
                </span>
                <div className="flex min-w-0 items-center gap-8">
                  <span className="shrink-0 rounded-6 bg-gray-100 px-8 py-2 text-caption text-gray-700">
                    {getDemoSourceName(match.source)}
                  </span>
                  <span className="truncate text-caption text-gray-900">{getGameModeTranslation(match.gameMode)}</span>
                </div>
                <div className="flex min-w-0 items-center gap-8">
                  <img
                    src={getMapThumbnailSrc(match.mapName, match.game)}
                    alt={match.mapName}
                    className="h-24 shrink-0 rounded-4 object-cover"
                    style={{ width: 42 }}
                  />
                  <span className="truncate text-body-strong text-gray-900">{match.mapName}</span>
                </div>
                <span className="text-center text-body-strong text-gray-900 tabular-nums">
                  {leftScore} : {rightScore}
                </span>
                <div className="flex justify-center">
                  <span
                    className={clsx(
                      'flex size-24 items-center justify-center rounded-6 text-caption text-white',
                      outcome === 'win' ? 'bg-green-600' : outcome === 'loss' ? 'bg-red-600' : 'bg-orange-500',
                    )}
                  >
                    {outcome === 'win' ? 'W' : outcome === 'loss' ? 'L' : 'T'}
                  </span>
                </div>
                <div className="flex items-center justify-center">
                  {matchRank !== undefined && matchRank > CompetitiveRank.GlobalElite ? (
                    <div className="w-[68px]">
                      <PremierRank rank={matchRank} />
                    </div>
                  ) : matchRank !== undefined && matchRank > 0 ? (
                    <img
                      src={window.csdm.getRankImageSrc(matchRank)}
                      alt={String(matchRank)}
                      className="max-h-24 w-auto object-contain"
                    />
                  ) : (
                    <span className="text-caption text-gray-500">—</span>
                  )}
                </div>
                <span className={clsx('text-right text-body-strong tabular-nums', ratingColor)}>
                  {rating.toFixed(2)}
                </span>
                <div className="flex flex-wrap items-center justify-end gap-4 tabular-nums">
                  {match.fiveKillCount > 0 && (
                    <span className="rounded-6 bg-orange-400/20 px-8 py-2 text-caption text-orange-600">5K</span>
                  )}
                  {match.fourKillCount > 0 && (
                    <span className="rounded-6 bg-blue-600/15 px-8 py-2 text-caption text-blue-600">4K</span>
                  )}
                  {match.threeKillCount > 0 && (
                    <span className="rounded-6 bg-gray-200 px-8 py-2 text-caption text-gray-800">3K</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </Content>
  );
}
