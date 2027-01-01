import { getDemoFromFilePath } from 'csdm/node/demo/get-demo-from-file-path';
import type { Demo } from 'csdm/common/types/demo';
import { fetchDemosByFilePaths } from 'csdm/node/database/demos/fetch-demos-by-file-paths';
import { insertDemos } from 'csdm/node/database/demos/insert-demos';
import { getDemosFilePathsToLoad } from 'csdm/node/demo/get-demos-file-paths-to-load';
import { fetchChecksumTags } from 'csdm/node/database/tags/fetch-checksum-tags';
import { fetchComments } from 'csdm/node/database/comments/fetch-comments';
import { getErrorCodeFromError } from 'csdm/server/get-error-code-from-error';
import type { DemosTableFilter } from 'csdm/node/database/demos/demos-table-filter';
import { LoadDemosStep, type LoadDemosProgress } from 'csdm/common/types/load-demos-progress';

function applyFilters(filter: DemosTableFilter, demos: Demo[]) {
  const startDate = filter.startDate !== undefined ? new Date(filter.startDate) : undefined;
  const endDate = filter.endDate !== undefined ? new Date(filter.endDate) : undefined;
  const filteredDemos = demos.filter((demo) => {
    let dateMatch = true;
    let tagsMatch = true;
    let sourceMatch = true;
    let gameMatch = true;
    if (startDate !== undefined && endDate !== undefined) {
      const date = new Date(demo.date);
      if (date < startDate || date > endDate) {
        dateMatch = false;
      }
    }

    if (filter.tagIds.length > 0) {
      tagsMatch = filter.tagIds.some((tagId) => {
        return demo.tagIds.includes(tagId);
      });
    }

    if (filter.sources.length > 0) {
      sourceMatch = filter.sources.includes(demo.source);
    }

    if (filter.types.length > 0) {
      sourceMatch = filter.types.includes(demo.type);
    }

    if (filter.games.length > 0) {
      gameMatch = filter.games.includes(demo.game);
    }

    return dateMatch && tagsMatch && sourceMatch && gameMatch;
  });

  return filteredDemos;
}

type Options = {
  onProgress: (progress: LoadDemosProgress) => void;
};

export async function fetchDemosTable(filter: DemosTableFilter, { onProgress }: Options) {
  try {
    const filePaths = await getDemosFilePathsToLoad({
      onScanArchivesProgress: (scannedArchiveNumber, archiveCount) => {
        onProgress({
          step: LoadDemosStep.ScanningArchives,
          current: scannedArchiveNumber,
          total: archiveCount,
        });
      },
      onExtractDemosProgress: (extractingDemoNumber, demoToExtractCount) => {
        onProgress({
          step: LoadDemosStep.ExtractingArchives,
          current: extractingDemoNumber,
          total: demoToExtractCount,
        });
      },
    });
    const cached = await fetchDemosByFilePaths(filePaths);
    const demosInDatabase = new Map(cached.map((demo) => [demo.filePath, demo]));

    onProgress({ step: LoadDemosStep.LoadingDemos, current: 0, total: filePaths.length });

    const demosToInsert: Demo[] = [];
    const demos: Demo[] = [];
    for (let i = 0; i < filePaths.length; i++) {
      const filePath = filePaths[i];
      onProgress({ step: LoadDemosStep.LoadingDemos, current: i + 1, total: filePaths.length });

      try {
        const demoInDatabase = demosInDatabase.get(filePath);
        if (demoInDatabase !== undefined) {
          demos.push(demoInDatabase);
          continue;
        }

        const demo = await getDemoFromFilePath(filePath);
        demosToInsert.push(demo);
        demos.push(demo);
      } catch (error) {
        logger.error(`Error while loading demo ${filePath}`);
        logger.error(error);
      }
    }

    if (demosToInsert.length > 0) {
      const checksums = demosToInsert.map((demo) => demo.checksum);
      const [tags, comments] = await Promise.all([fetchChecksumTags(checksums), fetchComments(checksums)]);
      for (const demo of demosToInsert) {
        demo.tagIds = tags.get(demo.checksum) ?? [];
        demo.comment = comments.get(demo.checksum) ?? demo.comment;
      }
      await insertDemos(demosToInsert);
    }

    const filteredDemos = applyFilters(filter, demos);

    return filteredDemos;
  } catch (error) {
    logger.error('Error while loading demos');
    logger.error(error);
    const errorCode = getErrorCodeFromError(error);
    throw errorCode;
  }
}
