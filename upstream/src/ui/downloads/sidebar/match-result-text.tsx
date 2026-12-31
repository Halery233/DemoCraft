import React, { type ReactNode } from 'react';
import { Trans } from '@lingui/react/macro';
import clsx from 'clsx';
import { MatchResult } from 'csdm/ui/downloads/match-result';
import { assertNever } from 'csdm/common/assert-never';

type Props = {
  result: MatchResult;
};

export function MatchResultText({ result }: Props) {
  let text: ReactNode;
  let className: string;

  switch (result) {
    case MatchResult.Defeat:
      text = <Trans>Defeat</Trans>;
      className = 'bg-red-500/15 text-red-400';
      break;
    case MatchResult.Victory:
      text = <Trans>Victory</Trans>;
      className = 'bg-green-500/15 text-green-400';
      break;
    case MatchResult.Tied:
      text = <Trans>Tied</Trans>;
      className = 'bg-blue-500/15 text-blue-400';
      break;
    case MatchResult.Unplayed:
      text = <Trans>Unplayed</Trans>;
      className = 'bg-gray-200 text-gray-700';
      break;
    default:
      assertNever(result, 'Unknown match result');
  }

  return (
    <span className={clsx('inline-flex items-center rounded-full px-8 py-2 text-caption font-medium', className)}>
      {text}
    </span>
  );
}
