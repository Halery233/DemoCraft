import { spawn } from 'node:child_process';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { readInsightConfigJson } from 'csdm/server/studio-cs2-path';

export type Waveform = { peaks: number[]; secondsPerPeak: number };

const sampleRate = 8000;
const maxPeaks = 32000;

// Reduce PCM as it arrives. Never keep a decoded copy of the full track.
export function createPeakReader() {
  const peaks: number[] = [];
  let bucketSize = sampleRate / 50;
  let peak = 0;
  let count = 0;
  let lowByte: number | undefined;
  const accept = (sample: number) => {
    peak = Math.max(peak, Math.abs(sample));
    if (++count < bucketSize) return;
    peaks.push(Math.min(255, Math.round(peak / 128)));
    peak = 0;
    count = 0;
    if (peaks.length === maxPeaks) {
      for (let i = 0; i < maxPeaks / 2; i++) peaks[i] = Math.max(peaks[2 * i], peaks[2 * i + 1]);
      peaks.length = maxPeaks / 2;
      bucketSize *= 2;
    }
  };
  return {
    write(chunk: Buffer) {
      if (!chunk.length) return;
      let start = 0;
      if (lowByte !== undefined) {
        accept(lowByte + chunk.readInt8(0) * 256);
        start = 1;
      }
      for (; start + 1 < chunk.length; start += 2) accept(chunk.readInt16LE(start));
      lowByte = start < chunk.length ? chunk[start] : undefined;
    },
    finish(): Waveform {
      if (count > 0) peaks.push(Math.min(255, Math.round(peak / 128)));
      return { peaks, secondsPerPeak: bucketSize / sampleRate };
    },
  };
}

function decodeAudio(ffmpeg: string, file: string) {
  return new Promise<Waveform | null>((resolve) => {
    const child = spawn(
      ffmpeg,
      [
        '-nostdin',
        '-loglevel',
        'error',
        '-protocol_whitelist',
        'file,pipe',
        '-threads',
        '1',
        '-i',
        file,
        '-map',
        '0:a:0',
        '-vn',
        '-ac',
        '1',
        '-ar',
        String(sampleRate),
        '-f',
        's16le',
        'pipe:1',
      ],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'], timeout: 45000, killSignal: 'SIGKILL' },
    );
    const reader = createPeakReader();
    child.stdout.on('data', reader.write);
    child.stdout.on('error', () => child.kill('SIGKILL'));
    child.on('error', () => resolve(null));
    child.on('close', (code) => {
      const data = reader.finish();
      resolve(code === 0 && data.peaks.length > 0 ? data : null);
    });
  });
}

const cache = new Map<string, Waveform>();
const pending = new Map<string, Promise<Waveform | null>>();
let active = 0;
const waiting: (() => void)[] = [];

async function loadWaveform(key: string, ffmpeg: string, file: string) {
  if (active >= 2) {
    await new Promise<void>((resolve) => waiting.push(resolve));
  } else {
    active++;
  }
  try {
    const data = await decodeAudio(ffmpeg, file);
    if (data) {
      const oldest = cache.keys().next().value;
      if (cache.size >= 32 && oldest !== undefined) cache.delete(oldest);
      cache.set(key, data);
    }
    return data;
  } finally {
    const next = waiting.shift();
    if (next) next();
    else active--;
    pending.delete(key);
  }
}

export async function studioWaveformHandler(file: string): Promise<Waveform | null> {
  if (typeof file !== 'string' || !path.isAbsolute(file) || !/\.(mp3|wav|m4a|aac|flac|ogg)$/i.test(file)) return null;
  try {
    const details = await stat(file);
    if (!details.isFile()) return null;
    const key = JSON.stringify([file, details.size, details.mtimeMs]);
    const cached = cache.get(key);
    if (cached) return cached;
    const { ffmpeg_path: ffmpeg } = await readInsightConfigJson();
    if (typeof ffmpeg !== 'string' || !path.isAbsolute(ffmpeg)) return null;
    const current = pending.get(key);
    if (current) return await current;
    if (waiting.length >= 64) return null;
    const job = loadWaveform(key, ffmpeg, file);
    pending.set(key, job);
    return await job;
  } catch {
    // Offline media or missing FFmpeg must not block timeline edits.
    return null;
  }
}
