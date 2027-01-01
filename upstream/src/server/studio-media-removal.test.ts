import { randomUUID } from 'node:crypto';
import { access, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import { isQueueRemoved, removeStudioClips, removeStudioQueue } from './studio-media-removal';

const mock = vi.hoisted(() => ({ dir: '', active: '', failWrites: '' }));
vi.mock('./studio-session', () => ({
  get studioLibrary() {
    return path.join(mock.dir, 'library');
  },
  get studioProjectsDir() {
    return path.join(mock.dir, 'projects');
  },
  jobPath: (id: string) => path.join(mock.dir, 'library', id),
  isProjectActive: (id: string) => id === mock.active,
}));
vi.mock('./studio-files', async (importOriginal) => {
  const original = await importOriginal<typeof import('./studio-files')>();
  return {
    ...original,
    storeStudioJson: (file: string, value: object, indent?: number) =>
      mock.failWrites && file.endsWith(mock.failWrites)
        ? Promise.reject(new Error('disk full'))
        : original.storeStudioJson(file, value, indent),
  };
});

let dir: string;
let videos: string;
let queue: string;
let queueDir: string;

async function readJson(...parts: string[]) {
  return JSON.parse(await readFile(path.join(...parts), 'utf8'));
}

async function exists(file: string) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

async function writeJson(file: string, value: unknown) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(value));
}

async function makeQueue(files: string[], id: string = randomUUID()) {
  const folder = path.join(dir, 'library', id);
  await writeJson(path.join(folder, 'summary.json'), { id, maps: ['de_nuke'] });
  await writeJson(
    path.join(folder, 'media.json'),
    files.map((file) => ({ path: file, kind: 'clip', requestId: path.basename(file) })),
  );
  await writeJson(
    path.join(folder, 'results.json'),
    files.map((file) => ({ output_path: file, request_id: path.basename(file) })),
  );
  return id;
}

async function makeVideo(name: string, folder = videos) {
  const file = path.join(folder, name);
  await mkdir(folder, { recursive: true });
  await writeFile(file, 'video');
  return file;
}

async function makeProject(content: object, folder = path.join(dir, 'projects', randomUUID())) {
  await writeJson(path.join(folder, 'editor-project.json'), { name: 'Montage', clips: [], ...content });
  return folder;
}

let a: string;
let b: string;
beforeEach(async () => {
  vi.stubGlobal('logger', { warn: vi.fn(), error: vi.fn() });
  mock.active = '';
  mock.failWrites = '';
  dir = await mkdtemp(path.join(os.tmpdir(), 'democraft-removal-'));
  mock.dir = dir;
  videos = path.join(dir, 'videos');
  a = await makeVideo('a.mp4');
  b = await makeVideo('b.mp4');
  queue = await makeQueue([a, b]);
  queueDir = path.join(dir, 'library', queue);
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await rm(dir, { recursive: true, force: true });
});

const nothing = { deletedFiles: 0, freedBytes: 0, keptClips: 0, failedClips: 0, usedBy: [] };

it('removes only the records of a clip and keeps media, results and the resume list aligned', async () => {
  expect(await removeStudioClips({ jobId: queue, paths: [a], deleteFiles: false })).toEqual(nothing);
  expect(await exists(a)).toBe(true);
  expect(await readJson(queueDir, 'media.json')).toMatchObject([{ path: b }]);
  expect(await readJson(queueDir, 'results.json')).toMatchObject([{ output_path: b }]);
  expect(await readJson(queueDir, 'removed-clips.json')).toEqual(['a.mp4']);
});

it('deletes a batch of unused files, including one that is already missing', async () => {
  await rm(b);
  const reply = await removeStudioClips({ jobId: queue, paths: [a.toUpperCase(), b], deleteFiles: true });
  expect(reply).toEqual({ ...nothing, deletedFiles: 1, freedBytes: 5 });
  expect(await exists(a)).toBe(false);
  expect(await readJson(queueDir, 'media.json')).toEqual([]);
});

it('keeps the folder, its media and its legacy project when a queue is removed', async () => {
  const inside = await makeVideo('highlights.mp4', queueDir);
  await makeProject({ clips: [{ filePath: a }] }, queueDir);
  expect(await isQueueRemoved(queueDir)).toBe(false);
  expect(await removeStudioQueue({ jobId: queue, deleteFiles: false })).toEqual(nothing);
  expect(await isQueueRemoved(queueDir)).toBe(true);
  for (const file of [a, b, inside, path.join(queueDir, 'editor-project.json')]) expect(await exists(file)).toBe(true);
});

it('deletes the recorded files of a queue but not its exported montage', async () => {
  const montage = await makeVideo('highlights.mp4', queueDir);
  const media = await readJson(queueDir, 'media.json');
  await writeJson(path.join(queueDir, 'media.json'), [...media, { path: montage, kind: 'montage' }]);
  expect(await removeStudioQueue({ jobId: queue, deleteFiles: true })).toMatchObject({ deletedFiles: 2 });
  expect(await exists(montage)).toBe(true);
  expect(await isQueueRemoved(queueDir)).toBe(true);
});

it.each([
  ['clips', (file: string) => ({ clips: [{ filePath: file }] })],
  ['audio clips', (file: string) => ({ audioClips: [{ path: file }] })],
  ['music', (file: string) => ({ bgm: { path: file } })],
  ['imported media', (file: string) => ({ externalMedia: [{ path: file }] })],
])('keeps files used as %s in a project and still removes the others', async (_, content) => {
  await makeProject(content(path.join(videos, '.', 'x', '..', 'A.MP4').replaceAll(path.sep, '/')));
  expect(await removeStudioQueue({ jobId: queue, deleteFiles: true })).toEqual({
    ...nothing,
    deletedFiles: 1,
    freedBytes: 5,
    keptClips: 1,
    usedBy: ['Montage'],
  });
  expect(await exists(a)).toBe(true);
  expect(await exists(b)).toBe(false);
  expect(await readJson(queueDir, 'media.json')).toMatchObject([{ path: a }]);
  expect(await isQueueRemoved(queueDir)).toBe(false);
});

