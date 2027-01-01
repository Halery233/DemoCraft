import type { LibraryJob, StudioKillMarker } from 'csdm/server/handlers/renderer-process/video/studio-handler';

export type LiteCutTransitionType =
  | 'cut'
  | 'fade'
  | 'flash'
  | 'dip'
  | 'zoom'
  | 'wipe_l'
  | 'wipe_r'
  | 'slide_up'
  | 'slide_down';

export type LiteCutFilterId = 'none' | 'esports' | 'cold' | 'warm' | 'vintage' | 'highcon' | 'fade' | 'night';

export type LiteCutTextPresetId =
  | 'plain'
  | 'creator'
  | 'retro'
  | 'bubble'
  | 'large-title'
  | 'ace'
  | 'clutch'
  | 'namecard';

export type LiteCutCanvasId = '16:9' | '9:16' | '1:1' | '4:3';
export type LiteCutCanvasFit = 'contain' | 'cover' | 'blur';
export type LiteCutEncoder = 'auto' | 'h264_nvenc' | 'h264_amf' | 'h264_qsv' | 'libx264';
export type LiteCutOutputFormat = 'mp4' | 'mov' | 'mkv';
export type FrameBlendMode = 'off' | 'ffmpeg_blend' | 'framemeld';
export type FrameBlendStrength = 'light' | 'medium' | 'strong';

export type EditorClip = {
  id: string;
  name: string;
  filePath: string;
  requestId?: string;
  sourceDuration: number;
  width: number;
  height: number;
  timelineStart: number;
  trimIn: number;
  trimOut: number;
  speed: number;
  reverse: boolean;
  freezeFrameSec?: number; // 0..30s tail freeze (LiteCut native freeze_frame_sec)
  volume: number;
  muted: boolean;
  fadeInSec: number;
  fadeOutSec: number;
  filterPreset: LiteCutFilterId;
  brightness: number; // -100..100
  contrast: number; // -100..100
  saturation: number; // -100..100
  contentFit: 'inherit' | 'contain' | 'cover' | 'blur';
  kills: number;
  killMarkers: StudioKillMarker[];
};

export type EditorTransition = {
  id: string;
  fromClipId: string;
  toClipId: string;
  type: LiteCutTransitionType;
  durationSec: number;
};

export type EditorTextOverlay = {
  id: string;
  content: string;
  presetId: LiteCutTextPresetId;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  fillColor: string;
  align: 'left' | 'center' | 'right';
  timelineStart: number;
  duration: number;
  x: number; // 0..1
  y: number; // 0..1
  opacity: number; // 0..1
  isKillLabel?: boolean;
};

export type EditorBgm = {
  path: string;
  name: string;
  durationSec: number;
  volume: number; // 0..2
  startSec: number;
  fadeInSec: number;
  fadeOutSec: number;
  duckingEnabled: boolean;
  duckingVolume: number; // 0..1
};

export type EditorAudioClip = {
  id: string;
  path: string;
  name: string;
  sourceDuration: number;
  timelineStart: number;
  trimIn: number;
  trimOut: number;
  volume: number; // 0..2
  muted: boolean;
  fadeInSec: number;
  fadeOutSec: number;
};

export type EditorExternalMedia = {
  path: string;
  name: string;
  kind: 'video' | 'audio';
  durationSec: number;
  width: number;
  height: number;
  bytes: number;
};

export type EditorOutputConfig = {
  canvasId: LiteCutCanvasId;
  width: number;
  height: number;
  fps: number;
  canvasFit: LiteCutCanvasFit;
  blurAmount: number;
  encoder: LiteCutEncoder;
  encoderTier: 'quality' | 'fast';
  filename: string;
  format?: LiteCutOutputFormat;
  masterVolume: number;
  frameBlendMode?: FrameBlendMode;
  frameBlendStrength?: FrameBlendStrength;
  sharpenEnabled?: boolean;
  sharpenAmount?: number;
};

export type EditorDocument = {
  version: 1;
  jobId: string;
  name?: string;
  updatedAt?: string;
  // When the last edit was made. Tells unsaved edits from the ones the project file already has.
  editedAt?: number;
  clips: EditorClip[];
  transitions: EditorTransition[];
  overlays: EditorTextOverlay[];
  bgm: EditorBgm | null;
  audioClips?: EditorAudioClip[];
  externalMedia: EditorExternalMedia[];
  output: EditorOutputConfig;
};

export type EditorSelection =
  | { kind: 'none' }
  | { kind: 'clip'; id: string }
  | { kind: 'overlay'; id: string }
  | { kind: 'transition'; fromClipId: string; toClipId: string }
  | { kind: 'bgm'; id?: string };

