import React from 'react';
import { Trans } from '@lingui/react/macro';
import { useWebSocketClient } from 'csdm/ui/hooks/use-web-socket-client';
import { ActionBar as CommonActionBar } from 'csdm/ui/components/action-bar';
import { RefreshButton } from 'csdm/ui/components/buttons/refresh-button';
import { CounterStrikeRunningDialog } from 'csdm/ui/components/dialogs/counter-strike-running-dialog';
import { Status } from 'csdm/common/types/status';
import { RendererClientMessageName } from 'csdm/server/messages/renderer-client-message-name';
import { RevealDownloadFolderInExplorerButton } from '../reveal-download-folder-in-explorer-button';
import { DownloadDemoFromShareCodeButton } from '../download-demo-from-share-code-button';
import { useMatches } from './use-matches';
import { useStatus } from './use-status';
import { buildDownloadFromValveMatch } from '../../../common/download/build-download-from-valve-match';
import { DownloadDemosButton } from '../download-demos-button';
import { useIsCsRunning } from 'csdm/ui/hooks/use-is-cs-running';
import { useDialog } from 'csdm/ui/components/dialogs/use-dialog';
import { useValveState } from './use-valve-state';

function RefreshMatchesButton() {
  const client = useWebSocketClient();
  const { status, isRefreshing } = useValveState();
  const isDisabled = status === Status.Loading || isRefreshing;
  const isCsRunning = useIsCsRunning();
  const { showDialog } = useDialog();

  const fetchLastMatches = async () => {
    await client.send({
      name: RendererClientMessageName.FetchLastValveMatches,
    });
  };

  const onClick = async () => {
    const csIsRunning = await isCsRunning();
    if (csIsRunning) {
      showDialog(<CounterStrikeRunningDialog onConfirmClick={fetchLastMatches} />);
    } else {
      await fetchLastMatches();
    }
  };

  return <RefreshButton onClick={onClick} isDisabled={isDisabled} />;
}

function DownloadAllButton() {
  const matches = useMatches();
  const status = useStatus();
  const downloads = matches.map((match) => {
    return buildDownloadFromValveMatch(match);
  });

  return <DownloadDemosButton downloads={downloads} loadingStatus={status} />;
}

export function ActionBar() {
  const { isFromCache, isRefreshing, refreshedCount } = useValveState();

  return (
    <CommonActionBar
      start={
        <>
          <RefreshMatchesButton />
          <DownloadAllButton />
          <RevealDownloadFolderInExplorerButton />
          <DownloadDemoFromShareCodeButton />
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
