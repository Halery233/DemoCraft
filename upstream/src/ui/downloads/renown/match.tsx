import React from 'react';
import { Scoreboard } from './scoreboard';
import type { RenownMatch } from 'csdm/common/types/renown-match';

type Props = {
  match: RenownMatch;
};

export function Match({ match }: Props) {
  const isOnLeetify = match.leetifyMatchUrl !== null;
  return (
    <div className="flex flex-1 flex-col gap-12 overflow-auto p-16">
      <section className="min-w-0 overflow-x-auto rounded-12 bg-gray-75 p-16">
        <Scoreboard
          teamName={match.team1.name}
          teamScore={match.team1.score}
          scoreOppositeTeam={match.team2.score}
          players={match.players.filter((player) => player.teamName === 'team1')}
          isOnLeetify={isOnLeetify}
        />
      </section>

      <section className="min-w-0 overflow-x-auto rounded-12 bg-gray-75 p-16">
        <Scoreboard
          teamName={match.team2.name}
          teamScore={match.team2.score}
          scoreOppositeTeam={match.team1.score}
          players={match.players.filter((player) => player.teamName === 'team2')}
          isOnLeetify={isOnLeetify}
        />
      </section>
    </div>
  );
}
