import React from 'react';
import { TeamEquipmentValuesChart } from './team-equipment-values-chart';
import { TeamEconomyAdvantageChart } from './team-economy-advantage-chart';
import { Content } from 'csdm/ui/components/content';
import { TeamsEconomyBreakdownChart } from './team-economy-breakdown/team-economy-breakdown-chart';
import { MatchTeamsEconomyTypesChart } from './match-teams-economy-types-chart';
import { TeamEconomyCards } from './team-economy-breakdown/team-economy-cards';

export function Economy() {
  return (
    <Content>
      <div className="flex flex-col gap-16">
        <TeamEconomyCards />
        <div className="grid grid-cols-1 gap-16 xl:grid-cols-2">
          <section className="rounded-16 border border-gray-300/35 bg-gray-75 p-20">
            <MatchTeamsEconomyTypesChart />
          </section>
          <section className="rounded-16 border border-gray-300/35 bg-gray-75 p-20">
            <TeamEconomyAdvantageChart />
          </section>
        </div>
        <section className="rounded-16 border border-gray-300/35 bg-gray-75 p-20">
          <TeamEquipmentValuesChart />
        </section>
        <section className="rounded-16 border border-gray-300/35 bg-gray-75 p-20">
          <TeamsEconomyBreakdownChart />
        </section>
      </div>
    </Content>
  );
}
