import React from 'react';
import clsx from 'clsx';
import { useParams, NavLink, useLocation } from 'react-router';
import { Trans } from '@lingui/react/macro';
import { useCurrentMatch } from '../use-current-match';
import { buildMatchRoundPath, buildMatchRoundsPath } from 'csdm/ui/routes-paths';

type LinkProps = {
  children: React.ReactNode;
  to: string;
  end?: boolean;
};

function Link({ children, to, end }: LinkProps) {
  const { state } = useLocation();

  return (
    <NavLink
      className={({ isActive }) =>
        clsx(
          'flex h-30 min-w-32 shrink-0 cursor-pointer items-center justify-center rounded-full px-10 text-caption font-medium tabular-nums no-underline transition-all duration-85 active:scale-[0.98]',
          isActive
            ? 'bg-gray-900 font-semibold text-gray-50'
            : 'bg-transparent text-gray-700 hover:bg-gray-100 hover:text-gray-900',
        )
      }
      to={to}
      end={end}
      state={state}
    >
      {children}
    </NavLink>
  );
}

export function RoundsNavigationBar() {
  const match = useCurrentMatch();
  const { number, checksum } = useParams<'number' | 'checksum'>();
  if (typeof checksum !== 'string') {
    throw new Error('Missing checksum parameter in url');
  }
  const { rounds } = match;
  let previousRoundUrl: string;
  let nextRoundUrl: string;
  if (number) {
    const currentRoundNumber = Number(number);
    previousRoundUrl = buildMatchRoundPath(checksum, Math.max(1, currentRoundNumber - 1));
    nextRoundUrl = buildMatchRoundPath(checksum, Math.min(currentRoundNumber + 1, rounds.length));
  } else {
    previousRoundUrl = buildMatchRoundsPath(checksum);
    nextRoundUrl = buildMatchRoundPath(checksum, 1);
  }

  return (
    <div className="mt-auto shrink-0 border-t border-t-gray-300/30 bg-gray-50 px-24 py-8">
      <div className="mx-auto flex w-full max-w-[1440px] items-center gap-4">
        <Link to={buildMatchRoundsPath(checksum)} end={true}>
          <Trans>Overview</Trans>
        </Link>
        <Link to={previousRoundUrl}>{`<`}</Link>
        <div className="flex flex-1 items-center gap-4 overflow-x-auto overflow-y-hidden py-2">
          {rounds.map((round) => {
            return (
              <Link key={`round-${round.number}`} to={buildMatchRoundPath(checksum, round.number)} end={true}>
                {round.number}
              </Link>
            );
          })}
        </div>
        <Link to={nextRoundUrl}>{`>`}</Link>
      </div>
    </div>
  );
}
