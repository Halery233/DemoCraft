import {
  controlJob,
  getStudioEnv,
  jobPath,
  readJobState,
  resolveStudioPython,
  studioLibrary,
  studioRoot as root,
} from 'csdm/server/studio-session';
import type { StudioControl, ControlReply } from 'csdm/server/studio-session';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { access, readFile, readdir, stat } from 'node:fs/promises';
import { Game } from 'csdm/common/types/counter-strike';
import { db } from 'csdm/node/database/database';
import { handleError } from '../../handle-error';

const presets = ['clean', 'aurora', 'pov', 'tactical', 'reflection', 'rain', 'winter', 'storm'] as const;
const modes = ['highlight', 'kill_compilation', 'death_compilation'] as const;
export type StudioVisualOverrides = {
  skybox?: 'default' | 'cartoon1';
  material?: 'default' | 'waxed_reflection' | 'snow_ground';
  weather?: 'default' | 'rain' | 'snow' | 'night_storm';
  hud?: 'clean' | 'spectator' | 'pov';
  resolution?: string;
  voice?: 'all' | 'team' | 'enemy' | 'mute';
  flash?: number;
  before?: number;
  after?: number;
  keys?: boolean;
  keys_position?: 'bottom_center' | 'minimap_below' | 'weapon_right';
  keys_audio?: boolean;
  stats?: boolean;
  radar?: boolean;
  radar_mode?: number;
  teamcounter_numeric?: boolean;
  xray?: boolean;
  trajectory?: boolean;
  fov?: number;
  viewmodel_fov_68?: boolean;
  third_person?: boolean;
  hide_clan_tags?: boolean;
  tv_nochat?: boolean;
  persistent_killfeed?: boolean;
};
export type StudioMatchSelection = {
  checksum: string;
  steamId: string;
  mode?: (typeof modes)[number];
  minimum: number;
  victim: boolean;
  rounds?: number[];
};
export type StudioRequest = {
  checksums: string[];
  steamId: string;
  preset: (typeof presets)[number];
  mode?: (typeof modes)[number];
  minimum: number;
  victim: boolean;
  rounds?: number[];
  selections?: StudioMatchSelection[];
  checkOnly?: boolean;
  visualOverrides?: StudioVisualOverrides;
};
export type StudioConfig = {
  cs2Path: string;
  cs2ExtraLaunchArgs: string;
  ffmpegPath: string;
  montageEncoder: string;
  recordingOutputDir: string;
  montageExportDir: string;
  obsPath: string;
  obsHost: string;
  obsPort: number;
  hasObsPassword: boolean;
  obsGameScene: string;
  obsBlackScene: string;
  obsVerified: boolean;
};
export type StudioSaveConfigRequest = Partial<Omit<StudioConfig, 'hasObsPassword' | 'obsVerified'>> & {
  obsPassword?: string;
};
export type StudioTestObsResult = {
  ok: boolean;
  address: string;
  error?: string;
};
export type StudioCalibrateObsResult = {
  ok: boolean;
  changed: string[];
  alreadyOk: string[];
  error?: string;
};
type StudioSummary = {
  id: string;
  total: number;
  segments: number;
  seconds: number;
  preset: StudioRequest['preset'] | 'imported';
  steamId: string;
  errors: string[];
  maps?: string[];
  player?: string;
  createdAt?: string;
};
export type StudioEnvCheck = {
  configExists: boolean;
  cs2Ready: boolean;
  cs2Path: string;
  ffmpegReady: boolean;
  ffmpegPath: string;
  obsConfigured: boolean;
  obsAddress: string;
  toolsReady: boolean;
  missingTools: string[];
  mapfxReady: boolean;
};
export type StudioUpdateJobRequest = {
  jobId: string;
  preset?: StudioRequest['preset'];
  visualOverrides?: StudioVisualOverrides;
  removeRequestId?: string;
  fast?: boolean;
};
export type StudioReply =
  | StudioSummary
  | { error: 'no-clips' | 'queue-limit' | 'busy' | 'invalid-request' | 'not-found' };
