export type SaveState = 'idle' | 'saving' | 'saved' | 'failed';

const saveIntervalMs = 500;

// Each editor keeps one active document. Project changes wait for flush before replacing it.
export function createTimelineSaver<T>(write: (doc: T) => Promise<void>, onState: (state: SaveState) => void) {
  let pending: T | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let writing: Promise<boolean> | undefined;
  let flushing = false;

  async function drain() {
    try {
      while (pending !== undefined) {
        const snapshot = pending;
        pending = undefined;
        try {
          await write(snapshot);
        } catch {
          // Keep a newer edit if one arrived during the failed request.
          pending ??= snapshot;
          onState('failed');
          return false;
        }
        if (pending !== undefined && !flushing) {
          startTimer();
          return true;
        }
      }
      onState('saved');
      return true;
    } finally {
      writing = undefined;
      flushing = false;
    }
  }

  function save() {
    clearTimeout(timer);
    timer = undefined;
    if (writing) return writing;
    if (pending === undefined) return Promise.resolve(true);
    onState('saving');
    writing = Promise.resolve().then(drain);
    return writing;
  }

  // Later edits do not push the save back, so a long drag never leaves more than one interval unsaved.
  function startTimer() {
    timer ??= setTimeout(() => void save(), saveIntervalMs);
  }

  function flush() {
    if (writing || pending !== undefined) flushing = true;
    return save();
  }

  function schedule(doc: T) {
    pending = doc;
    onState('saving');
    if (!writing) startTimer();
  }

  return { schedule, flush };
}
