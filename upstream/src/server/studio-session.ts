import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, rename, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout } from 'node:timers/promises';

const packagedStudioRoot =
  typeof process.resourcesPath === 'string' ? path.join(process.resourcesPath, 'studio') : undefined;
const isPackagedStudio =
  !process.env.CS2_STUDIO_ROOT && packagedStudioRoot !== undefined && existsSync(packagedStudioRoot);

export const studioRoot =
  process.env.CS2_STUDIO_ROOT ||
  (isPackagedStudio && packagedStudioRoot ? packagedStudioRoot : path.resolve(__dirname, '..', '..'));
export const studioDataRoot =
  process.env.CS2_STUDIO_DATA ||
  (isPackagedStudio ? path.join(os.homedir(), '.democraft') : path.join(studioRoot, 'runs'));
export const studioLibrary = process.env.CS2_STUDIO_LIBRARY || path.join(studioDataRoot, 'library');
export const studioProjectsDir = path.join(studioDataRoot, 'projects');

export function resolveStudioPython() {
  const portable = path.join(studioRoot, 'python', 'python.exe');
  if (existsSync(portable)) {
    return portable;
  }
  return path.join(studioRoot, 'insight', '.venv', 'Scripts', 'python.exe');
}

export function getStudioEnv(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    CS2_STUDIO_ROOT: studioRoot,
    CS2_STUDIO_DATA: studioDataRoot,
    CS2_STUDIO_LIBRARY: studioLibrary,
  };
}
export type StudioTransition = 'none' | 'fade' | 'flash' | 'dip_black';
export type StudioControl = {
  id: string;
  action:
    | 'start'
    | 'pause'
    | 'resume'
    | 'cancel'
    | 'export'
    | 'quick-cut'
    | 'litecut'
    | 'litecut-render'
    | 'keys-overlay';
  options?: {
    transition?: StudioTransition;
    transitionSeconds?: number;
    clipRequestId?: string;
    clipOrder?: string[];
    transitions?: StudioTransition[];
    projectBody?: Record<string, unknown>;
  };
};
export type ControlReply = { accepted: boolean; reason?: string };
type Session = { id: string; token: string; exporting: boolean; stop?: 'pause' | 'cancel' };
let active: Session | undefined;

export function isStudioBusy() {
  return active !== undefined;
}

export function jobPath(id: string) {
  if (typeof id !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)) {
    throw new Error('Invalid studio job ID');
  }
  return path.join(studioLibrary, id);
}

export function projectPath(id: string) {
  if (typeof id !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)) {
    throw new Error('Invalid studio project ID');
  }
  return path.join(studioProjectsDir, id);
}

export function isProjectActive(id: string) {
  return active?.id === id;
}

async function store(file: string, value: object) {
  const tmp = file + '.' + randomUUID();
  await writeFile(tmp, JSON.stringify(value));
  try {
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

async function readStateInFolder(id: string, folder: string) {
  const file = path.join(folder, 'state.json');
  let state: {
    phase: string;
    error?: string;
    progress?: number;
    stageMessage?: string;
    lastExportPath?: string;
    elapsedSeconds?: number;
  } = {
    phase: 'ready',
  };
  try {
    state = JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  if (active?.id === id && active.stop) return { phase: active.stop === 'pause' ? 'pausing' : 'cancelling' };
  if (active?.id !== id && ['checking', 'recording', 'exporting', 'starting'].includes(state.phase))
    return { phase: 'interrupted' };
  return state;
}

export async function readJobState(id: string) {
  return readStateInFolder(id, jobPath(id));
}

export async function readProjectState(id: string) {
  return readStateInFolder(id, projectPath(id));
}

export async function controlJob(
  { id, action, options }: StudioControl,
  videoBusy: () => boolean,
): Promise<ControlReply> {
  const isStandaloneProject = action === 'litecut-render' && existsSync(projectPath(id));
  const folder = isStandaloneProject ? projectPath(id) : jobPath(id);
  const file = path.join(folder, 'state.json');
  if (active) {
    const current = active;
    if (current.id !== id || current.exporting || current.stop || (action !== 'pause' && action !== 'cancel')) {
      return { accepted: false, reason: 'busy' };
    }
    current.stop = action;
    try {
      await store(path.join(folder, 'control-' + current.token + '.json'), { action });
    } catch (error) {
      current.stop = undefined;
      throw error;
    }
    return { accepted: true };
  }
  const exporting =
    action === 'export' ||
    action === 'quick-cut' ||
    action === 'litecut' ||
    action === 'litecut-render' ||
    action === 'keys-overlay';
  const { phase } = await readStateInFolder(id, folder);
  if (!isStandaloneProject) {
    await readFile(path.join(folder, 'summary.json'), 'utf8');
  }
  if (active || videoBusy()) return { accepted: false, reason: 'busy' };
  const allowed =
    (action === 'start' && phase === 'ready') ||
    (action === 'resume' && ['paused', 'failed', 'interrupted'].includes(phase)) ||
    (action === 'cancel' && ['ready', 'paused', 'failed', 'interrupted'].includes(phase)) ||
    (isStandaloneProject && ['ready', 'completed', 'failed', 'interrupted'].includes(phase)) ||
    (exporting && !isStandaloneProject && ['completed', 'failed'].includes(phase));
  if (!allowed) return { accepted: false, reason: 'invalid-state' };
  const token = randomUUID();
  active = { id, token, exporting: exporting || action === 'cancel' };
  try {
    if (action === 'cancel') {
      await store(file, { phase: 'cancelled' });
      active = undefined;
      return { accepted: true };
    }
    await store(file, { phase: 'starting', progress: 0 });
    const args = ['-X', 'utf8', path.join(studioRoot, 'recording_worker.py'), id, token];
    if (exporting) {
      args.push('--' + action);
      if (action === 'litecut-render' && options?.projectBody) {
        const projectFile = path.join(folder, 'timeline-project.json');
        await store(projectFile, options.projectBody);
        args.push('--project-file', projectFile, '--folder', folder);
      }
      if (action === 'export' && options?.transition) {
        args.push('--transition', options.transition);
      }
      if (action === 'export' && typeof options?.transitionSeconds === 'number') {
        args.push('--transition-seconds', String(options.transitionSeconds));
      }
      if (
        (action === 'export' || action === 'quick-cut') &&
        Array.isArray(options?.clipOrder) &&
        options.clipOrder.length > 0
      ) {
        args.push('--clip-order-json', JSON.stringify(options.clipOrder));
      }
      if (action === 'export' && Array.isArray(options?.transitions) && options.transitions.length > 0) {
        args.push('--transitions-json', JSON.stringify(options.transitions));
      }
      if (action === 'keys-overlay' && options?.clipRequestId) {
        args.push('--clip-request-id', options.clipRequestId);
      }
    }
    const proc = spawn(resolveStudioPython(), args, {
      cwd: studioRoot,
      env: getStudioEnv(),
      windowsHide: true,
      stdio: 'ignore',
    });
    proc.on('error', (error) => logger.error(error));
    proc.once('close', async (code) => {
      try {
        if (code !== 0) {
          const state = JSON.parse(await readFile(file, 'utf8'));
          if (state.phase !== 'failed') await store(file, { phase: 'failed', error: 'worker-exit' });
        }
      } catch (error) {
        logger.error(error);
      } finally {
        active = undefined;
      }
    });
    return { accepted: true };
  } catch (error) {
    active = undefined;
    throw error;
  }
}