export type StudioStatus = StudioSummary & { completed: number; remaining: string[]; phase: string; error?: string };

let planning = false;

async function fetchStudioMatch(checksum: string, steamId: string) {
  const demo = await db
    .selectFrom('matches')
    .innerJoin('demos', 'matches.checksum', 'demos.checksum')
    .select([
      'matches.demo_path as demoFilePath',
      'demos.tick_count as tickCount',
      'demos.tickrate',
      'demos.map_name as mapName',
    ])
    .where('matches.checksum', '=', checksum)
    .where('demos.game', '=', Game.CS2)
    .executeTakeFirstOrThrow();
  const rounds = await db
    .selectFrom('rounds')
    .select(['number', 'start_tick as startTick', 'end_tick as endTick', 'freeze_time_end_tick as freezetimeEndTick'])
    .where('match_checksum', '=', checksum)
    .orderBy('number')
    .execute();
  const kills = await db
    .selectFrom('kills')
    .select([
      'tick',
      'round_number as roundNumber',
      'killer_name as killerName',
      'killer_steam_id as killerSteamId',
      'killer_side as killerSide',
      'victim_name as victimName',
      'victim_steam_id as victimSteamId',
      'victim_side as victimSide',
      'weapon_name as weaponName',
      'is_headshot as isHeadshot',
    ])
    .where('match_checksum', '=', checksum)
    .where('killer_steam_id', '=', steamId)
    .orderBy('tick')
    .execute();
  return { ...demo, tickrate: demo.tickrate > 0 ? demo.tickrate : 64, rounds, kills };
}

async function fetchStudioMap(checksum: string) {
  return await db
    .selectFrom('matches')
    .innerJoin('demos', 'matches.checksum', 'demos.checksum')
    .select(['demos.map_name as mapName'])
    .where('matches.checksum', '=', checksum)
    .where('demos.game', '=', Game.CS2)
    .executeTakeFirstOrThrow();
}

function runLibraryBridge<T = StudioReply>(payload: object) {
  return new Promise<T>((resolve, reject) => {
    const child = execFile(
      resolveStudioPython(),
      ['-X', 'utf8', path.join(root, 'library_bridge.py')],
      { cwd: root, env: getStudioEnv(), windowsHide: true, timeout: 300000 },
      (error, stdout) => {
        if (error) {
          reject(error);
          return;
        }
        try {
          resolve(JSON.parse(stdout) as T);
        } catch (parseError) {
          reject(parseError);
        }
      },
    );
    child.stdin?.on('error', reject);
    child.stdin?.end(JSON.stringify(payload));
  });
}

export async function planStudioHandler(input: StudioRequest): Promise<StudioReply> {
  if (
    !Array.isArray(input?.checksums) ||
    !input.checksums.length ||
    input.checksums.length > 20 ||
    input.checksums.some((id) => typeof id !== 'string' || !id || id.length > 128) ||
    typeof input.steamId !== 'string' ||
    !/^\d{17}$/.test(input.steamId) ||
    !presets.includes(input.preset) ||
    (input.mode !== undefined && !modes.includes(input.mode)) ||
    !Number.isInteger(input.minimum) ||
    input.minimum < 1 ||
    input.minimum > 10 ||
    typeof input.victim !== 'boolean' ||
    (input.checkOnly !== undefined && typeof input.checkOnly !== 'boolean') ||
    (input.rounds !== undefined &&
      (!Array.isArray(input.rounds) || input.rounds.some((round) => !Number.isInteger(round) || round < 1)))
  )
    return { error: 'invalid-request' };
  const { steamId, minimum, victim, preset, mode, rounds, checkOnly, visualOverrides } = input;
  if (checkOnly) {
    try {
      const matches: { mapName: string }[] = [];
      for (const checksum of new Set(input.checksums)) {
        matches.push(await fetchStudioMap(checksum));
      }
      return await runLibraryBridge({
        matches,
        steamId,
        minimum,
        victim,
        preset,
        mode,
        visualOverrides,
        checkOnly: true,
      });
    } catch (error) {
      handleError(error, 'Failed to check studio visual preset');
    }
  }
  if (planning) return { error: 'busy' };
  planning = true;
  try {
    if (Array.isArray(input.selections) && input.selections.length > 0) {
      const items = [];
      for (const selection of input.selections) {
        const matchData = await fetchStudioMatch(selection.checksum, selection.steamId);
        items.push({
          match: matchData,
          steamId: selection.steamId,
          mode: selection.mode ?? 'highlight',
          minimum: selection.minimum,
          victim: selection.victim,
          rounds: selection.rounds,
        });
      }
      return await runLibraryBridge({
        items,
        steamId,
        minimum,
        victim,
        preset,
        mode,
        visualOverrides,
      });
    }
    const matches: Awaited<ReturnType<typeof fetchStudioMatch>>[] = [];
    for (const checksum of new Set(input.checksums)) {
      matches.push(await fetchStudioMatch(checksum, input.steamId));
    }
    return await runLibraryBridge({ matches, steamId, minimum, victim, preset, mode, rounds, visualOverrides });
  } catch (error) {
    handleError(error, 'Failed to plan studio clips');
  } finally {
    planning = false;
  }
}

