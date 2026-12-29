import React from 'react';
import { Trans } from '@lingui/react/macro';
import type { FiveEPlayDownload } from 'csdm/common/download/download-types';
import { DownloadSource } from 'csdm/common/download/download-types';
import { DownloadDemoButton } from '../download-demo-button';
import { RevealDemoInExplorerButton } from '../reveal-demo-in-explorer-button';
import { SeeDemoButton } from 'csdm/ui/downloads/see-demo-button';
import { CopyDemoLinkButton } from 'csdm/ui/components/buttons/copy-demo-link-button';
import { useCurrent5EPlayMatch } from './use-current-5eplay-match';
import { FiveEPlayMatch } from './5eplay-match';
import { OpenLinkButton } from 'csdm/ui/components/buttons/open-link-button';
import { DownloadMatchShell } from '../download-match-shell';

function SeeOn5EplayButton() {
  const match = useCurrent5EPlayMatch();

  return (
    <OpenLinkButton url={match.url}>
      <Trans context="Button">See on 5EPlay</Trans>
    </OpenLinkButton>
  );
}

function DownloadButton() {
  const match = useCurrent5EPlayMatch();
  const download: FiveEPlayDownload = {
    game: match.game,
    demoUrl: match.demoUrl,
    fileName: match.id,
    matchId: match.id,
    source: DownloadSource['5EPlay'],
    match,
  };

  return <DownloadDemoButton status={match.downloadStatus} download={download} />;
}

export function FiveEPlayCurrentMatch() {
  const match = useCurrent5EPlayMatch();

  return (
    <DownloadMatchShell
      mapName={match.mapName}
      scoreLeft={match.teams[0]?.score ?? 0}
      scoreRight={match.teams[1]?.score ?? 0}
      date={match.date}
      durationSeconds={match.durationInSeconds}
      actions={
        <>
          <DownloadButton />
          <SeeDemoButton demoFileName={match.id} downloadStatus={match.downloadStatus} />
          <RevealDemoInExplorerButton demoFileName={match.id} downloadStatus={match.downloadStatus} />
          {match.demoUrl && <CopyDemoLinkButton link={match.demoUrl} />}
          <SeeOn5EplayButton />
        </>
      }
    >
      <FiveEPlayMatch match={match} />
    </DownloadMatchShell>
  );
}
