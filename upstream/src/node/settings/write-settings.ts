import { copyFile, constants, readFile } from 'node:fs/promises';
import { writeJsonAtomically } from 'csdm/node/filesystem/write-json-atomically';
import { defaultSettings } from './default-settings';
import { getSettingsFilePath } from './get-settings-file-path';
import { withSettingsLock } from './settings-lock';
import type { Settings } from './settings';

export async function readSettingsFile(file: string): Promise<Settings | undefined> {
  try {
    const parsed: Settings = JSON.parse(await readFile(file, 'utf8'));
    if (!parsed?.ui || !parsed.download || !Array.isArray(parsed.folders) || !Number.isInteger(parsed.schemaVersion)) {
      throw new SyntaxError('Invalid settings document');
    }
    return parsed;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
}

type Change = (settings: Settings, fresh: boolean) => Settings | undefined | Promise<Settings | undefined>;
let pending = Promise.resolve();

// All processes must reread the file under the lock. Never merge a patch into a cached fallback.
export function changeSettings(change: Change, recoverInvalid = false) {
  const file = getSettingsFilePath();
  const operation = pending.then(() =>
    withSettingsLock(file, async () => {
      let current: Settings | undefined;
      try {
        current = await readSettingsFile(file);
      } catch (error) {
        if (!recoverInvalid || !(error instanceof SyntaxError)) throw error;
        const backup = file + '.invalid-' + Date.now();
        await copyFile(file, backup, constants.COPYFILE_EXCL);
        logger.warn('Invalid settings backed up to ' + backup);
      }
      const settings = current ?? structuredClone(defaultSettings);
      const next = await change(settings, !current);
      if (next || !current) await writeJsonAtomically(file, next ?? settings, 2);
      return next ?? settings;
    }),
  );
  pending = operation.then(
    () => undefined,
    () => undefined,
  );
  return operation;
}
