import React, { useState } from 'react';
import { Trans } from '@lingui/react/macro';
import { Button, ButtonVariant } from 'csdm/ui/components/buttons/button';
import { useFormatDate } from 'csdm/ui/hooks/use-format-date';
import { formatTimecode, getTimelineDisplayDuration, type EditorDocument } from './editor-types';

export type EditorRecoveryState =
  // The project file is fine, but the editor closed before saving the last edits.
  | { kind: 'unsaved'; saved: EditorDocument; edits: EditorDocument }
  // The project file cannot be read. There may be nothing to restore it from.
  | { kind: 'damaged'; version?: EditorDocument; edits?: EditorDocument };

function getVersionDate(doc: EditorDocument) {
  if (doc.editedAt) return new Date(doc.editedAt);
  return doc.updatedAt ? new Date(doc.updatedAt) : undefined;
}

function Version({ label, doc }: { label: React.ReactNode; doc: EditorDocument }) {
  const formatDate = useFormatDate();
  const date = getVersionDate(doc);

  return (
    <div className="flex items-center justify-between gap-16 rounded-8 bg-gray-100 px-12 py-8">
      <span className="font-medium text-gray-900">{label}</span>
      <span className="text-right text-gray-700 tabular-nums">
        {date && <>{formatDate(date)} · </>}
        {doc.clips.length} <Trans>clips</Trans> · {formatTimecode(getTimelineDisplayDuration(doc))}
      </span>
    </div>
  );
}

type Props = {
  name: string;
  recovery: EditorRecoveryState;
  isBusy: boolean;
  error: React.ReactNode;
  onRecover: () => void;
  onDiscardEdits: () => void;
  onOpenAnother: () => void;
  onDelete: () => void;
  onBack: () => void;
};

export function EditorRecovery({
  name,
  recovery,
  isBusy,
  error,
  onRecover,
  onDiscardEdits,
  onOpenAnother,
  onDelete,
  onBack,
}: Props) {
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const isDamaged = recovery.kind === 'damaged';

  return (
    <div className="flex h-full items-center justify-center overflow-auto bg-gray-50 p-16">
      <section
        aria-labelledby="editor-recovery-title"
        className="flex w-full max-w-[520px] flex-col gap-16 rounded-12 border border-gray-300 bg-gray-75 p-20 text-caption"
      >
        <div className="flex flex-col gap-4">
          <h2 id="editor-recovery-title" className="text-body-strong text-gray-900">
            {isDamaged ? <Trans>This project file is damaged</Trans> : <Trans>Unsaved edits found</Trans>}
          </h2>
          <p className="wrap-anywhere text-gray-700">{name}</p>
        </div>

        <p className="text-gray-800">
          {recovery.kind === 'unsaved' ? (
            <Trans>The editor closed before the last edits were saved.</Trans>
          ) : recovery.version ? (
            <Trans>It can be restored from the version below. The damaged file is kept in the project folder.</Trans>
          ) : (
            <Trans>There is no saved version to restore. The file has been left as it is.</Trans>
          )}
        </p>

        <div className="flex flex-col gap-8">
          {recovery.kind === 'unsaved' && (
            <>
              <Version label={<Trans>Unsaved edits</Trans>} doc={recovery.edits} />
              <Version label={<Trans>Saved version</Trans>} doc={recovery.saved} />
            </>
          )}
          {recovery.kind === 'damaged' && recovery.version && (
            <Version
              label={recovery.edits ? <Trans>Unsaved edits</Trans> : <Trans>Last saved version</Trans>}
              doc={recovery.version}
            />
          )}
        </div>

        {error && (
          <p role="alert" className="wrap-anywhere text-red-400">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-8">
          {isConfirmingDelete ? (
            <>
              <span className="mr-auto text-gray-800">
                <Trans>Delete this project and its saved versions?</Trans>
              </span>
              <Button isDisabled={isBusy} onClick={() => setIsConfirmingDelete(false)}>
                <Trans context="Button">Cancel</Trans>
              </Button>
              <Button variant={ButtonVariant.Danger} isDisabled={isBusy} onClick={onDelete}>
                <Trans>Confirm delete</Trans>
              </Button>
            </>
          ) : (
            <>
              <div className="mr-auto">
                <Button isDisabled={isBusy} onClick={onBack}>
                  <Trans>Back</Trans>
                </Button>
              </div>
              {isDamaged ? (
                <>
                  <Button isDisabled={isBusy} onClick={() => setIsConfirmingDelete(true)}>
                    <Trans>Delete project</Trans>
                  </Button>
                  <Button isDisabled={isBusy} onClick={onOpenAnother}>
                    <Trans>Open another project</Trans>
                  </Button>
                </>
              ) : (
                <Button isDisabled={isBusy} onClick={onDiscardEdits}>
                  <Trans>Discard edits</Trans>
                </Button>
              )}
              {(recovery.kind === 'unsaved' || recovery.version) && (
                <Button variant={ButtonVariant.Primary} isDisabled={isBusy} onClick={onRecover}>
                  {isDamaged ? <Trans>Restore project</Trans> : <Trans>Recover edits</Trans>}
                </Button>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
