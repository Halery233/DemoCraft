import { copyFile, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { storeStudioJson, timelineFile, withProjectLock } from './studio-files';
import { isProjectActive, jobPath, projectPath } from './studio-session';

export type StudioProjectDocument = Record<string, unknown>;
export type StudioLoadTimelineResult =
  | { status: 'ready'; document: StudioProjectDocument }
  // The project exists but its file cannot be used. The backup is the last version that was saved.
  | { status: 'damaged'; backup?: StudioProjectDocument }
  | { status: 'missing' };
export type StudioRestoreTimelinePayload = {
  jobId: string;
  // Edits the editor still had. The backup is restored without them.
  document?: StudioProjectDocument;
};

const backupFileName = 'editor-project.backup.json';

function backupOf(file: string) {
  return path.join(path.dirname(file), backupFileName);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isProjectDocument(value: unknown): value is StudioProjectDocument {
  return isObject(value) && Array.isArray(value.clips) && value.clips.every(isObject);
}

async function readDocument(file: string): Promise<StudioLoadTimelineResult> {
  let content: string;
  try {
    content = await readFile(file, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { status: 'missing' };
    // A locked file is not a damaged one.
    throw error;
  }
  try {
    const document: unknown = JSON.parse(content);
    if (isProjectDocument(document)) return { status: 'ready', document };
  } catch {
    // Reported as damaged below.
  }
  return { status: 'damaged' };
}

export async function readProjectFile(file: string): Promise<StudioLoadTimelineResult> {
  const project = await readDocument(file);
  if (project.status === 'ready') return project;
  const backup = await readDocument(backupOf(file));
  if (backup.status === 'ready') return { status: 'damaged', backup: backup.document };
  return project;
}

async function storeBackup(file: string, document: StudioProjectDocument) {
  try {
    await storeStudioJson(backupOf(file), document);
  } catch (error) {
    logger.warn(error);
  }
}

export async function storeProjectFile(file: string, document: StudioProjectDocument) {
  await storeStudioJson(file, document);
  await storeBackup(file, document);
}

function projectFile(id: string) {
  return timelineFile(projectPath(id), jobPath(id));
}

export async function loadStudioProject(id: string): Promise<StudioLoadTimelineResult> {
  return withProjectLock(id, async () => {
    const file = await projectFile(id);
    const project = await readProjectFile(file);
    if (project.status === 'ready' && (await readDocument(backupOf(file))).status !== 'ready') {
      // Projects made by older versions have no backup yet.
      await storeBackup(file, project.document);
    }
    return project;
  });
}

export async function saveStudioProject(id: string, document: StudioProjectDocument) {
  await withProjectLock(id, async () => {
    await storeProjectFile(await projectFile(id), { ...document, jobId: id, updatedAt: new Date().toISOString() });
  });
}

export async function restoreStudioProject({ jobId, document }: StudioRestoreTimelinePayload): Promise<boolean> {
  return withProjectLock(jobId, async () => {
    const file = await projectFile(jobId);
    const project = await readProjectFile(file);
    if (project.status === 'ready') return true;
    if (project.status === 'missing') return false;
    const restored = isProjectDocument(document) ? document : project.backup;
    if (!restored) return false;
    try {
      await copyFile(file, path.join(path.dirname(file), `editor-project.damaged-${Date.now()}.json`));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    await storeProjectFile(file, { ...restored, jobId, updatedAt: new Date().toISOString() });
    return true;
  });
}

export async function deleteStudioProject(id: string): Promise<boolean> {
  return withProjectLock(id, async () => {
    if (isProjectActive(id)) return false;
    const dir = projectPath(id);
    // The backup goes first: if the deletion stops halfway, it must not bring the project back.
    await rm(path.join(dir, backupFileName), { force: true });
    await rm(dir, { recursive: true, force: true });
    return true;
  });
}