export const CANVAS_PRESETS: { id: LiteCutCanvasId; width: number; height: number; tag: string }[] = [
  { id: '16:9', width: 1920, height: 1080, tag: '16:9' },
  { id: '9:16', width: 1080, height: 1920, tag: '9:16' },
  { id: '1:1', width: 1080, height: 1080, tag: '1:1' },
  { id: '4:3', width: 1440, height: 1080, tag: '4:3' },
];

/* oxlint-disable lingui/no-unlocalized-strings */
export const FILTER_CSS_MAP: Record<LiteCutFilterId, string> = {
  none: 'none',
  esports: 'saturate(1.35) contrast(1.12)',
  cold: 'saturate(0.9) hue-rotate(15deg) brightness(1.05)',
  warm: 'sepia(0.35) saturate(1.2)',
  vintage: 'sepia(0.55) contrast(1.08) brightness(0.95)',
  highcon: 'contrast(1.35) saturate(1.1)',
  fade: 'saturate(0.55) brightness(1.08)',
  night: 'brightness(0.82) saturate(0.75) hue-rotate(-8deg)',
};

export const FILTER_SWATCH_MAP: Record<LiteCutFilterId, string> = {
  none: 'linear-gradient(135deg, #52525b 0%, #27272a 100%)',
  esports: 'linear-gradient(135deg, #047857 0%, #18181b 100%)',
  cold: 'linear-gradient(135deg, #0e7490 0%, #0f172a 100%)',
  warm: 'linear-gradient(135deg, #b45309 0%, #1c1917 100%)',
  vintage: 'linear-gradient(135deg, #78350f 0%, #0c0a09 100%)',
  highcon: 'linear-gradient(135deg, #404040 0%, #000000 100%)',
  fade: 'linear-gradient(135deg, #78716c 0%, #292524 100%)',
  night: 'linear-gradient(135deg, #1e1b4b 0%, #000000 100%)',
};
/* oxlint-enable lingui/no-unlocalized-strings */

export type TextPresetMeta = {
  id: LiteCutTextPresetId;
  sample: string;
  fillColor: string;
  fontSize: number;
  fontWeight: number;
  background: string;
};

/* oxlint-disable lingui/no-unlocalized-strings */
export const TEXT_PRESETS: TextPresetMeta[] = [
  {
    id: 'plain',
    sample: 'Highlight',
    fillColor: '#ffffff',
    fontSize: 52,
    fontWeight: 700,
    background: 'linear-gradient(135deg, #3f3f46 0%, #18181b 100%)',
  },
  {
    id: 'ace',
    sample: 'ACE!!',
    fillColor: '#fbbf24',
    fontSize: 78,
    fontWeight: 800,
    background: 'linear-gradient(135deg, #78350f 0%, #18181b 100%)',
  },
  {
    id: 'clutch',
    sample: 'CLUTCH',
    fillColor: '#67e8f9',
    fontSize: 72,
    fontWeight: 800,
    background: 'linear-gradient(135deg, #155e75 0%, #09090b 100%)',
  },
  {
    id: 'namecard',
    sample: 'PLAYER',
    fillColor: '#ffffff',
    fontSize: 44,
    fontWeight: 700,
    background: 'linear-gradient(90deg, #0c4a6e 0%, #18181b 100%)',
  },
  {
    id: 'creator',
    sample: 'CS2',
    fillColor: '#fde047',
    fontSize: 58,
    fontWeight: 700,
    background: 'linear-gradient(135deg, #27272a 0%, #09090b 100%)',
  },
  {
    id: 'large-title',
    sample: 'TITLE',
    fillColor: '#ffffff',
    fontSize: 82,
    fontWeight: 800,
    background: 'linear-gradient(135deg, #262626 0%, #000000 100%)',
  },
  {
    id: 'retro',
    sample: 'RETRO',
    fillColor: '#f0abfc',
    fontSize: 60,
    fontWeight: 700,
    background: 'linear-gradient(135deg, #581c87 0%, #18181b 100%)',
  },
  {
    id: 'bubble',
    sample: 'NICE',
    fillColor: '#ffffff',
    fontSize: 54,
    fontWeight: 700,
    background: 'linear-gradient(135deg, #3f3f46 0%, #27272a 100%)',
  },
];

export const FONT_FAMILIES = ['微软雅黑', '思源黑体 Medium', 'Impact', 'Noto Sans SC'] as const;
/* oxlint-enable lingui/no-unlocalized-strings */

