import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { createTimelineSaver } from './timeline-saver';

describe('timeline autosave', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('flushes before leaving and never sends the old edit after switching projects', async () => {
    vi.useFakeTimers();
    const write = vi.fn<(doc: string) => Promise<void>>().mockResolvedValue(undefined);
    const saver = createTimelineSaver(write, vi.fn());
    saver.schedule('A1');
    saver.schedule('A2');
    await vi.advanceTimersByTimeAsync(50);
    expect(write).not.toHaveBeenCalled();
    expect(await saver.flush()).toBe(true);
    saver.schedule('B1');
    await vi.advanceTimersByTimeAsync(600);
    expect(write.mock.calls).toEqual([['A2'], ['B1']]);
  });

  it('waits for the running write and only saves the latest export snapshot next', async () => {
    const gate = Promise.withResolvers<void>();
    const write = vi.fn<(doc: string) => Promise<void>>().mockReturnValue(gate.promise);
    const state = vi.fn();
    const saver = createTimelineSaver(write, state);
    saver.schedule('before');
    const saving = saver.flush();
    await Promise.resolve();
    saver.schedule('edit');
    saver.schedule('export');
    const exporting = saver.flush();
    expect(write.mock.calls).toEqual([['before']]);
    expect(state).not.toHaveBeenCalledWith('saved');
    gate.resolve();
    expect(await Promise.all([saving, exporting])).toEqual([true, true]);
    expect(write.mock.calls).toEqual([['before'], ['export']]);
    expect(state).toHaveBeenLastCalledWith('saved');
  });

  it('blocks leaving after a failure and retries the latest edit', async () => {
    const gate = Promise.withResolvers<void>();
    const write = vi
      .fn<(doc: string) => Promise<void>>()
      .mockResolvedValue(undefined)
      .mockReturnValueOnce(gate.promise);
    const state = vi.fn();
    const saver = createTimelineSaver(write, state);
    saver.schedule('old');
    const saving = saver.flush();
    await Promise.resolve();
    saver.schedule('latest');
    gate.reject(new Error('Disk full'));
    expect(await saving).toBe(false);
    expect(state).toHaveBeenLastCalledWith('failed');
    expect(await saver.flush()).toBe(true);
    expect(write.mock.calls).toEqual([['old'], ['latest']]);
    expect(state).toHaveBeenLastCalledWith('saved');
  });

  it('keeps saving at a steady pace during a long drag', async () => {
    vi.useFakeTimers();
    const write = vi.fn<(doc: number) => Promise<void>>().mockResolvedValue(undefined);
    const state = vi.fn();
    const saver = createTimelineSaver(write, state);
    for (let edit = 0; edit < 200; edit++) {
      saver.schedule(edit);
      await vi.advanceTimersByTimeAsync(10);
    }
    expect(write.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(write.mock.calls.length).toBeLessThanOrEqual(4);
    await vi.advanceTimersByTimeAsync(500);
    expect(write).toHaveBeenLastCalledWith(199);
    expect(state).toHaveBeenLastCalledWith('saved');
  });

  it('waits an interval before saving an edit made during a save', async () => {
    vi.useFakeTimers();
    const gate = Promise.withResolvers<void>();
    const write = vi
      .fn<(doc: string) => Promise<void>>()
      .mockResolvedValue(undefined)
      .mockReturnValueOnce(gate.promise);
    const state = vi.fn();
    const saver = createTimelineSaver(write, state);
    saver.schedule('first');
    await vi.advanceTimersByTimeAsync(500);
    saver.schedule('second');
    gate.resolve();
    await vi.advanceTimersByTimeAsync(400);
    expect(write.mock.calls).toEqual([['first']]);
    expect(state).not.toHaveBeenCalledWith('saved');
    await vi.advanceTimersByTimeAsync(100);
    expect(write.mock.calls).toEqual([['first'], ['second']]);
    expect(state).toHaveBeenLastCalledWith('saved');
  });

  it('does not write an untouched project and retains a failed snapshot for retry', async () => {
    const write = vi
      .fn<(doc: string) => Promise<void>>()
      .mockResolvedValue(undefined)
      .mockRejectedValueOnce(new Error('offline'));
    const saver = createTimelineSaver(write, vi.fn());
    expect(await saver.flush()).toBe(true);
    expect(write).not.toHaveBeenCalled();
    saver.schedule('edit');
    expect(await saver.flush()).toBe(false);
    expect(await saver.flush()).toBe(true);
    expect(write.mock.calls).toEqual([['edit'], ['edit']]);
  });
});
