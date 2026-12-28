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
    <div className="flex flex-1 flex-col overflow-auto">
      <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-12 p-16">
        <div className="flex flex-wrap items-center justify-between gap-8 rounded-12 bg-gray-75 px-16 py-10">
          <div className="flex items-center gap-8">
            <h2 className="text-subtitle text-gray-900">{match.mapName}</h2>
            <span className="text-body-strong text-gray-600 tabular-nums">
              {match.teams[0]?.score ?? 0} : {match.teams[1]?.score ?? 0}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-8">
            <DownloadButton />
            <SeeDemoButton demoFileName={match.id} downloadStatus={match.downloadStatus} />
            <RevealDemoInExplorerButton demoFileName={match.id} downloadStatus={match.downloadStatus} />
            {match.demoUrl && <CopyDemoLinkButton link={match.demoUrl} />}
            <SeeOn5EplayButton />
          </div>
        </div>
        <FiveEPlayMatch match={match} />
      </div>
    </div>
  );
}
