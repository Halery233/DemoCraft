import React from 'react';
import clsx from 'clsx';
import { Trans, useLingui } from '@lingui/react/macro';
import { useDemosSettings } from 'csdm/ui/settings/folders/use-demos-settings';
import { useUpdateSettings } from 'csdm/ui/settings/use-update-settings';
import { useFolders } from 'csdm/ui/settings/folders/use-folders';
import { FolderIcon } from 'csdm/ui/icons/folder-icon';
import { useDemosLoaded } from 'csdm/ui/demos/use-demos-loaded';
import { useFetchDemos } from 'csdm/ui/demos/use-fetch-demos';
import { useToggleFolderSubFoldersInclusion } from 'csdm/ui/settings/folders/use-toggle-folder-sub-folders-inclusion';

const ALL_FOLDERS_VALUE = '__all_folders__';

function formatShortFolderPath(folderPath: string) {
  const normalized = folderPath.replaceAll('\\', '/');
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
  const selectValue = showAllFolders ? ALL_FOLDERS_VALUE : currentFolderPath;

  return (
    <div className="inline-flex max-w-full flex-wrap items-center gap-4 rounded-8 border border-gray-300 bg-gray-100 p-4">
      <div className="flex items-center gap-4 pl-4" title={showAllFolders ? t`All folders` : currentFolderPath}>
        <FolderIcon height={16} className="shrink-0 text-gray-600" />
        <select
          aria-label={t`Demo folder`}
          disabled={!canInteract}
          value={selectValue}
          onChange={(event) => {
            const nextValue = event.target.value;
            void (async () => {
              if (nextValue === ALL_FOLDERS_VALUE) {
                await updateSettings({
                  demos: {
                    showAllFolders: true,
                  },
                });
              } else {
                await updateSettings({
                  demos: {
                    currentFolderPath: nextValue,
                    showAllFolders: false,
                  },
                });
              }
              await fetchDemos();
            })();
          }}
          className="h-24 max-w-[220px] cursor-pointer truncate rounded-4 bg-transparent pr-4 text-caption text-gray-900 outline-none focus-visible:outline-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {folders.length > 1 && (
            <option value={ALL_FOLDERS_VALUE} className="bg-gray-100 text-gray-900">
              {t`All folders`}
            </option>
          )}
          {folders.map((item) => (
            <option key={item.path} value={item.path} className="bg-gray-100 text-gray-900">
              {formatShortFolderPath(item.path)}
            </option>
          ))}
        </select>
      </div>

      {folder && !showAllFolders && (
        <>
          <span className="h-16 w-px bg-gray-300" aria-hidden="true" />
          <button
            type="button"
            disabled={!canInteract}
            onClick={() => {
              void (async () => {
                await toggleFolderSubFoldersInclusion(folder.path, !folder.includeSubFolders);
                await fetchDemos();
              })();
            }}
            className={clsx(
              'h-24 cursor-pointer rounded-4 px-8 text-caption transition-colors duration-85 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50',
              folder.includeSubFolders
                ? 'bg-blue-600/15 text-blue-600'
                : 'text-gray-600 hover:bg-gray-200 hover:text-gray-900',
            )}
          >
            <Trans context="Checkbox label">Include subfolders</Trans>
          </button>
          <button
            type="button"
            title={t`Open folder`}
            onClick={() => window.csdm.browseToFolder(folder.path)}
            className="flex size-24 cursor-pointer items-center justify-center rounded-4 text-gray-600 transition-colors duration-85 hover:bg-gray-200 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <svg viewBox="0 0 16 16" className="size-12" fill="none" aria-hidden="true">
              <path
                d="M6 3.5H3.5C2.95 3.5 2.5 3.95 2.5 4.5V12.5C2.5 13.05 2.95 13.5 3.5 13.5H11.5C12.05 13.5 12.5 13.05 12.5 12.5V10M9.5 2.5H13.5V6.5M13.5 2.5L7.5 8.5"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </>
      )}
    </div>
  );
}
