import { DownloadStatus } from 'csdm/common/types/download-status';
import { downloadDemoQueue } from 'csdm/server/download-queue';
import { buildDownloadFromValveMatch } from 'csdm/common/download/build-download-from-valve-match';
import { refreshValveMatches } from './refresh-valve-matches';

export async function downloadLastValveMatches(downloadedMatchIds: ReadonlySet<string>) {
  const matches = await refreshValveMatches();
  if (!matches) return [];
  const downloads = matches
    .filter((match) => match.downloadStatus === DownloadStatus.NotDownloaded && !downloadedMatchIds.has(match.id))
    .map(buildDownloadFromValveMatch);
  return downloadDemoQueue.addDownloads(downloads);
}
