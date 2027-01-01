import type { EditorDocument } from './editor-types';

let latestEdit: Pick<EditorDocument, 'jobId' | 'editedAt'> | undefined;

function getStorageKey(projectId: string) {
  return `democraft.studio.unsavedEdits.${projectId}`;
}

// Always later than the previous edit, even if the system clock went back.
export function stampEdit(next: EditorDocument, previous: EditorDocument | null): EditorDocument {
  return { ...next, editedAt: Math.max(Date.now(), (previous?.editedAt ?? 0) + 1) };
}

export function clearUnsavedEdits(projectId: string) {
  window.localStorage.removeItem(getStorageKey(projectId));
}

// Holds the latest edit until the project file has it, in case the window closes or saving fails.
export function keepUnsavedEdits(doc: EditorDocument) {
  latestEdit = { jobId: doc.jobId, editedAt: doc.editedAt };
  try {
    window.localStorage.setItem(getStorageKey(doc.jobId), JSON.stringify(doc));
  } catch (error) {
    // An older copy must not be offered in place of this edit.
    clearUnsavedEdits(doc.jobId);
    logger.warn(error);
  }
}

// Newer edits stay until their own save.
export function releaseSavedEdits(saved: EditorDocument) {
  if (latestEdit?.jobId === saved.jobId && latestEdit.editedAt === saved.editedAt) clearUnsavedEdits(saved.jobId);
}

// Returns the kept edits only when they are newer than the project file.
export function findUnsavedEdits(projectId: string, saved: EditorDocument | undefined): EditorDocument | undefined {
  const content = window.localStorage.getItem(getStorageKey(projectId));
  if (content === null) return undefined;
  try {
    const edits = JSON.parse(content) as EditorDocument;
    if (edits.version === 1 && Array.isArray(edits.clips) && (edits.editedAt ?? 0) > (saved?.editedAt ?? 0)) {
      return edits;
    }
  } catch (error) {
    logger.warn(error);
  }
  clearUnsavedEdits(projectId);
  return undefined;
}
