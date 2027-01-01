import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import {
  deleteStudioProject,
  loadStudioProject,
  restoreStudioProject,
  saveStudioProject,
} from './studio-project-store';

const mock = vi.hoisted(() => ({ dir: '', active: '' }));
vi.mock('./studio-session', () => ({
  jobPath: (id: string) => path.join(mock.dir, 'library', id),
  projectPath: (id: string) => path.join(mock.dir, 'projects', id),
  isProjectActive: (id: string) => id === mock.active,
}));

const id = randomUUID();
let folder: string;
let file: string;
let backup: string;

function makeDocument(name: string) {
  return { version: 1, name, clips: [{ id: 'clip', filePath: 'D:\\clip.mp4' }] };
}

async function readName(target: string) {
  return JSON.parse(await readFile(target, 'utf8')).name;
}

beforeEach(async () => {
  mock.dir = await mkdtemp(path.join(os.tmpdir(), 'democraft-projects-'));
  mock.active = '';
  folder = path.join(mock.dir, 'projects', id);
  file = path.join(folder, 'editor-project.json');
  backup = path.join(folder, 'editor-project.backup.json');
  await mkdir(folder, { recursive: true });
});
afterEach(async () => {
  await rm(mock.dir, { recursive: true, force: true });
});

it('backs up a project made by an older version when it is opened, without touching it', async () => {
  const content = JSON.stringify(makeDocument('Old'), null, 2);
  await writeFile(file, content);
  expect(await loadStudioProject(id)).toEqual({ status: 'ready', document: makeDocument('Old') });
  expect(await readFile(file, 'utf8')).toBe(content);
  expect(await readName(backup)).toBe('Old');
});

it.each([
  ['cut short', '{"version":1,"clips":[{"id"'],
  ['empty', ''],
  ['zero-filled', '\0'.repeat(64)],
  ['not a project', '{"version":1}'],
  ['holding broken clips', '{"version":1,"clips":[null]}'],
])('restores the last saved version of a file %s and keeps the damaged original', async (_, damaged) => {
  await saveStudioProject(id, makeDocument('First'));
  await saveStudioProject(id, makeDocument('Latest'));
  await writeFile(file, damaged);

  expect(await loadStudioProject(id)).toMatchObject({ status: 'damaged', backup: { name: 'Latest' } });
  // Looking at a damaged project changes nothing.
  expect(await readFile(file, 'utf8')).toBe(damaged);

  expect(await restoreStudioProject({ jobId: id })).toBe(true);
  expect(await loadStudioProject(id)).toMatchObject({ status: 'ready', document: { name: 'Latest', jobId: id } });
  const kept = (await readdir(folder)).filter((name) => name.startsWith('editor-project.damaged-'));
  expect(kept).toHaveLength(1);
  expect(await readFile(path.join(folder, kept[0]), 'utf8')).toBe(damaged);
});

it('restores newer edits kept by the editor instead of the backup', async () => {
  await saveStudioProject(id, makeDocument('Saved'));
  await writeFile(file, '{');
  expect(await restoreStudioProject({ jobId: id, document: makeDocument('Unsaved') })).toBe(true);
  expect(await readName(file)).toBe('Unsaved');
  expect(await readName(backup)).toBe('Unsaved');
});

it('leaves a damaged file as it is when there is nothing to restore', async () => {
  await writeFile(file, '{');
  await writeFile(backup, '{');
  expect(await loadStudioProject(id)).toEqual({ status: 'damaged' });
  expect(await restoreStudioProject({ jobId: id })).toBe(false);
  expect(await readFile(file, 'utf8')).toBe('{');
});

it('restores a project whose file is gone', async () => {
  await saveStudioProject(id, makeDocument('Saved'));
  await rm(file);
  expect(await loadStudioProject(id)).toMatchObject({ status: 'damaged', backup: { name: 'Saved' } });
  expect(await restoreStudioProject({ jobId: id })).toBe(true);
  expect(await readName(file)).toBe('Saved');
});

it('never overwrites a healthy project with a restore', async () => {
  await saveStudioProject(id, makeDocument('Saved'));
  expect(await restoreStudioProject({ jobId: id, document: makeDocument('Other') })).toBe(true);
  expect(await readName(file)).toBe('Saved');
});

it('never brings back a deleted project', async () => {
  await saveStudioProject(id, makeDocument('Saved'));
  expect(await deleteStudioProject(id)).toBe(true);
  await expect(saveStudioProject(id, makeDocument('Late'))).rejects.toThrow();
  expect(await restoreStudioProject({ jobId: id, document: makeDocument('Late') })).toBe(false);
  expect(await loadStudioProject(id)).toEqual({ status: 'missing' });
  expect(await readdir(path.join(mock.dir, 'projects'))).toEqual([]);
});

it('does not delete a project while it is exporting', async () => {
  await saveStudioProject(id, makeDocument('Saved'));
  mock.active = id;
  expect(await deleteStudioProject(id)).toBe(false);
  expect(await readName(file)).toBe('Saved');
  expect(await readName(backup)).toBe('Saved');
});
