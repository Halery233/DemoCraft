import { EDITOR_DRAG_MEDIA_MIME, type EditorDragMediaPayload } from './editor-types';

export function canDropMedia(transfer: DataTransfer) {
  return transfer.types.includes(EDITOR_DRAG_MEDIA_MIME) || transfer.types.includes('Files');
}

export function dropEditorMedia(
  transfer: DataTransfer,
  insertIndex: number,
  onMedia: (payload: EditorDragMediaPayload, index: number) => void,
  onFiles: (paths: string[], index: number) => void,
) {
  const raw = transfer.getData(EDITOR_DRAG_MEDIA_MIME);
  if (raw) {
    let media: Partial<EditorDragMediaPayload> | null;
    try {
      media = JSON.parse(raw);
    } catch {
      media = null;
    }
    if ((media?.kind === 'recorded' || media?.kind === 'external') && typeof media.path === 'string' && media.path) {
      onMedia({ kind: media.kind, path: media.path }, insertIndex);
      return;
    }
  }
  const paths = Array.from(transfer.files, (file) => window.csdm.getWebFilePath(file)).filter(Boolean);
  if (paths.length > 0) onFiles(paths, insertIndex);
}
