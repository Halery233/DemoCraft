import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { schedulePlayback } from './playback-clock';

describe('preview playback scheduler', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
      setTimeout(() => callback(performance.now()), 16),
    );
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('keeps only one clock active across minimize, restore and pause', () => {
    const visibility = Object.assign(new EventTarget(), { hidden: false });
    const tick = vi.fn(() => true);
    const stop = schedulePlayback(tick, visibility);
    vi.advanceTimersByTime(48);
    expect(tick).toHaveBeenCalledTimes(3);
    visibility.hidden = true;
    visibility.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(96);
    expect(tick).toHaveBeenCalledTimes(6);
    visibility.hidden = false;
    visibility.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(32);
    expect(tick).toHaveBeenCalledTimes(8);
    stop();
    visibility.dispatchEvent(new Event('visibilitychange'));
    expect(vi.getTimerCount()).toBe(0);
  });

  it('stops at the end even if the window stays hidden and never restarts on restore', () => {
    const visibility = Object.assign(new EventTarget(), { hidden: true });
    const tick = vi.fn(() => false);
    const stop = schedulePlayback(tick, visibility);
    vi.advanceTimersByTime(1000);
    visibility.hidden = false;
    visibility.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(1000);
    expect(tick).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    stop();
  });
});
