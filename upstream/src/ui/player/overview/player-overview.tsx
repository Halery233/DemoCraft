import React from 'react';
import { Content } from 'csdm/ui/components/content';
import { PlayerWinRatePanel } from 'csdm/ui/player/overview/player-win-rate-panel';
import { PlayerMultiKillsPanel } from 'csdm/ui/player/overview/player-multi-kills-panel';
import { PlayerObjectivesPanel } from './player-objectives-panel';
import { MatchmakingPanel } from './matchmaking-panel';
import { VacPanel } from './vac-panel';
import { KillsPanel } from 'csdm/ui/components/panels/kills-panel';
import { usePlayer } from '../use-player';
import { KastPanel } from 'csdm/ui/components/panels/kast-panel';
import { AverageTimeToDamagePanel, AverageTimeToKillPanel } from 'csdm/ui/components/panels/time-to-damage-panels';
import { HltvRating2Panel } from 'csdm/ui/components/panels/hltv-rating-2-panel';
import { HeadshotPanel } from 'csdm/ui/components/panels/headshot-panel';
import { AverageDamagesPerRoundPanel } from 'csdm/ui/components/panels/average-damages-per-round-panel';
import { RoundsPanel } from 'csdm/ui/components/panels/rounds-panel';
import { KillDeathRatioPanel } from 'csdm/ui/components/panels/kill-death-ratio-panel';
import { AverageKillsPerRoundPanel } from 'csdm/ui/components/panels/average-kills-per-round-panel';
import { AverageDeathsPerRoundPanel } from 'csdm/ui/components/panels/average-deaths-per-round-panel';
import { PlayerClutches } from 'csdm/ui/player/overview/player-clutches';
import { HltvRatingPanel } from 'csdm/ui/components/panels/hltv-rating-panel';
import { PlayerUtilitiesPanel } from './player-utilities-panel';
import { PlayerOpeningDuelsStats } from './player-opening-duels-panel';
import { PlayerWeaponInspections } from './player-weapon-inspections';

export function PlayerOverview() {
  const {
    killDeathRatio,
    killCount,
    deathCount,
    assistCount,
    wallbangKillCount,
    collateralKillCount,
    kast,
    hltvRating,
    hltvRating2,
    headshotCount,
    headshotPercentage,
    averageKillsPerRound,
    averageDeathsPerRound,
    averageDamagePerRound,
    roundCount,
    roundCountAsCt,
    roundCountAsT,
    averageBlindTime,
    averageEnemiesFlashed,
    averageHeGrenadeDamage,
    averageSmokesThrownPerMatch,
    averageTimeToDamage,
    averageTimeToKill,
  } = usePlayer();

  return (
    <Content>
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-16">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="flex flex-col gap-12 *:flex-1 lg:col-span-4">
            <MatchmakingPanel />
          </div>
          <div className="flex flex-col gap-12 *:flex-1 lg:col-span-4">
            <PlayerWinRatePanel />
          </div>
          <div className="grid grid-cols-2 gap-12 lg:col-span-4">
            <HltvRating2Panel hltvRating2={hltvRating2} />
            <HltvRatingPanel hltvRating={hltvRating} />
            <KillDeathRatioPanel killDeathRatio={killDeathRatio} />
            <AverageDamagesPerRoundPanel averageDamagePerRound={averageDamagePerRound} />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-12 md:grid-cols-2 xl:grid-cols-4">
          <KastPanel kast={kast} />
          <HeadshotPanel
            headshotPercentage={headshotPercentage}
            headshotCount={headshotCount}
            killCount={killCount}
            assistCount={assistCount}
            deathCount={deathCount}
          />
          <div className="flex flex-col gap-12">
            <AverageKillsPerRoundPanel averageKillsPerRound={averageKillsPerRound} />
            <AverageDeathsPerRoundPanel averageDeathsPerRound={averageDeathsPerRound} />
          </div>
          <div className="flex flex-col gap-12">
            <AverageTimeToDamagePanel milliseconds={averageTimeToDamage} />
            <AverageTimeToKillPanel milliseconds={averageTimeToKill} />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-12 md:grid-cols-2 xl:grid-cols-4">
          <PlayerOpeningDuelsStats />
          <PlayerUtilitiesPanel
            averageBlindTime={averageBlindTime}
            averageEnemiesFlashed={averageEnemiesFlashed}
            averageHeGrenadeDamage={averageHeGrenadeDamage}
            averageSmokesThrownPerMatch={averageSmokesThrownPerMatch}
          />
          <RoundsPanel roundCount={roundCount} roundCountAsCt={roundCountAsCt} roundCountAsT={roundCountAsT} />
          <PlayerMultiKillsPanel />
        </div>

        <div className="grid grid-cols-1 gap-12 xl:grid-cols-12">
          <div className="xl:col-span-7">
            <PlayerClutches />
          </div>
          <div className="grid grid-cols-1 gap-12 sm:grid-cols-2 xl:col-span-5">
            <KillsPanel collateralKillCount={collateralKillCount} wallbangKillCount={wallbangKillCount} />
            <PlayerObjectivesPanel />
            <PlayerWeaponInspections />
            <VacPanel />
          </div>
        </div>
      </div>
    </Content>
  );
}
