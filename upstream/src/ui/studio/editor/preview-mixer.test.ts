import { describe, expect, it, vi } from 'vite-plus/test';
import { createPreviewMixer } from './preview-mixer';

function player() {
  return { volume: 1 } as HTMLMediaElement;
}

describe('preview mixer', () => {
  it('shares one context, reuses a channel through fades and releases both nodes on removal', () => {
    const createGain = vi.fn(() => ({ gain: { value: 1 }, connect: vi.fn(), disconnect: vi.fn() }));
    const createMediaElementSource = vi.fn(() => ({ connect: vi.fn(), disconnect: vi.fn() }));
    const context = {
      state: 'running',
      destination: {},
      createGain,
      createMediaElementSource,
      resume: vi.fn(async () => {}),
      suspend: vi.fn(async () => {}),
      close: vi.fn(async () => {}),
    };
    const open = vi.fn(() => context as unknown as AudioContext);
    const mixer = createPreviewMixer(open);
    const video = player();
    const bgm = player();
    mixer.setVolume(video, 4);
    expect(video.volume).toBe(1);
    mixer.setPlaying(true);
    mixer.setVolume(video, 0.5);
    expect(video.volume).toBe(0.5);
    expect(open).not.toHaveBeenCalled();
    mixer.setVolume(video, 0, 4);
    expect(createMediaElementSource).toHaveBeenCalledWith(video);
    expect(createGain.mock.results[0].value.gain.value).toBe(0);
    mixer.setVolume(video, 4);
    mixer.setVolume(bgm, 1.5);
    expect(open).toHaveBeenCalledTimes(1);
    const [first, second] = createGain.mock.results.map((r) => r.value);
    expect(video.volume).toBe(1);
    expect(first.gain.value).toBe(4);
    expect(second.gain.value).toBe(1.5);
    mixer.setVolume(video, 0);
    expect(first.gain.value).toBe(0);
    mixer.setPlaying(false);
    expect(context.suspend).toHaveBeenCalledTimes(1);
    mixer.setPlaying(true);
    expect(context.resume).toHaveBeenCalledTimes(1);
    mixer.setVolume(video, 0.25);
    expect(first.gain.value).toBe(0.25);
    expect(second.gain.value).toBe(1.5);
    expect(createMediaElementSource).toHaveBeenCalledTimes(2);
    mixer.release(video);
    expect(first.disconnect).toHaveBeenCalledOnce();
    expect(createMediaElementSource.mock.results[0].value.disconnect).toHaveBeenCalledOnce();
    expect(second.disconnect).not.toHaveBeenCalled();
    mixer.release(bgm);
    mixer.dispose();
    expect(context.close).toHaveBeenCalledOnce();
  });

  it('falls back to native volume without repeated failures if Web Audio is unavailable', () => {
    const open = vi.fn(() => {
      throw new Error('unavailable');
    });
    const mixer = createPreviewMixer(open);
    const media = player();
    mixer.setPlaying(true);
    mixer.setVolume(media, 1.5);
    mixer.setVolume(media, 2);
    expect(media.volume).toBe(1);
    mixer.setVolume(media, 0.4);
    expect(media.volume).toBe(0.4);
    expect(open).toHaveBeenCalledOnce();
    mixer.release(media);
    mixer.dispose();
  });
});
