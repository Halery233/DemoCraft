import React from 'react';
import { Trans } from '@lingui/react/macro';
import { ActionBar as CommonActionBar } from 'csdm/ui/components/action-bar';
import { Status } from 'csdm/common/types/status';
import type { SelectOption } from 'csdm/ui/components/inputs/select';
import { RefreshButton } from 'csdm/ui/components/buttons/refresh-button';
import { useCurrentFaceitAccount } from './use-current-faceit-account';
import { useFaceitAccounts } from './use-faceit-accounts';
import { Select } from 'csdm/ui/components/inputs/select';
import { useUpdateCurrentFaceitAccount } from './use-update-current-faceit-account';
import { useFetchLastFaceitMatches } from './use-fetch-last-faceit-matches';
import { useFaceitStatus } from './use-faceit-status';
import { useFaceitState } from './use-faceit-state';
import { Button } from 'csdm/ui/components/buttons/button';
import { useDownloadFolderPath } from 'csdm/ui/settings/downloads/use-download-folder-path';

function AccountSelect() {
  const status = useFaceitStatus();
  const isDisabled = status === Status.Loading || status === Status.Idle;
  const accounts = useFaceitAccounts();
  const currentAccount = useCurrentFaceitAccount();
  const updateCurrentFaceitAccount = useUpdateCurrentFaceitAccount();
  const options: SelectOption[] = accounts.map((account) => {
    return {
      value: account.id,
      label: account.nickname,
    };
  });

  const onChange = async (accountId: string) => {
    await updateCurrentFaceitAccount(accountId);
  };

  if (accounts.length === 0) {
    return null;
  }

  return <Select options={options} value={currentAccount?.id} onChange={onChange} isDisabled={isDisabled} />;
}

function RefreshMatchesButton() {
  const fetchLastFaceitMatches = useFetchLastFaceitMatches();
  const { status, isRefreshing } = useFaceitState();
  const isDisabled = status === Status.Loading || isRefreshing;

  return <RefreshButton onClick={fetchLastFaceitMatches} isDisabled={isDisabled} />;
}

export function ActionBar() {
  const { isFromCache, isRefreshing, refreshedCount } = useFaceitState();
  const downloadFolderPath = useDownloadFolderPath();

  return (
    <CommonActionBar
      start={
        <>
          <RefreshMatchesButton />
          <Button onClick={() => void window.csdm.openFaceitBrowser({ downloadFolderPath })}>
            <Trans>Sign in to FACEIT</Trans>
          </Button>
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
