import { randomUUID } from 'node:crypto';
import { mkdir, readdir, rename, rmdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout } from 'node:timers/promises';

async function release(dir: string, owner: string) {
  // Remove only this owner's marker. A second stale-lock cleaner cannot remove a successor's marker.
  await unlink(path.join(dir, owner)).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
  });
  await rmdir(dir).catch((error: NodeJS.ErrnoException) => {
    if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(error.code ?? '')) throw error;
  });
}

async function removeDeadOwner(dir: string) {
  const entries = await readdir(dir).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  });
  if (!entries) return;
  if (!entries.length) {
    // A crash after unlink and before rmdir can leave an empty directory.
    await rmdir(dir).catch(() => {});
    return;
  }
  const owner = entries[0];
  const match = /^(\d+)-[a-f0-9-]+$/.exec(owner);
  if (!match) return;
  try {
    process.kill(Number(match[1]), 0);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ESRCH') await release(dir, owner);
  }
}

// Publish a nonempty directory in one rename. It cannot replace another nonempty lock directory.
export async function withSettingsLock<T>(file: string, action: () => Promise<T>): Promise<T> {
  await mkdir(path.dirname(file), { recursive: true });
  const owner = process.pid + '-' + randomUUID();
  const lock = file + '.lock';
  const candidate = lock + '.' + owner;
  await mkdir(candidate);
  let acquired = false;
  try {
    await writeFile(path.join(candidate, owner), '');
    const deadline = Date.now() + 10000;
    for (let attempt = 1; ; attempt++) {
      try {
        await rename(candidate, lock);
        acquired = true;
        break;
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (!['EEXIST', 'ENOTEMPTY', 'EPERM', 'EACCES', 'EBUSY'].includes(code ?? '') || Date.now() >= deadline)
          throw error;
        if (attempt % 5 === 0) await removeDeadOwner(lock);
        await setTimeout(Math.min(50, 5 * attempt));
      }
    }
    return await action();
  } finally {
    await release(acquired ? lock : candidate, owner);
  }
}
