import React, { useEffect } from 'react';
import { Trans } from '@lingui/react/macro';
import { Status } from 'csdm/common/types/status';
import { Message } from 'csdm/ui/components/message';
import { DownloadsFolderRequired } from '../downloads-folder-required';
import { useDownloadFolderPath } from '../../settings/downloads/use-download-folder-path';
import { ErrorCode } from 'csdm/common/error-code';
import { use5EPlayState } from './use-5eplay-state';
import { useFetchLast5EPlayMatches } from './use-fetch-last-5eplay-matches';
import { useCurrent5EPlayAccount } from './use-current-5eplay-account';
import { No5EPlayAccount } from './no-5eplay-account';
import { FiveEPlayDownloadSidebar } from './5eplay-download-sidebar';
import { FiveEPlayCurrentMatch } from './5eplay-current-match';
import { FiveEPlayActionBar } from './5eplay-action-bar';

export function FiveEPlayLastMatchesLoader() {
  const fetchLastMatches = useFetchLast5EPlayMatches();
  const { status, errorCode, matches, isRefreshing } = use5EPlayState();
  const currentAccount = useCurrent5EPlayAccount();
  const downloadFolderPath = useDownloadFolderPath();

  useEffect(() => {
    if (currentAccount === undefined || downloadFolderPath === undefined || isRefreshing) {
      return;
    }
    if (status === Status.Idle && matches.length === 0) {
      void fetchLastMatches();
    }
  }, [status, matches.length, currentAccount, downloadFolderPath, isRefreshing, fetchLastMatches]);

  if (downloadFolderPath === undefined) {
    return <DownloadsFolderRequired />;
  }

  if (currentAccount === undefined) {
    return <No5EPlayAccount />;
  }

  if (matches.length > 0) {
    return (
      <div className="mx-auto flex w-full max-w-[1640px] flex-1 overflow-hidden">
        <FiveEPlayDownloadSidebar />
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <FiveEPlayActionBar />
          <FiveEPlayCurrentMatch />
        </div>
      </div>
    );
  }

  if (status === Status.Loading) {
    return <Message message={<Trans>Fetching last matches…</Trans>} />;
  }

  if (status === Status.Error) {
    switch (errorCode) {
      case ErrorCode.FiveEPlayApiInvalidRequest:
        return <Message message={<Trans>Invalid request.</Trans>} />;
      case ErrorCode.FiveEPlayApiError:
        return <Message message={<Trans>The API returned an error, please re-try later.</Trans>} />;
      default:
        return <Message message={<Trans>An error occurred.</Trans>} />;
    }
  }

  return <Message message={<Trans>No matches found for the current account.</Trans>} />;
}
