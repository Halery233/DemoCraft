import { getSettings } from 'csdm/node/settings/get-settings';

export async function getFaceitApiKey(): Promise<string> {
  const { faceitApiKey } = await getSettings();
  if (faceitApiKey !== '') {
    return faceitApiKey;
  }

  const envKey = process.env.FACEIT_API_KEY;
  if (typeof envKey !== 'string' || !envKey || envKey === 'undefined' || envKey === 'null') {
    return '';
  }

  return envKey;
}
