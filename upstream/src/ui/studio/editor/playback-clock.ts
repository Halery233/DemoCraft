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
