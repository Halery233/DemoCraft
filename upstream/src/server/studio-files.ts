import { access } from 'node:fs/promises';
import path from 'node:path';
export { writeJsonAtomically as storeStudioJson } from 'csdm/node/filesystem/write-json-atomically';

const operations = new Map<string, Promise<unknown>>();

export async function withProjectLock<T>(id: string, action: () => Promise<T>): Promise<T> {
  const previous = operations.get(id) ?? Promise.resolve();
  const current = previous.then(action, action);
  operations.set(id, current);
  try {
    return await current;
  } finally {
    if (operations.get(id) === current) operations.delete(id);
  }
}

// Legacy projects live inside recording jobs. Never recreate a directory after deletion.
export async function timelineFile(projectDir: string, legacyDir: string) {
  try {
    await access(projectDir);
    return path.join(projectDir, 'editor-project.json');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    return path.join(legacyDir, 'editor-project.json');
  }
}
