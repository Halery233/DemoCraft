import { fetchDownloadedMatchIds } from 'csdm/node/database/download-history/fetch-download-histories';
import { getSettings } from 'csdm/node/settings/get-settings';
import type { DownloadSettings } from 'csdm/node/settings/settings';
import { downloadLastValveMatches } from './download-last-valve-matches';
import { isCounterStrikeRunning } from 'csdm/node/counter-strike/is-counter-strike-running';
import { downloadLastFaceitMatches } from 'csdm/node/faceit/download-last-faceit-matches';
import { deleteOldDownloadHistories } from 'csdm/node/database/download-history/delete-old-download-histories';
import { downloadLast5EPlayMatches } from 'csdm/node/5eplay/download-last-5eplay-matches';
import { downloadLastRenownMatches } from 'csdm/node/renown/download-last-renown-matches';
import { MainServerMessageName } from 'csdm/server/messages/main-server-message-name';
import { server } from 'csdm/server/server';

const platforms = [
  { key: 'Valve', fetch: downloadLastValveMatches, notification: MainServerMessageName.DownloadValveDemoStarted },
  { key: 'Faceit', fetch: downloadLastFaceitMatches, notification: MainServerMessageName.DownloadFaceitDemoStarted },
  { key: '5EPlay', fetch: downloadLast5EPlayMatches, notification: MainServerMessageName.Download5EPlayDemoStarted },
  { key: 'Renown', fetch: downloadLastRenownMatches, notification: MainServerMessageName.DownloadRenownDemosStarted },
] as const;

export function hasBackgroundDownloads(download: DownloadSettings) {
  return platforms.some(({ key }) => download[`download${key}DemosInBackground`]);
}

export async function downloadEnabledPlatforms(download: DownloadSettings, trigger: 'AtStartup' | 'InBackground') {
  const enabled = platforms.filter(({ key }) => download[`download${key}Demos${trigger}`]);
  if (enabled.length === 0) {
    return;
  }
  const downloadedMatchIds = await fetchDownloadedMatchIds();
  await Promise.all(
    enabled.map(async ({ key, fetch, notification }) => {
      try {
        if (trigger === 'AtStartup' && key === 'Valve' && (await isCounterStrikeRunning())) {
          return;
        }
        const added = await fetch(downloadedMatchIds);
        if (trigger === 'InBackground' && added.length > 0) {
          server.sendMessageToMainProcess({ name: notification, payload: added.length });
        }
      } catch (error) {
        logger.error(`Automatic download failed for ${key}`, error);
      }
    }),
  );
}

export async function downloadLastMatchesIfNecessary() {
  const [settings] = await Promise.all([getSettings(), deleteOldDownloadHistories()]);
  await downloadEnabledPlatforms(settings.download, 'AtStartup');
}