export async function studioStatusHandler(id: string): Promise<StudioStatus> {
  try {
    const folder = jobPath(id);
    const [summary, progress] = await Promise.all(
      ['summary.json', 'progress.json'].map((file) => readFile(path.join(folder, file), 'utf8')),
    );
    return { ...JSON.parse(summary), ...JSON.parse(progress), ...(await readJobState(id)) };
  } catch (error) {
    handleError(error, 'Failed to read studio progress');
  }
}

type StudioMedia = {
  path: string;
  name: string;
  kind: 'clip' | 'montage';
  seconds: number;
  width: number;
  height: number;
  bytes: number;
  kills: number;
  requestId?: string;
};
export type StudioClip = {
  requestId: string;
  mapName: string;
  round: number;
  perspective: 'killer' | 'victim';
  seconds: number;
  kills: number;
  playerName: string;
  weapons: string[];
  headshots: number;
  victims: string[];
};
type RawQueueEvent = {
  tick?: number;
  round?: number;
  weapon?: string;
  headshot?: boolean;
  victim?: { name?: string };
};
type RawQueueRequest = {
  request_id: string;
  events?: RawQueueEvent[];
};
type RawQueue = {
  requests?: RawQueueRequest[];
};
type RawPlanSegment = {
  start_tick: number;
  end_tick: number;
  anchor_ticks?: number[];
  round: number;
  target_player_name?: string;
  perspective?: string;
  disabled?: boolean;
};
type RawPlan = {
  request_id: string;
  map_name?: string;
  tick_rate?: number;
  segments?: RawPlanSegment[];
};
type StudioEdit = { path: string; tracks: number[]; markers: number; labels: number };
export type LibraryJob = StudioStatus & {
  media: StudioMedia[];
  edits: StudioEdit[];
  clips: StudioClip[];
  settings?: StudioVisualOverrides;
};

