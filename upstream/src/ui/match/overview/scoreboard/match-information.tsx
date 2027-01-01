import React, { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { RoutePath } from 'csdm/ui/routes-paths';
import { Game } from 'csdm/common/types/counter-strike';
import type { MatchPlayer } from 'csdm/common/types/match-player';
import clsx from 'clsx';
import { Trans, useLingui } from '@lingui/react/macro';
import { useSecondsToFormattedMinutes } from 'csdm/ui/hooks/use-seconds-to-formatted-minutes';
import type { Match } from 'csdm/common/types/match';
import { Tags } from 'csdm/ui/components/tags/tags';
import { getTeamScoreClassName } from 'csdm/ui/styles/get-team-score-class-name';
import { useFormatDate } from 'csdm/ui/hooks/use-format-date';
import { useGetMapThumbnailSrc } from 'csdm/ui/maps/use-get-map-thumbnail-src';
import { useGetDemoSourceName } from 'csdm/ui/demos/use-demo-sources';
import { useDialog } from 'csdm/ui/components/dialogs/use-dialog';
import { ChecksumsTagsDialog } from 'csdm/ui/dialogs/checksums-tags-dialog';
import { isCounterStrikeStartable, useCounterStrike } from 'csdm/ui/hooks/use-counter-strike';
import { CounterStrikeRunningDialog } from 'csdm/ui/components/dialogs/counter-strike-running-dialog';
import { UpdateDemoLocationDialog } from 'csdm/ui/dialogs/update-demo-location-dialog';
import { ExportMatchesAsXlsxDialog } from 'csdm/ui/components/dialogs/export-matches-xlsx-dialog';
import { ExportMatchesToJsonDialog } from 'csdm/ui/components/dialogs/export-matches-to-json-dialog';
import { useNavigateToDemo } from 'csdm/ui/hooks/use-navigate-to-demo';
import { useClipboard } from 'csdm/ui/hooks/use-clipboard';
import { KebabMenu, KebabMenuItem } from 'csdm/ui/components/kebab-menu';
import { WatchAtTickDialog } from '../action-bar/watch-match-at-tick-button';

type Props = {
  match: Match;
  selectedPlayer: MatchPlayer | undefined;
};

export function MatchInformation({ match, selectedPlayer }: Props) {
  const { t } = useLingui();
  const secondsToFormattedMinutes = useSecondsToFormattedMinutes();
  const formatDate = useFormatDate();
  const getMapThumbnailSrc = useGetMapThumbnailSrc();
  const getDemoSourceName = useGetDemoSourceName();
  const { showDialog } = useDialog();
  const { watchDemo, isKillCsRequired } = useCounterStrike();
  const navigateToDemo = useNavigateToDemo();
  const { copyToClipboard } = useClipboard();
  const [showTechDetails, setShowTechDetails] = useState(false);
  const [isCheckingCs, setIsCheckingCs] = useState(false);

  const mvpPlayer = useMemo(() => {
    if (match.players.length === 0) return undefined;
    return match.players.toSorted((a, b) => b.hltvRating2 - a.hltvRating2 || b.killCount - a.killCount)[0];
  }, [match.players]);

  const totalRounds = match.rounds.length;
  const tickrate = Math.round(match.tickrate);
  const framerate = Math.round(match.frameRate);
  const headshotKills = useMemo(() => match.kills.filter((kill) => kill.isHeadshot).length, [match.kills]);
  const headshotRate = match.kills.length > 0 ? Math.round((headshotKills / match.kills.length) * 100) : 0;
  const canWatch = isCounterStrikeStartable(match.game);

  const canPlan =
    window.csdm.isWindows && match.game === Game.CS2 && selectedPlayer && /^\d{17}$/.test(selectedPlayer.steamId);
  const onEditTagsClick = () => {
    showDialog(<ChecksumsTagsDialog checksums={[match.checksum]} defaultTagIds={match.tagIds} />);
  };

  const startWatchDemo = async () => {
    await watchDemo({ demoPath: match.demoFilePath });
  };

  const onWatchClick = async () => {
    setIsCheckingCs(true);
    const shouldKillCs = await isKillCsRequired();
    setIsCheckingCs(false);
    if (shouldKillCs) {
      showDialog(<CounterStrikeRunningDialog onConfirmClick={startWatchDemo} />);
    } else {
      await startWatchDemo();
    }
  };

  const onRevealClick = async () => {
    const demoExists = await window.csdm.pathExists(match.demoFilePath);
    if (demoExists) {
      window.csdm.browseToFile(match.demoFilePath);
    } else {
      showDialog(<UpdateDemoLocationDialog demoFilePath={match.demoFilePath} checksum={match.checksum} />);
    }
  };

  const onSeeDemoClick = async () => {
    const demoExists = await window.csdm.pathExists(match.demoFilePath);
    if (demoExists) {
      await navigateToDemo(match.demoFilePath);
    } else {
      showDialog(<UpdateDemoLocationDialog checksum={match.checksum} demoFilePath={match.demoFilePath} />);
    }
  };

  return (
    <section className="flex flex-col gap-12 rounded-16 border border-gray-300/60 bg-gray-75 p-16">
      <div className="grid grid-cols-1 items-center gap-12 md:grid-cols-2 xl:grid-cols-[1fr_1.2fr_1fr]">
        <div className="flex min-w-0 items-center gap-12">
          <img
            src={getMapThumbnailSrc(match.mapName, match.game)}
            alt=""
            className="aspect-video h-48 shrink-0 rounded-12 object-cover"
          />
          <div className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-wrap items-center gap-8">
              <h1 className="truncate text-subtitle text-gray-900">{match.mapName}</h1>
              <span className="rounded-full bg-gray-100 px-10 py-2 text-caption text-gray-800">
                {getDemoSourceName(match.source)}
              </span>
              <Tags tagIds={match.tagIds} onEditClick={onEditTagsClick} />
            </div>
            <div className="flex flex-wrap items-center gap-8 text-caption text-gray-600 tabular-nums">
              <span>{formatDate(match.date)}</span>
              <span>·</span>
              <span>{secondsToFormattedMinutes(match.duration)}</span>
              <span>·</span>
              <button
                type="button"
                onClick={() => setShowTechDetails((value) => !value)}
                aria-expanded={showTechDetails}
                className="cursor-pointer text-blue-700 hover:underline focus-visible:outline-blue-500 dark:text-blue-400"
              >
                {showTechDetails ? <Trans>Hide demo info</Trans> : <Trans>Demo info</Trans>}
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-12 rounded-12 bg-gray-100 px-12 py-8">
          <span className="truncate text-right text-body-strong text-gray-900" title={match.teamA.name}>
            {match.teamA.name}
          </span>
          <div className="flex items-baseline gap-8 tabular-nums">
            <span className={clsx('text-title', getTeamScoreClassName(match.teamA.score, match.teamB.score))}>
              {match.teamA.score}
            </span>
            <span className="text-body text-gray-500">:</span>
            <span className={clsx('text-title', getTeamScoreClassName(match.teamB.score, match.teamA.score))}>
              {match.teamB.score}
            </span>
          </div>
          <span className="truncate text-body-strong text-gray-900" title={match.teamB.name}>
            {match.teamB.name}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-8 md:col-span-2 xl:col-span-1 xl:justify-end">
          {canPlan && (
            <div className="flex min-w-0 flex-1 flex-col xl:items-end">
              <span className="text-caption text-gray-700">
                <Trans>Player viewpoint</Trans>
              </span>
              <span className="max-w-full truncate text-body-strong text-gray-900" title={selectedPlayer.name}>
                {selectedPlayer.name}
              </span>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-8">
            {canPlan && (
              <Link
                to={{
                  pathname: RoutePath.StudioSelect,
                  search: new URLSearchParams({ match: match.checksum, player: selectedPlayer.steamId }).toString(),
                }}
                className="flex h-32 items-center rounded-full bg-blue-700 px-16 text-caption font-semibold text-white hover:opacity-90 focus-visible:outline-blue-500 dark:bg-blue-400 dark:text-black"
              >
                <Trans>Clip selector</Trans>
              </Link>
            )}
            {canWatch && (
              <button
                type="button"
                disabled={isCheckingCs}
                onClick={() => void onWatchClick()}
                className="flex h-32 cursor-pointer items-center gap-8 rounded-full bg-gray-100 px-16 text-caption font-semibold text-gray-900 transition-colors duration-85 hover:bg-gray-200 focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <svg viewBox="0 0 16 16" className="size-12" fill="currentColor" aria-hidden="true">
                  <path d="M4 2.8L13.2 8L4 13.2V2.8Z" />
                </svg>
                <span>
                  <Trans context="Button">Watch</Trans>
                </span>
              </button>
            )}
            <div className="flex size-32 items-center justify-center rounded-full bg-gray-100">
              <KebabMenu label={t`More actions`}>
                {canWatch && (
                  <KebabMenuItem onClick={() => showDialog(<WatchAtTickDialog />)}>
                    <Trans context="Button">Watch at tick</Trans>
                  </KebabMenuItem>
                )}
                <KebabMenuItem onClick={() => void onRevealClick()}>
                  <Trans context="Button">Reveal in explorer</Trans>
                </KebabMenuItem>
                <KebabMenuItem onClick={() => void onSeeDemoClick()}>
                  <Trans context="Button">See demo</Trans>
                </KebabMenuItem>
                {match.shareCode && (
                  <KebabMenuItem onClick={() => void copyToClipboard(match.shareCode)}>
                    <Trans context="Button">Copy share code</Trans>
                  </KebabMenuItem>
                )}
                <KebabMenuItem onClick={() => showDialog(<ExportMatchesAsXlsxDialog matches={[match]} />)}>
                  <Trans context="Button">Export as XLSX</Trans>
                </KebabMenuItem>
                <KebabMenuItem onClick={() => showDialog(<ExportMatchesToJsonDialog checksums={[match.checksum]} />)}>
                  <Trans context="Button">JSON export</Trans>
                </KebabMenuItem>
              </KebabMenu>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-20 gap-y-4 border-t border-gray-300/50 pt-10 text-caption text-gray-700 tabular-nums">
        {mvpPlayer && (
          <span className="flex min-w-0 items-center gap-8">
            <Trans>Top rated</Trans>
            <span className="truncate font-semibold text-gray-900" title={mvpPlayer.name}>
              {mvpPlayer.name}
            </span>
            <span className="font-semibold text-blue-700 dark:text-blue-400">{mvpPlayer.hltvRating2.toFixed(2)}</span>
          </span>
        )}
        <span>
          <Trans>Rounds</Trans> <b className="text-gray-900">{totalRounds}</b>
        </span>
        <span>
          <Trans>HS%</Trans> <b className="text-gray-900">{headshotRate}%</b>
        </span>
        <span>
          <Trans>Tickrate</Trans> <b className="text-gray-900">{tickrate}</b>
        </span>
      </div>

      {showTechDetails && (
        <div className="grid grid-cols-1 gap-8 border-t border-t-gray-300 pt-10 text-caption text-gray-700 md:grid-cols-2 xl:grid-cols-4">
          <div className="min-w-0">
            <span className="text-gray-600">
              <Trans>Name</Trans>:{' '}
            </span>
            <span className="selectable break-all text-gray-900">{match.name}</span>
          </div>
          <div className="min-w-0">
            <span className="text-gray-600">
              <Trans>Server name</Trans>:{' '}
            </span>
            <span className="selectable break-all text-gray-900">{match.serverName}</span>
          </div>
          <div className="min-w-0">
            <span className="text-gray-600">
              <Trans>Client name</Trans>:{' '}
            </span>
            <span className="selectable break-all text-gray-900">{match.clientName}</span>
          </div>
          <div className="min-w-0 tabular-nums">
            <span className="text-gray-600">
              <Trans>Framerate</Trans>:{' '}
            </span>
            <span className="selectable text-gray-900">{framerate}</span>
            <span className="mx-8 text-gray-500">·</span>
            <span className="text-gray-600">
              <Trans>Checksum</Trans>:{' '}
            </span>
            <span className="selectable break-all text-gray-900">{match.checksum.slice(0, 12)}</span>
          </div>
        </div>
      )}
    </section>
  );
}
