import React from 'react';
import { Content } from 'csdm/ui/components/content';
import { TeamSideStats } from './side/team-side-stats';
import { TeamBombsStats } from './bombs/team-bombs-stats';
import { TeamsRoundOutcomesByEconomyTypeChart } from '../economy/teams-round-outcomes-by-economy-type-chart';
import { useTeam } from '../use-team';

export function TeamPerformance() {
  const { economyStats } = useTeam();

  return (
    <Content>
      <div className="flex flex-col gap-16">
        <div className="rounded-16 border border-gray-300/35 bg-gray-75 p-20">
          <TeamSideStats />
        </div>
        <div className="rounded-16 border border-gray-300/35 bg-gray-75 p-20">
          <TeamsRoundOutcomesByEconomyTypeChart economyStats={[economyStats]} showTeamName={false} />
        </div>
        <div className="rounded-16 border border-gray-300/35 bg-gray-75 p-20">
          <TeamBombsStats />
        </div>
      </div>
    </Content>
  );
}
