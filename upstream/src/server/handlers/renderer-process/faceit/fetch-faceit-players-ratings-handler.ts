import { getFaceitApiKey } from 'csdm/node/faceit-web-api/get-faceit-api-key';

export type FaceitPlayerRating = {
  level: number;
  elo: number;
};

type FaceitPlayerDTO = {
  games?: {
    cs2?: {
      skill_level?: number;
      faceit_elo?: number;
    };
    csgo?: {
      skill_level?: number;
      faceit_elo?: number;
    };
  };
};

const ratingCache = new Map<string, FaceitPlayerRating | null>();

async function lookupFaceitRating(playerIdOrSteamId: string, apiKey: string): Promise<FaceitPlayerRating | null> {
  if (ratingCache.has(playerIdOrSteamId)) {
    return ratingCache.get(playerIdOrSteamId) ?? null;
  }

  const isSteamId = /^\d{17}$/.test(playerIdOrSteamId);
  const url = isSteamId
    ? `https://open.faceit.com/data/v4/players?game=cs2&game_player_id=${encodeURIComponent(playerIdOrSteamId)}`
    : `https://open.faceit.com/data/v4/players/${encodeURIComponent(playerIdOrSteamId)}`;

  try {
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
      },
    });
    if (!response.ok) {
      ratingCache.set(playerIdOrSteamId, null);
      return null;
    }
    const data = (await response.json()) as FaceitPlayerDTO;
    const gameData = data.games?.cs2 ?? data.games?.csgo;
    if (gameData && typeof gameData.skill_level === 'number' && typeof gameData.faceit_elo === 'number') {
      const rating: FaceitPlayerRating = {
        level: gameData.skill_level,
        elo: gameData.faceit_elo,
      };
      ratingCache.set(playerIdOrSteamId, rating);
      return rating;
    }
  } catch (error) {
    logger.warn(`Failed to fetch FACEIT rating for ${playerIdOrSteamId}`);
    logger.warn(error);
  }

  ratingCache.set(playerIdOrSteamId, null);
  return null;
}

export async function fetchFaceitPlayersRatingsHandler(
  ids: string[],
): Promise<Record<string, FaceitPlayerRating | null>> {
  const uniqueIds = [...new Set(ids.filter((id) => typeof id === 'string' && id.trim().length > 0))];
  if (uniqueIds.length === 0) {
    return {};
  }

  let apiKey: string;
  try {
    apiKey = await getFaceitApiKey();
  } catch {
    return {};
  }

  const entries = await Promise.all(uniqueIds.map(async (id) => [id, await lookupFaceitRating(id, apiKey)] as const));
  return Object.fromEntries(entries);
}
