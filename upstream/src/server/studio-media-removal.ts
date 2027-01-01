import { readFile, readdir, realpath, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { mapConcurrent } from './map-concurrent';
import { storeStudioJson, withProjectLock } from './studio-files';
import { isProjectActive, jobPath, studioLibrary, studioProjectsDir } from './studio-session';

export type StudioDeleteMediaClipsPayload = {
  jobId: string;
  paths: string[];
  deleteFiles: boolean;
};
export type StudioDeleteJobPayload = {
  jobId: string;
  deleteFiles: boolean;
};
export type StudioDeleteMediaResult = {
  deletedFiles: number;
  freedBytes: number;
  // Clips left untouched because a project or another queue still uses their file.
  keptClips: number;
  // Clips left untouched because their file could not be deleted.
  failedClips: number;
  // Names of the projects and queues that protected files, or that could not be checked.
  usedBy: string[];
  error?: 'invalid-request' | 'busy' | 'unreadable-media' | 'unreadable-references' | 'write-failed';
};

type MediaRow = { path?: string; kind?: string; requestId?: string };
type ResultRow = { output_path?: string; request_id?: string };
type JsonObject = Record<string, unknown>;

const removedQueueFile = 'removed.json';
// Read by checkpoints.py so that resuming a queue neither restores nor records these clips again.
const removedClipsFile = 'removed-clips.json';

function result(changes: Partial<StudioDeleteMediaResult> = {}): StudioDeleteMediaResult {
  return { deletedFiles: 0, freedBytes: 0, keptClips: 0, failedClips: 0, usedBy: [], ...changes };
}

async function readJson(file: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
}

function asList<T>(value: unknown): T[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new TypeError('Expected a list');
  return value as T[];
}

function asObject(value: unknown): JsonObject {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new TypeError('Expected an object');
  return value as JsonObject;
}

function pathsOf(rows: unknown, key: string): string[] {
  return asList<unknown>(rows).map((row) => {
    const value = asObject(row)[key];
    if (typeof value !== 'string') throw new TypeError(`Expected a path in ${key}`);
    return value;
  });
}

async function readList<T>(file: string): Promise<T[]> {
  return asList<T>(await readJson(file));
}

function normalizePathKey(filePath: string): string {
  const plain = filePath.replace(/^\\\\\?\\UNC\\/i, '\\\\').replace(/^\\\\\?\\/, '');
  return path.resolve(plain).toLowerCase();
}

// The same file can be reached through a junction or a short name, so compare its real path too.
async function pathKeys(filePath: string): Promise<string[]> {
  const key = normalizePathKey(filePath);
  try {
    return [key, normalizePathKey(await realpath(filePath))];
  } catch {
    return [key];
  }
}

export async function isQueueRemoved(dir: string): Promise<boolean> {
  return (await readJson(path.join(dir, removedQueueFile))) !== undefined;
}

async function listFolders(dir: string): Promise<string[]> {
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    return entries.filter((entry) => entry.isDirectory()).map((entry) => path.join(dir, entry.name));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
}

function editorProjectPaths(project: JsonObject): string[] {
  if (!Array.isArray(project.clips)) throw new TypeError('Expected project clips');
  return [
    ...pathsOf(project.clips, 'filePath'),
    ...pathsOf(project.audioClips, 'path'),
    ...pathsOf(project.externalMedia, 'path'),
    ...(project.bgm ? pathsOf([project.bgm], 'path') : []),
  ];
}

async function readQueueName(dir: string): Promise<string> {
  const id = path.basename(dir).slice(0, 8);
  try {
    const summary = asObject(await readJson(path.join(dir, 'summary.json')));
    const maps = asList<string>(summary.maps).join(' · ');
    return maps ? `${maps} (${id})` : id;
  } catch {
    return id;
  }
}

type Source = { name: string; paths: string[] | undefined };

function projectName(dir: string, project: JsonObject | undefined): string {
  const name = typeof project?.name === 'string' ? project.name.trim() : '';
  return name || path.basename(dir).slice(0, 8);
}

async function readEditorProject(dir: string): Promise<Source | undefined> {
  const backupFile = path.join(dir, 'editor-project.backup.json');
  let project: JsonObject | undefined;
  try {
    // A project that lost its file can still be restored from its backup.
    const value = (await readJson(path.join(dir, 'editor-project.json'))) ?? (await readJson(backupFile));
    if (value === undefined) return undefined;
    project = asObject(value);
    return { name: projectName(dir, project), paths: editorProjectPaths(project) };
  } catch (error) {
    logger.warn(error);
    // Named as in the project list. The backup may miss later clips, so it does not tell which files are used.
    project ??= await readJson(backupFile)
      .then(asObject)
      .catch(() => undefined);
    return { name: projectName(dir, project), paths: undefined };
  }
}

async function readLinkedEdits(dir: string): Promise<string[]> {
  const paths: string[] = [];
  for (const file of pathsOf(await readJson(path.join(dir, 'edits.json')), 'path')) {
    const edit = await readJson(file);
    if (edit !== undefined) paths.push(...pathsOf(asObject(edit).assets, 'file_path'));
  }
  return paths;
}

async function readQueue(dir: string, isTarget: boolean): Promise<Source> {
  try {
    const paths = await readLinkedEdits(dir);
    if (!isTarget && !(await isQueueRemoved(dir))) {
      const [media, results] = await Promise.all([
        readList<MediaRow>(path.join(dir, 'media.json')),
        readList<ResultRow>(path.join(dir, 'results.json')),
      ]);
      paths.push(...media.flatMap((row) => row.path || []), ...results.flatMap((row) => row.output_path || []));
    }
    return { name: await readQueueName(dir), paths };
  } catch (error) {
    logger.warn(error);
    return { name: await readQueueName(dir), paths: undefined };
  }
}

async function readReferences(targetDir: string) {
  const [projects, queues] = await Promise.all([listFolders(studioProjectsDir), listFolders(studioLibrary)]);
  const sources = [
    ...(await mapConcurrent([...projects, ...queues], 4, readEditorProject)),
    ...(await mapConcurrent(queues, 4, (dir) => readQueue(dir, dir === targetDir))),
  ].filter((source) => source !== undefined);

  const unreadable = sources.filter((source) => source.paths === undefined).map((source) => source.name);
  const namesByPath = new Map<string, Set<string>>();
  for (const { name, paths } of sources) {
    for (const file of paths ?? []) {
      if (!file) continue;
      const names = namesByPath.get(file) ?? new Set();
      namesByPath.set(file, names.add(name));
    }
  }
  const users = new Map<string, Set<string>>();
  await mapConcurrent([...namesByPath], 8, async ([file, names]) => {
    for (const key of await pathKeys(file)) {
      users.set(key, new Set([...(users.get(key) ?? []), ...names]));
    }
  });
  return { users, unreadable };
}

async function deleteFile(file: string): Promise<{ removed: boolean; bytes?: number }> {
  try {
    const info = await stat(file);
    if (!info.isFile()) return { removed: false };
    await unlink(file);
    return { removed: true, bytes: info.size };
  } catch (error) {
    // The file is already gone: only its record is left to remove.
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { removed: true };
    logger.warn(error);
    return { removed: false };
  }
}

async function removeClips(
  dir: string,
  isSelected: (key: string) => boolean,
  deleteFiles: boolean,
): Promise<StudioDeleteMediaResult> {
  let media: MediaRow[];
  let results: ResultRow[];
  let removedIds: string[];
  try {
    [media, results, removedIds] = await Promise.all([
      readList<MediaRow>(path.join(dir, 'media.json')),
      readList<ResultRow>(path.join(dir, 'results.json')),
      readList<string>(path.join(dir, removedClipsFile)),
    ]);
  } catch (error) {
    logger.warn(error);
    return result({ error: 'unreadable-media' });
  }

  const clips = new Map<string, string>();
  for (const { kind, path: file } of media) {
    if (kind === 'clip' && file && isSelected(normalizePathKey(file))) clips.set(normalizePathKey(file), file);
  }

  const outcome = result();
  if (deleteFiles && clips.size > 0) {
    let references: Awaited<ReturnType<typeof readReferences>>;
    try {
      references = await readReferences(dir);
    } catch (error) {
      logger.warn(error);
      return result({ error: 'unreadable-references' });
    }
    if (references.unreadable.length > 0) {
      return result({ error: 'unreadable-references', usedBy: [...new Set(references.unreadable)] });
    }
    const usedBy = new Set<string>();
    for (const [key, file] of clips) {
      const names = (await pathKeys(file)).flatMap((fileKey) => [...(references.users.get(fileKey) ?? [])]);
      if (names.length > 0) {
        for (const name of names) usedBy.add(name);
        outcome.keptClips += 1;
        clips.delete(key);
        continue;
      }
      const { removed, bytes } = await deleteFile(file);
      if (!removed) {
        outcome.failedClips += 1;
        clips.delete(key);
      } else if (bytes !== undefined) {
        outcome.deletedFiles += 1;
        outcome.freedBytes += bytes;
      }
    }
    outcome.usedBy = [...usedBy];
  }
  if (clips.size === 0) return outcome;

  const isRemoved = (file?: string) => file !== undefined && file !== '' && clips.has(normalizePathKey(file));
  const requestIds = new Set<string>();
  for (const row of media) if (row.requestId && isRemoved(row.path)) requestIds.add(row.requestId);
  for (const row of results) if (row.request_id && isRemoved(row.output_path)) requestIds.add(row.request_id);
  try {
    // media.json goes last: until it is written the clips stay listed and the removal can be retried.
    await storeStudioJson(path.join(dir, removedClipsFile), [...new Set([...removedIds, ...requestIds])]);
    const remainingResults = results.filter(
      (row) => !isRemoved(row.output_path) && !(row.request_id && requestIds.has(row.request_id)),
    );
    if (remainingResults.length !== results.length) {
      await storeStudioJson(path.join(dir, 'results.json'), remainingResults, 2);
    }
    await storeStudioJson(
      path.join(dir, 'media.json'),
      media.filter((row) => !isRemoved(row.path)),
      2,
    );
  } catch (error) {
    logger.error(error);
    outcome.error = 'write-failed';
  }
  return outcome;
}

export async function removeStudioClips({
  jobId,
  paths,
  deleteFiles,
}: StudioDeleteMediaClipsPayload): Promise<StudioDeleteMediaResult> {
  if (!Array.isArray(paths) || paths.length === 0 || paths.some((file) => typeof file !== 'string' || !file.trim())) {
    return result({ error: 'invalid-request' });
  }
  const dir = jobPath(jobId);
  return withProjectLock(jobId, async () => {
    if (isProjectActive(jobId)) return result({ error: 'busy' });
    const selected = new Set(paths.map(normalizePathKey));
    return removeClips(dir, (key) => selected.has(key), deleteFiles === true);
  });
}

// The folder itself always stays: it may hold exported montages and projects made by older versions.
export async function removeStudioQueue({
  jobId,
  deleteFiles,
}: StudioDeleteJobPayload): Promise<StudioDeleteMediaResult> {
  const dir = jobPath(jobId);
  return withProjectLock(jobId, async () => {
    if (isProjectActive(jobId)) return result({ error: 'busy' });
    const outcome = deleteFiles === true ? await removeClips(dir, () => true, true) : result();
    if (outcome.error || outcome.keptClips > 0 || outcome.failedClips > 0) return outcome;
    try {
      await storeStudioJson(path.join(dir, removedQueueFile), { removedAt: new Date().toISOString() });
    } catch (error) {
      logger.error(error);
      outcome.error = 'write-failed';
    }
    return outcome;
  });
}
