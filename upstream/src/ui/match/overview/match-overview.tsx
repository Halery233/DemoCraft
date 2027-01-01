import React, { useMemo } from 'react';
import type { Match } from 'csdm/common/types/match';
import type { MatchPlayer } from 'csdm/common/types/match-player';
import type { ValvePlayer, ValvePlayerRound } from 'csdm/common/types/valve-match';
import { Content } from 'csdm/ui/components/content';
import { PerformanceTimeline } from 'csdm/ui/components/valve-match/player-performance/performance-timeline';
import { RoundsTimeline } from './scoreboard/rounds-timeline';
import { Scoreboard } from './scoreboard/scoreboard';
import { MatchInformation } from './scoreboard/match-information';
import { useCurrentMatch } from '../use-current-match';
import { MatchOverviewProvider } from './match-overview-provider';

function buildValvePlayerFromMatch(match: Match, player: MatchPlayer): ValvePlayer {
  const isTeamA = player.teamName === match.teamA.name;
  const counts = new Map<
    number,
    Pick<ValvePlayerRound, 'killCount' | 'headshotCount' | 'assistCount' | 'deathCount'>
  >();
  for (const kill of match.kills) {
    const stats = counts.get(kill.roundNumber) ?? { killCount: 0, headshotCount: 0, deathCount: 0, assistCount: 0 };
    if (kill.killerSteamId === player.steamId) {
      stats.killCount++;
      if (kill.isHeadshot) stats.headshotCount++;
    }
    if (kill.victimSteamId === player.steamId) stats.deathCount++;
    if (kill.assisterSteamId === player.steamId) stats.assistCount++;
    counts.set(kill.roundNumber, stats);
  }
  const rounds: ValvePlayerRound[] = match.rounds.map((round) => {
    const teamNumber = isTeamA ? round.teamASide : round.teamBSide;
    const hasWon = round.winnerSide === teamNumber;

    return {
      number: round.number,
      ...(counts.get(round.number) ?? { killCount: 0, headshotCount: 0, deathCount: 0, assistCount: 0 }),
      mvpCount: 0,
      hasWon,
      teamNumber,
    };
  });

  return {
    steamId: player.steamId,
    name: player.name,
    avatar: player.avatar ?? '',
    killCount: player.killCount,
    assistCount: player.assistCount,
    deathCount: player.deathCount,
    headshotCount: player.headshotCount,
    mvp: player.mvpCount,
    score: player.score,
    startMatchTeamNumber: isTeamA ? (match.rounds[0]?.teamASide ?? 3) : (match.rounds[0]?.teamBSide ?? 2),
    rounds,
  };
}

function SelectedPlayerPerformance({ match, player }: { match: Match; player: MatchPlayer }) {
  const valvePlayer = useMemo(() => buildValvePlayerFromMatch(match, player), [match, player]);

  return (
    <section className="rounded-16 border border-gray-300/60 bg-gray-75 px-20 py-12">
      <PerformanceTimeline player={valvePlayer} demoPath={match.demoFilePath} game={match.game} />
    </section>
  );
}

export function MatchOverview() {
  const match = useCurrentMatch();

  return (
    <MatchOverviewProvider key={match.checksum}>
      {({ tableTeamA, tableTeamB, selectedPlayer }) => {
        return (
          <Content>
            <div className="mx-auto flex w-full max-w-match-table flex-col gap-12">
              <MatchInformation match={match} selectedPlayer={selectedPlayer} />
              <section className="rounded-16 border border-gray-300/60 bg-gray-75 px-16 py-12">
                <Scoreboard
                  teamName={match.teamA.name}
                  table={tableTeamA}
                  score={match.teamA.score}
                  scoreOppositeTeam={match.teamB.score}
                />
              </section>
              <section className="rounded-16 border border-gray-300/60 bg-gray-75 px-16 py-10">
                <RoundsTimeline rounds={match.rounds} />
              </section>
              <section className="rounded-16 border border-gray-300/60 bg-gray-75 px-16 py-12">
                <Scoreboard
                  teamName={match.teamB.name}
                  table={tableTeamB}
                  score={match.teamB.score}
                  scoreOppositeTeam={match.teamA.score}
                />
              </section>
              {selectedPlayer && <SelectedPlayerPerformance match={match} player={selectedPlayer} />}
            </div>
          </Content>
        );
      }}
    </MatchOverviewProvider>
  );
}
