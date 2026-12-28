import React from 'react';
import { Trans } from '@lingui/react/macro';
import { ActionBar as CommonActionBar } from 'csdm/ui/components/action-bar';
import { Status } from 'csdm/common/types/status';
import type { SelectOption } from 'csdm/ui/components/inputs/select';
import { RefreshButton } from 'csdm/ui/components/buttons/refresh-button';
import { RevealDownloadFolderInExplorerButton } from '../reveal-download-folder-in-explorer-button';
import { Select } from 'csdm/ui/components/inputs/select';
import { DownloadDemosButton } from '../download-demos-button';
import { DownloadSource } from 'csdm/common/download/download-types';
import type { FiveEPlayDownload } from 'csdm/common/download/download-types';
import { use5EPlayState } from './use-5eplay-state';
import { use5EPlayAccounts } from './use-5eplay-accounts';
import { useCurrent5EPlayAccount } from './use-current-5eplay-account';
import { useUpdateCurrent5EPlayAccount } from './use-update-current-5eplay-account';
import { useFetchLast5EPlayMatches } from './use-fetch-last-5eplay-matches';

function AccountSelect() {
  const { status } = use5EPlayState();
  const isDisabled = status === Status.Loading || status === Status.Idle;
  const accounts = use5EPlayAccounts();
  const currentAccount = useCurrent5EPlayAccount();
  const updateCurrentAccount = useUpdateCurrent5EPlayAccount();
  const options: SelectOption[] = accounts.map((account) => {
    return {
      value: account.id,
      label: account.nickname,
    };
  });

  const onChange = async (accountId: string) => {
    await updateCurrentAccount(accountId);
  };

  if (accounts.length === 0) {
    return null;
  }

  return <Select options={options} value={currentAccount?.id} onChange={onChange} isDisabled={isDisabled} />;
}

function RefreshMatchesButton() {
  const fetchLastMatches = useFetchLast5EPlayMatches();
  const { status, isRefreshing } = use5EPlayState();
  const isDisabled = status === Status.Loading || isRefreshing;

  return <RefreshButton onClick={fetchLastMatches} isDisabled={isDisabled} />;
}

function DownloadAllButton() {
  const { status, matches } = use5EPlayState();
  const downloads: FiveEPlayDownload[] = matches.map((match) => {
    return {
      demoUrl: match.demoUrl,
      fileName: match.id,
      game: match.game,
      match: match,
      matchId: match.id,
      source: DownloadSource['5EPlay'],
    };
  });

  return <DownloadDemosButton downloads={downloads} loadingStatus={status} />;
}

export function FiveEPlayActionBar() {
  const { isFromCache, isRefreshing, refreshedCount } = use5EPlayState();

  return (
    <CommonActionBar
      start={
        <>
          <RefreshMatchesButton />
          <DownloadAllButton />
          <RevealDownloadFolderInExplorerButton />
          <AccountSelect />
        </>
      }
      end={
        isRefreshing ? (
          <span className="rounded-6 bg-blue-600/12 px-10 py-4 text-caption text-blue-600">
            <Trans>Refreshing in background…</Trans>
          </span>
        ) : refreshedCount !== undefined ? (
          <span className="rounded-6 bg-green-400/15 px-10 py-4 text-caption text-green-700 tabular-nums">
            <Trans>Refreshed ({refreshedCount} matches)</Trans>
          </span>
        ) : isFromCache ? (
          <span className="rounded-6 bg-gray-100 px-10 py-4 text-caption text-gray-600">
            <Trans>Showing cached matches. Click Refresh to fetch latest matches.</Trans>
          </span>
        ) : undefined
      }
    />
  );
}
