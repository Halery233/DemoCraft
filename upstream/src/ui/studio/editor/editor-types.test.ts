import { describe, expect, it } from 'vite-plus/test';
import {
  buildLiteCutProjectBody,
  createBlankDocument,
  formatTimecode,
  freezeFrameAtTime,
  generateKillOverlaysForDoc,
  getClipTimelineDuration,
  getVideoDuration,
  getTimelineDisplayDuration,
  timelineKills,
  normalizeDocAudioClips,
  renameEditorProject,
  repackClips,
  reorderClipsInDoc,
  splitAudioClipAtTime,
  splitClipAtPlayhead,
  stripVideoExtension,
  syncTransitions,
  type EditorDocument,
} from './editor-types';

describe('formatTimecode', () => {
  it('rounds to tenths and carries across minute boundaries', () => {
    expect(formatTimecode(9.259)).toBe('00:09.3');
    expect(formatTimecode(59.99)).toBe('01:00.0');
    expect(formatTimecode(60.3)).toBe('01:00.3');
    expect(formatTimecode(Number.NaN)).toBe('00:00.0');
  });
});

describe('project name and export filename', () => {
  it('updates the default output name and sanitizes it on subsequent renames', () => {
    const project = createBlankDocument('project', 'Untitled');
    const renamed = renameEditorProject(project, 'A/B');
    expect(renamed.output.filename).toBe('A_B');
    expect(renameEditorProject(renamed, 'Final').output.filename).toBe('Final');
    expect(project.output.filename).toBe('Untitled');
  });

  it('preserves a custom export filename', () => {
    const project = makeDoc();
    expect(renameEditorProject(project, 'New title').output.filename).toBe('test_out.mp4');
  });
});

function makeDoc(): EditorDocument {
  const clips = repackClips([
    {
      id: 'c1',
      name: 'clip1.mp4',
      filePath: 'C:/videos/clip1.mp4',
      sourceDuration: 10,
      width: 1920,
      height: 1080,
      timelineStart: 0,
      trimIn: 0,
      trimOut: 10,
      speed: 1,
      reverse: false,
      volume: 1,
      muted: false,
      fadeInSec: 0,
      fadeOutSec: 0,
      filterPreset: 'esports',
      brightness: 5,
      contrast: 10,
      saturation: 0,
      contentFit: 'inherit',
      kills: 2,
      killMarkers: [
        { videoSec: 3, weapon: 'AK-47', headshot: true },
        { videoSec: 6.5, weapon: 'AK-47', headshot: false },
      ],
    },
    {
      id: 'c2',
      name: 'clip2.mp4',
      filePath: 'C:/videos/clip2.mp4',
      sourceDuration: 8,
      width: 1920,
      height: 1080,
      timelineStart: 10,
      trimIn: 0,
      trimOut: 8,
      speed: 2,
      reverse: false,
      volume: 0.8,
      muted: false,
      fadeInSec: 0,
      fadeOutSec: 0,
      filterPreset: 'none',
      brightness: 0,
      contrast: 0,
      saturation: 0,
      contentFit: 'inherit',
      kills: 1,
      killMarkers: [],
    },
  ]);

  return {
    version: 1,
    jobId: '00000000-0000-0000-0000-000000000001',
    clips,
    transitions: syncTransitions(clips, []),
    overlays: [],
    bgm: {
      path: 'C:/music/bgm.mp3',
      name: 'bgm.mp3',
      durationSec: 120,
      volume: 0.4,
      startSec: 0,
      fadeInSec: 0.5,
      fadeOutSec: 1.5,
      duckingEnabled: true,
      duckingVolume: 0.35,
    },
    externalMedia: [],
    output: {
      canvasId: '9:16',
      width: 1080,
      height: 1920,
      fps: 60,
      canvasFit: 'blur',
      blurAmount: 24,
      encoder: 'auto',
      encoderTier: 'quality',
      filename: 'test_out.mp4',
      masterVolume: 1,
    },
  };
}

