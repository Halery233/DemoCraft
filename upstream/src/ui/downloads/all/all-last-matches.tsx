import React, { useEffect, useMemo, useState } from 'react';
import { Trans } from '@lingui/react/macro';
import clsx from 'clsx';
import { TeamNumber } from 'csdm/common/types/counter-strike';
import type { ValveMatch } from 'csdm/common/types/valve-match';
import type { FaceitMatch } from 'csdm/common/types/faceit-match';
import type { FiveEPlayMatch } from 'csdm/common/types/5eplay-match';
import type { DownloadStatus } from 'csdm/common/types/download-status';
import { RendererClientMessageName } from 'csdm/server/messages/renderer-client-message-name';
import { useWebSocketClient } from 'csdm/ui/hooks/use-web-socket-client';
import { useDispatch } from 'csdm/ui/store/use-dispatch';
import { useDownloadFolderPath } from 'csdm/ui/settings/downloads/use-download-folder-path';
import { DownloadsFolderRequired } from '../downloads-folder-required';
import { useValveState } from '../valve/use-valve-state';
import { useFaceitState } from '../faceit/use-faceit-state';
import { use5EPlayState } from '../five-eplay/use-5eplay-state';
import { matchSelected as valveMatchSelected } from '../valve/valve-actions';
import { matchSelected as faceitMatchSelected } from '../faceit/faceit-actions';
import { matchSelected as fiveEPlayMatchSelected } from '../five-eplay/5eplay-actions';
import { CurrentMatch as ValveCurrentMatch } from '../valve/current-match';
import { CurrentMatch as FaceitCurrentMatch } from '../faceit/current-match';
import { FiveEPlayCurrentMatch } from '../five-eplay/5eplay-current-match';
import { useFetchLastFaceitMatches } from '../faceit/use-fetch-last-faceit-matches';
import { useFetchLast5EPlayMatches } from '../five-eplay/use-fetch-last-5eplay-matches';
import { useCurrentFaceitAccount } from '../faceit/use-current-faceit-account';
import { useCurrent5EPlayAccount } from '../five-eplay/use-current-5eplay-account';
import { useGetMapThumbnailSrc } from 'csdm/ui/maps/use-get-map-thumbnail-src';
import { useFormatDate } from 'csdm/ui/hooks/use-format-date';
import { useSecondsToFormattedMinutes } from 'csdm/ui/hooks/use-seconds-to-formatted-minutes';
import { MatchDownloadStatus } from '../sidebar/match-download-status';
import { MatchResultText } from '../sidebar/match-result-text';
import { MatchResult } from 'csdm/ui/downloads/match-result';
import { DownloadPlatformToolbar } from '../download-platform-toolbar';
import { DownloadDemoFromShareCodeButton } from '../download-demo-from-share-code-button';
import { RefreshButton } from 'csdm/ui/components/buttons/refresh-button';
import { Message } from 'csdm/ui/components/message';

type UnifiedDownloadEntry =
  | {
      key: string;
      platform: 'Valve';
      matchId: string;
      mapName: string;
      game: ValveMatch['game'];
      date: string;
      timestamp: number;
      durationSeconds: number;
      scoreLeft: number;
      scoreRight: number;
      result: MatchResult;
      downloadStatus: DownloadStatus;
    }
  | {
      key: string;
      platform: 'FACEIT';
      matchId: string;
      mapName: string;
      game: FaceitMatch['game'];
      date: string;
      timestamp: number;
      durationSeconds: number;
      scoreLeft: number;
      scoreRight: number;
      result: MatchResult;
      downloadStatus: DownloadStatus;
    }
  | {
      key: string;
      platform: '5EPlay';
      matchId: string;
      mapName: string;
      game: FiveEPlayMatch['game'];
      date: string;
      timestamp: number;
      durationSeconds: number;
      scoreLeft: number;
      scoreRight: number;
      result: MatchResult;
      downloadStatus: DownloadStatus;
    };

