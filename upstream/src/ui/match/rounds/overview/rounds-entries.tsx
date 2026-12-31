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
  const items: { round: (typeof rounds)[number]; tagPlacement: 'left' | 'right'; isNextRoundSideSwitch: boolean }[] =
    [];
  let colIndex = 0;

  for (let index = 0; index < rounds.length; index++) {
    const round = rounds[index];
    const isNextRoundSideSwitch = index < rounds.length - 1 && round.teamASide !== rounds[index + 1].teamASide;
    items.push({
      round,
      tagPlacement: colIndex % 2 === 0 ? 'left' : 'right',
      isNextRoundSideSwitch,
    });
    colIndex = isNextRoundSideSwitch ? 0 : colIndex + 1;
  }

  return (
    <div className="grid grid-cols-1 gap-8 xl:grid-cols-2">
      {items.map(({ round, tagPlacement, isNextRoundSideSwitch }) => {
        return (
          <React.Fragment key={round.number}>
            <RoundEntry round={round} tagPlacement={tagPlacement} />
            {isNextRoundSideSwitch ? <SideSwitchIndicator /> : undefined}
          </React.Fragment>
        );
      })}
    </div>
  );
}
