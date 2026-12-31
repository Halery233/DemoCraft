import React from 'react';
import { Trans } from '@lingui/react/macro';
import { PlayersColumnsVisibility } from './action-bar/columns-visibility';
import { RefreshPlayersButton } from './action-bar/refresh-button';
import { FuzzySearchTextInput } from './action-bar/fuzzy-search-text-input';
import { PlayersFilterDropdown } from './action-bar/players-filter-dropdown';

export function PlayersActionBar() {
  return (
    <header className="flex shrink-0 flex-wrap items-center justify-between gap-12">
      <div className="flex items-baseline gap-12">
        <h1 className="text-subtitle/tight font-semibold tracking-tight text-gray-900">
          <Trans context="Tooltip">Players</Trans>
        </h1>
        <p className="text-caption text-gray-600">
          <Trans>Double-click any player to inspect stats</Trans>
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-8">
        <RefreshPlayersButton />
        <PlayersFilterDropdown />
        <PlayersColumnsVisibility />
        <FuzzySearchTextInput />
      </div>
    </header>
  );
}