export function AllLastMatches() {
  const downloadFolderPath = useDownloadFolderPath();
  const client = useWebSocketClient();
  const dispatch = useDispatch();
  const valve = useValveState();
  const faceit = useFaceitState();
  const fiveEPlay = use5EPlayState();
  const faceitAccount = useCurrentFaceitAccount();
  const fiveEAccount = useCurrent5EPlayAccount();
  const fetchFaceit = useFetchLastFaceitMatches();
  const fetchFiveEPlay = useFetchLast5EPlayMatches();
  const getMapThumbnailSrc = useGetMapThumbnailSrc();
  const formatDate = useFormatDate();
  const secondsToFormattedMinutes = useSecondsToFormattedMinutes();

  const entries = useMemo<UnifiedDownloadEntry[]>(() => {
    const list: UnifiedDownloadEntry[] = [];

    for (const match of valve.matches) {
      const player = valve.currentSteamId ? match.players.find((p) => p.steamId === valve.currentSteamId) : undefined;
      const startedCT = player ? player.startMatchTeamNumber === TeamNumber.CT : true;
      const scoreLeft = startedCT ? match.scoreTeamStartedCT : match.scoreTeamStartedT;
      const scoreRight = startedCT ? match.scoreTeamStartedT : match.scoreTeamStartedCT;
      const result =
        scoreLeft === scoreRight ? MatchResult.Tied : scoreLeft > scoreRight ? MatchResult.Victory : MatchResult.Defeat;

      list.push({
        key: `valve:${match.id}`,
        platform: 'Valve',
        matchId: match.id,
        mapName: match.mapName,
        game: match.game,
        date: match.date,
        timestamp: Date.parse(match.date) || 0,
        durationSeconds: match.durationInSeconds,
        scoreLeft,
        scoreRight,
        result,
        downloadStatus: match.downloadStatus,
      });
    }

    for (const match of faceit.matches) {
      const player = faceitAccount
        ? match.players.find(
            (p) => p.id === faceitAccount.id || p.name.toLowerCase() === faceitAccount.nickname.toLowerCase(),
          )
        : undefined;
      const myTeam = player ? match.teams.find((t) => t.id === player.teamId) : match.teams[0];
      const enemyTeam = match.teams.find((t) => t.id !== myTeam?.id) ?? match.teams[1];
      const scoreLeft = myTeam?.score ?? 0;
      const scoreRight = enemyTeam?.score ?? 0;
      const result =
        scoreLeft === scoreRight
          ? MatchResult.Tied
          : myTeam && (match.winnerId === myTeam.id || scoreLeft > scoreRight)
            ? MatchResult.Victory
            : MatchResult.Defeat;

      list.push({
        key: `faceit:${match.id}`,
        platform: 'FACEIT',
        matchId: match.id,
        mapName: match.mapName,
        game: match.game,
        date: match.date,
        timestamp: Date.parse(match.date) || 0,
        durationSeconds: match.durationInSeconds,
        scoreLeft,
        scoreRight,
        result,
        downloadStatus: match.downloadStatus,
      });
    }

    for (const match of fiveEPlay.matches) {
      const player = fiveEAccount
        ? match.players.find(
            (p) =>
              p.domainId === fiveEAccount.domainId ||
              p.id === fiveEAccount.id ||
              p.name.toLowerCase() === fiveEAccount.nickname.toLowerCase(),
          )
        : undefined;
      const myTeam = player ? match.teams.find((t) => t.playerIds.includes(player.uid)) : match.teams[0];
      const enemyTeam = match.teams.find((t) => t !== myTeam) ?? match.teams[1];
      const scoreLeft = myTeam?.score ?? 0;
      const scoreRight = enemyTeam?.score ?? 0;
      const result =
        scoreLeft === scoreRight
          ? MatchResult.Tied
          : player
            ? player.hasWon
              ? MatchResult.Victory
              : MatchResult.Defeat
            : scoreLeft > scoreRight
              ? MatchResult.Victory
              : MatchResult.Defeat;

      list.push({
        key: `5eplay:${match.id}`,
        platform: '5EPlay',
        matchId: match.id,
        mapName: match.mapName,
        game: match.game,
        date: match.date,
        timestamp: Date.parse(match.date) || 0,
        durationSeconds: match.durationInSeconds,
        scoreLeft,
        scoreRight,
        result,
        downloadStatus: match.downloadStatus,
      });
    }

    list.sort((a, b) => b.timestamp - a.timestamp);
    return list;
  }, [faceit.matches, faceitAccount, fiveEAccount, fiveEPlay.matches, valve.currentSteamId, valve.matches]);

  const [selectedKey, setSelectedKey] = useState<string | undefined>(undefined);
  const activeEntry = entries.find((e) => e.key === selectedKey) ?? entries[0];

  useEffect(() => {
    if (!activeEntry) {
      return;
    }
    if (activeEntry.platform === 'Valve' && valve.selectedMatchId !== activeEntry.matchId) {
      dispatch(valveMatchSelected({ matchId: activeEntry.matchId }));
    } else if (activeEntry.platform === 'FACEIT' && faceit.selectedMatchId !== activeEntry.matchId) {
      dispatch(faceitMatchSelected({ matchId: activeEntry.matchId }));
    } else if (activeEntry.platform === '5EPlay' && fiveEPlay.selectedMatchId !== activeEntry.matchId) {
      dispatch(fiveEPlayMatchSelected({ matchId: activeEntry.matchId }));
    }
  }, [activeEntry, dispatch, faceit.selectedMatchId, fiveEPlay.selectedMatchId, valve.selectedMatchId]);

  const isRefreshing = valve.isRefreshing || faceit.isRefreshing || fiveEPlay.isRefreshing;

  const refreshAll = () => {
    if (faceitAccount) {
      void fetchFaceit();
    }
    if (fiveEAccount) {
      void fetchFiveEPlay();
    }
    void client.send({ name: RendererClientMessageName.FetchLastValveMatches }).catch(() => {});
  };

  if (downloadFolderPath === undefined) {
    return <DownloadsFolderRequired />;
  }

  if (entries.length === 0) {
    return (
      <div className="mx-auto flex w-full max-w-[1640px] flex-1 flex-col items-center justify-center gap-12 px-24">
        <Message message={<Trans>No matches found across connected platforms yet.</Trans>} />
        <RefreshButton onClick={refreshAll} isDisabled={isRefreshing} />
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[1640px] flex-1 overflow-hidden">
      <div className="flex w-[308px] shrink-0 [scrollbar-gutter:stable] flex-col gap-8 overflow-y-auto px-12 pt-8 pb-12">
        {entries.map((entry) => {
          const isSelected = activeEntry?.key === entry.key;
          return (
            <button
              type="button"
              key={entry.key}
              onClick={() => setSelectedKey(entry.key)}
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
                <img
                  src={getMapThumbnailSrc(entry.mapName, entry.game)}
                  alt={entry.mapName}
                  className="size-full object-cover"
                />
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-4">
                <div className="flex items-center justify-between gap-8">
                  <span className="truncate text-body-strong text-gray-900">{entry.mapName}</span>
                  <span className="shrink-0 text-body-strong text-gray-900 tabular-nums">
                    {entry.scoreLeft}
                    <span className="mx-2 text-caption font-normal text-gray-500">:</span>
                    {entry.scoreRight}
                  </span>
                </div>
                <div className="flex items-center gap-4 text-caption text-gray-600 tabular-nums">
                  <span className="shrink-0 rounded-full bg-gray-100 px-8 py-px text-[11px] font-medium text-gray-800">
                    {entry.platform}
                  </span>
                  <span className="truncate">
                    {formatDate(entry.date, {
                      year: undefined,
                      month: 'numeric',
                      day: 'numeric',
                      hour: undefined,
                      minute: undefined,
                      second: undefined,
                    })}
                  </span>
                  <span>·</span>
                  <span className="shrink-0">{secondsToFormattedMinutes(entry.durationSeconds, 'short')}</span>
                </div>
                <div className="flex items-center justify-between gap-8">
                  <MatchResultText result={entry.result} />
                  <MatchDownloadStatus status={entry.downloadStatus} />
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <DownloadPlatformToolbar
          left={<DownloadDemoFromShareCodeButton />}
          right={<RefreshButton onClick={refreshAll} isDisabled={isRefreshing} />}
          isRefreshing={isRefreshing}
          isFromCache={false}
          refreshedCount={entries.length}
        />
        {activeEntry?.platform === 'Valve' && valve.selectedMatchId && <ValveCurrentMatch />}
        {activeEntry?.platform === 'FACEIT' && faceit.selectedMatchId && <FaceitCurrentMatch />}
        {activeEntry?.platform === '5EPlay' && fiveEPlay.selectedMatchId && <FiveEPlayCurrentMatch />}
      </div>
    </div>
  );
}
