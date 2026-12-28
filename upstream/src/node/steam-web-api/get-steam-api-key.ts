import { getSettings } from 'csdm/node/settings/get-settings';

export function isValidSteamApiKey(key: unknown): key is string {
  return typeof key === 'string' && key !== '' && key !== 'undefined' && key !== 'null' && /^[a-zA-Z0-9]+$/.test(key);
}

export async function getSteamApiKey() {
  const { steamApiKey } = await getSettings();
  if (isValidSteamApiKey(steamApiKey)) {
    return steamApiKey;
  }

  const rawKeys = process.env.STEAM_API_KEYS;
  if (typeof rawKeys !== 'string' || !rawKeys || rawKeys === 'undefined') {
    return '';
  }

  const keys = rawKeys.split(',').filter((key) => isValidSteamApiKey(key));
  if (keys.length === 0) {
    return '';
  }

  return keys[Math.floor(Math.random() * keys.length)];
}
