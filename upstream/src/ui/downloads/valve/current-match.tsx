import React from 'react';
import { CopyShareCodeButton } from 'csdm/ui/components/buttons/copy-share-code-button';
import { useDispatch } from 'csdm/ui/store/use-dispatch';
import type { ValvePlayer } from 'csdm/common/types/valve-match';
import { ValveMatchOverview } from 'csdm/ui/components/valve-match/valve-match-overview';
import { useSelectedMatch } from './use-selected-match';
import { MatchDownloadDemoButton } from './download-demo-button';
import { steamIdSelected } from './valve-actions';
import { RevealDemoInExplorerButton } from '../reveal-demo-in-explorer-button';
import { SeeDemoButton } from '../see-demo-button';
import { useGetDownloadedDemoPath } from 'csdm/ui/downloads/use-get-downloaded-demo-path';
import { DownloadStatus } from 'csdm/common/types/download-status';
import { useSelectedPlayer } from './use-selected-player';
import { CopyDemoLinkButton } from 'csdm/ui/components/buttons/copy-demo-link-button';

export function CurrentMatch() {
  const match = useSelectedMatch();
  const dispatch = useDispatch();
  const downloadedDemoPath = useGetDownloadedDemoPath(match.name);
  const demoPath = match.downloadStatus === DownloadStatus.Downloaded ? downloadedDemoPath : undefined;
  const selectedPlayer = useSelectedPlayer();

  const onPlayerSelected = (player: ValvePlayer) => {
    dispatch(
      steamIdSelected({
        steamId: player.steamId,
      }),
    );
  };

  return (
    <div className="flex flex-1 flex-col overflow-auto p-16">
      <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-12">
        <div className="flex flex-wrap items-center justify-between gap-8 rounded-12 bg-gray-75 px-16 py-10">
          <div className="flex items-center gap-8">
            <h2 className="text-subtitle text-gray-900">{match.mapName}</h2>
            <span className="text-body-strong text-gray-600 tabular-nums">
              {match.scoreTeamStartedCT} : {match.scoreTeamStartedT}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-8">
            <MatchDownloadDemoButton />
            <SeeDemoButton demoFileName={match.name} downloadStatus={match.downloadStatus} />
            <RevealDemoInExplorerButton demoFileName={match.name} downloadStatus={match.downloadStatus} />
            {match.demoUrl && <CopyDemoLinkButton link={match.demoUrl} />}
            <CopyShareCodeButton shareCode={match.sharecode} />
          </div>
        </div>
        <ValveMatchOverview
          match={match}
          demoPath={demoPath}
          selectedPlayer={selectedPlayer}
          onPlayerSelected={onPlayerSelected}
        />
      </div>
    </div>
  );
}
