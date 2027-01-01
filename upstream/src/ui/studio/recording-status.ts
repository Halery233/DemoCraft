import type { LibraryJob, StudioStatus } from 'csdm/server/handlers/renderer-process/video/studio-handler';

function equalValues(a: string[], b: string[]) {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function equalFailures(a: Record<string, string> = {}, b: Record<string, string> = {}) {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
}

export function mergeRecordingStatus(jobs: LibraryJob[], updates: StudioStatus[]) {
  const byId = new Map(updates.map((status) => [status.id, status]));
  let changed = false;
  const next = jobs.map((job) => {
    const update = byId.get(job.id);
    if (
      !update ||
      (job.phase === update.phase &&
        job.completed === update.completed &&
        job.total === update.total &&
        job.progress === update.progress &&
        job.stageMessage === update.stageMessage &&
        job.error === update.error &&
        job.finishAt === update.finishAt &&
        equalFailures(job.failures, update.failures) &&
        equalValues(job.remaining, update.remaining) &&
        equalValues(job.errors, update.errors))
    )
      return job;
    changed = true;
    return {
      ...job,
      ...update,
      error: update.error,
      stageMessage: update.stageMessage,
      progress: update.progress,
      finishAt: update.finishAt,
      failures: update.failures,
    };
  });
  return changed ? next : jobs;
}

type RecordingPollOptions = {
  ids: string[];
  read: (id: string) => Promise<StudioStatus>;
  version: () => number | undefined;
  apply: (statuses: StudioStatus[]) => void;
  visibility: Pick<Document, 'hidden' | 'addEventListener' | 'removeEventListener'>;
};

export function pollRecordingStatus({ ids, read, version, apply, visibility }: RecordingPollOptions) {
  let stopped = false;
  let reading = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function schedule(delay: number) {
    clearTimeout(timer);
    if (!stopped && !reading && !visibility.hidden) timer = setTimeout(() => void poll(), delay);
  }

  async function poll() {
    if (stopped || reading || visibility.hidden) return;
    const started = version();
    if (started === undefined) {
      schedule(1500);
      return;
    }
    reading = true;
    try {
      const results = await Promise.allSettled(ids.map(read));
      if (stopped || started !== version()) return;
      const statuses: StudioStatus[] = [];
      for (const [index, result] of results.entries()) {
        if (result.status === 'fulfilled' && result.value.id === ids[index]) statuses.push(result.value);
      }
      if (statuses.length) apply(statuses);
    } finally {
      reading = false;
      schedule(1500);
    }
  }

  const onVisibility = () => schedule(0);
  visibility.addEventListener('visibilitychange', onVisibility);
  schedule(1500);
  return () => {
    stopped = true;
    clearTimeout(timer);
    visibility.removeEventListener('visibilitychange', onVisibility);
  };
}
