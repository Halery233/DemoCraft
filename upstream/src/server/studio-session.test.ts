import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';

const mock = vi.hoisted(() => ({ spawn: vi.fn(), resolve: vi.fn() }));
vi.mock('node:child_process', () => ({ spawn: mock.spawn }));
vi.mock('./studio-cs2-path', () => ({
  readInsightConfigJson: () => Promise.resolve({}),
  resolveStudioCs2Path: mock.resolve,
}));

let dir: string;
beforeEach(async () => {
  vi.resetModules();
  vi.resetAllMocks();
  dir = await mkdtemp(path.join(os.tmpdir(), 'democraft-session-'));
  vi.stubEnv('CS2_STUDIO_DATA', dir);
  vi.stubEnv('CS2_STUDIO_LIBRARY', path.join(dir, 'library'));
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});

it('routes cancellation to the active standalone export only and permits retry', async () => {
  const session = await import('./studio-session');
  const id = randomUUID();
  const folder = session.projectPath(id);
  await mkdir(folder, { recursive: true });
  const proc = new EventEmitter();
  mock.spawn.mockReturnValue(proc);
  const start = () => session.controlJob({ id, action: 'litecut-render', options: { projectBody: {} } }, () => false);
  expect(await start()).toEqual({ accepted: true });
  const token = mock.spawn.mock.calls[0][1][4];
  expect((await session.controlJob({ id: randomUUID(), action: 'cancel' }, () => false)).accepted).toBe(false);
  expect((await session.controlJob({ id, action: 'pause' }, () => false)).accepted).toBe(false);
  expect((await session.controlJob({ id, action: 'cancel' }, () => false)).accepted).toBe(true);
  expect(JSON.parse(await readFile(path.join(folder, 'control-' + token + '.json'), 'utf8'))).toEqual({
    action: 'cancel',
  });
  expect((await session.readProjectState(id)).phase).toBe('cancelling');
  await writeFile(path.join(folder, 'state.json'), JSON.stringify({ phase: 'cancelled' }));
  proc.emit('close', 0);
  expect((await start()).accepted).toBe(true);
  expect(mock.spawn.mock.calls[1][1][4]).not.toBe(token);
  proc.emit('close', 0);
});

it('passes the resolved executable to recording and rejects invalid paths before spawning', async () => {
  const session = await import('./studio-session');
  const id = randomUUID();
  const dir = session.jobPath(id);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'summary.json'), '{}');
  const proc = new EventEmitter();
  mock.spawn.mockReturnValue(proc);
  mock.resolve
    .mockResolvedValueOnce({ cs2Ready: false, cs2Path: '' })
    .mockResolvedValueOnce({ cs2Ready: true, cs2Path: 'D:/test/cs2.exe' });
  const start = () => session.controlJob({ id, action: 'start' }, () => false);
  expect(await start()).toEqual({ accepted: false, reason: 'cs2-not-found' });
  expect(mock.spawn).not.toHaveBeenCalled();
  expect((await start()).accepted).toBe(true);
  expect(mock.spawn.mock.calls[0][2].env.DEMOCRAFT_CS2_PATH).toBe('D:/test/cs2.exe');
  expect(mock.spawn.mock.calls[0][1]).toHaveLength(5);
  proc.emit('close', 0);
});

it('records a single request of a failed queue', async () => {
  const session = await import('./studio-session');
  const id = randomUUID();
  const folder = session.jobPath(id);
  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, 'summary.json'), '{}');
  await writeFile(path.join(folder, 'state.json'), JSON.stringify({ phase: 'failed' }));
  const proc = new EventEmitter();
  mock.spawn.mockReturnValue(proc);
  mock.resolve.mockResolvedValue({ cs2Ready: true, cs2Path: 'D:/test/cs2.exe' });
  const options = { onlyRequestId: 'request-2' };
  expect((await session.controlJob({ id, action: 'resume', options }, () => false)).accepted).toBe(true);
  expect(mock.spawn.mock.calls[0][1].slice(5)).toEqual(['--only-request=request-2']);
  proc.emit('close', 0);
});
