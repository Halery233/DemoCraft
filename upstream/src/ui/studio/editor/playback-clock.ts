export type PlaybackClock = {
  get: () => number;
  set: (sec: number) => void;
  subscribe: (listener: (sec: number) => void) => () => void;
};

export function createPlaybackClock(initialSec = 0): PlaybackClock {
  let current = initialSec;
  const listeners = new Set<(sec: number) => void>();
  return {
    get: () => current,
    set: (sec: number) => {
      current = sec;
      for (const listener of listeners) {
        listener(sec);
      }
    },
    subscribe: (listener: (sec: number) => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

// Chromium stops animation frames for minimized windows while media keeps playing.
// Switch clocks only during playback so cuts, fades and audio-only tails still run.
export function schedulePlayback(
  tick: (now: number) => boolean,
  visibility: Pick<Document, 'hidden' | 'addEventListener' | 'removeEventListener'> = document,
) {
  let frame: number | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  function cancelPending() {
    if (frame !== undefined) cancelAnimationFrame(frame);
    clearTimeout(timer);
    frame = undefined;
    timer = undefined;
  }
  function stop() {
    stopped = true;
    cancelPending();
    visibility.removeEventListener('visibilitychange', schedule);
  }
  function advance() {
    if (stopped) return;
    if (tick(performance.now())) schedule();
    else stop();
  }
  function schedule() {
    if (stopped) return;
    cancelPending();
    if (visibility.hidden) timer = setTimeout(advance, 32);
    else frame = requestAnimationFrame(advance);
  }
  visibility.addEventListener('visibilitychange', schedule);
  schedule();
  return stop;
}
