import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';

let dir: string;
beforeEach(async () => {
  vi.resetModules();
  vi.stubGlobal('logger', { error: vi.fn(), warn: vi.fn() });
  dir = await mkdtemp(path.join(os.tmpdir(), 'democraft-project-list-'));
  vi.stubEnv('CS2_STUDIO_DATA', dir);
  vi.stubEnv('CS2_STUDIO_LIBRARY', path.join(dir, 'library'));
});
afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await rm(dir, { recursive: true, force: true });
});

it('lists damaged projects instead of hiding them, and drops deleted ones', async () => {
  const handler = await import('./studio-handler');
  const create = async (name: string) =>
    (await handler.studioCreateProjectHandler({ name, document: { clips: [{ trimIn: 0, trimOut: 4 }] } })).id;
  const healthy = await create('Healthy');
  const restorable = await create('Restorable');
  const lost = await create('Lost');
  const deleted = await create('Deleted');
  const fileOf = (id: string, name: string) => path.join(dir, 'projects', id, name);
  await writeFile(fileOf(healthy, 'state.json'), '{"phase":');
  await writeFile(fileOf(restorable, 'editor-project.json'), '');
  await writeFile(fileOf(lost, 'editor-project.json'), '');
  await rm(fileOf(lost, 'editor-project.backup.json'));
  await handler.studioDeleteProjectHandler(deleted);

  const projects = new Map((await handler.studioListProjectsHandler()).map((project) => [project.id, project]));
  expect(projects.size).toBe(3);
  expect(projects.get(healthy)).toMatchObject({ name: 'Healthy', damaged: false, phase: 'interrupted' });
  expect(projects.get(restorable)).toMatchObject({ name: 'Restorable', damaged: true, clipCount: 1, durationSec: 4 });
  expect(projects.get(lost)).toMatchObject({ name: lost.slice(0, 8), damaged: true, clipCount: 0 });
});
