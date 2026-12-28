import React from 'react';
import { Trans } from '@lingui/react/macro';
import { SyncIcon } from 'csdm/ui/icons/sync-icon';
import { Tooltip } from 'csdm/ui/components/tooltip';
import { useCurrentMatch } from '../../use-current-match';
import { RoundEntry } from './round-entry';

function SideSwitchIndicator() {
  return (
    <div className="flex items-center gap-8 py-4 xl:col-span-2">
      <div className="h-px flex-1 bg-gray-300" />
      <Tooltip content={<Trans context="Tooltip">Switch sides</Trans>}>
        <span className="flex items-center gap-4 text-caption text-gray-600">
          <SyncIcon height={14} />
        </span>
      </Tooltip>
      <div className="h-px flex-1 bg-gray-300" />
    </div>
  );
}

export function RoundsEntries() {
  const { rounds } = useCurrentMatch();

  return (
    <div className="grid grid-cols-1 gap-8 xl:grid-cols-2">
      {rounds.map((round, index) => {
        let isNextRoundSideSwitch = false;
        if (index < rounds.length - 1) {
          isNextRoundSideSwitch = round.teamASide !== rounds[index + 1].teamASide;
        }

        return (
          <React.Fragment key={round.number}>
            <RoundEntry round={round} />
            {isNextRoundSideSwitch ? <SideSwitchIndicator /> : undefined}
          </React.Fragment>
        );
      })}
    </div>
  );
}
