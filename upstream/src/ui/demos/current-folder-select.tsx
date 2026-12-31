import React, { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Trans, useLingui } from '@lingui/react/macro';
import { useDemosSettings } from 'csdm/ui/settings/folders/use-demos-settings';
import { useUpdateSettings } from 'csdm/ui/settings/use-update-settings';
import { useFolders } from 'csdm/ui/settings/folders/use-folders';
import { FolderIcon } from 'csdm/ui/icons/folder-icon';
import { useDemosLoaded } from 'csdm/ui/demos/use-demos-loaded';
import { useFetchDemos } from 'csdm/ui/demos/use-fetch-demos';
import { useToggleFolderSubFoldersInclusion } from 'csdm/ui/settings/folders/use-toggle-folder-sub-folders-inclusion';

function formatCompactFolderName(folderPath: string) {
  const normalized = folderPath.replaceAll('\\', '/').replace(/\/+$/, '');
  const parts = normalized.split('/').filter(Boolean);
  if (parts.length === 0) {
    return folderPath;
  }
  return parts.at(-1);
}

function formatShortFolderPath(folderPath: string) {
  const normalized = folderPath.replaceAll('\\', '/').replace(/\/+$/, '');
  const parts = normalized.split('/').filter(Boolean);
  if (parts.length <= 2) {
    return folderPath;
  }
  return `…/${parts.slice(-2).join('/')}`;
}

export function CurrentFolderSelect() {
  const { t } = useLingui();
  const folders = useFolders();
  const { currentFolderPath, showAllFolders } = useDemosSettings();
  const folder = folders.find((item) => item.path === currentFolderPath);
  const toggleFolderSubFoldersInclusion = useToggleFolderSubFoldersInclusion();
  const demosLoaded = useDemosLoaded();
  const updateSettings = useUpdateSettings();
  const fetchDemos = useFetchDemos();
  const canInteract = demosLoaded && folders.length > 0;
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const selectAllFolders = () => {
    setOpen(false);
    void (async () => {
      await updateSettings({
        demos: {
          showAllFolders: true,
        },
      });
      await fetchDemos();
    })();
  };

  const selectFolder = (folderPath: string) => {
    setOpen(false);
    void (async () => {
      await updateSettings({
        demos: {
          currentFolderPath: folderPath,
          showAllFolders: false,
        },
      });
      await fetchDemos();
    })();
  };

  const buttonLabel = showAllFolders ? t`All folders` : formatCompactFolderName(currentFolderPath);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        disabled={!canInteract}
        aria-expanded={open}
        aria-haspopup="menu"
        title={showAllFolders ? t`All folders` : currentFolderPath}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex h-[36px] cursor-pointer items-center gap-8 rounded-full border border-gray-300/60 bg-gray-100 px-16 text-caption font-medium text-gray-800 transition-all duration-85 hover:bg-gray-200 hover:text-gray-900 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
      >
        <FolderIcon height={14} className="shrink-0 text-gray-600" />
        <span className="max-w-[140px] truncate">{buttonLabel}</span>
        <svg
          viewBox="0 0 16 16"
          className={clsx('size-12 shrink-0 text-gray-600 transition-transform duration-85', open && 'rotate-180')}
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M4.5 6.2L8 9.8L11.5 6.2"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-30 mt-8 flex w-[280px] flex-col gap-4 rounded-16 border border-gray-300/50 bg-gray-100 p-8 shadow-xl"
        >
          <p className="px-10 py-4 text-caption font-medium text-gray-600">
            <Trans>Demo folder</Trans>
          </p>
          {folders.length > 1 && (
            <button
              type="button"
              role="menuitem"
              onClick={selectAllFolders}
              className={clsx(
                'flex w-full cursor-pointer items-center justify-between gap-8 rounded-12 px-10 py-8 text-left text-caption transition-colors duration-85',
                showAllFolders ? 'bg-gray-200 font-semibold text-gray-900' : 'text-gray-800 hover:bg-gray-200/70',
              )}
            >
              <span className="truncate">
                <Trans>All folders</Trans>
              </span>
              {showAllFolders && <span className="size-8 rounded-full bg-blue-500" aria-hidden="true" />}
            </button>
          )}
          {folders.map((item) => {
            const isSelected = !showAllFolders && item.path === currentFolderPath;
            return (
              <button
                key={item.path}
                type="button"
                role="menuitem"
                title={item.path}
                onClick={() => selectFolder(item.path)}
                className={clsx(
                  'flex w-full cursor-pointer items-center justify-between gap-8 rounded-12 px-10 py-8 text-left text-caption transition-colors duration-85',
                  isSelected ? 'bg-gray-200 font-semibold text-gray-900' : 'text-gray-800 hover:bg-gray-200/70',
                )}
              >
                <span className="truncate">{formatShortFolderPath(item.path)}</span>
                {isSelected && <span className="size-8 rounded-full bg-blue-500" aria-hidden="true" />}
              </button>
            );
          })}

          {folder && !showAllFolders && (
            <div className="mt-4 flex flex-col gap-4 border-t border-t-gray-300/40 pt-8">
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={folder.includeSubFolders}
                onClick={() => {
                  void (async () => {
                    await toggleFolderSubFoldersInclusion(folder.path, !folder.includeSubFolders);
                    await fetchDemos();
                  })();
                }}
                className="flex w-full cursor-pointer items-center justify-between gap-8 rounded-12 px-10 py-8 text-left text-caption text-gray-800 transition-colors duration-85 hover:bg-gray-200/70"
              >
                <Trans context="Checkbox label">Include subfolders</Trans>
                <span
                  className={clsx(
                    'inline-flex h-16 w-28 items-center rounded-full p-2 transition-colors',
                    folder.includeSubFolders ? 'bg-blue-500' : 'bg-gray-300',
                  )}
                >
                  <span
                    className={clsx(
                      'size-12 rounded-full bg-white transition-transform',
                      folder.includeSubFolders && 'translate-x-12',
                    )}
                  />
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  window.csdm.browseToFolder(folder.path);
                }}
                className="flex w-full cursor-pointer items-center justify-between gap-8 rounded-12 px-10 py-8 text-left text-caption text-gray-800 transition-colors duration-85 hover:bg-gray-200/70"
              >
                <Trans>Open folder</Trans>
                <svg viewBox="0 0 16 16" className="size-12 text-gray-600" fill="none" aria-hidden="true">
                  <path
                    d="M6 3.5H3.5C2.95 3.5 2.5 3.95 2.5 4.5V12.5C2.5 13.05 2.95 13.5 3.5 13.5H11.5C12.05 13.5 12.5 13.05 12.5 12.5V10M9.5 2.5H13.5V6.5M13.5 2.5L7.5 8.5"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
