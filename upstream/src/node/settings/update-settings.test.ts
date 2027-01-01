import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { getSettings } from './get-settings';
import { initializeSettings } from './initialize-settings';
import { migrateSettings } from './migrate-settings';
import { resetSettings } from './reset-settings';
import { updateSettings } from './update-settings';

const discovery = vi.hoisted(() => vi.fn());
vi.mock('csdm/node/counter-strike/get-default-counter-strike-folders', () => ({
  getDefaultCs2Folders: discovery,
  getDefaultCsgoFolders: () => Promise.resolve([]),
}));

let dir: string;
let file: string;
vi.mock('./get-settings-file-path', () => ({ getSettingsFilePath: () => file }));

describe('settings update queue', () => {
  beforeEach(async () => {
    vi.stubGlobal('logger', { warn: vi.fn(), error: vi.fn() });
    dir = await mkdtemp(path.join(os.tmpdir(), 'democraft-settings-'));
    file = path.join(dir, 'settings.json');
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    await rm(dir, { recursive: true, force: true });
  });

  it('preserves simultaneous changes to different platform switches', async () => {
    const [, result] = await Promise.all([
      updateSettings({ download: { downloadValveDemosAtStartup: false } }),
      updateSettings({ download: { download5EPlayDemosInBackground: false } }),
    ]);
    expect(result.download).toMatchObject({
      downloadValveDemosAtStartup: false,
      download5EPlayDemosInBackground: false,
    });
    expect(await getSettings()).toEqual(JSON.parse(JSON.stringify(result)));
    expect(await readdir(dir)).toEqual(['settings.json']);
  });

  it('preserves edits made while automatic Steam directory detection is pending', async () => {
    const started = Promise.withResolvers<void>();
    const folders = Promise.withResolvers<string[]>();
    discovery.mockImplementationOnce(() => {
      started.resolve();
      return folders.promise;
    });
    const initializing = initializeSettings();
    await started.promise;
    await updateSettings(
      { download: { folderPath: 'chosen' }, folders: [{ path: 'chosen', includeSubFolders: true }] },
      { preserveSourceArray: true },
    );
    folders.resolve(['game', 'replays']);
    const settings = await initializing;
    expect(settings.download.folderPath).toBe('chosen');
    expect(settings.folders).toEqual([{ path: 'chosen', includeSubFolders: true }]);
  });

  it('does not overwrite a broken file with cached values and retries after repair', async () => {
    await updateSettings({ download: { folderPath: 'before' } });
    const valid = await readFile(file, 'utf8');
    const cached = await getSettings();
    cached.download.folderPath = 'mutated';
    await writeFile(file, '{');
    expect((await getSettings()).download.folderPath).toBe('before');
    await expect(updateSettings({ download: { folderPath: 'lost' } })).rejects.toThrow();
    expect(await readFile(file, 'utf8')).toBe('{');
    await writeFile(file, valid);
    await updateSettings({ download: { folderPath: 'after' } });
    expect((await getSettings()).download.folderPath).toBe('after');
  });

  it('backs up malformed settings before recovery and leaves fresh initialization to migrations', async () => {
    await getSettings();
    expect(await readdir(dir)).toEqual([]);
    await writeFile(file, 'invalid');
    const settings = await migrateSettings();
    const backup = (await readdir(dir)).find((name) => name.startsWith('settings.json.invalid-'));
    expect(await readFile(path.join(dir, backup!), 'utf8')).toBe('invalid');
    expect((await getSettings()).schemaVersion).toBe(settings.schemaVersion);
  });

  it('keeps the latest database when resetting and recovers a lock left by an exited process', async () => {
    await mkdir(file + '.lock');
    await writeFile(path.join(file + '.lock', '1073741824-abcdef'), '');
    await updateSettings({ database: { port: 6543 } });
    await resetSettings();
    expect((await getSettings()).database.port).toBe(6543);
    expect(await readdir(dir)).toEqual(['settings.json']);
  });

  it('keeps all changes from two independent Node processes', async () => {
    const lock = new URL('./settings-lock.ts', import.meta.url).href;
    const atomic = new URL('../filesystem/write-json-atomically.ts', import.meta.url).href;
    const script = `
      import { withSettingsLock } from '${lock}';
      import { writeJsonAtomically } from '${atomic}';
      import { readFile } from 'node:fs/promises';
      import { setTimeout } from 'node:timers/promises';
      const [file,field] = process.argv.slice(1);
      for (let i=0;i<20;i++) {
        await withSettingsLock(file, async () => {
          const value = JSON.parse(await readFile(file,'utf8'));
          await setTimeout(3);
          value[field]++;
          await writeJsonAtomically(file,value);
        });
      }
    `;
    await writeFile(file, JSON.stringify({ a: 0, b: 0 }));
    await Promise.all(
      ['a', 'b'].map((field) =>
        promisify(execFile)(process.execPath, ['--input-type=module', '-e', script, file, field], {
          windowsHide: true,
        }),
      ),
    );
    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ a: 20, b: 20 });
    expect(await readdir(dir)).toEqual(['settings.json']);
  });
});
