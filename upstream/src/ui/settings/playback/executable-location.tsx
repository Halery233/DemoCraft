import React, { type ReactNode, useEffect, useState } from 'react';
import { Trans } from '@lingui/react/macro';
import type { Game } from 'csdm/common/types/counter-strike';
import { isSuccessResult, type PreloadResult } from 'csdm/preload/preload-result';
import { Button } from 'csdm/ui/components/buttons/button';
import { RevealFileInExplorerButton } from 'csdm/ui/components/buttons/reveal-file-in-explorer-button';
import { ChangeButton } from 'csdm/ui/components/buttons/change-button';
import { ResetButton } from 'csdm/ui/components/buttons/reset-button';
import { FolderIcon } from 'csdm/ui/icons/folder-icon';
import { useShowToast } from 'csdm/ui/components/toasts/use-show-toast';

async function showSelectExecutableDialog(executableName?: string, onInvalid?: () => void) {
  const { filePaths, canceled } = await window.csdm.showOpenDialog({
    filters: executableName
      ? [{ extensions: window.csdm.isWindows ? ['exe'] : ['sh'], name: executableName }]
      : undefined,

    properties: ['openFile'],
  });
  if (canceled || filePaths.length === 0) {
    return;
  }

  const executablePath = filePaths[0];
  const filename = window.csdm.getPathBasename(executablePath);
  if (executableName && (window.csdm.isWindows ? filename.toLowerCase() : filename) !== executableName) {
    onInvalid?.();
    return;
  }

  return executablePath;
}

type Props = {
  game?: Game;
  title: ReactNode;
  description: ReactNode;
  customLocationEnabled: boolean;
  executablePath: string;
  expectedExecutableName?: string;
  updateSettings: (values: { isEnabled?: boolean; executablePath?: string }) => Promise<void>;
};

export function ExecutableLocation({
  game,
  title,
  description,
  customLocationEnabled,
  executablePath,
  updateSettings,
  expectedExecutableName,
}: Props) {
  const custom = customLocationEnabled && executablePath !== '';
  const [result, setResult] = useState<PreloadResult<string>>();
  const [revision, setRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const showToast = useShowToast();
  const manualOnly = game === undefined;

  useEffect(() => {
    if (game === undefined) {
      return;
    }
    let cancelled = false;
    void window.csdm.getCounterStrikeExecutablePath(game).then((location) => {
      if (!cancelled) {
        setResult(location);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [game, custom, executablePath, revision]);

  const refresh = () => {
    setResult(undefined);
    setRevision((current) => current + 1);
  };
  const save = async (path: string) => {
    setSaving(true);
    try {
      await updateSettings({ isEnabled: path !== '', executablePath: path });
      refresh();
    } catch {
      showToast({ content: <Trans>An error occurred</Trans>, type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const browse = async () => {
    const path = await showSelectExecutableDialog(expectedExecutableName, () => {
      showToast({
        content: (
          <>
            <Trans>Counter-Strike executable not found.</Trans> <code>{expectedExecutableName}</code>
          </>
        ),
        type: 'error',
      });
    });
    if (path) {
      await save(path);
    }
  };

  const ready = manualOnly ? custom : result && isSuccessResult(result);
  const path = result?.success ?? (custom ? executablePath : '');
  return (
    <section className="flex flex-col gap-12 rounded-12 border border-gray-300/50 p-16">
      <div className="flex flex-wrap items-center justify-between gap-8">
        <h3 className="text-body-strong text-gray-900">{title}</h3>
        {!manualOnly && (
          <div className="flex items-center gap-8 text-caption text-gray-700" role="status">
            <span>{custom ? <Trans>Custom</Trans> : <Trans>Steam</Trans>}</span>
            <span className="text-gray-500">·</span>
            {!result ? (
              <Trans>Checking…</Trans>
            ) : ready ? (
              <span className="flex items-center gap-4 text-gray-900">
                <span className="size-8 rounded-full bg-green-500" />
                <Trans>Ready</Trans>
              </span>
            ) : (
              <span className="text-orange-700">
                <Trans>File not found</Trans>
              </span>
            )}
          </div>
        )}
      </div>
      {path && (
        <div className="flex items-center gap-10 rounded-8 border border-gray-300/35 bg-gray-100 px-12 py-10">
          <FolderIcon className="size-16 shrink-0 fill-gray-600" />
          <span className="min-w-0 cursor-text text-body break-all text-gray-900 select-text">{path}</span>
        </div>
      )}
      {(manualOnly || (result && !ready)) && <div className="text-caption text-gray-800">{description}</div>}
      <div className="flex flex-wrap items-center gap-8">
        {ready && <RevealFileInExplorerButton path={path} onFileNotFound={refresh} />}
        <ChangeButton onClick={browse} isDisabled={saving} />
        {customLocationEnabled && <ResetButton onClick={() => save('')} isDisabled={saving} />}
        {!manualOnly && (
          <div className="ml-auto">
            <Button isDisabled={!result || saving} onClick={refresh}>
              <Trans>Re-check</Trans>
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
