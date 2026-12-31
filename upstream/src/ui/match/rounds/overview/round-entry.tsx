import React, { type ReactNode } from 'react';
import clsx from 'clsx';
import { Trans, useLingui } from '@lingui/react/macro';
import { PlayDemoAtTickButton } from '../play-demo-at-tick-button';
import { Avatar as AvatarImage } from 'csdm/ui/components/avatar';
import { useCurrentMatch } from '../../use-current-match';
import type { Round } from 'csdm/common/types/round';
import type { Kill } from 'csdm/common/types/kill';
import type { MatchPlayer } from 'csdm/common/types/match-player';
import { KillFeedEntry } from 'csdm/ui/components/kill-feed-entry';
import { TeamText } from 'csdm/ui/components/team-text';
import { RoundEndReasonIcon } from 'csdm/ui/icons/round-end-reason-icon';
import { TagIcon } from 'csdm/ui/icons/tag-icon';
import { getTeamColor } from 'csdm/ui/styles/get-team-color';
import { CollapsePanel } from 'csdm/ui/components/collapse-panel/collapse-panel';
import type { Match } from 'csdm/common/types/match';
import { useTranslateEconomyType } from '../../economy/team-economy-breakdown/use-translate-economy-type';
import { useFormatMoney } from 'csdm/ui/hooks/use-format-money';
import { RoundCommentInput } from 'csdm/ui/match/rounds/round/round-comment-input';
import { RoundCommentIcon } from '../round/round-comment-icon';
import { useTags } from 'csdm/ui/tags/use-tags';
import { Tooltip } from 'csdm/ui/components/tooltip';
import { TagsTooltip } from 'csdm/ui/components/tags/tag';
import { useEditRoundTags } from '../use-edit-round-tags';

type AvatarsProps = {
  players: MatchPlayer[];
  kills: Kill[];
};

