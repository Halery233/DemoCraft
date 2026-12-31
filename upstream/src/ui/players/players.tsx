import React, { useEffect, useRef } from 'react';
import { PlayersActionBar } from './action-bar';
import { useFetchPlayers } from './use-fetch-players';
import { PlayersTable } from './players-table';
import { PlayersTableProvider } from './table/players-table-provider';

export function Players() {
  const fetchPlayers = useFetchPlayers();
  const shouldFetchPlayers = useRef(true);

  useEffect(() => {
    if (shouldFetchPlayers.current) {
      shouldFetchPlayers.current = false;
      void fetchPlayers();
    }
  });

  return (
    <PlayersTableProvider>
      <div className="mx-auto flex min-h-0 w-full max-w-[1440px] flex-1 flex-col gap-12 overflow-hidden px-24 pt-8 pb-20">
        <PlayersActionBar />
        <PlayersTable />
      </div>
    </PlayersTableProvider>
  );
}
