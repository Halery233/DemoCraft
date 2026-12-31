import React from 'react';
import { TeamNumber } from 'csdm/common/types/counter-strike';
import { TeamText } from 'csdm/ui/components/team-text';
import type { ValveMatch, ValvePlayer } from 'csdm/common/types/valve-match';
import { ValveMatchScoreboard } from 'csdm/ui/components/valve-match/valve-match-scoreboard';
import { PerformanceTimeline } from './player-performance/performance-timeline';
import { useIsDemoAnalysisInProgress } from 'csdm/ui/analyses/use-is-demo-analysis-in-progress';
import { Trans } from '@lingui/react/macro';
import { Spinner } from '../spinner';

type TeamScoreProps = {
  teamName: string;
  teamScore: number;
  side: TeamNumber;
};

function TeamScore({ teamName, teamScore, side }: TeamScoreProps) {
  return (
    <div className="mb-8 flex items-baseline gap-10">
      <TeamText className="text-title tabular-nums" teamNumber={side}>
        {teamScore}
      </TeamText>
      <TeamText className="text-body-strong" teamNumber={side}>
        {teamName}
      </TeamText>
    </div>
  );
}

type Props = {
  match: ValveMatch;
  demoPath: string | undefined;
  selectedPlayer: ValvePlayer;
  onPlayerSelected: (player: ValvePlayer) => void;
};

export function ValveMatchOverview({ match, demoPath, selectedPlayer, onPlayerSelected }: Props) {
  const cts = match.players.filter((player) => player.startMatchTeamNumber === TeamNumber.CT);
  const terrorists = match.players.filter((player) => player.startMatchTeamNumber === TeamNumber.T);
  const isDemoAnalysisInProgress = useIsDemoAnalysisInProgress();

  return (
    <div className="@container flex w-full flex-col gap-12">
      {match.demoChecksum && isDemoAnalysisInProgress(match.demoChecksum) && (
        <div className="flex items-center gap-x-8 rounded-8 bg-gray-75 px-12 py-8">
          <Spinner size={20} />
          <p className="text-caption text-gray-700">
            <Trans>Demo analysis in progress.</Trans>
          </p>
        </div>
      )}

      <div className="flex flex-col gap-12">
        <section className="flex min-w-0 flex-col rounded-18 border border-gray-300/30 bg-gray-75 p-16">
          <TeamScore teamScore={match.scoreTeamStartedCT} teamName={match.teamNameStartedCT} side={TeamNumber.CT} />
          <div className="overflow-x-auto">
            <ValveMatchScoreboard
              players={cts}
              onPlayerSelected={onPlayerSelected}
              demoPath={demoPath}
              game={match.game}
            />
          </div>
        </section>

        <section className="flex min-w-0 flex-col rounded-18 border border-gray-300/30 bg-gray-75 p-16">
          <TeamScore teamScore={match.scoreTeamStartedT} teamName={match.teamNameStartedT} side={TeamNumber.T} />
          <div className="overflow-x-auto">
            <ValveMatchScoreboard
              players={terrorists}
              onPlayerSelected={onPlayerSelected}
              demoPath={demoPath}
              game={match.game}
            />
          </div>
        </section>
      </div>

      <section className="rounded-18 border border-gray-300/30 bg-gray-75 px-16 py-12">
        <PerformanceTimeline player={selectedPlayer} demoPath={demoPath} game={match.game} />
      </section>
    </div>
  );
}
