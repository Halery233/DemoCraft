import { sharePendingRequest } from 'csdm/node/download/share-pending-request';
import { fetchLastValveMatches } from 'csdm/node/valve-match/fetch-last-valve-matches';
import { getErrorCodeFromError } from 'csdm/server/get-error-code-from-error';
import { ServerPushMessageName } from 'csdm/server/messages/server-push-message-name';
import { server } from 'csdm/server/server';

// Boiler identifies the active Steam account only after connecting. Share the entire refresh,
// including the push notifications, across manual refresh and automatic download.
const fetchCurrentSession = sharePendingRequest(async () => {
  server.sendPushMessage({ name: ServerPushMessageName.FetchLastValveMatchesStart });
  try {
    const matches = await fetchLastValveMatches((steamId) => {
      server.sendPushMessage({
        name: ServerPushMessageName.FetchLastValveMatchesSteamIdDetected,
        payload: steamId,
      });
    });
    server.sendPushMessage({ name: ServerPushMessageName.FetchLastValveMatchesSuccess, payload: matches });
    return matches;
  } catch (error) {
    logger.error('Error while fetching last Valve matches', error);
    server.sendPushMessage({
      name: ServerPushMessageName.FetchLastValveMatchesError,
      payload: getErrorCodeFromError(error),
    });
    return undefined;
  }
});

export function refreshValveMatches() {
  return fetchCurrentSession('current');
}
