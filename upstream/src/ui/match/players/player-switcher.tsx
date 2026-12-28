import React, { useEffect, type ReactNode } from 'react';
import clsx from 'clsx';
import { NavLink, useLocation, useNavigate } from 'react-router';
import { Trans, useLingui } from '@lingui/react/macro';
import type { Match } from 'csdm/common/types/match';
import type { MatchPlayer } from 'csdm/common/types/match-player';
import { buildMatchPlayerPath } from 'csdm/ui/routes-paths';
import { Avatar } from 'csdm/ui/components/avatar';
import { Tooltip } from 'csdm/ui/components/tooltip';
import { LeftArrowIcon } from 'csdm/ui/icons/left-arrow-icon';
import { RightArrowIcon } from 'csdm/ui/icons/right-arrow-icon';
import { getTeamScoreClassName } from 'csdm/ui/styles/get-team-score-class-name';
import { hasModifierKey, isEditableTarget } from 'csdm/ui/keyboard/keyboard';

type TeamPlayers = {
  name: string;
  score: number;
  oppositeScore: number;
  players: MatchPlayer[];
};

function buildTeams(match: Match): TeamPlayers[] {
  return [
    { team: match.teamA, oppositeTeam: match.teamB },
    { team: match.teamB, oppositeTeam: match.teamA },
  ].map(({ team, oppositeTeam }) => {
    return {
      name: team.name,
      score: team.score,
      oppositeScore: oppositeTeam.score,
      players: match.players
        .filter((player) => player.teamName === team.name)
        .toSorted((playerA, playerB) => playerB.score - playerA.score),
    };
  });
}

type ArrowButtonProps = {
  label: string;
  tooltip: ReactNode;
  onClick: () => void;
  children: ReactNode;
};

function ArrowButton({ label, tooltip, onClick, children }: ArrowButtonProps) {
  return (
    <Tooltip content={tooltip}>
      <button
        type="button"
        className="flex size-32 cursor-pointer items-center justify-center rounded-8 text-gray-800 transition-colors duration-85 hover:bg-gray-200 hover:text-gray-900"
        aria-label={label}
        onClick={onClick}
      >
        {children}
      </button>
    </Tooltip>
  );
}

function PlayerTooltip({ player }: { player: MatchPlayer }) {
  const { killCount, deathCount, assistCount } = player;

  return (
    <div className="flex flex-col">
      <p className="text-body-strong">{player.name}</p>
      <p className="text-caption">
        <Trans context="Player kills / deaths / assists">
          {killCount} K / {deathCount} D / {assistCount} A
        </Trans>
      </p>
    </div>
  );
}

type Props = {
  match: Match;
  player: MatchPlayer;
};

export function PlayerSwitcher({ match, player }: Props) {
  const { t } = useLingui();
  const navigate = useNavigate();
  // Without the location state, the previous/next match arrows wouldn't work after switching player. The search is kept
  // so that the selected round stays the same and what the players did in it can be compared.
  const { state, search } = useLocation();
  const teams = buildTeams(match);
  const players = teams.flatMap((team) => team.players);
  const index = players.findIndex(({ steamId }) => steamId === player.steamId);

  const goToPlayer = async (offset: number) => {
    const nextPlayer = players[(index + offset + players.length) % players.length];
    await navigate({ pathname: buildMatchPlayerPath(match.checksum, nextPlayer.steamId), search }, { state });
  };

  useEffect(() => {
    const onKeyDown = async (event: KeyboardEvent) => {
      if (hasModifierKey(event) || isEditableTarget(event.target)) {
        return;
      }

      if (event.key === 'ArrowLeft') {
        await goToPlayer(-1);
      } else if (event.key === 'ArrowRight') {
        await goToPlayer(1);
      }
    };

    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  });

  return (
    <nav className="flex flex-wrap items-center gap-x-10 rounded-12 bg-gray-100/80 px-12 py-8">
      <ArrowButton
        label={t`Previous player`}
        tooltip={<Trans context="Tooltip">Previous player (←)</Trans>}
        onClick={() => goToPlayer(-1)}
      >
        <LeftArrowIcon height={16} />
      </ArrowButton>
      {teams.map((team, index) => {
        // The second team is mirrored around the scores like on a scoreboard, as in Team A ◉◉◉ 8 : 13 ◉◉◉ Team B.
        const isSecondTeam = index === 1;
        const name = <p className="text-body-strong whitespace-nowrap text-gray-900">{team.name}</p>;
        const score = (
          <p className={clsx('text-title tabular-nums', getTeamScoreClassName(team.score, team.oppositeScore))}>
            {team.score}
          </p>
        );

        return (
          <div key={team.name} className="flex items-center gap-x-10">
            {isSecondTeam && <p className="-mx-4 text-subtitle text-gray-500">:</p>}
            {isSecondTeam ? score : name}
            <div className="flex items-center gap-x-4">
              {team.players.map((teamPlayer) => (
                <Tooltip key={teamPlayer.steamId} content={<PlayerTooltip player={teamPlayer} />} delay={100}>
                  <NavLink
                    to={{ pathname: buildMatchPlayerPath(match.checksum, teamPlayer.steamId), search }}
                    state={state}
                    className={({ isActive }) => {
                      return clsx(
                        'relative flex flex-col items-center rounded-6 pb-4 transition-all duration-85',
                        isActive ? 'opacity-100' : 'opacity-55 hover:opacity-100',
                      );
                    }}
                  >
                    {({ isActive }) => (
                      <>
                        <div className="overflow-hidden rounded-6">
                          <Avatar
                            avatarUrl={teamPlayer.avatar}
                            playerName={teamPlayer.name}
                            playerColor={teamPlayer.color}
                            size={36}
                            showNameOnHover={false}
                          />
                        </div>
                        <span
                          className={clsx(
                            'mt-4 h-2 w-20 rounded-full transition-colors duration-85',
                            isActive ? 'bg-blue-600' : 'bg-transparent',
                          )}
                        />
                      </>
                    )}
                  </NavLink>
                </Tooltip>
              ))}
            </div>
            {isSecondTeam ? name : score}
          </div>
        );
      })}
      <ArrowButton
        label={t`Next player`}
        tooltip={<Trans context="Tooltip">Next player (→)</Trans>}
        onClick={() => goToPlayer(1)}
      >
        <RightArrowIcon height={16} />
      </ArrowButton>
    </nav>
  );
}
