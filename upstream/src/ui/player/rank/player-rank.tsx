import React from 'react';
import { PlayerCompetitiveRankHistory } from './player-competitive-rank-history';
import { Content } from 'csdm/ui/components/content';
import { PlayerPremierRankHistory } from './player-premier-rank-history';

export function PlayerRank() {
  return (
    <Content>
      <div className="flex flex-col gap-16">
        <section className="rounded-16 border border-gray-300/35 bg-gray-75 p-20">
          <PlayerPremierRankHistory />
        </section>
        <section className="rounded-16 border border-gray-300/35 bg-gray-75 p-20">
          <PlayerCompetitiveRankHistory />
        </section>
      </div>
    </Content>
  );
}
