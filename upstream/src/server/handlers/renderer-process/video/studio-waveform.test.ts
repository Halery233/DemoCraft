import { describe, expect, it } from 'vite-plus/test';
import { createPeakReader, studioWaveformHandler } from './studio-waveform';

describe('Studio audio preview', () => {
  it('reads signed PCM across odd chunk boundaries, including the last partial bucket', () => {
    const pcm = Buffer.alloc(642);
    pcm.writeInt16LE(-32768, 318);
    pcm.writeInt16LE(16384, 640);
    const reader = createPeakReader();
    reader.write(pcm.subarray(0, 319));
    reader.write(pcm.subarray(319, 641));
    reader.write(pcm.subarray(641));
    expect(reader.finish()).toEqual({ peaks: [255, 0, 128], secondsPerPeak: 0.02 });
  });

  it('reduces long tracks without losing peaks or changing their time scale', () => {
    const reader = createPeakReader();
    const chunk = Buffer.alloc(320 * 1000);
    chunk.writeInt16LE(8192, 322);
    for (let i = 0; i < 32; i++) reader.write(chunk);
    const data = reader.finish();
    expect(data.secondsPerPeak).toBe(0.04);
    expect(data.peaks.length).toBe(16000);
    expect(data.peaks[0]).toBe(64);
    expect(data.peaks[15500]).toBe(64);
  });

  it('skips unsupported inputs', async () => {
    expect(await studioWaveformHandler('relative.mp3')).toBeNull();
    expect(await studioWaveformHandler('/untitled.txt')).toBeNull();
  });
});
