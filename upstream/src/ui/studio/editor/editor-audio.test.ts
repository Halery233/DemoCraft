import { describe, expect, it } from 'vite-plus/test';
import { createPreviewMixer } from './preview-mixer';
import { audioAtTime, audioRows, clipGain, createAudioPreview, fadedGain } from './editor-audio';
import {
  buildLiteCutProjectBody,
  createBlankDocument,
  splitAudioClipAtTime,
  toLocalFileUrl,
  type EditorAudioClip,
} from './editor-types';

function sound(id: string, start = 0, seconds = 4): EditorAudioClip {
  return {
    id,
    name: id,
    path: 'C:/mix/' + id + '.wav',
    timelineStart: start,
    trimIn: 0,
    trimOut: seconds,
    sourceDuration: seconds,
    volume: 0.8,
    muted: false,
    fadeInSec: 0,
    fadeOutSec: 0,
  };
}

function previewVolume(clip: EditorAudioClip, time: number, duration: number, master: number) {
  return fadedGain(clip, time, duration, clipGain(clip, master));
}

describe('timeline audio', () => {
  it('packs only intersecting clips onto separate rows without changing document order', () => {
    const clips = [sound('later', 2), sound('first', 0, 2), sound('bed', 0.25), sound('middle', 1, 1)];
    const rows = audioRows(clips);
    expect(rows.map((row) => row.map((c) => c.id))).toEqual([['first', 'later'], ['bed'], ['middle']]);
    expect(clips[0].id).toBe('later');
    expect(rows.map((row) => audioAtTime(row, 1.5)?.id)).toEqual(['first', 'bed', 'middle']);
    expect(rows.map((row) => audioAtTime(row, 2)?.id)).toEqual(['later', 'bed', undefined]);
  });

  it('plays gaps as silence and switches exactly at fractional boundaries', () => {
    const [row] = audioRows([sound('a', 0.1, 0.2), sound('b', 0.3, 0.3), { ...sound('c', 1), muted: true }]);
    expect(audioAtTime(row, 0)).toBeUndefined();
    expect(audioAtTime(row, 0.299)?.id).toBe('a');
    expect(audioAtTime(row, 0.3)?.id).toBe('b');
    expect(audioAtTime(row, 0.6)).toBeUndefined();
    expect(audioAtTime(row, 1)).toBeUndefined();
  });

  it('splits the second of two simultaneous tracks and preserves both in export', () => {
    const project = createBlankDocument('test', 'project');
    project.audioClips = [sound('a'), sound('b')];
    const { doc } = splitAudioClipAtTime(project, 2, 'b');
    const clips = doc.audioClips ?? [];
    expect(clips.map((c) => [c.path, c.trimIn, c.trimOut])).toEqual([
      ['C:/mix/a.wav', 0, 4],
      ['C:/mix/b.wav', 0, 2],
      ['C:/mix/b.wav', 2, 4],
    ]);
    expect(audioRows(clips).map((row) => row.length)).toEqual([1, 2]);
    expect(buildLiteCutProjectBody(doc).tracks).toContainEqual(
      expect.objectContaining({
        id: 'a1',
        clips: expect.arrayContaining([
          expect.objectContaining({ id: 'a', trim_out: 4 }),
          expect.objectContaining({ id: 'b', trim_out: 2 }),
          expect.objectContaining({ timeline_start: 2, trim_in: 2 }),
        ]),
      }),
    );
  });

  it('combines volume and both fades for short clips and silences a freeze tail', () => {
    const clip = { ...sound('a', 2), fadeInSec: 2, fadeOutSec: 1 };
    expect(previewVolume(clip, 2.5, 1, 0.5)).toBeCloseTo(0.1);
    expect(previewVolume(clip, 2.5, 4, 0.5)).toBeCloseTo(0.1);
    expect(previewVolume(clip, 5.5, 4, 1)).toBeCloseTo(0.4);
    expect(previewVolume(clip, 6, 4, 1)).toBe(0);
    expect(previewVolume({ ...clip, muted: true }, 4, 4, 1)).toBe(0);
  });

  it('matches the separate clip and master gain limits used by export before applying fades', () => {
    const clip = { ...sound('a'), volume: 2, fadeInSec: 1, fadeOutSec: 1 };
    expect(previewVolume(clip, 1, 4, 2)).toBe(4);
    expect(previewVolume(clip, 0.5, 4, 1.5)).toBe(1.5);
    expect(previewVolume(clip, 3.75, 4, 1.5)).toBe(0.75);
    expect(previewVolume(clip, 1, 4, 0)).toBe(0);
    expect(previewVolume({ ...clip, volume: 9 }, 1, 4, 0.5)).toBe(1);
    expect(previewVolume({ ...clip, volume: 0.5 }, 1, 4, 5)).toBe(1);
    const project = createBlankDocument('test', 'project');
    project.audioClips = [clip];
    project.output.masterVolume = 2;
    expect(buildLiteCutProjectBody(project)).toMatchObject({
      audio: { master_volume: 2 },
      tracks: expect.arrayContaining([
        expect.objectContaining({ id: 'a1', clips: [expect.objectContaining({ volume: 2 })] }),
      ]),
    });
  });

  it('keeps a decoder across a continuous cut, seeks on jumps and pauses on gaps', () => {
    const audio = {
      src: '',
      volume: 1,
      currentTime: 0,
      paused: true,
      play() {
        this.paused = false;
        return Promise.resolve();
      },
      pause() {
        this.paused = true;
      },
    };
    const sync = createAudioPreview(audio as unknown as HTMLAudioElement, createPreviewMixer());
    const clip = sound('a');
    sync(clip, 0.5, 0.5);
    expect(audio).toMatchObject({ src: 'file:///C:/mix/a.wav', paused: false, currentTime: 0.5, volume: 0.4 });
    audio.currentTime = 2.065;
    sync({ ...clip, id: 'after', timelineStart: 2, trimIn: 2 }, 2, 1);
    expect(audio.currentTime).toBe(2.065);
    sync({ ...clip, id: 'discontinuous', timelineStart: 2, trimIn: 2.075 }, 2, 1);
    expect(audio.currentTime).toBe(2.075);
    sync(clip, 2, 1);
    sync(clip, 2.02, 1, true);
    expect(audio.currentTime).toBe(2.02);
    sync(undefined, 4, 1);
    expect(audio.paused).toBe(true);
  });

  it('encodes local filenames containing a fragment marker', () => {
    expect(toLocalFileUrl('C:/demo #1.wav')).toBe('file:///C:/demo%20%231.wav');
  });
});