it('keeps files used by a legacy project, a linked edit or another queue', async () => {
  const other = await makeQueue([a]);
  const request = { jobId: queue, paths: [a], deleteFiles: true };
  expect(await removeStudioClips(request)).toMatchObject({ keptClips: 1, usedBy: [`de_nuke (${other.slice(0, 8)})`] });

  await removeStudioQueue({ jobId: other, deleteFiles: false });
  const legacy = await makeProject({ clips: [{ filePath: a }] }, path.join(dir, 'library', other));
  expect(await removeStudioClips(request)).toMatchObject({ keptClips: 1, usedBy: ['Montage'] });

  await rm(path.join(legacy, 'editor-project.json'));
  const edit = path.join(queueDir, 'edit-1', 'Studio.litecut');
  await writeJson(edit, { assets: [{ file_path: a }] });
  await writeJson(path.join(queueDir, 'edits.json'), [{ path: edit }]);
  expect(await removeStudioClips(request)).toMatchObject({ keptClips: 1 });

  await rm(edit);
  expect(await removeStudioClips(request)).toMatchObject({ keptClips: 0, deletedFiles: 1 });
});

it('recognizes a file reached through a linked folder', async () => {
  const link = path.join(dir, 'linked');
  await symlink(videos, link, 'junction');
  await makeProject({ clips: [{ filePath: path.join(link, 'a.mp4') }] });
  expect(await removeStudioClips({ jobId: queue, paths: [a], deleteFiles: true })).toMatchObject({ keptClips: 1 });
});

it.each(['{"clips": [', '{"name":"Broken"}', '{"clips":[{"name":"no path"}]}'])(
  'deletes nothing when a project cannot be checked: %s',
  async (content) => {
    const project = await makeProject({});
    await writeFile(path.join(project, 'editor-project.json'), content);
    const reply = await removeStudioQueue({ jobId: queue, deleteFiles: true });
    expect(reply).toMatchObject({ error: 'unreadable-references', deletedFiles: 0 });
    expect(reply.usedBy).toHaveLength(1);
    expect((await exists(a)) && (await exists(b))).toBe(true);
    expect(await readJson(queueDir, 'media.json')).toHaveLength(2);
    expect(await isQueueRemoved(queueDir)).toBe(false);
  },
);

it('refuses to touch a running queue or an unreadable media list', async () => {
  mock.active = queue;
  expect(await removeStudioQueue({ jobId: queue, deleteFiles: true })).toEqual({ ...nothing, error: 'busy' });
  expect(await removeStudioClips({ jobId: queue, paths: [a], deleteFiles: true })).toMatchObject({ error: 'busy' });
  mock.active = '';
  await writeFile(path.join(queueDir, 'results.json'), '[{');
  expect(await removeStudioClips({ jobId: queue, paths: [a], deleteFiles: true })).toMatchObject({
    error: 'unreadable-media',
  });
  expect(await exists(a)).toBe(true);
});

it('keeps the record of a file that cannot be deleted', async () => {
  await rm(a);
  await mkdir(a);
  expect(await removeStudioQueue({ jobId: queue, deleteFiles: true })).toMatchObject({
    failedClips: 1,
    deletedFiles: 1,
  });
  expect(await readJson(queueDir, 'media.json')).toMatchObject([{ path: a }]);
  expect(await isQueueRemoved(queueDir)).toBe(false);
});

it('reports a failed write and can be retried', async () => {
  const request = { jobId: queue, paths: [a], deleteFiles: false };
  mock.failWrites = 'media.json';
  expect(await removeStudioClips(request)).toMatchObject({ error: 'write-failed' });
  expect(await readJson(queueDir, 'media.json')).toHaveLength(2);
  mock.failWrites = '';
  expect(await removeStudioClips(request)).toEqual(nothing);
  expect(await readJson(queueDir, 'media.json')).toHaveLength(1);
  expect(await readJson(queueDir, 'results.json')).toHaveLength(1);
  expect(await exists(a)).toBe(true);
});

it('keeps files used by a project that can only be restored from its backup', async () => {
  const file = await makeVideo('backup-only.mp4');
  const id = await makeQueue([file]);
  await writeJson(path.join(dir, 'projects', randomUUID(), 'editor-project.backup.json'), {
    name: 'Lost montage',
    clips: [{ filePath: file }],
  });
  const outcome = await removeStudioClips({ jobId: id, paths: [file], deleteFiles: true });
  expect(outcome).toMatchObject({ deletedFiles: 0, keptClips: 1, usedBy: ['Lost montage'] });
  expect(await exists(file)).toBe(true);
});

it('names a damaged project from its backup but still deletes nothing', async () => {
  const project = await makeProject({});
  await writeFile(path.join(project, 'editor-project.json'), '{"clips": [');
  await writeJson(path.join(project, 'editor-project.backup.json'), { name: 'Finals montage', clips: [] });
  const outcome = await removeStudioClips({ jobId: queue, paths: [a], deleteFiles: true });
  expect(outcome).toMatchObject({ error: 'unreadable-references', usedBy: ['Finals montage'] });
  expect(await exists(a)).toBe(true);
});
