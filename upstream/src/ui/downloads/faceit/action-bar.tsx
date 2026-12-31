import React from 'react';
import { Trans } from '@lingui/react/macro';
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
import { DownloadPlatformToolbar } from '../download-platform-toolbar';
import { useFaceitSessionStatus } from './use-faceit-session-status';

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
  const { signedIn } = useFaceitSessionStatus();

  return (
    <DownloadPlatformToolbar
      left={
        <>
          <AccountSelect />
          <Button onClick={() => void window.csdm.openFaceitBrowser({ downloadFolderPath })}>
            <span
              className={signedIn ? 'size-8 rounded-full bg-green-500' : 'size-8 rounded-full bg-orange-400'}
              aria-hidden="true"
            />
            {signedIn ? <Trans>FACEIT signed in</Trans> : <Trans>Sign in to FACEIT</Trans>}
          </Button>
        </>
      }
      right={<RefreshMatchesButton />}
      isRefreshing={isRefreshing}
      isFromCache={isFromCache}
      refreshedCount={refreshedCount}
    />
  );
}
