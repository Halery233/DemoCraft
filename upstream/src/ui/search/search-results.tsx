import React from 'react';
import { Trans } from '@lingui/react/macro';
import { useSearchState } from './use-search-state';
import { Status } from 'csdm/common/types/status';
import { Message } from 'csdm/ui/components/message';
import { SearchEvent } from 'csdm/common/types/search/search-event';
import { MultiKillsResults } from './results/multi-kills-results';
import { ClutchesResults } from './results/clutches-results';
import { assertNever } from 'csdm/common/assert-never';
import type { KillResult } from 'csdm/common/types/search/kill-result';
import { KillsResults } from './results/kills-results';
import { NinjaDefuseResults } from './results/ninja-defuse-results';
import type { NinjaDefuseResult } from 'csdm/common/types/search/ninja-defuse-result';
import type { MultiKillResult } from 'csdm/common/types/search/multi-kill-result';
import type { ClutchResult } from 'csdm/common/types/search/clutch-result';
import { useMatchChecksums } from 'csdm/ui/cache/use-match-checksums';
import { RoundsResult } from './results/rounds-result';
import type { RoundResult } from 'csdm/common/types/search/round-result';

function SearchEmptyState({ title, description }: { title: React.ReactNode; description?: React.ReactNode }) {
  return (
    <div className="flex h-full min-h-[320px] items-center justify-center rounded-20 border border-gray-300/30 bg-gray-75 p-24">
      <div className="flex max-w-[360px] flex-col items-center gap-12 text-center">
        <div className="flex size-48 items-center justify-center rounded-full bg-gray-100 text-gray-600">
          <svg viewBox="0 0 24 24" className="size-20" fill="none" aria-hidden="true">
            <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.6" />
            <path d="M16 16L20 20" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </div>
        <p className="text-body-strong text-gray-900">{title}</p>
        {description && <p className="text-caption text-gray-600">{description}</p>}
      </div>
    </div>
  );
}

export function SearchResults() {
  const { status, result, event } = useSearchState();
  const matchChecksums = useMatchChecksums();

  if (matchChecksums.length === 0) {
    return <SearchEmptyState title={<Trans>You have to analyze demos first to search for events.</Trans>} />;
  }

  if (status === Status.Idle) {
    return (
      <SearchEmptyState
        title={<Trans>Click on the search button to reveal events.</Trans>}
        description={<Trans>Filter by event type, player, map, or weapon across all analyzed demos.</Trans>}
      />
    );
  }

  if (status === Status.Loading) {
    return <Message message={<Trans>Searching…</Trans>} />;
  }

  if (status === Status.Error) {
    return <Message message={<Trans>An error occurred.</Trans>} />;
  }

  if (status === Status.Success && result.length === 0) {
    return <SearchEmptyState title={<Trans>No results found.</Trans>} />;
  }

  switch (event) {
    case SearchEvent.FiveKill:
    case SearchEvent.FourKill:
      return <MultiKillsResults multiKills={result as MultiKillResult[]} />;
    case SearchEvent.OneVsFive:
    case SearchEvent.OneVsFour:
    case SearchEvent.OneVsThree:
      return <ClutchesResults clutches={result as ClutchResult[]} />;
    case SearchEvent.Kills:
      return <KillsResults kills={result as KillResult[]} />;
    case SearchEvent.NinjaDefuse:
      return <NinjaDefuseResults bombsDefused={result as NinjaDefuseResult[]} />;
    case SearchEvent.RoundStart:
      return <RoundsResult rounds={result as RoundResult[]} />;
    default:
      return assertNever(event, 'Unknown search type');
  }
}
