import React from 'react';
import type { FiveEPlayMatch } from 'csdm/common/types/5eplay-match';
import { FiveEPlayScoreboard } from './5eplay-scoreboard';

type Props = {
  match: FiveEPlayMatch;
};

export function FiveEPlayMatch({ match }: Props) {
  return (
    <div className="flex flex-1 flex-col gap-12 overflow-auto p-16">
      {match.teams.map((team, index) => {
        const oppositeTeam = index === 0 && match.teams.length > 1 ? match.teams[1] : match.teams[0];
        const players = match.players.filter((player) => {
          return team.playerIds.includes(player.uid);
        });

        return (
          <section key={team.name} className="min-w-0 overflow-x-auto rounded-12 bg-gray-75 p-16">
            <FiveEPlayScoreboard
              teamName={team.name}
              teamScore={team.score}
              scoreOppositeTeam={oppositeTeam.score}
              players={players}
            />
          </section>
        );
      })}
    </div>
  );
}
