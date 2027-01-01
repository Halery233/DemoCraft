import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { ServerPushMessageName } from 'csdm/server/messages/server-push-message-name';
import { fetchLastValveMatchesHandler } from 'csdm/server/handlers/renderer-process/download/fetch-last-valve-matches-handler';
import { downloadLastValveMatches } from './download-last-valve-matches';
import { sharePendingRequest } from 'csdm/node/download/share-pending-request';

const mocks = vi.hoisted(() => ({ fetch: vi.fn(), push: vi.fn(), add: vi.fn() }));
vi.mock('csdm/node/valve-match/fetch-last-valve-matches', () => ({ fetchLastValveMatches: mocks.fetch }));
vi.mock('csdm/server/server', () => ({ server: { sendPushMessage: mocks.push } }));
vi.mock('csdm/server/download-queue', () => ({ downloadDemoQueue: { addDownloads: mocks.add } }));

describe('platform refresh', () => {
  afterEach(() => {
    vi.resetAllMocks();
    vi.unstubAllGlobals();
  });

  it('only shares overlapping requests for the same platform and account', async () => {
    const load = vi.fn((id: string) => Promise.resolve([id]));
    const first = sharePendingRequest(load);
    const second = sharePendingRequest(load);
    const requests = [first('a'), first('a'), first('b'), second('a')];
    expect(await Promise.all(requests)).toEqual([['a'], ['a'], ['b'], ['a']]);
    expect(load).toHaveBeenCalledTimes(3);
    await first('a');
    expect(load).toHaveBeenCalledTimes(4);
  });

  it('shares one Valve fetch and emits one lifecycle without skipping automatic downloads', async () => {
    mocks.fetch.mockImplementation((onSteamId: (id: string) => void) => {
      onSteamId('steam');
      return Promise.resolve([
        { id: 'skip', downloadStatus: 'not-downloaded' },
        { id: 'add', downloadStatus: 'not-downloaded' },
      ]);
    });
    mocks.add.mockResolvedValue(['add']);
    const [, added] = await Promise.all([fetchLastValveMatchesHandler(), downloadLastValveMatches(new Set(['skip']))]);
    expect(added).toEqual(['add']);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expect(mocks.add).toHaveBeenCalledWith([expect.objectContaining({ matchId: 'add' })]);
    expect(mocks.push.mock.calls.map(([message]) => message.name)).toEqual([
      ServerPushMessageName.FetchLastValveMatchesStart,
      ServerPushMessageName.FetchLastValveMatchesSteamIdDetected,
      ServerPushMessageName.FetchLastValveMatchesSuccess,
    ]);
  });

  it('releases failed requests and allows a new manual refresh', async () => {
    vi.stubGlobal('logger', { error: vi.fn() });
    mocks.fetch.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([]);
    await Promise.all([downloadLastValveMatches(new Set()), fetchLastValveMatchesHandler()]);
    expect(mocks.add).not.toHaveBeenCalled();
    expect(mocks.push).toHaveBeenCalledTimes(2);
    await fetchLastValveMatchesHandler();
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
    expect(mocks.push).toHaveBeenLastCalledWith({
      name: ServerPushMessageName.FetchLastValveMatchesSuccess,
      payload: [],
    });
  });
});
