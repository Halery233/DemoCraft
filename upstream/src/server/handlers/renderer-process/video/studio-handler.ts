import {
  controlJob,
  getStudioEnv,
  isProjectActive,
  jobPath,
  projectPath,
  readJobState,
  readProjectState,
  resolveStudioPython,
  studioLibrary,
  studioProjectsDir,
  studioRoot as root,
} from 'csdm/server/studio-session';
import type { StudioControl, ControlReply } from 'csdm/server/studio-session';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { access, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { Game } from 'csdm/common/types/counter-strike';
import { db } from 'csdm/node/database/database';
import {
  cancelFfmpegInstall,
  getFfmpegInstallState,
  startFfmpegInstall,
  type FfmpegInstallEdition,
  type FfmpegInstallState,
} from 'csdm/node/video/ffmpeg/studio-ffmpeg-installer';
import { handleError } from '../../handle-error';

const presets = ['clean', 'aurora', 'pov', 'tactical', 'reflection', 'rain', 'winter', 'storm'] as const;
const modes = ['highlight', 'kill_compilation', 'death_compilation'] as const;
export type StudioSkyboxId =
  | 'default'
  | 'cartoon'
  | 'cartoon1'
  | 'cartoon2'
  | 'cartoon3'
  | 'cartoon4'
  | 'cartoon5'
  | 'cartoon6'
  | 'cartoon7'
  | 'cartoon8'
  | 'cartoon9'
  | 'cartoon10'
  | 'chroma_green'
  | 'chroma_blue';

export type StudioMapMaterialId = 'default' | 'waxed_reflection' | 'waxed_reflection_strong' | 'snow_ground';
export type StudioCrosshairPreset = 'default' | 'white' | 'green' | 'cyan' | 'yellow' | 'none';

export type StudioVisualOverrides = {
  skybox?: StudioSkyboxId;
  material?: StudioMapMaterialId;
  weather?: string;
  crosshair?: StudioCrosshairPreset;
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
  victim?: boolean;
  victim_pre?: number;
  victim_post?: number;
  victim_interleave?: boolean;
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
  framemeldAvailable?: boolean;
  framemeldVersion?: string;
  framemeldSharpenAvailable?: boolean;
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
export type StudioFfmpegInstallStartResult = {
  started: boolean;
  state: FfmpegInstallState;
};
export type { FfmpegInstallEdition, FfmpegInstallState };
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
export type StudioRecordingBlocker = {
  id: 'faceit-ac' | '5e-ac' | 'pw-ac' | 'esea-ac' | 'cs2-running';
  name: string;
  severity: 'error' | 'warning';
  processes: string[];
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
  blockers: StudioRecordingBlocker[];
};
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
  ok: boolean;
  deletedFiles: number;
  freedBytes: number;
  error?: string;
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
export type StudioStatus = StudioSummary & {
  completed: number;
  remaining: string[];
  phase: string;
  error?: string;
  progress?: number;
  stageMessage?: string;
  lastExportPath?: string;
};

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

export type StudioKillMarker = {
  videoSec: number;
  weapon?: string;
  headshot?: boolean;
  victimName?: string;
};
export type StudioMedia = {
  path: string;
  name: string;
  kind: 'clip' | 'montage';
  seconds: number;
  width: number;
  height: number;
  bytes: number;
  kills: number;
  requestId?: string;
  killMarkers?: StudioKillMarker[];
};
export type StudioProbeMediaResult = {
  ok: boolean;
  path?: string;
  name?: string;
  kind?: 'video' | 'audio';
  durationSec?: number;
  width?: number;
  height?: number;
  hasAudio?: boolean;
  bytes?: number;
  error?: string;
};
export type StudioTimelineSavePayload = {
  jobId: string;
  document: Record<string, unknown>;
};
export type StudioProjectSummary = {
  id: string;
  name: string;
  updatedAt: string;
  clipCount: number;
  durationSec: number;
  phase: string;
  progress?: number;
  stageMessage?: string;
  lastExportPath?: string;
  elapsedSeconds?: number;
  error?: string;
};
export type StudioCreateProjectPayload = {
  name?: string;
  document?: Record<string, unknown>;
};
export type StudioCreateProjectResult = {
  id: string;
  summary: StudioProjectSummary;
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
          const [status, media, edits, plans, settings, queue, rawResults] = await Promise.all([
            studioStatusHandler(entry.name),
            ...['media.json', 'edits.json', 'plans.json', 'settings.json', 'queue.json', 'results.json'].map(
              async (file) => {
                try {
                  return JSON.parse(await readFile(path.join(dir, file), 'utf8'));
                } catch (error) {
                  if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
                    return file === 'settings.json' || file === 'queue.json' ? undefined : [];
                  }
                  throw error;
                }
              },
            ),
          ]);
          const markersByRequest = new Map<string, StudioKillMarker[]>();
          if (Array.isArray(rawResults)) {
            for (const row of rawResults as {
              request_id?: string;
              kill_markers?: {
                video_sec?: number;
                kind?: string;
                perspective?: string;
                weapon?: string;
                headshot?: boolean;
                victim_name?: string;
              }[];
            }[]) {
              if (!row?.request_id || !Array.isArray(row.kill_markers)) continue;
              const kills = row.kill_markers
                .filter(
                  (m) =>
                    typeof m?.video_sec === 'number' &&
                    Number.isFinite(m.video_sec) &&
                    m.video_sec >= 0 &&
                    (m.kind === 'kill' || !m.kind) &&
                    (m.perspective === 'killer' || !m.perspective),
                )
                .map((m) => ({
                  videoSec: Math.round((m.video_sec as number) * 100) / 100,
                  weapon: m.weapon,
                  headshot: m.headshot,
                  victimName: m.victim_name,
                }))
                .sort((a, b) => a.videoSec - b.videoSec);
              if (kills.length > 0) {
                markersByRequest.set(row.request_id, kills);
              }
            }
          }
          const enrichedMedia: StudioMedia[] = Array.isArray(media)
            ? (media as StudioMedia[])
                .filter((item) => typeof item?.path === 'string' && item.path.length > 0 && existsSync(item.path))
                .map((item) =>
                  item.requestId && markersByRequest.has(item.requestId)
                    ? { ...item, killMarkers: markersByRequest.get(item.requestId) }
                    : item,
                )
            : [];
          return { ...status, media: enrichedMedia, edits, clips: extractClips(plans, queue), settings };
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

const RECORDING_BLOCKER_RULES: {
  id: StudioRecordingBlocker['id'];
  name: string;
  severity: StudioRecordingBlocker['severity'];
  processNames: string[];
}[] = [
  {
    id: 'faceit-ac',
    name: 'FACEIT Anti-Cheat',
    severity: 'error',
    processNames: ['faceitclient.exe', 'faceitservice.exe'],
  },
  {
    id: '5e-ac',
    name: '5E Anti-Cheat',
    severity: 'error',
    processNames: ['5eac.exe', '5e_ac.exe', '5earenaac.exe', '5eanticheat.exe', '5eclientac.exe'],
  },
  {
    id: 'pw-ac',
    name: 'Perfect World Anti-Cheat',
    severity: 'error',
    processNames: ['pwac.exe', 'pwa_ac.exe', 'perfectworldac.exe', 'b5ac.exe'],
  },
  {
    id: 'esea-ac',
    name: 'ESEA Anti-Cheat',
    severity: 'error',
    processNames: ['eseaclient.exe'],
  },
  {
    id: 'cs2-running',
    name: 'Counter-Strike 2',
    severity: 'warning',
    processNames: ['cs2.exe'],
  },
];

async function detectRecordingBlockers(): Promise<StudioRecordingBlocker[]> {
  if (process.platform !== 'win32') return [];
  const runningNames = await new Promise<Set<string>>((resolve) => {
    execFile('tasklist', ['/FO', 'CSV', '/NH'], { timeout: 3000, windowsHide: true }, (error, stdout) => {
      const names = new Set<string>();
      if (!error && stdout) {
        for (const line of stdout.split(/\r?\n/)) {
          const match = /^"([^"]+)"/.exec(line.trim());
          if (match?.[1]) {
            names.add(match[1].toLowerCase());
          }
        }
      }
      resolve(names);
    });
  });

  const blockers: StudioRecordingBlocker[] = [];
  for (const rule of RECORDING_BLOCKER_RULES) {
    const matched = rule.processNames.filter((procName) => runningNames.has(procName));
    if (matched.length > 0) {
      blockers.push({
        id: rule.id,
        name: rule.name,
        severity: rule.severity,
        processes: matched,
      });
    }
  }
  return blockers;
}

