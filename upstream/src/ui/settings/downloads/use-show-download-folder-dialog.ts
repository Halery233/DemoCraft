import type { OpenDialogOptions, OpenDialogReturnValue } from 'electron';
import { useDispatch } from 'csdm/ui/store/use-dispatch';
import { downloadFolderChanged } from '../settings-actions';
import { useUpdateSettings } from '../use-update-settings';
import { useFolders } from '../folders/use-folders';
import { folderAdded } from '../folders/folder-actions';

export function useShowDownloadFolderDialog() {
  const updateSettings = useUpdateSettings();
  const currentFolders = useFolders();
  const dispatch = useDispatch();

  return async () => {
    const options: OpenDialogOptions = { properties: ['openDirectory'] };
    const { filePaths }: OpenDialogReturnValue = await window.csdm.showOpenDialog(options);
    if (filePaths.length > 0) {
      const [folder] = filePaths;
      const alreadyTracked = currentFolders.some((item) => item.path.toLowerCase() === folder.toLowerCase());
      await updateSettings({
        download: {
          folderPath: folder,
        },
        ...(alreadyTracked
          ? {}
          : {
              folders: [
                {
                  path: folder,
                  includeSubFolders: false,
                },
              ],
            }),
      });
      if (!alreadyTracked) {
        dispatch(folderAdded(folder));
      }
      dispatch(downloadFolderChanged());
    }
  };
}
