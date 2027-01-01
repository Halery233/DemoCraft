import { defaultSettings } from './default-settings';
import { changeSettings } from './write-settings';

export async function resetSettings() {
  await changeSettings(
    (current) => ({
      ...defaultSettings,
      database: current.database ?? defaultSettings.database,
    }),
    true,
  );
}