type StaticStudioEnvCheck = Omit<StudioEnvCheck, 'blockers'>;

async function checkEnvNative(): Promise<StaticStudioEnvCheck> {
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

let cachedEnvCheck: { value: StaticStudioEnvCheck; expiresAt: number } | undefined;

export async function studioEnvCheckHandler(): Promise<StudioEnvCheck> {
  try {
    const [staticEnv, blockers] = await Promise.all([
      cachedEnvCheck && Date.now() < cachedEnvCheck.expiresAt
        ? Promise.resolve(cachedEnvCheck.value)
        : checkEnvNative().then((value) => {
            cachedEnvCheck = { value, expiresAt: Date.now() + 60_000 };
            return value;
          }),
      detectRecordingBlockers(),
    ]);
    return { ...staticEnv, blockers };
  } catch (error) {
    handleError(error, 'Failed to check studio environment');
  }
}

function normalizePathKey(filePath: string): string {
  return path.resolve(filePath).toLowerCase();
}

export async function studioDeleteMediaClipsHandler(
  payload: StudioDeleteMediaClipsPayload,
): Promise<StudioDeleteMediaResult> {
  try {
    if (!payload?.jobId || !Array.isArray(payload.paths) || payload.paths.length === 0) {
      return { ok: false, deletedFiles: 0, freedBytes: 0, error: 'Invalid request' };
    }
    if (isProjectActive(payload.jobId)) {
      return { ok: false, deletedFiles: 0, freedBytes: 0, error: 'Task is currently running' };
    }
    const dir = jobPath(payload.jobId);
    const mediaFile = path.join(dir, 'media.json');
    let existingMedia: StudioMedia[] = [];
    try {
      const parsed = JSON.parse(await readFile(mediaFile, 'utf8'));
      if (Array.isArray(parsed)) {
        existingMedia = parsed as StudioMedia[];
      }
    } catch {
      return { ok: false, deletedFiles: 0, freedBytes: 0, error: 'Media list not found' };
    }

    const targetKeys = new Set(payload.paths.filter((p) => typeof p === 'string' && p.trim()).map(normalizePathKey));
    const toDelete = existingMedia.filter((item) => item?.path && targetKeys.has(normalizePathKey(item.path)));
    const remaining = existingMedia.filter((item) => !item?.path || !targetKeys.has(normalizePathKey(item.path)));

    let deletedFiles = 0;
    let freedBytes = 0;
    if (payload.deleteFiles) {
      for (const item of toDelete) {
        try {
          const st = await stat(item.path);
          if (st.isFile()) {
            await rm(item.path, { force: true });
            deletedFiles += 1;
            freedBytes += st.size;
          }
        } catch {
          // File may already be moved or removed externally.
        }
      }
    }

    await writeFile(mediaFile, JSON.stringify(remaining, null, 2), 'utf8');

    // Keep results.json aligned so reconcile does not resurface deleted clips.
    const resultsFile = path.join(dir, 'results.json');
    try {
      const parsedResults = JSON.parse(await readFile(resultsFile, 'utf8'));
      if (Array.isArray(parsedResults)) {
        const filteredResults = parsedResults.filter((row: { output_path?: string }) => {
          if (!row?.output_path) return true;
          return !targetKeys.has(normalizePathKey(row.output_path));
        });
        await writeFile(resultsFile, JSON.stringify(filteredResults, null, 2), 'utf8');
      }
    } catch {
      // results.json is optional.
    }

    return { ok: true, deletedFiles, freedBytes };
  } catch (error) {
    handleError(error, 'Failed to delete studio media clips');
  }
}

export async function studioDeleteJobHandler(payload: StudioDeleteJobPayload): Promise<StudioDeleteMediaResult> {
  try {
    if (!payload?.jobId) {
      return { ok: false, deletedFiles: 0, freedBytes: 0, error: 'Invalid request' };
    }
    if (isProjectActive(payload.jobId)) {
      return { ok: false, deletedFiles: 0, freedBytes: 0, error: 'Task is currently running' };
    }
    const dir = jobPath(payload.jobId);
    let deletedFiles = 0;
    let freedBytes = 0;

    if (payload.deleteFiles) {
      try {
        const parsed = JSON.parse(await readFile(path.join(dir, 'media.json'), 'utf8'));
        if (Array.isArray(parsed)) {
          for (const item of parsed as StudioMedia[]) {
            // Only remove recorded raw clips automatically; never delete exported montages stored outside the job folder.
            if (item?.kind !== 'clip' || !item.path) continue;
            try {
              const st = await stat(item.path);
              if (st.isFile()) {
                await rm(item.path, { force: true });
                deletedFiles += 1;
                freedBytes += st.size;
              }
            } catch {
              // Ignore already-deleted files.
            }
          }
        }
      } catch {
        // media.json may not exist for unrecorded queues.
      }
    }

    await rm(dir, { recursive: true, force: true });
    return { ok: true, deletedFiles, freedBytes };
  } catch (error) {
    handleError(error, 'Failed to delete studio recording queue');
  }
}

type FrameMeldProbeResult = {
  framemeldAvailable: boolean;
  framemeldVersion: string;
  framemeldSharpenAvailable: boolean;
};

const frameMeldProbeCache = new Map<string, FrameMeldProbeResult>();

function getInsightConfigPath(): string {
  return path.join(process.env.APPDATA ?? '', 'CS2 Insight Agent', 'data', 'cs2-insight.config.json');
}

async function readInsightConfigJson(): Promise<Record<string, unknown>> {
  try {
    const raw = await readFile(getInsightConfigPath(), 'utf8');
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

async function writeInsightConfigJson(cfg: Record<string, unknown>): Promise<void> {
  const cfgPath = getInsightConfigPath();
  await mkdir(path.dirname(cfgPath), { recursive: true });
  await writeFile(cfgPath, JSON.stringify(cfg, null, 2), 'utf8');
}

async function probeFrameMeldNative(ffmpegPath: string): Promise<FrameMeldProbeResult> {
  const empty: FrameMeldProbeResult = {
    framemeldAvailable: false,
    framemeldVersion: '',
    framemeldSharpenAvailable: false,
  };
  const trimmed = ffmpegPath.trim();
  if (!trimmed) return empty;
  let mtimeMs = 0;
  try {
    const st = await stat(trimmed);
    if (!st.isFile()) return empty;
    mtimeMs = Math.floor(st.mtimeMs);
  } catch {
    return empty;
  }
  const cacheKey = `${path.resolve(trimmed).toLowerCase()}::${mtimeMs}`;
  const cached = frameMeldProbeCache.get(cacheKey);
  if (cached) return cached;

  const result = await new Promise<FrameMeldProbeResult>((resolve) => {
    execFile(trimmed, ['-framemeld', '--capabilities-json'], { timeout: 6000, windowsHide: true }, (error, stdout) => {
      if (error || !stdout) {
        resolve(empty);
        return;
      }
      try {
        const payload = JSON.parse(stdout) as {
          protocol?: string;
          api_version?: number;
          version?: string;
          features?: unknown[];
        };
        if (payload.protocol !== 'org.framemeld.cli' || Number(payload.api_version ?? 0) < 1) {
          resolve(empty);
          return;
        }
        const version = String(payload.version ?? '');
        const features = new Set(
          Array.isArray(payload.features) ? payload.features.filter((f): f is string => typeof f === 'string') : [],
        );
        const verMatch = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
        const isAtLeast015 = Boolean(
          verMatch &&
          (Number(verMatch[1]) > 0 ||
            (Number(verMatch[1]) === 0 &&
              (Number(verMatch[2]) > 1 || (Number(verMatch[2]) === 1 && Number(verMatch[3]) >= 5)))),
        );
        resolve({
          framemeldAvailable: true,
          framemeldVersion: version,
          framemeldSharpenAvailable:
            isAtLeast015 && features.has('independent-sharpen-v1') && features.has('final-luma-sharpen-v1'),
        });
      } catch {
        resolve(empty);
      }
    });
  });
  frameMeldProbeCache.set(cacheKey, result);
  return result;
}

async function buildStudioConfigNative(): Promise<StudioConfig> {
  const cfg = await readInsightConfigJson();
  const obs = typeof cfg.obs === 'object' && cfg.obs !== null ? (cfg.obs as Record<string, unknown>) : {};
  const defaultVideos = path.join(os.homedir(), 'Videos');
  const ffmpegPath = typeof cfg.ffmpeg_path === 'string' ? cfg.ffmpeg_path : '';
  const fm = await probeFrameMeldNative(ffmpegPath);
  return {
    cs2Path: typeof cfg.cs2_path === 'string' ? cfg.cs2_path : '',
    cs2ExtraLaunchArgs: typeof cfg.cs2_extra_launch_args === 'string' ? cfg.cs2_extra_launch_args : '-fullscreen',
    ffmpegPath,
    framemeldAvailable: fm.framemeldAvailable,
    framemeldVersion: fm.framemeldVersion,
    framemeldSharpenAvailable: fm.framemeldSharpenAvailable,
    montageEncoder: typeof cfg.montage_encoder === 'string' && cfg.montage_encoder ? cfg.montage_encoder : 'libx264',
    recordingOutputDir:
      typeof cfg.recording_output_dir === 'string' && cfg.recording_output_dir
        ? cfg.recording_output_dir
        : defaultVideos,
    montageExportDir: typeof cfg.montage_export_dir === 'string' ? cfg.montage_export_dir : '',
    obsPath: typeof obs.obs_path === 'string' ? obs.obs_path : '',
    obsHost: typeof obs.host === 'string' && obs.host ? obs.host : '127.0.0.1',
    obsPort: Number(obs.port || 4455) || 4455,
    hasObsPassword: Boolean(obs.password),
    obsGameScene:
      typeof cfg.obs_game_scene_name === 'string' && cfg.obs_game_scene_name
        ? cfg.obs_game_scene_name
        : 'CS2 Insight Recording',
    obsBlackScene:
      typeof cfg.obs_black_scene_name === 'string' && cfg.obs_black_scene_name
        ? cfg.obs_black_scene_name
        : 'CS2 Insight Black',
    obsVerified: Boolean(obs.obs_config_verified),
  };
}

export async function studioGetConfigHandler(): Promise<StudioConfig> {
  try {
    return await buildStudioConfigNative();
  } catch (error) {
    handleError(error, 'Failed to read studio config');
  }
}

export async function studioSaveConfigHandler(payload: StudioSaveConfigRequest): Promise<StudioConfig> {
  try {
    cachedEnvCheck = undefined;
    const cfg = await readInsightConfigJson();
    const obs: Record<string, unknown> =
      typeof cfg.obs === 'object' && cfg.obs !== null ? { ...(cfg.obs as Record<string, unknown>) } : {};
    if (payload.cs2Path !== undefined) cfg.cs2_path = payload.cs2Path.trim();
    if (payload.cs2ExtraLaunchArgs !== undefined) cfg.cs2_extra_launch_args = payload.cs2ExtraLaunchArgs.trim();
    if (payload.ffmpegPath !== undefined) cfg.ffmpeg_path = payload.ffmpegPath.trim();
    if (payload.montageEncoder !== undefined) cfg.montage_encoder = payload.montageEncoder.trim() || 'libx264';
    if (payload.recordingOutputDir !== undefined) cfg.recording_output_dir = payload.recordingOutputDir.trim();
    if (payload.montageExportDir !== undefined) cfg.montage_export_dir = payload.montageExportDir.trim();
    if (payload.obsPath !== undefined) obs.obs_path = payload.obsPath.trim();
    if (payload.obsHost !== undefined) obs.host = payload.obsHost.trim() || '127.0.0.1';
    if (payload.obsPort !== undefined) {
      const parsed = Math.trunc(Number(payload.obsPort));
      obs.port = Number.isFinite(parsed) && parsed >= 1 && parsed <= 65535 ? parsed : 4455;
    }
    if (payload.obsPassword) obs.password = payload.obsPassword;
    if (payload.obsGameScene !== undefined) {
      cfg.obs_game_scene_name = payload.obsGameScene.trim() || 'CS2 Insight Recording';
    }
    if (payload.obsBlackScene !== undefined) {
      cfg.obs_black_scene_name = payload.obsBlackScene.trim() || 'CS2 Insight Black';
    }
    cfg.obs = obs;
    await writeInsightConfigJson(cfg);
    return await buildStudioConfigNative();
  } catch (error) {
    handleError(error, 'Failed to save studio config');
  }
}

export function studioStartFfmpegInstallHandler(
  edition: FfmpegInstallEdition,
): Promise<StudioFfmpegInstallStartResult> {
  try {
    return Promise.resolve(
      startFfmpegInstall(edition, async (executablePath) => {
        await studioSaveConfigHandler({ ffmpegPath: executablePath });
      }),
    );
  } catch (error) {
    handleError(error, 'Failed to start FFmpeg installation');
  }
}

export function studioGetFfmpegInstallStateHandler(): Promise<FfmpegInstallState> {
  return Promise.resolve(getFfmpegInstallState());
}

export function studioCancelFfmpegInstallHandler(): Promise<FfmpegInstallState> {
  return Promise.resolve(cancelFfmpegInstall());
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

export async function studioProbeMediaHandler(filePath: string): Promise<StudioProbeMediaResult> {
  if (typeof filePath !== 'string' || !filePath.trim()) {
    return { ok: false, error: 'Invalid file path' };
  }
  try {
    return await runLibraryBridge<StudioProbeMediaResult>({ action: 'probe-media', filePath: filePath.trim() });
  } catch (error) {
    handleError(error, 'Failed to probe media file');
  }
}

function computeDocMetrics(doc: Record<string, unknown>): { clipCount: number; durationSec: number } {
  const clips = Array.isArray(doc.clips) ? (doc.clips as Record<string, unknown>[]) : [];
  let maxEnd = 0;
  for (const clip of clips) {
    const trimIn = Number(clip.trimIn ?? 0) || 0;
    const trimOut = Number(clip.trimOut ?? 0) || 0;
    const speed = Math.max(0.25, Number(clip.speed ?? 1) || 1);
    const start = Number(clip.timelineStart ?? 0) || 0;
    maxEnd = Math.max(maxEnd, start + Math.max(0, trimOut - trimIn) / speed);
  }
  return { clipCount: clips.length, durationSec: Math.round(maxEnd * 10) / 10 };
}

export async function studioListProjectsHandler(): Promise<StudioProjectSummary[]> {
  try {
    const entries = await readdir(studioProjectsDir, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
    const dirs = entries.filter((entry) => entry.isDirectory());
    const items = await Promise.all(
      dirs.map(async (entry): Promise<StudioProjectSummary | undefined> => {
        try {
          const dir = projectPath(entry.name);
          const raw = await readFile(path.join(dir, 'editor-project.json'), 'utf8');
          const doc = JSON.parse(raw) as Record<string, unknown>;
          const state = await readProjectState(entry.name);
          const { clipCount, durationSec } = computeDocMetrics(doc);
          const name = typeof doc.name === 'string' && doc.name.trim() ? doc.name.trim() : entry.name.slice(0, 8);
          const updatedAt =
            typeof doc.updatedAt === 'string' && doc.updatedAt
              ? doc.updatedAt
              : (await stat(path.join(dir, 'editor-project.json'))).mtime.toISOString();
          return {
            id: entry.name,
            name,
            updatedAt,
            clipCount,
            durationSec,
            phase: state.phase,
            progress: state.progress,
            stageMessage: state.stageMessage,
            lastExportPath: state.lastExportPath,
            elapsedSeconds: state.elapsedSeconds,
            error: state.error,
          };
        } catch {
          return undefined;
        }
      }),
    );
    return items
      .filter((item): item is StudioProjectSummary => item !== undefined)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (error) {
    handleError(error, 'Failed to list studio projects');
  }
}

export async function studioCreateProjectHandler(
  payload?: StudioCreateProjectPayload,
): Promise<StudioCreateProjectResult> {
  try {
    const id = randomUUID();
    const dir = projectPath(id);
    await mkdir(dir, { recursive: true });
    const now = new Date().toISOString();
    const name = (payload?.name || '').trim() || `Project ${now.slice(5, 16).replace('T', ' ')}`;
    const doc: Record<string, unknown> = {
      ...payload?.document,
      version: 1,
      jobId: id,
      name,
      updatedAt: now,
    };
    await writeFile(path.join(dir, 'editor-project.json'), JSON.stringify(doc, null, 2), 'utf8');
    await writeFile(path.join(dir, 'state.json'), JSON.stringify({ phase: 'ready' }), 'utf8');
    const { clipCount, durationSec } = computeDocMetrics(doc);
    return {
      id,
      summary: {
        id,
        name,
        updatedAt: now,
        clipCount,
        durationSec,
        phase: 'ready',
      },
    };
  } catch (error) {
    handleError(error, 'Failed to create studio project');
  }
}

export async function studioDeleteProjectHandler(projectId: string): Promise<{ ok: boolean }> {
  try {
    const dir = projectPath(projectId);
    if (isProjectActive(projectId)) {
      return { ok: false };
    }
    await rm(dir, { recursive: true, force: true });
    return { ok: true };
  } catch (error) {
    handleError(error, 'Failed to delete studio project');
  }
}

export async function studioSaveTimelineHandler(payload: StudioTimelineSavePayload): Promise<{ ok: boolean }> {
  try {
    const projDir = projectPath(payload.jobId);
    const libDir = jobPath(payload.jobId);
    const targetDir = existsSync(projDir) || !existsSync(libDir) ? projDir : libDir;
    await mkdir(targetDir, { recursive: true });
    const nextDoc = {
      ...payload.document,
      updatedAt: new Date().toISOString(),
    };
    await writeFile(path.join(targetDir, 'editor-project.json'), JSON.stringify(nextDoc, null, 2), 'utf8');
    return { ok: true };
  } catch (error) {
    handleError(error, 'Failed to save editor timeline');
  }
}

export async function studioLoadTimelineHandler(jobId: string): Promise<Record<string, unknown> | null> {
  try {
    const projFile = path.join(projectPath(jobId), 'editor-project.json');
    if (existsSync(projFile)) {
      return JSON.parse(await readFile(projFile, 'utf8')) as Record<string, unknown>;
    }
    const raw = await readFile(path.join(jobPath(jobId), 'editor-project.json'), 'utf8');
    return JSON.parse(raw) as Record<string, unknown>;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null;
    }
    handleError(error, 'Failed to load editor timeline');
  }
}
