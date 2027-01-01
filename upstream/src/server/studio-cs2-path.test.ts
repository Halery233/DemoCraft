import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { resolveStudioCs2Path } from './studio-cs2-path';

const playback = vi.hoisted(() => vi.fn());
vi.mock('csdm/node/counter-strike/get-counter-strike-executable-path', () => ({
  getCounterStrikeExecutablePath: playback,
}));
let folder: string;
beforeEach(async () => {
  folder = await mkdtemp(path.join(os.tmpdir(), 'democraft-cs2-'));
  playback.mockReset();
});
afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

it('uses the current playback location when recording has no override', async () => {
  const exe = path.join(folder, 'cs2.exe');
  await writeFile(exe, 'test');
  playback.mockResolvedValueOnce(exe).mockRejectedValueOnce(new Error('uninstalled'));
  expect(await resolveStudioCs2Path({ cs2_path: '  ' })).toEqual({ cs2Path: exe, cs2Ready: true });
  expect(await resolveStudioCs2Path({})).toEqual({ cs2Path: '', cs2Ready: false });
});
it('keeps explicit paths and rejects folders and other programs', async () => {
  const exe = path.join(folder, 'cs2.exe');
  await mkdir(exe);
  expect(await resolveStudioCs2Path({ cs2_path: exe })).toEqual({ cs2Path: exe, cs2Ready: false });
  const other = path.join(folder, 'other.exe');
  await writeFile(other, 'test');
  expect((await resolveStudioCs2Path({ cs2_path: other })).cs2Ready).toBe(false);
  const valid = path.join(exe, 'CS2.exe');
  await writeFile(valid, 'test');
  expect(await resolveStudioCs2Path({ cs2_path: valid })).toEqual({ cs2Path: valid, cs2Ready: true });
  expect(playback).not.toHaveBeenCalled();
});