describe('editor-types', () => {
  it('splits a clip at playhead with hard cut, preserves outgoing transition and reversed trim math', () => {
    const doc = makeDoc();
    doc.transitions = doc.transitions.map((tr) => ({ ...tr, type: 'zoom', durationSec: 0.4 }));
    const { doc: split, newClipId } = splitClipAtPlayhead(doc, 4);
    expect(newClipId).toBeTruthy();
    expect(split.clips).toHaveLength(3);
    expect(split.clips[0].trimOut).toBe(4);
    expect(split.clips[1].trimIn).toBe(4);
    expect(split.clips[1].trimOut).toBe(10);
    expect(split.clips[2].timelineStart).toBe(10);
    const cutTransition = split.transitions.find((t) => t.fromClipId === 'c1' && t.toClipId === newClipId);
    expect(cutTransition?.type).toBe('cut');
    const outgoingTransition = split.transitions.find((t) => t.fromClipId === newClipId && t.toClipId === 'c2');
    expect(outgoingTransition?.type).toBe('zoom');

    // Reversed clip split: 10s clip reversed, split at 3s -> first plays [7..10], second plays [0..7]
    const revDoc = makeDoc();
    revDoc.clips[0] = { ...revDoc.clips[0], reverse: true };
    const { doc: revSplit, newClipId: revNewId } = splitClipAtPlayhead(revDoc, 3);
    expect(revNewId).toBeTruthy();
    expect(revSplit.clips[0].trimIn).toBe(7);
    expect(revSplit.clips[0].trimOut).toBe(10);
    expect(revSplit.clips[1].trimIn).toBe(0);
    expect(revSplit.clips[1].trimOut).toBe(7);
  });

  it('uses the base video duration for export and keeps longer overlays and audio on the editing timeline', () => {
    const doc = generateKillOverlaysForDoc(makeDoc());
    doc.overlays[0].duration = 40;
    expect(getVideoDuration(doc)).toBe(14);
    expect(getTimelineDisplayDuration(doc)).toBe(120);
    doc.bgm = null;
    expect(getTimelineDisplayDuration(doc)).toBe(43);
  });

  it('maps reversed and sped-up kills to the same times in the timeline, captions and export', () => {
    const doc = makeDoc();
    doc.clips[0] = { ...doc.clips[0], reverse: true, speed: 2, trimOut: 9 };
    doc.clips = repackClips(doc.clips);
    expect(timelineKills(doc.clips[0]).map(({ time }) => time)).toEqual([1.25, 3]);
    expect(generateKillOverlaysForDoc(doc).overlays.map((o) => o.timelineStart)).toEqual([1.25, 3]);
    expect(buildLiteCutProjectBody(doc).markers).toMatchObject([{ time_sec: 1.25 }, { time_sec: 3 }]);
    const split = splitClipAtPlayhead(doc, 1.25).doc;
    expect(split.clips.flatMap(timelineKills).map(({ time }) => time)).toEqual([1.25, 3]);
    const forward = splitClipAtPlayhead(makeDoc(), 3).doc;
    expect(forward.clips.flatMap(timelineKills).map(({ time }) => time)).toEqual([3, 6.5]);
  });

  it('reorders clips and repacks timeline starts', () => {
    const doc = makeDoc();
    const reordered = reorderClipsInDoc(doc, 1, 0);
    expect(reordered.clips[0].id).toBe('c2');
    expect(reordered.clips[0].timelineStart).toBe(0);
    // c2 is 8s at 2x speed = 4s
    expect(reordered.clips[1].id).toBe('c1');
    expect(reordered.clips[1].timelineStart).toBe(4);
  });

  it('generates kill captions and serializes valid LiteCut v3 schema', () => {
    const doc = generateKillOverlaysForDoc(makeDoc());
    expect(doc.overlays).toHaveLength(2);
    expect(doc.overlays[0].content).toBe('01 KILL');
    expect(doc.overlays[1].content).toBe('02 KILLS');

    const body = buildLiteCutProjectBody(doc) as {
      schema_version: number;
      tracks: {
        id: string;
        type: string;
        clips: {
          id: string;
          file_path?: string;
          trim_in?: number;
          trim_out?: number;
          color?: { filter_preset: string | null } | null;
        }[];
      }[];
      transitions: { type: string }[];
      overlays: { type: string; text: { content: string } }[];
      audio: { bgm: { path: string; ducking_enabled: boolean } | null };
    };

    expect(body.schema_version).toBe(3);
    expect(body.tracks[0].clips).toHaveLength(2);
    expect(body.tracks[0].clips[0].color?.filter_preset).toBe('esports');
    expect(body.transitions).toHaveLength(1);
    expect(body.transitions[0].type).toBe('fade');
    expect(body.overlays).toHaveLength(2);
    // Linked game audio from V1 clips must be emitted on a_video so LiteCut v3 preserves game audio
    const aVideo = body.tracks.find((t) => t.id === 'a_video');
    expect(aVideo?.type).toBe('audio');
    expect(aVideo?.clips).toHaveLength(2);
    expect(aVideo?.clips[0]?.file_path).toBe('C:/videos/clip1.mp4');
    // Legacy BGM is exported via LiteCut v3 a1 audio track for accurate trim/split support
    const a1 = body.tracks.find((t) => t.id === 'a1');
    expect(a1?.type).toBe('audio');
    expect(a1?.clips[0]?.file_path).toBe('C:/music/bgm.mp3');
    expect(body.audio.bgm).toBeNull();
  });

  it('splits BGM audio clips cleanly and exports trimmed audio clips on a1', () => {
    const doc = makeDoc();
    const { doc: split, newAudioClipId } = splitAudioClipAtTime(doc, 14);
    expect(newAudioClipId).toBeTruthy();
    const clips = normalizeDocAudioClips(split);
    expect(clips).toHaveLength(2);
    expect(clips[0].timelineStart).toBe(0);
    expect(clips[0].trimIn).toBe(0);
    expect(clips[0].trimOut).toBe(14);
    expect(clips[1].timelineStart).toBe(14);
    expect(clips[1].trimIn).toBe(14);
    expect(clips[1].trimOut).toBe(120);

    // Delete trailing tail beyond video end
    const trimmedDoc = { ...split, audioClips: [clips[0]] };
    const body = buildLiteCutProjectBody(trimmedDoc) as {
      tracks: { id: string; clips: { trim_in: number; trim_out: number }[] }[];
    };
    const a1 = body.tracks.find((t) => t.id === 'a1');
    expect(a1?.clips).toHaveLength(1);
    expect(a1?.clips[0].trim_in).toBe(0);
    expect(a1?.clips[0].trim_out).toBe(14);
  });

  it('freezes tail frame or mid-clip frame and exports LiteCut freeze_frame_sec', () => {
    const doc = makeDoc();
    // Freeze at the end of clip 2 (t = 14s): extends clip 2 by 3s without splitting
    const { doc: endFrozen, frozenClipId: endId } = freezeFrameAtTime(doc, 14, 3);
    expect(endId).toBe('c2');
    expect(endFrozen.clips).toHaveLength(2);
    expect(endFrozen.clips[1].freezeFrameSec).toBe(3);
    expect(getClipTimelineDuration(endFrozen.clips[1])).toBe(7); // 4s media + 3s freeze

    // Freeze mid-clip inside clip 1 (t = 4s): splits and freezes left half for 2s
    const { doc: midFrozen, frozenClipId: midId } = freezeFrameAtTime(doc, 4, 2);
    expect(midId).toBe('c1');
    expect(midFrozen.clips).toHaveLength(3);
    expect(midFrozen.clips[0].trimOut).toBe(4);
    expect(midFrozen.clips[0].freezeFrameSec).toBe(2);
    expect(midFrozen.clips[1].timelineStart).toBe(6);

    const body = buildLiteCutProjectBody(midFrozen) as {
      tracks: { id: string; clips: { freeze_frame_sec: number }[] }[];
    };
    expect(body.tracks[0].clips[0].freeze_frame_sec).toBe(2);
    expect(body.tracks[0].clips[1].freeze_frame_sec).toBe(0);
  });

  it('exports the displayed frame rate while preserving the project rate when turning blending off', () => {
    const doc = makeDoc();
    doc.output.fps = 30;
    for (const mode of ['ffmpeg_blend', 'framemeld', 'off'] as const) {
      doc.output.frameBlendMode = mode;
      expect(buildLiteCutProjectBody(doc).output).toMatchObject({ fps: mode === 'off' ? 30 : 60 });
    }
  });

  it('serializes FrameMeld and FFmpeg frame-blend options cleanly', () => {
    const fmDoc = makeDoc();
    fmDoc.output.frameBlendMode = 'framemeld';
    fmDoc.output.sharpenEnabled = true;
    fmDoc.output.sharpenAmount = 0.2;
    const fmBody = buildLiteCutProjectBody(fmDoc) as {
      output: { framemeld_enabled: boolean; sharpen_enabled: boolean; sharpen_amount: number };
      _democraft_post?: unknown;
    };
    expect(fmBody.output.framemeld_enabled).toBe(true);
    expect(fmBody.output.sharpen_enabled).toBe(true);
    expect(fmBody.output.sharpen_amount).toBe(0.2);
    expect(fmBody._democraft_post).toBeUndefined();

    const ffDoc = makeDoc();
    ffDoc.output.frameBlendMode = 'ffmpeg_blend';
    ffDoc.output.frameBlendStrength = 'strong';
    ffDoc.output.sharpenEnabled = true;
    ffDoc.output.sharpenAmount = 0.2;
    const ffBody = buildLiteCutProjectBody(ffDoc) as {
      output: { framemeld_enabled: boolean };
      _democraft_post?: {
        svpBlurEnabled: boolean;
        svpBlurStrength: string;
        sharpenEnabled: boolean;
        sharpenAmount: number;
      };
    };
    expect(ffBody.output.framemeld_enabled).toBe(false);
    expect(ffBody._democraft_post).toEqual({
      svpBlurEnabled: true,
      svpBlurStrength: 'strong',
      sharpenEnabled: true,
      sharpenAmount: 0.2,
    });

    const movDoc = makeDoc();
    movDoc.output.filename = 'my_ace.mp4';
    movDoc.output.format = 'mov';
    expect(stripVideoExtension(movDoc.output.filename)).toBe('my_ace');
    const movBody = buildLiteCutProjectBody(movDoc) as {
      output: { filename: string };
      _democraft_post?: { outputFormat?: string };
    };
    expect(movBody.output.filename).toBe('my_ace.mp4');
    expect(movBody._democraft_post).toEqual({ outputFormat: 'mov' });
  });
});
