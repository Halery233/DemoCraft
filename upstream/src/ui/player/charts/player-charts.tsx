import React, { useState } from 'react';
import type { Axis } from 'csdm/ui/player/charts/x-axis';
import { XAxis } from 'csdm/ui/player/charts/x-axis';
import { Content } from 'csdm/ui/components/content';
import { HeadshotPercentageChart } from 'csdm/ui/player/charts/headshot-percentage-chart';
import { KillDeathRatioChart } from 'csdm/ui/player/charts/kill-death-ratio-chart';
import { AverageDamagePerRoundChart } from 'csdm/ui/player/charts/average-damage-per-round-chart';
import { ActionBar } from 'csdm/ui/components/action-bar';
import { CompetitiveRankRepartitionChart } from './competitive-rank-repartition-chart';
import { MatchCountChart } from './match-count-chart';
import { ClutchWonPercentageChart } from './clutch-won-percentage-chart';
import { PremierRankRepartitionChart } from './premier-rank-repartition-chart';

export function PlayerCharts() {
  const [axis, setAxisX] = useState<Axis>('day');

  return (
    <>
      <ActionBar
        start={
          <>
            <XAxis
              selectedAxis={axis}
              onChange={(axis: Axis) => {
                setAxisX(axis);
              }}
            />
          </>
        }
      />
      <Content>
        <div className="flex flex-col gap-16">
          <div className="grid grid-cols-1 gap-16 xl:grid-cols-2">
            <div className="rounded-16 border border-gray-300/35 bg-gray-75 p-16">
              <MatchCountChart axis={axis} />
            </div>
            <div className="rounded-16 border border-gray-300/35 bg-gray-75 p-16">
              <HeadshotPercentageChart axis={axis} />
            </div>
            <div className="rounded-16 border border-gray-300/35 bg-gray-75 p-16">
              <KillDeathRatioChart axis={axis} />
            </div>
            <div className="rounded-16 border border-gray-300/35 bg-gray-75 p-16">
              <AverageDamagePerRoundChart axis={axis} />
            </div>
          </div>
          <div className="rounded-16 border border-gray-300/35 bg-gray-75 p-16">
            <ClutchWonPercentageChart axis={axis} />
          </div>
          <div className="grid grid-cols-1 gap-16 xl:grid-cols-2">
            <div className="rounded-16 border border-gray-300/35 bg-gray-75 p-16">
              <CompetitiveRankRepartitionChart />
            </div>
            <div className="rounded-16 border border-gray-300/35 bg-gray-75 p-16">
              <PremierRankRepartitionChart />
            </div>
          </div>
        </div>
      </Content>
    </>
  );
}
