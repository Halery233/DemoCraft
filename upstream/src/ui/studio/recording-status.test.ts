import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import type { StudioStatus, LibraryJob } from 'csdm/server/handlers/renderer-process/video/studio-handler';
import { mergeRecordingStatus, pollRecordingStatus } from './recording-status';

function status(id: string): StudioStatus {
  return {
    id,
    phase: 'recording',
    total: 2,
    completed: 1,
    remaining: ['b'],
    errors: [],
    segments: 2,
    seconds: 6,
    preset: 'clean',
    steamId: '1',
  };
}

describe('recording status', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('waits for slow responses, discards stale updates and stops on disposal', async () => {
    const visibility = Object.assign(new EventTarget(), { hidden: false });
    const pending = Promise.withResolvers<StudioStatus>();
    const read = vi.fn().mockReturnValue(pending.promise);
    const apply = vi.fn();
    let version = 0;
    const stop = pollRecordingStatus({ ids: ['a'], read, apply, version: () => version, visibility });
    await vi.advanceTimersByTimeAsync(5000);
    expect(read).toHaveBeenCalledTimes(1);
    version++;
    pending.resolve(status('a'));
    await vi.advanceTimersByTimeAsync(1499);
    expect(apply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(apply).toHaveBeenCalledTimes(1);
    const late = Promise.withResolvers<StudioStatus>();
    read.mockReturnValue(late.promise);
    await vi.advanceTimersByTimeAsync(1500);
    stop();
    late.resolve(status('a'));
    await vi.advanceTimersByTimeAsync(6000);
    expect(apply).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not start a status read while the full library is refreshing', async () => {
    const visibility = Object.assign(new EventTarget(), { hidden: false });
    const read = vi.fn().mockResolvedValue(status('a'));
    let version: number | undefined;
    const stop = pollRecordingStatus({ ids: ['a'], read, apply: vi.fn(), version: () => version, visibility });
    await vi.advanceTimersByTimeAsync(3000);
    expect(read).not.toHaveBeenCalled();
    version = 2;
    await vi.advanceTimersByTimeAsync(1500);
    expect(read).toHaveBeenCalledTimes(1);
    stop();
  });

  it('resumes on visibility and isolates failed or mismatched jobs', async () => {
    const visibility = Object.assign(new EventTarget(), { hidden: true });
    const read = vi
      .fn()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(status('wrong'))
      .mockResolvedValueOnce(status('c'));
    const apply = vi.fn();
    const stop = pollRecordingStatus({ ids: ['a', 'b', 'c'], read, apply, version: () => 0, visibility });
    await vi.advanceTimersByTimeAsync(6000);
    expect(read).not.toHaveBeenCalled();
    visibility.hidden = false;
    visibility.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(0);
    expect(apply).toHaveBeenCalledWith([status('c')]);
    visibility.hidden = true;
    visibility.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(3000);
    expect(read).toHaveBeenCalledTimes(3);
    stop();
  });

  it('keeps unchanged references but updates remaining IDs even when counts match', () => {
    const jobs: LibraryJob[] = [{ ...status('a'), media: [], edits: [], clips: [] }];
    expect(mergeRecordingStatus(jobs, [status('a')])).toBe(jobs);
    const next = mergeRecordingStatus(jobs, [{ ...status('a'), remaining: ['c'] }]);
    expect(next[0].remaining).toEqual(['c']);
    expect(next[0].media).toBe(jobs[0].media);
    expect(mergeRecordingStatus(next, [{ ...status('a'), progress: 70 }])[0].progress).toBe(70);
  });

  it('updates and clears the expected end and the failure reasons', () => {
    const jobs: LibraryJob[] = [{ ...status('a'), media: [], edits: [], clips: [] }];
    const failed = { ...status('a'), finishAt: 1000, failures: { b: 'first' } };
    const next = mergeRecordingStatus(jobs, [failed]);
    expect(next[0]).toMatchObject({ finishAt: 1000, failures: { b: 'first' } });
    expect(mergeRecordingStatus(next, [{ ...failed, failures: { b: 'first' } }])).toBe(next);
    expect(mergeRecordingStatus(next, [{ ...failed, failures: { b: 'second' } }])[0].failures).toEqual({ b: 'second' });
    const cleared = mergeRecordingStatus(next, [status('a')])[0];
    expect(cleared.finishAt).toBeUndefined();
    expect(cleared.failures).toBeUndefined();
  });
});