let uidCounter = 1;
export function nextEditorId(prefix: string): string {
  uidCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${uidCounter}`;
}

export function getClipMediaDuration(clip: Pick<EditorClip, 'trimIn' | 'trimOut' | 'speed'>): number {
  const sourceSpan = Math.max(0.1, clip.trimOut - clip.trimIn);
  const safeSpeed = Math.max(0.25, Math.min(4, clip.speed || 1));
  return Math.round((sourceSpan / safeSpeed) * 1000) / 1000;
}

export function getClipTimelineDuration(
  clip: Pick<EditorClip, 'trimIn' | 'trimOut' | 'speed' | 'freezeFrameSec'>,
): number {
  const mediaDur = getClipMediaDuration(clip);
  const freeze = Math.max(0, Math.min(30, clip.freezeFrameSec ?? 0));
  return Math.round((mediaDur + freeze) * 1000) / 1000;
}

export function repackClips(clips: EditorClip[]): EditorClip[] {
  let cursor = 0;
  return clips.map((clip) => {
    const start = Math.round(cursor * 1000) / 1000;
    const duration = getClipTimelineDuration(clip);
    cursor += duration;
    return {
      ...clip,
      timelineStart: start,
    };
  });
}

export function syncTransitions(clips: EditorClip[], previous: EditorTransition[]): EditorTransition[] {
  if (clips.length <= 1) return [];
  const byPair = new Map<string, EditorTransition>();
  for (const item of previous) {
    byPair.set(`${item.fromClipId}::${item.toClipId}`, item);
  }
  const result: EditorTransition[] = [];
  for (let i = 0; i < clips.length - 1; i++) {
    const fromId = clips[i].id;
    const toId = clips[i + 1].id;
    const existing = byPair.get(`${fromId}::${toId}`);
    if (existing) {
      result.push(existing);
    } else {
      result.push({
        id: nextEditorId('tr'),
        fromClipId: fromId,
        toClipId: toId,
        type: 'fade',
        durationSec: 0.35,
      });
    }
  }
  return result;
}

export function getAudioClipDuration(clip: Pick<EditorAudioClip, 'trimIn' | 'trimOut'>): number {
  return Math.max(0.1, Math.round((clip.trimOut - clip.trimIn) * 1000) / 1000);
}

export function normalizeDocAudioClips(doc: Pick<EditorDocument, 'audioClips' | 'bgm'>): EditorAudioClip[] {
  if (Array.isArray(doc.audioClips)) {
    return doc.audioClips;
  }
  if (!doc.bgm) {
    return [];
  }
  const dur = Math.max(0.2, doc.bgm.durationSec || 0.2);
  return [
    {
      id: 'bgm-legacy',
      path: doc.bgm.path,
      name: doc.bgm.name,
      sourceDuration: dur,
      timelineStart: Math.max(0, doc.bgm.startSec || 0),
      trimIn: 0,
      trimOut: dur,
      volume: doc.bgm.volume ?? 0.45,
      muted: false,
      fadeInSec: doc.bgm.fadeInSec ?? 0.5,
      fadeOutSec: doc.bgm.fadeOutSec ?? 1.5,
    },
  ];
}

export function getVideoDuration(doc: EditorDocument): number {
  let maxEnd = 0;
  for (const clip of doc.clips) {
    maxEnd = Math.max(maxEnd, clip.timelineStart + getClipTimelineDuration(clip));
  }
  return Math.round(maxEnd * 1000) / 1000;
}

export function getTimelineDisplayDuration(doc: EditorDocument): number {
  let maxEnd = getVideoDuration(doc);
  for (const ov of doc.overlays) {
    maxEnd = Math.max(maxEnd, ov.timelineStart + ov.duration);
  }
  for (const audio of normalizeDocAudioClips(doc)) {
    maxEnd = Math.max(maxEnd, audio.timelineStart + getAudioClipDuration(audio));
  }
  return Math.round(maxEnd * 1000) / 1000;
}

export function exportFrameRate(output: EditorOutputConfig) {
  return output.frameBlendMode && output.frameBlendMode !== 'off' ? 60 : output.fps;
}

export function stripVideoExtension(filename: string): string {
  return filename.replace(/\.(mp4|mov|mkv|avi|webm)$/i, '');
}

export function sanitizeOutputBaseName(filename: string, fallback = 'democraft_montage'): string {
  const cleaned = stripVideoExtension(filename.trim())
    .replace(/[\\/:*?"<>|]+/g, '_')
    .trim();
  return cleaned || fallback;
}

export function renameEditorProject(doc: EditorDocument, name: string): EditorDocument {
  if (!name || name === doc.name) return doc;
  const filename = stripVideoExtension(doc.output.filename);
  const inherited = !filename || filename === sanitizeOutputBaseName(doc.name ?? '');
  return {
    ...doc,
    name,
    output: inherited ? { ...doc.output, filename: sanitizeOutputBaseName(name) } : doc.output,
  };
}

export function createBlankDocument(projectId: string, name: string): EditorDocument {
  const safeBase = sanitizeOutputBaseName(name, 'democraft_montage');
  return {
    version: 1,
    jobId: projectId,
    name,
    updatedAt: new Date().toISOString(),
    clips: [],
    transitions: [],
    overlays: [],
    bgm: null,
    audioClips: [],
    externalMedia: [],
    output: {
      canvasId: '16:9',
      width: 1920,
      height: 1080,
      fps: 60,
      canvasFit: 'contain',
      blurAmount: 24,
      encoder: 'auto',
      encoderTier: 'quality',
      filename: safeBase,
      format: 'mp4',
      masterVolume: 1,
      frameBlendMode: 'off',
      frameBlendStrength: 'medium',
      sharpenEnabled: false,
      sharpenAmount: 0.18,
    },
  };
}

export function createInitialDocument(job: LibraryJob, projectId?: string, name?: string): EditorDocument {
  const rawClips = job.media.filter((item) => item.kind === 'clip');
  const clips: EditorClip[] = repackClips(
    rawClips.map((media, index) => ({
      id: `clip-${index + 1}`,
      name: media.name,
      filePath: media.path,
      requestId: media.requestId,
      sourceDuration: Math.max(0.2, media.seconds),
      width: media.width || 1920,
      height: media.height || 1080,
      timelineStart: 0,
      trimIn: 0,
      trimOut: Math.max(0.2, media.seconds),
      speed: 1,
      reverse: false,
      volume: 1,
      muted: false,
      fadeInSec: 0,
      fadeOutSec: 0,
      filterPreset: 'none',
      brightness: 0,
      contrast: 0,
      saturation: 0,
      contentFit: 'inherit',
      kills: media.kills,
      killMarkers: media.killMarkers ?? [],
    })),
  );
  const transitions = syncTransitions(clips, []);
  const mapPrefix = job.maps?.[0] || job.id.slice(0, 8);
  const projectName = name || `${mapPrefix} · ${job.player || job.id.slice(0, 6)}`;
  return {
    version: 1,
    jobId: projectId || job.id,
    name: projectName,
    updatedAt: new Date().toISOString(),
    clips,
    transitions,
    overlays: [],
    bgm: null,
    audioClips: [],
    externalMedia: [],
    output: {
      canvasId: '16:9',
      width: 1920,
      height: 1080,
      fps: 60,
      canvasFit: 'contain',
      blurAmount: 24,
      encoder: 'auto',
      encoderTier: 'quality',
      filename: `${mapPrefix}_montage`,
      format: 'mp4',
      masterVolume: 1,
      frameBlendMode: 'off',
      frameBlendStrength: 'medium',
      sharpenEnabled: false,
      sharpenAmount: 0.18,
    },
  };
}

/* oxlint-disable lingui/no-unlocalized-strings */
export const EDITOR_DRAG_MEDIA_MIME = 'application/x-democraft-media';
/* oxlint-enable lingui/no-unlocalized-strings */

export type EditorDragMediaPayload = { kind: 'recorded'; path: string } | { kind: 'external'; path: string };

export function canSplitClipAtTime(doc: EditorDocument, timeSec: number): boolean {
  return doc.clips.some((clip) => {
    const mediaEnd = clip.timelineStart + getClipMediaDuration(clip);
    return timeSec > clip.timelineStart + 0.08 && timeSec < mediaEnd - 0.08;
  });
}

export function canSplitAudioClipAtTime(doc: EditorDocument, timeSec: number, targetClipId?: string): boolean {
  const clips = normalizeDocAudioClips(doc);
  return clips.some((clip) => {
    if (targetClipId && clip.id !== targetClipId) return false;
    const end = clip.timelineStart + getAudioClipDuration(clip);
    return timeSec > clip.timelineStart + 0.08 && timeSec < end - 0.08;
  });
}

export function splitAudioClipAtTime(
  doc: EditorDocument,
  timeSec: number,
  targetClipId?: string,
): { doc: EditorDocument; newAudioClipId?: string } {
  const audioClips = normalizeDocAudioClips(doc);
  const index = audioClips.findIndex((clip) => {
    if (targetClipId && clip.id !== targetClipId) return false;
    const end = clip.timelineStart + getAudioClipDuration(clip);
    return timeSec > clip.timelineStart + 0.08 && timeSec < end - 0.08;
  });
  if (index === -1) {
    return { doc };
  }
  const target = audioClips[index];
  const localOffset = timeSec - target.timelineStart;
  const sourceSplit = Math.round((target.trimIn + localOffset) * 1000) / 1000;
  if (sourceSplit <= target.trimIn + 0.08 || sourceSplit >= target.trimOut - 0.08) {
    return { doc };
  }
  const secondId = nextEditorId('aud');
  const first: EditorAudioClip = {
    ...target,
    trimOut: sourceSplit,
    fadeOutSec: 0,
  };
  const second: EditorAudioClip = {
    ...target,
    id: secondId,
    timelineStart: Math.round((target.timelineStart + (sourceSplit - target.trimIn)) * 1000) / 1000,
    trimIn: sourceSplit,
    fadeInSec: 0,
  };
  const nextAudioClips = [...audioClips.slice(0, index), first, second, ...audioClips.slice(index + 1)];
  return {
    doc: {
      ...doc,
      bgm: null,
      audioClips: nextAudioClips,
    },
    newAudioClipId: secondId,
  };
}

export function splitClipAtPlayhead(
  doc: EditorDocument,
  playheadSec: number,
): { doc: EditorDocument; newClipId?: string } {
  const index = doc.clips.findIndex((clip) => {
    const mediaEnd = clip.timelineStart + getClipMediaDuration(clip);
    return playheadSec > clip.timelineStart + 0.08 && playheadSec < mediaEnd - 0.08;
  });
  if (index === -1) {
    return { doc };
  }
  const target = doc.clips[index];
  const localTimelineOffset = playheadSec - target.timelineStart;
  const speed = Math.max(0.25, Math.min(4, target.speed || 1));
  const sourceSpanOffset = localTimelineOffset * speed;
  const sourceSplitPoint = target.reverse
    ? Math.round((target.trimOut - sourceSpanOffset) * 1000) / 1000
    : Math.round((target.trimIn + sourceSpanOffset) * 1000) / 1000;
  if (sourceSplitPoint <= target.trimIn + 0.08 || sourceSplitPoint >= target.trimOut - 0.08) {
    return { doc };
  }
  const secondId = nextEditorId('clip');
  const first: EditorClip = target.reverse
    ? {
        ...target,
        trimIn: sourceSplitPoint,
        freezeFrameSec: 0,
        fadeOutSec: 0,
      }
    : {
        ...target,
        trimOut: sourceSplitPoint,
        freezeFrameSec: 0,
        fadeOutSec: 0,
      };
  const second: EditorClip = target.reverse
    ? {
        ...target,
        id: secondId,
        trimOut: sourceSplitPoint,
        fadeInSec: 0,
      }
    : {
        ...target,
        id: secondId,
        trimIn: sourceSplitPoint,
        fadeInSec: 0,
      };
  const nextClips = repackClips([...doc.clips.slice(0, index), first, second, ...doc.clips.slice(index + 1)]);
  // Transfer the outgoing transition (target -> nextClip) to (second -> nextClip)
  const followingClip = doc.clips[index + 1];
  const remappedTransitions = doc.transitions.map((tr) =>
    followingClip && tr.fromClipId === target.id && tr.toClipId === followingClip.id
      ? { ...tr, fromClipId: secondId }
      : tr,
  );
  const nextTransitions = syncTransitions(nextClips, remappedTransitions).map((tr) =>
    tr.fromClipId === first.id && tr.toClipId === second.id ? { ...tr, type: 'cut' as const, durationSec: 0.35 } : tr,
  );
  return {
    doc: {
      ...doc,
      clips: nextClips,
      transitions: nextTransitions,
    },
    newClipId: secondId,
  };
}

export function freezeFrameAtTime(
  doc: EditorDocument,
  timeSec: number,
  freezeDurationSec = 2,
): { doc: EditorDocument; frozenClipId?: string } {
  if (doc.clips.length === 0) return { doc };
  const clampedAdd = Math.max(0.2, Math.min(30, freezeDurationSec));
  // Find the clip covering timeSec (or fall back to the last clip if timeSec is at/past video end)
  let index = doc.clips.findIndex((clip) => {
    const end = clip.timelineStart + getClipTimelineDuration(clip);
    return timeSec >= clip.timelineStart - 0.05 && timeSec <= end + 0.05;
  });
  if (index === -1) {
    const last = doc.clips.at(-1);
    if (last && timeSec >= last.timelineStart) {
      index = doc.clips.length - 1;
    } else {
      return { doc };
    }
  }
  const target = doc.clips[index];
  const mediaEnd = target.timelineStart + getClipMediaDuration(target);

  // If near/at the end of the clip (or inside its existing freeze tail), extend its tail freeze directly
  if (timeSec >= mediaEnd - 0.25) {
    const nextFreeze = Math.min(30, Math.round(((target.freezeFrameSec ?? 0) + clampedAdd) * 10) / 10);
    const nextClips = repackClips(doc.clips.map((c, i) => (i === index ? { ...c, freezeFrameSec: nextFreeze } : c)));
    return {
      doc: { ...doc, clips: nextClips },
      frozenClipId: target.id,
    };
  }

  // Otherwise split at timeSec and freeze the last frame of the left half so the exact current frame holds
  if (timeSec > target.timelineStart + 0.08) {
    const { doc: splitDoc, newClipId } = splitClipAtPlayhead(doc, timeSec);
    if (newClipId) {
      const nextClips = repackClips(
        splitDoc.clips.map((c) => (c.id === target.id ? { ...c, freezeFrameSec: clampedAdd } : c)),
      );
      return {
        doc: { ...splitDoc, clips: nextClips },
        frozenClipId: target.id,
      };
    }
  }

  // If right at the very start of the clip, freeze its tail as a fallback
  const nextFreeze = Math.min(30, Math.round(((target.freezeFrameSec ?? 0) + clampedAdd) * 10) / 10);
  const nextClips = repackClips(doc.clips.map((c, i) => (i === index ? { ...c, freezeFrameSec: nextFreeze } : c)));
  return {
    doc: { ...doc, clips: nextClips },
    frozenClipId: target.id,
  };
}

export function reorderClipsInDoc(doc: EditorDocument, fromIndex: number, toIndex: number): EditorDocument {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= doc.clips.length ||
    toIndex >= doc.clips.length
  ) {
    return doc;
  }
  const next = [...doc.clips];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  const packed = repackClips(next);
  return {
    ...doc,
    clips: packed,
    transitions: syncTransitions(packed, doc.transitions),
  };
}

// Half-open ranges assign a marker at a split to exactly one side, including in reverse.
export function timelineKills(clip: EditorClip) {
  const speed = Math.max(0.25, Math.min(4, clip.speed || 1));
  return clip.killMarkers
    .filter(({ videoSec }) =>
      clip.reverse
        ? videoSec > clip.trimIn && videoSec <= clip.trimOut
        : videoSec >= clip.trimIn && videoSec < clip.trimOut,
    )
    .map((marker) => {
      const offset = (clip.reverse ? clip.trimOut - marker.videoSec : marker.videoSec - clip.trimIn) / speed;
      return { marker, offset, time: Math.round((clip.timelineStart + offset) * 1000) / 1000 };
    })
    .sort((a, b) => a.time - b.time);
}

export function generateKillOverlaysForDoc(doc: EditorDocument): EditorDocument {
  const existingNonKill = doc.overlays.filter((item) => !item.isKillLabel);
  const killPoints: { timeSec: number; label: string }[] = [];
  for (const clip of doc.clips) {
    timelineKills(clip).forEach(({ time: timelineSec }, idx) => {
      const count = idx + 1;
      /* oxlint-disable lingui/no-unlocalized-strings */
      const label = count >= 5 ? 'ACE!!' : `${String(count).padStart(2, '0')} ${count === 1 ? 'KILL' : 'KILLS'}`;
      /* oxlint-enable lingui/no-unlocalized-strings */
      killPoints.push({ timeSec: timelineSec, label });
    });
  }
  killPoints.sort((a, b) => a.timeSec - b.timeSec);
  const maxAllowed = Math.max(0, 32 - existingNonKill.length);
  const generated: EditorTextOverlay[] = killPoints.slice(0, maxAllowed).map((point, idx) => {
    const nextPoint = killPoints[idx + 1];
    const maxDur = nextPoint ? Math.max(0.35, Math.min(1.1, nextPoint.timeSec - point.timeSec - 0.05)) : 1.1;
    return {
      id: nextEditorId('killtxt'),
      content: point.label,
      presetId: point.label === 'ACE!!' ? 'ace' : 'creator',
      fontFamily: 'Impact',
      fontSize: point.label === 'ACE!!' ? 76 : 56,
      fontWeight: 800,
      fillColor: point.label === 'ACE!!' ? '#fbbf24' : '#fde047',
      align: 'center',
      timelineStart: point.timeSec,
      duration: Math.round(maxDur * 100) / 100,
      x: 0.5,
      y: 0.72,
      opacity: 1,
      isKillLabel: true,
    };
  });
  return {
    ...doc,
    overlays: [...existingNonKill, ...generated],
  };
}

export function computeClipCssFilter(
  clip: Pick<EditorClip, 'filterPreset' | 'brightness' | 'contrast' | 'saturation'>,
): string {
  const parts: string[] = [];
  const presetCss = FILTER_CSS_MAP[clip.filterPreset];
  if (presetCss && presetCss !== 'none') {
    parts.push(presetCss);
  }
  if (clip.brightness !== 0) {
    parts.push(`brightness(${(1 + clip.brightness / 100).toFixed(2)})`);
  }
  if (clip.contrast !== 0) {
    parts.push(`contrast(${(1 + clip.contrast / 100).toFixed(2)})`);
  }
  if (clip.saturation !== 0) {
    parts.push(`saturate(${Math.max(0, 1 + clip.saturation / 100).toFixed(2)})`);
  }
  return parts.length > 0 ? parts.join(' ') : 'none';
}

export function clampEditorVolume(value: number) {
  return Number.isFinite(value) ? Math.max(0, Math.min(2, value)) : 1;
}

export function buildLiteCutProjectBody(doc: EditorDocument): Record<string, unknown> {
  const packedClips = repackClips(doc.clips);
  const clipIds = new Set(packedClips.map((c) => c.id));

  const v1Clips = packedClips.map((clip) => {
    const hasColor =
      clip.filterPreset !== 'none' || clip.brightness !== 0 || clip.contrast !== 0 || clip.saturation !== 0;
    return {
      id: clip.id,
      source_type: 'file',
      file_path: clip.filePath,
      timeline_start: clip.timelineStart,
      trim_in: Math.max(0, clip.trimIn),
      trim_out: Math.max(clip.trimIn + 0.1, clip.trimOut),
      speed: Math.max(0.25, Math.min(4, clip.speed)),
      preserve_pitch: true,
      reverse: clip.reverse,
      freeze_frame_sec: Math.max(0, Math.min(30, clip.freezeFrameSec ?? 0)),
      volume: clip.muted ? 0 : Math.max(0, Math.min(5, clip.volume)),
      muted: clip.muted,
      fade_in_sec: Math.max(0, Math.min(10, clip.fadeInSec)),
      fade_out_sec: Math.max(0, Math.min(10, clip.fadeOutSec)),
      content_fit: clip.contentFit,
      color: hasColor
        ? {
            brightness: clip.brightness,
            contrast: clip.contrast,
            saturation: clip.saturation,
            filter_preset: clip.filterPreset === 'none' ? null : clip.filterPreset,
          }
        : null,
      meta: {
        kind: 'video',
        name: clip.name,
        duration_sec: clip.sourceDuration,
      },
    };
  });

  const transitions = doc.transitions
    .filter((tr) => tr.type !== 'cut' && clipIds.has(tr.fromClipId) && clipIds.has(tr.toClipId))
    .map((tr) => ({
      id: tr.id,
      type: tr.type,
      duration_sec: Math.max(0.05, Math.min(5, tr.durationSec)),
      easing: 'linear',
      from: { kind: 'clip', track_id: 'v1', id: tr.fromClipId },
      to: { kind: 'clip', track_id: 'v1', id: tr.toClipId },
    }));

  const overlays = doc.overlays
    .filter((ov) => ov.content.trim().length > 0 && ov.duration > 0.05)
    .slice(0, 32)
    .map((ov) => ({
      id: ov.id,
      type: 'text',
      timeline_start: Math.max(0, ov.timelineStart),
      duration: Math.max(0.1, ov.duration),
      transform: {
        x: Math.max(0.05, Math.min(0.95, ov.x)),
        y: Math.max(0.05, Math.min(0.95, ov.y)),
        width: 0.72,
        height: 0.18,
        scale: 1,
        rotation: 0,
        opacity: Math.max(0, Math.min(1, ov.opacity)),
      },
      text: {
        content: ov.content,
        font_family: ov.fontFamily || '微软雅黑',
        font_size: Math.max(12, Math.min(240, Math.round(ov.fontSize))),
        font_weight: Math.max(100, Math.min(900, Math.round(ov.fontWeight))),
        line_height: 1.2,
        letter_spacing: 0.0,
        align: ov.align,
        preset_id: ov.presetId,
        fill_color: /^#[0-9a-fA-F]{6}$/.test(ov.fillColor) ? ov.fillColor : '#ffffff',
      },
      meta: ov.isKillLabel ? { studio_kill_label: true } : undefined,
    }));

  const markers: { id: string; time_sec: number; label: string; color: string }[] = [];
  for (const clip of packedClips) {
    timelineKills(clip).forEach(({ marker: m, time }, idx) => {
      if (markers.length < 500) {
        markers.push({
          id: `mk-${clip.id}-${idx}`,
          time_sec: time,
          /* oxlint-disable lingui/no-unlocalized-strings */
          label: m.weapon ? `KILL · ${m.weapon}` : `KILL #${idx + 1}`,
          /* oxlint-enable lingui/no-unlocalized-strings */
          color: '#fbbf24',
        });
      }
    });
  }

  const blendMode = doc.output.frameBlendMode ?? 'off';
  const useFrameMeld = blendMode === 'framemeld';
  const useSvpBlur = blendMode === 'ffmpeg_blend';

  const audioClips = normalizeDocAudioClips(doc);
  const a1Clips = audioClips
    .filter((clip) => clip.path && clip.trimOut > clip.trimIn + 0.05)
    .map((clip) => ({
      id: clip.id,
      source_type: 'file',
      file_path: clip.path,
      timeline_start: Math.max(0, clip.timelineStart),
      trim_in: Math.max(0, clip.trimIn),
      trim_out: Math.max(clip.trimIn + 0.1, clip.trimOut),
      speed: 1,
      preserve_pitch: true,
      reverse: false,
      volume: clip.muted ? 0 : clampEditorVolume(clip.volume),
      muted: clip.muted,
      fade_in_sec: Math.max(0, Math.min(10, clip.fadeInSec)),
      fade_out_sec: Math.max(0, Math.min(10, clip.fadeOutSec)),
      meta: {
        kind: 'audio',
        name: clip.name,
        duration_sec: Math.max(0.1, clip.sourceDuration),
      },
    }));

  const videoAudioClips = packedClips
    .filter((clip) => !clip.muted && clip.volume > 0 && clip.trimOut > clip.trimIn + 0.05)
    .map((clip) => ({
      id: `aud-${clip.id}`,
      source_type: 'file',
      file_path: clip.filePath,
      timeline_start: Math.max(0, clip.timelineStart),
      trim_in: Math.max(0, clip.trimIn),
      trim_out: Math.max(clip.trimIn + 0.1, clip.trimOut),
      speed: Math.max(0.25, Math.min(4, clip.speed || 1)),
      preserve_pitch: true,
      reverse: clip.reverse,
      freeze_frame_sec: 0,
      volume: clampEditorVolume(clip.volume),
      muted: false,
      fade_in_sec: Math.max(0, Math.min(5, clip.fadeInSec)),
      fade_out_sec: Math.max(0, Math.min(5, clip.fadeOutSec)),
      meta: {
        kind: 'audio',
        linked_from_video: clip.id,
        name: clip.name,
        duration_sec: Math.max(0.1, clip.sourceDuration),
      },
    }));

  const tracks: Record<string, unknown>[] = [
    {
      id: 'v1',
      type: 'video',
      label: 'V1',
      /* oxlint-disable lingui/no-unlocalized-strings */
      name: 'Main Video',
      /* oxlint-enable lingui/no-unlocalized-strings */
      clips: v1Clips,
    },
  ];
  if (videoAudioClips.length > 0) {
    tracks.push({
      id: 'a_video',
      type: 'audio',
      label: 'A0',
      /* oxlint-disable lingui/no-unlocalized-strings */
      name: 'Video Audio',
      /* oxlint-enable lingui/no-unlocalized-strings */
      clips: videoAudioClips,
    });
  }
  if (a1Clips.length > 0) {
    tracks.push({
      id: 'a1',
      type: 'audio',
      label: 'A1',
      /* oxlint-disable lingui/no-unlocalized-strings */
      name: 'BGM',
      /* oxlint-enable lingui/no-unlocalized-strings */
      clips: a1Clips,
    });
  }

  const outputFormat: LiteCutOutputFormat = doc.output.format ?? 'mp4';
  const safeBaseName = sanitizeOutputBaseName(doc.output.filename, 'democraft_montage');

  const result: Record<string, unknown> = {
    schema_version: 3,
    output: {
      width: doc.output.width,
      height: doc.output.height,
      fps: exportFrameRate(doc.output),
      encoder: doc.output.encoder,
      encoder_tier: doc.output.encoderTier,
      canvas_fit: doc.output.canvasFit,
      background_color: '#000000',
      blur_amount: doc.output.blurAmount,
      filename: `${safeBaseName}.mp4`,
      range_mode: 'full',
      range_start_sec: 0,
      range_end_sec: null,
      framemeld_enabled: useFrameMeld,
      sharpen_enabled: useFrameMeld && Boolean(doc.output.sharpenEnabled),
      sharpen_amount: Math.max(0.1, Math.min(0.3, doc.output.sharpenAmount ?? 0.15)),
    },
    tracks,
    overlays,
    transition_model_version: 1,
    transitions,
    markers,
    audio: {
      master_volume: clampEditorVolume(doc.output.masterVolume),
      bgm: null,
    },
  };

  if (useSvpBlur || outputFormat !== 'mp4') {
    const post: Record<string, unknown> = {};
    if (useSvpBlur) {
      post.svpBlurEnabled = true;
      post.svpBlurStrength = doc.output.frameBlendStrength ?? 'medium';
      post.sharpenEnabled = Boolean(doc.output.sharpenEnabled);
      post.sharpenAmount = Math.max(0.1, Math.min(0.3, doc.output.sharpenAmount ?? 0.15));
    }
    if (outputFormat !== 'mp4') {
      post.outputFormat = outputFormat;
    }
    result._democraft_post = post;
  }

  return result;
}

export function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00.0';
  const totalTenths = Math.round(seconds * 10);
  const mins = Math.floor(totalTenths / 600);
  const secs = Math.floor(totalTenths / 10) % 60;
  const tenths = totalTenths % 10;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function toLocalFileUrl(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/');
  const url = normalized.startsWith('/') ? `file://${normalized}` : `file:///${normalized}`;
  return encodeURI(url).replaceAll('#', '%23').replaceAll('?', '%3F');
}
