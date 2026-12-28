import path from 'node:path';
import fs from 'fs-extra';
import { DownloadStatus } from 'csdm/common/types/download-status';
import { isDownloadLinkExpired } from 'csdm/node/download/is-download-link-expired';

const DEMO_GENERATING_WINDOW_MS = 20 * 60 * 1000;

export async function getDownloadStatus(
  downloadFolderPath: string | undefined,
  matchId: string | number,
  demoUrl: string,
  finishedAtMs?: number,
) {
  if (downloadFolderPath !== undefined) {
    const demoPath = path.join(downloadFolderPath, `${matchId}.dem`);
    const demoExists = await fs.pathExists(demoPath);
    if (demoExists) {
      return DownloadStatus.Downloaded;
    }
  }

  const isRecentlyFinished = finishedAtMs !== undefined && Date.now() - finishedAtMs < DEMO_GENERATING_WINDOW_MS;
  if (!demoUrl) {
    return isRecentlyFinished ? DownloadStatus.Generating : DownloadStatus.Expired;
  }

  const downloadLinkExpired = await isDownloadLinkExpired(demoUrl);
  if (downloadLinkExpired) {
    return isRecentlyFinished ? DownloadStatus.Generating : DownloadStatus.Expired;
  }

  return DownloadStatus.NotDownloaded;
}