function extractClips(plans: RawPlan[], queue?: RawQueue): StudioClip[] {
  const eventsByRequest = new Map<string, RawQueueEvent[]>();
  for (const req of queue?.requests ?? []) {
    eventsByRequest.set(req.request_id, req.events ?? []);
  }

  const clips: StudioClip[] = [];
  for (const plan of plans) {
    const tickRate = plan.tick_rate && plan.tick_rate > 0 ? plan.tick_rate : 64;
    const reqEvents = eventsByRequest.get(plan.request_id) ?? [];
    for (const segment of plan.segments ?? []) {
      if (segment.disabled) continue;
      const anchorSet = new Set(segment.anchor_ticks ?? []);
      const matchedEvents = reqEvents.filter((ev) => {
        if (anchorSet.size > 0 && typeof ev.tick === 'number') {
          return anchorSet.has(ev.tick);
        }
        return ev.round === segment.round;
      });
      const weapons = [...new Set(matchedEvents.map((ev) => ev.weapon).filter((w): w is string => Boolean(w)))];
      const headshots = matchedEvents.filter((ev) => Boolean(ev.headshot)).length;
      const victims = [
        ...new Set(matchedEvents.map((ev) => ev.victim?.name).filter((name): name is string => Boolean(name))),
      ];
      clips.push({
        requestId: plan.request_id,
        mapName: plan.map_name ?? '',
        round: segment.round,
        perspective: segment.perspective === 'victim' ? 'victim' : 'killer',
        seconds: Math.round(((segment.end_tick - segment.start_tick) / tickRate) * 10) / 10,
        kills: segment.anchor_ticks?.length ?? 1,
        playerName: segment.target_player_name ?? '',
        weapons,
        headshots,
        victims,
      });
    }
  }
  return clips;
}

export async function studioLibraryHandler(): Promise<LibraryJob[]> {
  try {
    const entries = await readdir(studioLibrary, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
    const dirEntries = entries.filter((entry) => entry.isDirectory());
    const results = await Promise.all(
      dirEntries.map(async (entry): Promise<LibraryJob | undefined> => {
        try {
          const dir = jobPath(entry.name);
          const [status, media, edits, plans, settings, queue] = await Promise.all([
            studioStatusHandler(entry.name),
            ...['media.json', 'edits.json', 'plans.json', 'settings.json', 'queue.json'].map(async (file) => {
              try {
                return JSON.parse(await readFile(path.join(dir, file), 'utf8'));
              } catch (error) {
                if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
                  return file === 'settings.json' || file === 'queue.json' ? undefined : [];
                }
                throw error;
              }
            }),
          ]);
          return { ...status, media, edits, clips: extractClips(plans, queue), settings };
        } catch (error) {
          logger.warn(error);
          return undefined;
        }
      }),
    );
    return results
      .filter((job): job is LibraryJob => job !== undefined)
      .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  } catch (error) {
    handleError(error, 'Failed to read studio library');
  }
}

export async function studioControlHandler(payload: StudioControl): Promise<ControlReply> {
  try {
    const { videoQueue } = await import('csdm/server/video-queue');
    return await controlJob(payload, () => videoQueue.isBusy());
  } catch (error) {
    handleError(error, 'Failed to control studio job');
  }
}

export async function studioUpdateJobHandler(payload: StudioUpdateJobRequest): Promise<StudioReply> {
  if (
    typeof payload?.jobId !== 'string' ||
    !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(payload.jobId) ||
    (payload.preset !== undefined && !presets.includes(payload.preset))
  ) {
    return { error: 'invalid-request' };
  }
  try {
    const state = await readJobState(payload.jobId);
    if (!['ready', 'paused', 'failed', 'interrupted'].includes(state.phase)) {
      return { error: 'busy' };
    }
    return await runLibraryBridge<StudioReply>({
      action: 'update-job',
      jobId: payload.jobId,
      preset: payload.preset,
      visualOverrides: payload.visualOverrides,
      removeRequestId: payload.removeRequestId,
      fast: payload.fast,
    });
  } catch (error) {
    handleError(error, 'Failed to update studio job');
  }
}

async function pathExists(targetPath: string) {
  if (!targetPath) return false;
  try {
    await access(targetPath);
    return true;
  } catch {
    return false;
  }
}

async function isFile(targetPath: string) {
  if (!targetPath) return false;
  try {
    return (await stat(targetPath)).isFile();
  } catch {
    return false;
  }
}

