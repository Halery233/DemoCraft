import React from 'react';
import clsx from 'clsx';
import { getTeamScoreClassName } from 'csdm/ui/styles/get-team-score-class-name';

type Props = {
  teamName: string;
  teamScore: number;
  scoreOppositeTeam: number;
};

export function TeamScore({ teamName, teamScore, scoreOppositeTeam }: Props) {
  return (
    <div className="flex items-baseline gap-10">
      <p className={clsx('text-title tabular-nums', getTeamScoreClassName(teamScore, scoreOppositeTeam))}>
        {teamScore}
      </p>
      <p className="text-body-strong text-gray-900">{teamName}</p>
    </div>
  );
}
