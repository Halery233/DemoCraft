import { mkdir, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';
import { storeStudioJson, timelineFile, withProjectLock } from './studio-files';

describe('studio project files', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'democraft-project-'));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('leaves the last good document intact on serialization failure and allows retry', async () => {
    const file = path.join(dir, 'editor-project.json');
    await storeStudioJson(file, { name: 'old' });
    await expect(withProjectLock(dir, () => storeStudioJson(file, { invalid: 1n }))).rejects.toThrow();
    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ name: 'old' });
    await withProjectLock(dir, () => storeStudioJson(file, { name: 'new' }));
    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ name: 'new' });
    expect(await readdir(dir)).toEqual(['editor-project.json']);
  });

  it('serializes saves and deletion without recreating a deleted project', async () => {
    const project = path.join(dir, 'project');
    const legacy = path.join(dir, 'legacy');
    await mkdir(project);
    const save = () =>
      withProjectLock(project, async () => storeStudioJson(await timelineFile(project, legacy), { version: 1 }));
    const first = save();
    const deletion = withProjectLock(project, () => rm(project, { recursive: true }));
    const late = expect(save()).rejects.toMatchObject({ code: 'ENOENT' });
    await Promise.all([first, deletion, late]);
    expect(await readdir(dir)).toEqual([]);
    await mkdir(legacy);
    await save();
    expect(await readdir(legacy)).toEqual(['editor-project.json']);
  });
});
