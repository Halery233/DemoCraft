import React, { Fragment } from 'react';
import clsx from 'clsx';
import { Link } from 'react-router';
import { buildMatchRoundPath } from 'csdm/ui/routes-paths';
import { Trans, useLingui } from '@lingui/react/macro';
import { TeamNumber } from 'csdm/common/types/counter-strike';
import { SyncIcon } from 'csdm/ui/icons/sync-icon';
import type { Round } from 'csdm/common/types/round';
import { Tooltip } from 'csdm/ui/components/tooltip';

type Props = {
  rounds: Round[];
};

export function RoundsTimeline({ rounds }: Props) {
  const { t } = useLingui();
  return (
    <div className="flex items-center gap-4 overflow-x-auto">
      {rounds.map((round, index) => {
        const isNextRoundSideSwitch = index < rounds.length - 1 && round.teamASide !== rounds[index + 1].teamASide;
        const roundNumber = round.number;
        const title = [t`Round ${roundNumber}`, round.winnerTeamName, `${round.teamAScore} : ${round.teamBScore}`].join(
          ' · ',
        );
        const isCt = round.winnerSide === TeamNumber.CT;
        return (
          <Fragment key={round.number}>
            <Link
              to={buildMatchRoundPath(round.matchChecksum, roundNumber)}
              className={clsx(
                'relative flex h-32 min-w-28 flex-1 items-center justify-center overflow-hidden rounded-6 text-caption font-medium text-gray-900 tabular-nums focus-visible:-outline-offset-2 focus-visible:outline-blue-500',
                isCt ? 'bg-ct/10 hover:bg-ct/25' : 'bg-terro/10 hover:bg-terro/25',
              )}
              aria-label={title}
              title={title}
            >
              <span
                aria-hidden="true"
                className={clsx(
                  'absolute inset-x-0 h-2',
                  isCt ? 'bg-ct' : 'bg-terro',
                  round.teamASide === round.winnerSide ? 'top-0' : 'bottom-0',
                )}
              />
              {roundNumber}
            </Link>
            {isNextRoundSideSwitch && (
              <Tooltip content={<Trans context="Tooltip">Switch sides</Trans>}>
                <SyncIcon className="mx-4 shrink-0 self-center" height={16} />
              </Tooltip>
            )}
          </Fragment>
        );
      })}
    </div>
  );
}
