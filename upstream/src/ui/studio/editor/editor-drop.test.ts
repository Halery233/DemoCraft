import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { canDropMedia, dropEditorMedia } from './editor-drop';
import { EDITOR_DRAG_MEDIA_MIME } from './editor-types';

function transfer(raw: string, files: File[] = []) {
  return { types: [EDITOR_DRAG_MEDIA_MIME], getData: () => raw, files } as unknown as DataTransfer;
}

describe('editor media drops', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('inserts a library clip once at the requested position', () => {
    const media = vi.fn();
    const files = vi.fn();
    const clip = { kind: 'recorded', path: 'round.mp4' };
    const source = transfer(JSON.stringify(clip));
    expect(canDropMedia(source)).toBe(true);
    dropEditorMedia(source, 2, media, files);
    expect(media).toHaveBeenCalledExactlyOnceWith(clip, 2);
    expect(files).not.toHaveBeenCalled();
  });

  it('ignores unrelated text and invalid panel data', () => {
    expect(canDropMedia({ types: ['text/plain'] } as unknown as DataTransfer)).toBe(false);
    const handler = vi.fn();
    for (const raw of ['{', 'null', '{"kind":"recorded","path":4}', '{"kind":"external","path":""}']) {
      dropEditorMedia(transfer(raw), 0, handler, handler);
    }
    expect(handler).not.toHaveBeenCalled();
  });

  it('falls back to local files in order and skips unresolved paths', () => {
    const files = vi.fn();
    const getWebFilePath = vi.fn().mockReturnValueOnce('a.mp4').mockReturnValueOnce('').mockReturnValueOnce('b.mp3');
    vi.stubGlobal('window', { csdm: { getWebFilePath } });
    dropEditorMedia(transfer('invalid', [{}, {}, {}] as File[]), 0, vi.fn(), files);
    expect(files).toHaveBeenCalledExactlyOnceWith(['a.mp4', 'b.mp3'], 0);
  });
});
