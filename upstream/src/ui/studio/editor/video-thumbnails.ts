import { useEffect, useState } from 'react';
import { toLocalFileUrl } from './editor-types';

type ThumbEntry = {
  cover: string;
  strip: string[];
};

const thumbCache = new Map<string, ThumbEntry>();
const maxConcurrentDecoders = 3;
const maxCachedVideos = 96;
type ThumbnailListener = (entry: ThumbEntry) => void;
const pending = new Map<string, Set<ThumbnailListener>>();
const queued = new Set<string>();
let running = 0;

function captureFrame(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  targetSec: number,
  quality = 0.72,
): Promise<string | null> {
  return new Promise((resolve) => {
    const onSeeked = () => {
      cleanup();
      try {
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      } catch {
        resolve(null);
      }
    };
    const onError = () => {
      cleanup();
      resolve(null);
    };
    const timer = window.setTimeout(() => {
      cleanup();
      resolve(null);
    }, 3500);
    const cleanup = () => {
      window.clearTimeout(timer);
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onError);
    };
    video.addEventListener('seeked', onSeeked, { once: true });
    video.addEventListener('error', onError, { once: true });
    try {
      video.currentTime = Math.max(0, targetSec);
    } catch {
      cleanup();
      resolve(null);
    }
  });
}

async function extractVideoThumbnails(filePath: string): Promise<ThumbEntry | null> {
  const video = document.createElement('video');
  try {
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.src = toLocalFileUrl(filePath);

    const loaded = await new Promise<boolean>((resolve) => {
      const done = (ok: boolean) => {
        window.clearTimeout(timer);
        video.removeEventListener('loadeddata', onReady);
        video.removeEventListener('error', onErr);
        resolve(ok);
      };
      const onReady = () => done(true);
      const onErr = () => done(false);
      const timer = window.setTimeout(done, 4000, false);
      video.addEventListener('loadeddata', onReady, { once: true });
      video.addEventListener('error', onErr, { once: true });
    });

    if (!loaded || !Number.isFinite(video.duration) || video.duration <= 0) {
      return null;
    }

    const stripCanvas = document.createElement('canvas');
    stripCanvas.width = 192;
    stripCanvas.height = 108;

    const coverCanvas = document.createElement('canvas');
    const vw = video.videoWidth || 1920;
    const vh = video.videoHeight || 1080;
    coverCanvas.width = 640;
    coverCanvas.height = Math.max(240, Math.round((640 * vh) / vw));

    const dur = video.duration;
    const samplePoints = [dur * 0.12, dur * 0.36, dur * 0.62, dur * 0.85];
    const frames: string[] = [];
    let hdCover: string | null = null;
    for (let i = 0; i < samplePoints.length; i++) {
      const targetSec = Math.min(dur - 0.05, Math.max(0.05, samplePoints[i]));
      const dataUrl = await captureFrame(video, stripCanvas, targetSec, 0.72);
      if (dataUrl) frames.push(dataUrl);
      if (i === 1) {
        try {
          const ctx = coverCanvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(video, 0, 0, coverCanvas.width, coverCanvas.height);
            hdCover = coverCanvas.toDataURL('image/jpeg', 0.88);
          }
        } catch {
          // Fall back to strip frame below.
        }
      }
    }

    if (frames.length === 0) return null;
    const entry: ThumbEntry = {
      cover: hdCover ?? frames[1] ?? frames[0],
      strip: frames,
    };
    return entry;
  } finally {
    video.removeAttribute('src');
    video.load();
  }
}

function startPendingThumbnails() {
  while (running < maxConcurrentDecoders && queued.size > 0) {
    const filePath = queued.values().next().value;
    if (filePath === undefined) break;
    queued.delete(filePath);
    running++;
    void extractVideoThumbnails(filePath)
      .then((entry) => {
        if (!entry) return;
        if (thumbCache.size >= maxCachedVideos) {
          const oldest = thumbCache.keys().next().value;
          if (oldest !== undefined) thumbCache.delete(oldest);
        }
        thumbCache.set(filePath, entry);
        pending.get(filePath)?.forEach((notify) => notify(entry));
      })
      .catch(() => {
        // The media card keeps its placeholder if the decoder cannot open the file.
      })
      .finally(() => {
        pending.delete(filePath);
        running--;
        startPendingThumbnails();
      });
  }
}

export function useVideoThumbnails(filePath: string | undefined): ThumbEntry | null {
  const [loaded, setLoaded] = useState(() => {
    const entry = filePath && thumbCache.get(filePath);
    return entry && filePath ? { path: filePath, entry } : null;
  });
  useEffect(() => {
    if (!filePath) return;
    if (thumbCache.has(filePath)) return;
    const notify = (entry: ThumbEntry) => setLoaded({ path: filePath, entry });
    let listeners = pending.get(filePath);
    if (!listeners) {
      listeners = new Set();
      pending.set(filePath, listeners);
      queued.add(filePath);
    }
    listeners.add(notify);
    startPendingThumbnails();
    return () => {
      listeners.delete(notify);
      if (listeners.size === 0 && queued.delete(filePath)) pending.delete(filePath);
    };
  }, [filePath]);

  if (!filePath) return null;
  return loaded?.path === filePath ? loaded.entry : (thumbCache.get(filePath) ?? null);
}

/* oxlint-disable lingui/no-unlocalized-strings */
export function formatCleanClipTitle(rawName: string, kills?: number): string {
  const stem = rawName.replace(/\.[^.]+$/, '');
  const roundMatch = stem.match(/(?:^|[_-])(R\d+)(?:[_-]|$)/i);
  const killMatch = stem.match(/(?:^|[_-])(\d+K)(?:[_-]|$)/i);
  const mapMatch = stem.match(/(de_[a-z0-9]+|cs_[a-z0-9]+)/i);
  if (roundMatch) {
    const round = roundMatch[1].toUpperCase();
    const kTag = killMatch ? killMatch[1].toUpperCase() : kills ? `${kills}K` : '';
    const map = mapMatch ? mapMatch[1].replace(/^de_/i, '') : '';
    return [round, kTag, map].filter(Boolean).join(' · ');
  }
  return stem.replace(/[_-][0-9a-f]{6,12}(?:-[0-9a-f]{3,6})?$/i, '');
}
/* oxlint-enable lingui/no-unlocalized-strings */
