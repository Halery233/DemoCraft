import { useEffect, useState } from 'react';
import { isBlankString } from 'csdm/common/string/is-empty-string';
import type { PlayerProfile } from 'csdm/common/types/player-profile';
import { RendererClientMessageName } from 'csdm/server/messages/renderer-client-message-name';
import { useWebSocketClient } from 'csdm/ui/hooks/use-web-socket-client';
import { usePinnedPlayerSteamId } from 'csdm/ui/settings/use-pinned-player-steamid';
import { useValveState } from 'csdm/ui/downloads/valve/use-valve-state';
import { useFaceitState } from 'csdm/ui/downloads/faceit/use-faceit-state';
import { use5EPlayState } from 'csdm/ui/downloads/five-eplay/use-5eplay-state';
import { useSelector } from 'csdm/ui/store/use-selector';

const profileCache = new Map<string, PlayerProfile>();
const inflightRequests = new Map<string, Promise<PlayerProfile | null>>();

export type ActivePlayerIdentity = {
  steamId: string;
  isPinned: boolean;
  name: string | undefined;
  avatarUrl: string | undefined;
  profile: PlayerProfile | undefined;
};

export function useActivePlayerIdentity(): ActivePlayerIdentity {
  const client = useWebSocketClient();
  const pinnedSteamId = usePinnedPlayerSteamId();
  const valve = useValveState();
  const faceit = useFaceitState();
  const fiveEPlay = use5EPlayState();
  const storePlayer = useSelector((state) => state.player.player);

  const isPinned = !isBlankString(pinnedSteamId);
  const steamId = isPinned ? pinnedSteamId : (valve.currentSteamId ?? '');
  const cachedProfile = steamId ? profileCache.get(steamId) : undefined;
  const [fetchedProfile, setFetchedProfile] = useState<PlayerProfile | undefined>(undefined);

  useEffect(() => {
    if (isBlankString(steamId) || profileCache.has(steamId)) {
      return;
    }

    let cancelled = false;
    let request = inflightRequests.get(steamId);
    if (!request) {
      request = client
        .send({
          name: RendererClientMessageName.FetchPlayerStats,
          payload: {
            steamId,
            demoSources: [],
            games: [],
            demoTypes: [],
            ranking: 'all',
            gameModes: [],
            tagIds: [],
            maxRounds: [],
            startDate: undefined,
            endDate: undefined,
          },
        })
        .then((result) => {
          profileCache.set(steamId, result);
          return result;
        })
        .catch(() => null)
        .finally(() => {
          inflightRequests.delete(steamId);
        });
      inflightRequests.set(steamId, request);
    }

    void request.then((result) => {
      if (!cancelled && result) {
        setFetchedProfile(result);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [client, steamId]);

  const profile =
    storePlayer && storePlayer.steamId === steamId
      ? storePlayer
      : cachedProfile
        ? cachedProfile
        : fetchedProfile && fetchedProfile.steamId === steamId
          ? fetchedProfile
          : undefined;

  let valveName: string | undefined;
  let valveAvatar: string | undefined;
  if (steamId) {
    for (const match of valve.matches) {
      const found = match.players.find((p) => p.steamId === steamId);
      if (found) {
        valveName = found.name || undefined;
        valveAvatar = found.avatar || undefined;
        break;
      }
    }
  }

  const faceitAccount = faceit.accounts.find((a) => a.isCurrent) ?? faceit.accounts[0];
  const fiveEAccount = fiveEPlay.accounts.find((a) => a.isCurrent) ?? fiveEPlay.accounts[0];

  const name = profile?.name || valveName || faceitAccount?.nickname || fiveEAccount?.nickname;
  const avatarUrl = profile?.avatar || valveAvatar || faceitAccount?.avatarUrl || fiveEAccount?.avatarUrl;

  return {
    steamId,
    isPinned,
    name,
    avatarUrl,
    profile,
  };
}