function Avatars({ players, kills }: AvatarsProps) {
  return (
    <div className="flex gap-x-4">
      {players.map((player) => {
        const hasBeenKilled = kills.some((kill) => {
          return kill.victimSteamId === player.steamId;
        });

        const playerKills = kills.filter((kill) => {
          return kill.killerSteamId === player.steamId;
        });

        return (
          <div
            key={player.steamId}
            style={{
              opacity: hasBeenKilled ? 0.3 : 1,
            }}
          >
            <AvatarImage avatarUrl={player.avatar} playerName={player.name} size={30} playerColor={player.color} />
            <div className="mt-2 flex gap-x-2">
              {playerKills.map((kill) => {
                return (
                  <div
                    key={kill.id}
                    className="size-4 rounded-full"
                    style={{
                      backgroundColor: getTeamColor(kill.killerSide),
                    }}
                  />
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

type RowProps = {
  title: ReactNode;
  valueTeamA: string;
  valueTeamB: string;
};

function Row({ valueTeamA, valueTeamB, title }: RowProps) {
  return (
    <div className="grid grid-cols-[minmax(60px,auto)_1fr_minmax(60px,auto)] gap-8 whitespace-nowrap">
      <p className="text-left">{valueTeamA}</p>
      <p className="text-center">{title}</p>
      <p className="text-right">{valueTeamB}</p>
    </div>
  );
}

type ContentProps = {
  kills: Kill[];
  round: Round;
  roundFreezetimeEndTick: number;
};

function Content({ round, kills, roundFreezetimeEndTick }: ContentProps) {
  const match = useCurrentMatch();
  const { translateEconomyType } = useTranslateEconomyType();
  const formatMoney = useFormatMoney();

  return (
    <div className="flex w-full gap-x-16">
      <div>
        {kills.map((kill) => {
          return (
            <KillFeedEntry
              key={kill.id}
              kill={kill}
              timeElapsedOption={{
                roundFreezetimeEndTick: roundFreezetimeEndTick,
                tickrate: match.tickrate,
              }}
            />
          );
        })}
      </div>
      <div>
        <Row
          title={<Trans>Cash</Trans>}
          valueTeamA={formatMoney(round.teamAStartMoney)}
          valueTeamB={formatMoney(round.teamBStartMoney)}
        />
        <Row
          title={<Trans>Cash spent</Trans>}
          valueTeamA={formatMoney(round.teamAMoneySpent)}
          valueTeamB={formatMoney(round.teamBMoneySpent)}
        />
        <Row
          title={<Trans>Equipment value</Trans>}
          valueTeamA={formatMoney(round.teamAEquipmentValue)}
          valueTeamB={formatMoney(round.teamBEquipmentValue)}
        />
        <Row
          title={<Trans>Economy type</Trans>}
          valueTeamA={translateEconomyType(round.teamAEconomyType)}
          valueTeamB={translateEconomyType(round.teamBEconomyType)}
        />
      </div>

      <div className="ml-auto max-h-[160px] w-full max-w-[512px]">
        <RoundCommentInput checksum={round.matchChecksum} number={round.number} comment={round.comment} />
      </div>
    </div>
  );
}

type PanelHeaderProps = {
  round: Round;
  playersTeamA: MatchPlayer[];
  playersTeamB: MatchPlayer[];
  kills: Kill[];
  match: Match;
};

function PanelHeader({ round, playersTeamA, playersTeamB, kills, match }: PanelHeaderProps) {
  const { t } = useLingui();
  const openEditTags = useEditRoundTags(match.checksum);
  const roundNumber = round.number;
  const bombExploded = match.bombsExploded.find((bomb) => bomb.roundNumber === roundNumber);
  const bombDefused = match.bombsDefused.find((bomb) => bomb.roundNumber === roundNumber);
  const bombEventSite = bombExploded?.site || bombDefused?.site;

  const onEditTagsClick = (event: React.MouseEvent) => {
    event.stopPropagation();
    openEditTags(round);
  };

  return (
    <div className="grid w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-12">
      <div className="flex min-w-0 items-center gap-8">
        <p className="shrink-0 text-body-strong whitespace-nowrap tabular-nums">
          <Trans>Round {roundNumber}</Trans>
        </p>
        {round.comment ? <RoundCommentIcon comment={round.comment} /> : null}
      </div>
      <div className="flex items-center justify-center gap-x-8">
        <Avatars players={playersTeamA} kills={kills} />
        <TeamText teamNumber={round.teamASide} className="mx-4 text-subtitle tabular-nums">
          {round.teamAScore}
        </TeamText>
        <div className="flex flex-col items-center">
          <RoundEndReasonIcon round={round} />
          {bombEventSite && (
            <p
              className="text-caption"
              style={{
                color: getTeamColor(round.winnerSide),
              }}
            >
              {bombEventSite}
            </p>
          )}
        </div>
        <TeamText teamNumber={round.teamBSide} className="mx-4 text-subtitle tabular-nums">
          {round.teamBScore}
        </TeamText>
        <Avatars players={playersTeamB} kills={kills} />
      </div>
      <div className="flex items-center justify-end gap-8">
        <Tooltip content={t`Edit tags for round ${roundNumber}`} renderInPortal={true}>
          <button
            type="button"
            aria-label={t`Edit tags for round ${roundNumber}`}
            onClick={onEditTagsClick}
            className="flex size-30 cursor-pointer items-center justify-center rounded-full bg-gray-100 text-gray-700 transition-all duration-85 hover:bg-gray-200 hover:text-gray-900 active:scale-[0.98]"
          >
            <TagIcon className="size-16" />
          </button>
        </Tooltip>
        <PlayDemoAtTickButton
          demoPath={match.demoFilePath}
          game={match.game}
          tick={round.startTick}
          tooltip={<Trans context="Tooltip">Watch round</Trans>}
        />
      </div>
    </div>
  );
}

type Props = {
  round: Round;
  tagPlacement?: 'left' | 'right';
};

export function RoundEntry({ round, tagPlacement = 'left' }: Props) {
  const { t } = useLingui();
  const match = useCurrentMatch();
  const allTags = useTags();
  const openEditTags = useEditRoundTags(match.checksum);
  const playersTeamA = match.players.filter((player) => player.teamName === match.teamA.name);
  const playersTeamB = match.players.filter((player) => player.teamName === match.teamB.name);
  const roundNumber = round.number;
  const kills = match.kills.filter((kill) => kill.roundNumber === roundNumber);
  const roundTags = allTags.filter((tag) => round.tagIds.includes(tag.id));
  const visibleTags = roundTags.slice(0, 3);
  const hiddenTagIds = roundTags.slice(3).map((tag) => tag.id);

  const onEditTagsClick = (event: React.MouseEvent) => {
    event.stopPropagation();
    openEditTags(round);
  };

  const renderTagPills = () => (
    <>
      {visibleTags.map((tag) => {
        const displayName = tag.name === 'To watch' ? t`To watch` : tag.name === 'Watched' ? t`Watched` : tag.name;
        return (
          <button
            key={tag.id}
            type="button"
            onClick={onEditTagsClick}
            title={t`Edit tags for round ${roundNumber}`}
            className="inline-flex shrink-0 cursor-pointer items-center gap-4 rounded-full border border-gray-300/40 bg-gray-75 px-10 py-4 text-caption text-gray-800 transition-colors hover:bg-gray-100 hover:text-gray-900"
          >
            <span className="size-8 shrink-0 rounded-full" style={{ backgroundColor: tag.color }} />
            <span className="max-w-[140px] truncate">{displayName}</span>
          </button>
        );
      })}
      {hiddenTagIds.length > 0 && (
        <Tooltip content={<TagsTooltip tagIds={hiddenTagIds} />} renderInPortal={true}>
          <span className="shrink-0 rounded-full border border-gray-300/40 bg-gray-75 px-8 py-4 text-caption text-gray-700 tabular-nums">
            +{hiddenTagIds.length}
          </span>
        </Tooltip>
      )}
    </>
  );

  return (
    <div className="relative">
      {visibleTags.length > 0 && (
        <div
          className={clsx(
            'absolute top-30 z-10 hidden max-w-[260px] -translate-y-1/2 flex-wrap items-center gap-4 min-[1720px]:flex',
            tagPlacement === 'left' ? 'right-full mr-12 justify-end' : 'left-full ml-12 justify-start',
          )}
        >
          {renderTagPills()}
        </div>
      )}
      <CollapsePanel
        header={
          <PanelHeader
            kills={kills}
            match={match}
            round={round}
            playersTeamA={playersTeamA}
            playersTeamB={playersTeamB}
          />
        }
      >
        <Content round={round} kills={kills} roundFreezetimeEndTick={round.freezetimeEndTick} />
      </CollapsePanel>
      {visibleTags.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-4 px-8 min-[1720px]:hidden">{renderTagPills()}</div>
      )}
    </div>
  );
}
