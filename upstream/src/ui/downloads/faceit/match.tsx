import React, { useEffect, useState } from 'react';
import type { FaceitMatch } from 'csdm/common/types/faceit-match';
import type { FaceitPlayerRating } from 'csdm/server/handlers/renderer-process/faceit/fetch-faceit-players-ratings-handler';
import { RendererClientMessageName } from 'csdm/server/messages/renderer-client-message-name';
import { useWebSocketClient } from 'csdm/ui/hooks/use-web-socket-client';
import { Scoreboard } from './scoreboard';

type Props = {
  match: FaceitMatch;
};

export function Match({ match }: Props) {
  const client = useWebSocketClient();
  const [faceitRatings, setFaceitRatings] = useState<Record<string, FaceitPlayerRating | null>>({});

  useEffect(() => {
    let cancelled = false;
    const playerIds = match.players.map((p) => p.id);
    void client
      .send({
        name: RendererClientMessageName.FetchFaceitPlayersRatings,
        payload: playerIds,
      })
      .then((ratings) => {
        if (!cancelled) {
          setFaceitRatings(ratings);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [client, match.id, match.players]);

  return (
    <div className="flex flex-col gap-12">
      {match.teams.map((team, index) => {
        const oppositeTeam = index === 0 && match.teams.length > 1 ? match.teams[1] : match.teams[0];
        const players = match.players.filter((player) => player.teamName === team.name);

        return (
          <section key={team.name} className="min-w-0 rounded-12 border border-gray-300/70 bg-gray-75 p-16">
            <Scoreboard
              teamName={team.name}
              teamScore={team.score}
              scoreOppositeTeam={oppositeTeam.score}
              players={players}
              faceitRatings={faceitRatings}
            />
          </section>
        );
      })}
    </div>
  );
}
