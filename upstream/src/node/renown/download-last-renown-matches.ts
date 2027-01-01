import { DownloadStatus } from 'csdm/common/types/download-status';
import { downloadDemoQueue } from 'csdm/server/download-queue';
import { DownloadSource } from 'csdm/common/download/download-types';
import { fetchCurrentRenownAccount } from '../database/renown-account/fetch-current-renown-account';
import { fetchLastRenownMatches } from './fetch-last-renown-matches';

export async function downloadLastRenownMatches(downloadedMatchIds: ReadonlySet<string>) {
  const currentAccount = await fetchCurrentRenownAccount();
  if (!currentAccount) {
    return [];
  }

  const matches = await fetchLastRenownMatches(currentAccount.id);
  const matchesToDownload = matches.filter((match) => {
    return match.downloadStatus === DownloadStatus.NotDownloaded && !downloadedMatchIds.has(match.id);
  });
  const downloads = matchesToDownload.map((match) => {
    return {
      matchId: match.id,
      game: match.game,
      demoUrl: match.demoUrl,
      fileName: match.id,
      source: DownloadSource.Renown,
      match,
    };
  });

  const downloadsAdded = await downloadDemoQueue.addDownloads(downloads);

  return downloadsAdded;
}
