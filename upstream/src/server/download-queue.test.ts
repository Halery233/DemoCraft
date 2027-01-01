import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { gzipSync } from 'node:zlib';
import { type Download, DownloadSource } from 'csdm/common/download/download-types';
import { ServerPushMessageName } from './messages/server-push-message-name';
import { downloadDemoQueue as queue } from './download-queue';

const mocks = vi.hoisted(() => ({
  settings: vi.fn(),
  notify: vi.fn(),
  folder: vi.fn(),
  request: vi.fn(),
  destroy: vi.fn(),
  parse: vi.fn(),
}));
vi.mock('csdm/node/settings/get-settings', () => ({ getSettings: mocks.settings }));
vi.mock('csdm/node/download/assert-download-folder-is-valid', () => ({ assertDownloadFolderIsValid: mocks.folder }));
vi.mock('csdm/node/download/is-download-link-expired', () => ({ isDownloadLinkExpired: () => Promise.resolve(false) }));
vi.mock('csdm/node/demo/get-demo-from-file-path', () => ({ getDemoFromFilePath: mocks.parse }));
vi.mock('csdm/node/demo/load-demo-by-path', () => ({ loadDemoByPath: vi.fn() }));
vi.mock('csdm/node/database/demos/insert-demos', () => ({ insertDemos: vi.fn() }));
vi.mock('csdm/node/database/download-history/insert-download-history', () => ({ insertDownloadHistory: vi.fn() }));
vi.mock('./analyses-listener', () => ({ analysesListener: {} }));
vi.mock('./server', () => ({ server: { sendPushMessage: mocks.notify } }));
vi.mock('undici', () => ({
  Client: class {
    compose() {
      return { request: mocks.request, destroy: mocks.destroy };
    }
  },
  interceptors: { redirect: vi.fn() },
}));

function download(id: string) {
  return {
    matchId: id,
    fileName: id,
    demoUrl: 'https://example.invalid/demo.gz',
    source: DownloadSource.Valve,
    match: { protobufBytes: new Uint8Array([1]) },
  } as Download;
}

describe('download queue', () => {
  let folder: string;
  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'democraft-queue-'));
    vi.stubGlobal('logger', { error: vi.fn(), log: vi.fn() });
    mocks.settings.mockResolvedValue({ download: { folderPath: folder }, demos: {} });
    mocks.destroy.mockResolvedValue(undefined);
    mocks.parse.mockResolvedValue({ checksum: 'demo' });
    mocks.request.mockImplementation(() =>
      Promise.resolve({
        statusCode: 200,
        headers: {},
        body: Readable.from([gzipSync('complete')]),
      }),
    );
  });
  afterEach(async () => {
    queue.abortDownloads();
    await vi.waitFor(() => expect(queue.hasDownloads()).toBe(false));
    await rm(folder, { recursive: true, force: true });
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  it('continues after folder validation fails and ignores duplicates in a batch', async () => {
    mocks.folder.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('folder missing'));
    const added = await queue.addDownloads([download('first'), download('first'), download('second')]);
    expect(added).toHaveLength(2);
    await vi.waitFor(() => expect(queue.hasDownloads()).toBe(false));
    expect(mocks.notify).toHaveBeenCalledWith({ name: ServerPushMessageName.DownloadDemoError, payload: 'first' });
    expect(await readFile(path.join(folder, 'second.dem'), 'utf8')).toBe('complete');
    expect(mocks.destroy).toHaveBeenCalledTimes(1);
  });

  it('preserves the original demo when restoring a missing Valve sidecar fails', async () => {
    await writeFile(path.join(folder, 'saved.dem'), 'existing');
    mocks.parse.mockRejectedValueOnce(new Error('unreadable'));
    await queue.addDownload(download('saved'));
    await vi.waitFor(() => expect(queue.hasDownloads()).toBe(false));
    expect(mocks.request).not.toHaveBeenCalled();
    expect(await readFile(path.join(folder, 'saved.dem'), 'utf8')).toBe('existing');
    expect(await readdir(folder)).toEqual(['saved.dem']);
  });

  it('releases the HTTP client after non-success responses and advances the queue', async () => {
    mocks.request.mockResolvedValueOnce({ statusCode: 403 }).mockResolvedValueOnce({ statusCode: 404 });
    await queue.addDownloads([download('denied'), download('expired')]);
    await vi.waitFor(() => expect(queue.hasDownloads()).toBe(false));
    expect(mocks.destroy).toHaveBeenCalledTimes(2);
    expect(await readdir(folder)).toEqual([]);
  });

  it('waits for a cancelled task to release the queue before starting the next one', async () => {
    const gate = Promise.withResolvers<void>();
    mocks.folder.mockResolvedValueOnce(undefined).mockReturnValueOnce(gate.promise);
    await queue.addDownloads([download('cancel'), download('keep')]);
    queue.abortDownload('cancel');
    expect(mocks.request).not.toHaveBeenCalled();
    gate.resolve();
    await vi.waitFor(() => expect(queue.hasDownloads()).toBe(false));
    expect(mocks.request).toHaveBeenCalledTimes(1);
    expect(await readFile(path.join(folder, 'keep.dem'), 'utf8')).toBe('complete');
  });
});
