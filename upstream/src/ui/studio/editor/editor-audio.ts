import type { PreviewMixer } from './preview-mixer';
import { clampEditorVolume, getAudioClipDuration, toLocalFileUrl, type EditorAudioClip } from './editor-types';

// Rows are visual only. Preserve the document order for export and undo.
export function audioRows(clips: EditorAudioClip[]) {
  const rows: EditorAudioClip[][] = [];
  const ends: number[] = [];
  for (const clip of clips.toSorted((a, b) => a.timelineStart - b.timelineStart)) {
    const start = Math.round(clip.timelineStart * 1000);
    const free = ends.findIndex((end) => end <= start);
    const row = free < 0 ? rows.length : free;
    if (!rows[row]) rows.push([]);
    rows[row].push(clip);
    ends[row] = start + Math.round(getAudioClipDuration(clip) * 1000);
  }
  return rows;
}

export function audioAtTime(row: EditorAudioClip[], time: number) {
  let left = 0;
  let right = row.length;
  while (left < right) {
    const mid = Math.floor((left + right) / 2);
    if (row[mid].timelineStart <= time) left = mid + 1;
    else right = mid;
  }
  const clip = row[left - 1];
  if (clip && !clip.muted && clip.volume > 0 && time < clip.timelineStart + getAudioClipDuration(clip) - 1e-6) {
    return clip;
  }
  return undefined;
}

export function clipGain(clip: Pick<EditorAudioClip, 'volume' | 'muted'>, master: number) {
  return clip.muted ? 0 : clampEditorVolume(clip.volume) * clampEditorVolume(master);
}

// FFmpeg applies afade twice in sequence, so overlapping ramps multiply.
export function fadedGain(
  clip: Pick<EditorAudioClip, 'timelineStart' | 'fadeInSec' | 'fadeOutSec'>,
  time: number,
  duration: number,
  peak: number,
) {
  const local = time - clip.timelineStart;
  if (local < 0 || local >= duration) return 0;
  const fadeIn = Math.min(duration, clip.fadeInSec);
  const fadeOut = Math.min(duration, clip.fadeOutSec);
  const attack = fadeIn > 0 ? Math.min(1, local / fadeIn) : 1;
  const release = fadeOut > 0 ? Math.min(1, (duration - local) / fadeOut) : 1;
  return peak * attack * release;
}

// Keep the same decoder at a contiguous split. A failed source must not trigger play() on every frame.
export function createAudioPreview(audio: HTMLAudioElement, mixer: PreviewMixer) {
  let previous: EditorAudioClip | undefined;
  let failed = false;
  return (clip: EditorAudioClip | undefined, time: number, master: number, seek = false) => {
    if (!clip) {
      if (!audio.paused) audio.pause();
      previous = undefined;
      return;
    }
    const changed = previous?.path !== clip.path;
    // A continuous split can have a small decoder latency. Seeking here would add a second latency.
    const offset = clip.trimIn - clip.timelineStart;
    const discontinuity = previous && Math.abs(previous.trimIn - previous.timelineStart - offset) > 0.001;
    if (changed) {
      const src = toLocalFileUrl(clip.path);
      if (audio.src !== src || audio.error) audio.src = src;
      failed = false;
    }
    previous = clip;
    if (failed || audio.error) return;
    const target = clip.trimIn + (time - clip.timelineStart);
    const peak = clipGain(clip, master);
    mixer.setVolume(audio, fadedGain(clip, time, getAudioClipDuration(clip), peak), peak);
    const drift = Math.abs(audio.currentTime - target);
    if (changed || seek || discontinuity || (!audio.seeking && drift > 0.12)) {
      audio.currentTime = target;
    }
    if (audio.paused && !audio.ended) {
      void audio.play().catch((error: unknown) => {
        if (previous?.path === clip.path && !(error instanceof DOMException && error.name === 'AbortError')) {
          failed = true;
        }
      });
    }
  };
}
