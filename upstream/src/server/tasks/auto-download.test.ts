import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { downloadLastMatchesIfNecessary } from './download-last-matches-if-necessary';
import { listenForCounterStrikeClosed, stopListeningForCounterStrikeClosed } from './listen-for-counter-strike-closed';

const mocks = vi.hoisted(() => ({
  settings: vi.fn(),
  running: vi.fn(),
  history: vi.fn(),
  notify: vi.fn(),
  valve: vi.fn(),
  faceit: vi.fn(),
  five: vi.fn(),
  renown: vi.fn(),
}));
vi.mock('csdm/node/settings/get-settings', () => ({ getSettings: mocks.settings }));
vi.mock('csdm/node/counter-strike/is-counter-strike-running', () => ({ isCounterStrikeRunning: mocks.running }));
vi.mock('csdm/node/database/download-history/fetch-download-histories', () => ({
  fetchDownloadedMatchIds: mocks.history,
}));
vi.mock('csdm/node/database/download-history/delete-old-download-histories', () => ({
  deleteOldDownloadHistories: vi.fn(),
}));
vi.mock('csdm/server/server', () => ({ server: { sendMessageToMainProcess: mocks.notify } }));
vi.mock('./download-last-valve-matches', () => ({ downloadLastValveMatches: mocks.valve }));
vi.mock('csdm/node/faceit/download-last-faceit-matches', () => ({ downloadLastFaceitMatches: mocks.faceit }));
vi.mock('csdm/node/5eplay/download-last-5eplay-matches', () => ({ downloadLast5EPlayMatches: mocks.five }));
vi.mock('csdm/node/renown/download-last-renown-matches', () => ({ downloadLastRenownMatches: mocks.renown }));

describe('automatic demo downloads', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('logger', { error: vi.fn() });
    mocks.settings.mockResolvedValue({ download: {} });
    mocks.history.mockResolvedValue(new Set(['previous']));
    mocks.running.mockResolvedValue(false);
    for (const fn of [mocks.faceit, mocks.valve, mocks.five, mocks.renown]) fn.mockResolvedValue([]);
  });

  afterEach(() => {
    stopListeningForCounterStrikeClosed();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  it('skips process probes and history queries when all switches are off', async () => {
    await downloadLastMatchesIfNecessary();
    listenForCounterStrikeClosed();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(mocks.running).not.toHaveBeenCalled();
    expect(mocks.history).not.toHaveBeenCalled();
  });

  it('isolates startup failures, shares history and skips Valve while CS is running', async () => {
    mocks.settings.mockResolvedValue({
      download: {
        downloadValveDemosAtStartup: true,
        downloadFaceitDemosAtStartup: true,
        download5EPlayDemosAtStartup: true,
      },
    });
    mocks.running.mockResolvedValue(true);
    mocks.faceit.mockRejectedValue(new Error('session expired'));
    await downloadLastMatchesIfNecessary();
    expect(mocks.valve).not.toHaveBeenCalled();
    expect(mocks.history).toHaveBeenCalledTimes(1);
    expect(mocks.five).toHaveBeenCalledWith(new Set(['previous']));
    expect(mocks.renown).not.toHaveBeenCalled();
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it('ignores short sessions and recovers after a failed download on the next exit', async () => {
    mocks.settings.mockResolvedValue({
      download: { downloadFaceitDemosInBackground: true, download5EPlayDemosInBackground: true },
    });
    mocks.faceit.mockRejectedValueOnce(new Error('offline'));
    mocks.five.mockResolvedValue([{}]);
    listenForCounterStrikeClosed();
    const session = async (duration: number) => {
      mocks.running.mockResolvedValue(true);
      await vi.advanceTimersByTimeAsync(30_000 + duration);
      mocks.running.mockResolvedValue(false);
      await vi.advanceTimersByTimeAsync(5000);
    };
    await session(60_000);
    expect(mocks.history).not.toHaveBeenCalled();
    await session(1_200_000);
    await session(1_200_000);
    expect(mocks.faceit).toHaveBeenCalledTimes(2);
    expect(mocks.five).toHaveBeenCalledTimes(2);
    expect(mocks.notify).toHaveBeenCalledTimes(2);
    expect(mocks.history).toHaveBeenCalledTimes(2);
  });

  it('does not rearm a stopped listener after a pending process probe', async () => {
    const probe = Promise.withResolvers<boolean>();
    mocks.settings.mockResolvedValue({ download: { downloadValveDemosInBackground: true } });
    mocks.running.mockReturnValue(probe.promise);
    listenForCounterStrikeClosed();
    await vi.advanceTimersByTimeAsync(30_000);
    stopListeningForCounterStrikeClosed();
    probe.resolve(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(mocks.running).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
