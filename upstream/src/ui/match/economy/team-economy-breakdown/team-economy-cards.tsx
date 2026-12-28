import React from 'react';
import { EconomyType } from 'csdm/common/types/counter-strike';
import { useTranslateEconomyType } from './use-translate-economy-type';
import { roundNumberPercentage } from 'csdm/common/math/round-number-percentage';
import { getEconomyTypeColor } from './get-economy-type-color';
import { useCurrentMatch } from 'csdm/ui/match/use-current-match';
import type { TeamEconomyStats } from 'csdm/common/types/team-economy-stats';

type EconomyStatsProps = {
  economyType: EconomyType;
  percentage: number;
  count: number;
};

function EconomyStats({ percentage, count, economyType }: EconomyStatsProps) {
  const { translateEconomyType } = useTranslateEconomyType();
  const color = getEconomyTypeColor(economyType);
  const economyTypeText = translateEconomyType(economyType);

  return (
    <div className="flex flex-col gap-4 rounded-8 bg-gray-100/80 p-10">
      <div className="flex items-center gap-8">
        <span
          className="size-8 shrink-0 rounded-full"
          style={{
            backgroundColor: color,
          }}
        />
        <span className="truncate text-caption text-gray-600">{economyTypeText}</span>
      </div>
      <div className="flex items-baseline justify-between gap-4 tabular-nums">
        <p className="selectable text-subtitle text-gray-900">{percentage}%</p>
        <span className="text-caption text-gray-500">{count}</span>
      </div>
    </div>
  );
}

type TeamCardProps = {
  economyStats: TeamEconomyStats;
  roundCount: number;
};

function TeamCard({ economyStats, roundCount }: TeamCardProps) {
  const pistolPercentage = roundNumberPercentage(economyStats.pistolCount / roundCount);
  const ecoPercentage = roundNumberPercentage(economyStats.ecoCount / roundCount);
  const semiBuyPercentage = roundNumberPercentage(economyStats.semiCount / roundCount);
  const forceBuyPercentage = roundNumberPercentage(economyStats.forceBuyCount / roundCount);
  const fullBuyPercentage = roundNumberPercentage(economyStats.fullCount / roundCount);

  return (
    <section className="flex flex-col gap-12 rounded-12 bg-gray-75 p-16">
      <h2 className="text-body-strong text-gray-900">{economyStats.teamName}</h2>
      <div className="grid grid-cols-2 gap-8 sm:grid-cols-5">
        <EconomyStats economyType={EconomyType.Pistol} percentage={pistolPercentage} count={economyStats.pistolCount} />
        <EconomyStats economyType={EconomyType.Eco} percentage={ecoPercentage} count={economyStats.ecoCount} />
        <EconomyStats economyType={EconomyType.Semi} percentage={semiBuyPercentage} count={economyStats.semiCount} />
        <EconomyStats
          economyType={EconomyType.ForceBuy}
          percentage={forceBuyPercentage}
          count={economyStats.forceBuyCount}
        />
        <EconomyStats economyType={EconomyType.Full} percentage={fullBuyPercentage} count={economyStats.fullCount} />
      </div>
    </section>
  );
}

export function TeamEconomyCards() {
  const match = useCurrentMatch();
  const economyStatsTeamA = match.teamsEconomyStats.find((stats) => stats.teamName === match.teamA.name);
  const economyStatsTeamB = match.teamsEconomyStats.find((stats) => stats.teamName === match.teamB.name);

  if (!economyStatsTeamA || !economyStatsTeamB) {
    return null;
  }

  return (
    <div className="grid grid-cols-1 gap-16 xl:grid-cols-2">
      <TeamCard economyStats={economyStatsTeamA} roundCount={match.rounds.length} />
      <TeamCard economyStats={economyStatsTeamB} roundCount={match.rounds.length} />
    </div>
  );
}
