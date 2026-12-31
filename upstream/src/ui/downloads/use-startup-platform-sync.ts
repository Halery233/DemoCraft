import { useEffect } from 'react';
import { useDownloadFolderPath } from 'csdm/ui/settings/downloads/use-download-folder-path';
import { useCurrentFaceitAccount } from './faceit/use-current-faceit-account';
import { useFetchLastFaceitMatches } from './faceit/use-fetch-last-faceit-matches';
import { useFaceitState } from './faceit/use-faceit-state';
import { useCurrent5EPlayAccount } from './five-eplay/use-current-5eplay-account';
import { useFetchLast5EPlayMatches } from './five-eplay/use-fetch-last-5eplay-matches';
import { use5EPlayState } from './five-eplay/use-5eplay-state';
import { useValveState } from './valve/use-valve-state';
import { useWebSocketClient } from 'csdm/ui/hooks/use-web-socket-client';
import { RendererClientMessageName } from 'csdm/server/messages/renderer-client-message-name';

const syncedSessionKeys = new Set<string>();

export function useStartupPlatformSync() {
  const downloadFolderPath = useDownloadFolderPath();
  const client = useWebSocketClient();

  const valve = useValveState();
  const faceit = useFaceitState();
  const faceitAccount = useCurrentFaceitAccount();
  const fetchFaceit = useFetchLastFaceitMatches();

  const fiveEPlay = use5EPlayState();
  const fiveEAccount = useCurrent5EPlayAccount();
  const fetchFiveEPlay = useFetchLast5EPlayMatches();

  // Auto-sync FACEIT once per account per app session
  useEffect(() => {
    if (!downloadFolderPath || !faceitAccount || faceit.isRefreshing) {
      return;
    }
    const key = `faceit:${faceitAccount.id}`;
    if (syncedSessionKeys.has(key)) {
      return;
    }
    syncedSessionKeys.add(key);
    void fetchFaceit();
  }, [downloadFolderPath, faceitAccount, faceit.isRefreshing, fetchFaceit]);

  // Auto-sync 5EPlay once per account per app session
  useEffect(() => {
    if (!downloadFolderPath || !fiveEAccount || fiveEPlay.isRefreshing) {
      return;
    }
    const key = `5eplay:${fiveEAccount.id}`;
    if (syncedSessionKeys.has(key)) {
      return;
    }
    syncedSessionKeys.add(key);
    void fetchFiveEPlay();
  }, [downloadFolderPath, fiveEAccount, fiveEPlay.isRefreshing, fetchFiveEPlay]);

  // Silently refresh Valve once per session if user has previously fetched Valve matches
  useEffect(() => {
    if (!downloadFolderPath || valve.matches.length === 0 || valve.isRefreshing) {
      return;
    }
    const key = 'valve';
    if (syncedSessionKeys.has(key)) {
      return;
    }
    syncedSessionKeys.add(key);
    void client
      .send({
        name: RendererClientMessageName.FetchLastValveMatches,
      })
      .catch(() => {
        // Ignore silent startup Valve fetch errors (e.g. Steam not running)
      });
  }, [client, downloadFolderPath, valve.isRefreshing, valve.matches.length]);
}
