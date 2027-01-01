import { beforeEach, expect, it, vi } from 'vite-plus/test';
import { createBlankDocument, type EditorDocument } from './editor-types';
import { clearUnsavedEdits, findUnsavedEdits, keepUnsavedEdits, releaseSavedEdits, stampEdit } from './unsaved-edits';

const storage = new Map<string, string>();
let isFull = false;

function makeDocument(name: string, editedAt?: number, id = 'project'): EditorDocument {
  return { ...createBlankDocument(id, name), editedAt };
}

beforeEach(() => {
  storage.clear();
  isFull = false;
  vi.stubGlobal('logger', { warn: vi.fn() });
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (isFull) throw new Error('QuotaExceededError');
        storage.set(key, value);
      },
      removeItem: (key: string) => storage.delete(key),
    },
  });
});

it('offers edits the project file does not have, for that project only', () => {
  keepUnsavedEdits(makeDocument('Edited', 20));
  expect(findUnsavedEdits('project', makeDocument('Saved', 10))?.name).toBe('Edited');
  expect(findUnsavedEdits('project', makeDocument('Saved by an older version'))?.name).toBe('Edited');
  expect(findUnsavedEdits('project', undefined)?.name).toBe('Edited');
  expect(findUnsavedEdits('other', undefined)).toBeUndefined();
});

it('never offers edits that were saved or replaced by a newer save', () => {
  for (const savedAt of [20, 30]) {
    keepUnsavedEdits(makeDocument('Edited', 20));
    expect(findUnsavedEdits('project', makeDocument('Saved', savedAt))).toBeUndefined();
    expect(storage.size).toBe(0);
  }
});

it('keeps an edit made while the previous one was being saved', () => {
  const first = makeDocument('First', 20);
  const second = makeDocument('Second', 30);
  keepUnsavedEdits(first);
  keepUnsavedEdits(second);
  releaseSavedEdits(first);
  expect(findUnsavedEdits('project', first)?.name).toBe('Second');
  releaseSavedEdits(second);
  expect(storage.size).toBe(0);
});

it('forgets discarded and unreadable edits', () => {
  keepUnsavedEdits(makeDocument('Edited', 20));
  clearUnsavedEdits('project');
  expect(findUnsavedEdits('project', undefined)).toBeUndefined();

  keepUnsavedEdits(makeDocument('Edited', 20));
  for (const key of storage.keys()) storage.set(key, '{"version":1');
  expect(findUnsavedEdits('project', undefined)).toBeUndefined();
  expect(storage.size).toBe(0);
});

it('does not leave an older copy behind when the storage is full', () => {
  keepUnsavedEdits(makeDocument('Older', 20));
  isFull = true;
  keepUnsavedEdits(makeDocument('Newer', 30));
  expect(findUnsavedEdits('project', undefined)).toBeUndefined();
});

it('orders edits made in the same millisecond or after the clock went back', () => {
  const previous = makeDocument('Previous', Date.now() + 60_000);
  expect(stampEdit(makeDocument('Next'), previous).editedAt).toBe((previous.editedAt ?? 0) + 1);
  expect(stampEdit(makeDocument('First'), null).editedAt).toBeGreaterThan(0);
});
