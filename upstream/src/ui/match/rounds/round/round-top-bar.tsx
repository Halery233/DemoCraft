import React from 'react';
import { useCurrentRound } from './use-current-round';
import { Trans } from '@lingui/react/macro';
import { useCurrentMatch } from 'csdm/ui/match/use-current-match';
import { formatMillisecondsToTimer } from 'csdm/ui/shared/format-milliseconds-to-timer';
import { TeamText } from 'csdm/ui/components/team-text';
import { PlayDemoAtTickButton } from '../play-demo-at-tick-button';

export function RoundTopBar() {
  const round = useCurrentRound();
  const match = useCurrentMatch();

  return (
    <div className="shrink-0 bg-gray-50 px-24 pt-12">
      <div className="mx-auto flex w-full max-w-[1440px] items-center rounded-16 border border-gray-300/35 bg-gray-75 px-20 py-10">
        <span className="mr-auto shrink-0 rounded-full bg-gray-100 px-12 py-4 text-body-strong text-gray-900 tabular-nums">
          #{round.number}
        </span>
        <div className="ml-8 flex min-w-0 items-center gap-x-8">
          <TeamText teamNumber={round.teamASide} className="truncate text-body-strong">
            {match.teamA.name}
          </TeamText>
          <TeamText teamNumber={round.teamASide} className="text-subtitle tabular-nums">
            {round.teamAScore}
          </TeamText>
        </div>
        <span className="mx-16 shrink-0 rounded-full bg-gray-100 px-12 py-4 text-caption text-gray-700 tabular-nums max-md:mx-8">
          {formatMillisecondsToTimer(round.duration)}
        </span>
        <div className="mr-8 flex min-w-0 items-center gap-x-8">
          <TeamText teamNumber={round.teamBSide} className="text-subtitle tabular-nums">
            {round.teamBScore}
          </TeamText>
          <TeamText teamNumber={round.teamBSide} className="truncate text-body-strong">
            {match.teamB.name}
          </TeamText>
        </div>
        <div className="ml-auto">
          <PlayDemoAtTickButton
            demoPath={match.demoFilePath}
            game={match.game}
            tick={round.startTick}
            tooltip={<Trans context="Tooltip">Watch round</Trans>}
            size={20}
          />
        </div>
      </div>
    </div>
  );
}