async function checkEnvNative(): Promise<StudioEnvCheck> {
  const cfgPath = path.join(process.env.APPDATA ?? '', 'CS2 Insight Agent', 'data', 'cs2-insight.config.json');
  const configExists = await isFile(cfgPath);
  let cfg: Record<string, unknown> = {};
  if (configExists) {
    try {
      cfg = JSON.parse(await readFile(cfgPath, 'utf8')) as Record<string, unknown>;
    } catch {
      cfg = {};
    }
  }
  const cs2Path = typeof cfg.cs2_path === 'string' ? cfg.cs2_path : '';
  const ffmpegPath = typeof cfg.ffmpeg_path === 'string' ? cfg.ffmpeg_path : '';
  const obs = typeof cfg.obs === 'object' && cfg.obs !== null ? (cfg.obs as Record<string, unknown>) : {};
  const obsHost =
    typeof obs.host === 'string' && obs.host
      ? obs.host
      : typeof cfg.obs_host === 'string' && cfg.obs_host
        ? cfg.obs_host
        : '127.0.0.1';
  const obsPort = Number(obs.port || cfg.obs_port || 4455) || 4455;
  const obsPath =
    typeof obs.obs_path === 'string' && obs.obs_path
      ? obs.obs_path
      : typeof cfg.obs_path === 'string'
        ? cfg.obs_path
        : '';
  const toolsDir = path.join(root, 'insight', 'tools');
  const requiredTools = ['demo-terminal-phase.exe', 'demo-sky-handle-rewriter.exe', 'demo-input-hud-track.exe'];
  const mapfxDir = path.join(root, 'runs', 'runtime', 'mapfx');

  const [cs2Ready, ffmpegReady, obsPathReady, toolChecks, mapfxEntries] = await Promise.all([
    pathExists(cs2Path),
    isFile(ffmpegPath),
    isFile(obsPath),
    Promise.all(requiredTools.map(async (name) => ({ name, ok: await isFile(path.join(toolsDir, name)) }))),
    readdir(mapfxDir).catch(() => []),
  ]);

  const missingTools = toolChecks.filter((t) => !t.ok).map((t) => t.name);
  return {
    configExists,
    cs2Ready,
    cs2Path,
    ffmpegReady,
    ffmpegPath,
    obsConfigured: Boolean(obsPathReady || obs.obs_config_verified),
    obsAddress: `${obsHost}:${obsPort}`,
    toolsReady: missingTools.length === 0,
    missingTools,
    mapfxReady: mapfxEntries.length > 0,
  };
}

let cachedEnvCheck: { value: StudioEnvCheck; expiresAt: number } | undefined;

export async function studioEnvCheckHandler(): Promise<StudioEnvCheck> {
  if (cachedEnvCheck && Date.now() < cachedEnvCheck.expiresAt) {
    return cachedEnvCheck.value;
  }
  try {
    const value = await checkEnvNative();
    cachedEnvCheck = { value, expiresAt: Date.now() + 60_000 };
    return value;
  } catch (error) {
    handleError(error, 'Failed to check studio environment');
  }
}

export async function studioGetConfigHandler(): Promise<StudioConfig> {
  try {
    return await runLibraryBridge<StudioConfig>({ action: 'get-config' });
  } catch (error) {
    handleError(error, 'Failed to read studio config');
  }
}

export async function studioSaveConfigHandler(payload: StudioSaveConfigRequest): Promise<StudioConfig> {
  try {
    cachedEnvCheck = undefined;
    return await runLibraryBridge<StudioConfig>({ action: 'save-config', ...payload });
  } catch (error) {
    handleError(error, 'Failed to save studio config');
  }
}

export async function studioTestObsHandler(payload?: {
  obsHost?: string;
  obsPort?: number;
}): Promise<StudioTestObsResult> {
  try {
    return await runLibraryBridge<StudioTestObsResult>({ action: 'test-obs', ...payload });
  } catch (error) {
    handleError(error, 'Failed to test OBS connection');
  }
}

export async function studioCalibrateObsHandler(): Promise<StudioCalibrateObsResult> {
  try {
    cachedEnvCheck = undefined;
    return await runLibraryBridge<StudioCalibrateObsResult>({ action: 'calibrate-obs' });
  } catch (error) {
    handleError(error, 'Failed to calibrate OBS scenes');
  }
}
