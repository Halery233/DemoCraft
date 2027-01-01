import {
  getDefaultCs2Folders,
  getDefaultCsgoFolders,
} from 'csdm/node/counter-strike/get-default-counter-strike-folders';
import { getSettings } from './get-settings';
import { changeSettings } from './write-settings';

export async function initializeSettings() {
  const settings = await getSettings();
  if (settings.folders.length > 0 && settings.download.folderPath !== undefined) return settings;

  const [cs2Folders, csgoFolders] = await Promise.all([getDefaultCs2Folders(), getDefaultCsgoFolders()]);
  const folders = [...cs2Folders, ...csgoFolders];
  if (folders.length < 2) return settings;

  // Folder discovery may take time. Recheck both fields under the lock before filling them.
  return changeSettings((current) => {
    if (current.folders.length > 0 && current.download.folderPath !== undefined) return undefined;
    if (current.folders.length === 0) {
      current.folders = folders.map((folderPath) => ({ path: folderPath, includeSubFolders: false }));
      current.demos.currentFolderPath = folders[1];
    }
    current.download.folderPath ??= folders[1];
    return current;
  });
}
