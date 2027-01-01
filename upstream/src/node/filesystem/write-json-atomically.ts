import { randomUUID } from 'node:crypto';
import { rename, unlink, writeFile } from 'node:fs/promises';
import { setTimeout } from 'node:timers/promises';

export async function writeJsonAtomically(file: string, value: object, indent?: number) {
  const tmp = file + '.' + randomUUID();
  try {
    await writeFile(tmp, JSON.stringify(value, null, indent), { mode: 0o600, flag: 'wx', flush: true });
    for (let attempt = 0; ; attempt++) {
      try {
        await rename(tmp, file);
        return;
      } catch (error) {
        const { code } = error as NodeJS.ErrnoException;
        if (attempt === 7 || !['EPERM', 'EACCES', 'EBUSY'].includes(code ?? '')) throw error;
        // A concurrent reader or Windows file scanner may briefly hold the destination.
        await setTimeout(40 * (attempt + 1));
      }
    }
  } finally {
    await unlink(tmp).catch(() => {});
  }
}
