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
import { DownloadMatchShell } from '../download-match-shell';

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
    <DownloadMatchShell
      mapName={match.mapName}
      scoreLeft={match.scoreTeamStartedCT}
      scoreRight={match.scoreTeamStartedT}
      date={match.date}
      durationSeconds={match.durationInSeconds}
      actions={
        <>
          <MatchDownloadDemoButton />
          <SeeDemoButton demoFileName={match.name} downloadStatus={match.downloadStatus} />
          <RevealDemoInExplorerButton demoFileName={match.name} downloadStatus={match.downloadStatus} />
          {match.demoUrl && <CopyDemoLinkButton link={match.demoUrl} />}
          <CopyShareCodeButton shareCode={match.sharecode} />
        </>
      }
    >
      <ValveMatchOverview
        match={match}
        demoPath={demoPath}
        selectedPlayer={selectedPlayer}
        onPlayerSelected={onPlayerSelected}
      />
    </DownloadMatchShell>
  );
}
