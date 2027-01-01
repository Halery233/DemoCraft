import type { LibraryJob, StudioMedia } from 'csdm/server/handlers/renderer-process/video/studio-handler';
import type { StudioDeleteMediaResult } from 'csdm/server/studio-media-removal';
import { formatCleanClipTitle } from './editor/video-thumbnails';

export type MediaEntry = {
  // Two queues can hold the same file, so the path alone does not identify a clip.
  id: string;
  job: LibraryJob;
  media: StudioMedia;
  title: string;
  terms: string;
};

export function getMediaEntries(job: LibraryJob): MediaEntry[] {
  return job.media
    .filter((media) => media.kind === 'clip')
    .map((media) => {
      const title = formatCleanClipTitle(media.name, media.kills);
      return {
        id: `${job.id}:${media.path}`,
        job,
        media,
        title,
        terms: [title, media.name, job.player, ...(job.maps ?? [])].join(' ').toLowerCase(),
      };
    });
}

export function matchesSearch(terms: string, query: string) {
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((word) => terms.includes(word));
}

export function groupEntriesByQueue(entries: MediaEntry[]) {
  const groups = new Map<string, MediaEntry[]>();
  for (const entry of entries) {
    const group = groups.get(entry.job.id);
    if (group) {
      group.push(entry);
    } else {
      groups.set(entry.job.id, [entry]);
    }
  }
  return [...groups.values()];
}

export function mergeRemovalResults(results: StudioDeleteMediaResult[]): StudioDeleteMediaResult {
  const merged: StudioDeleteMediaResult = { deletedFiles: 0, freedBytes: 0, keptClips: 0, failedClips: 0, usedBy: [] };
  for (const result of results) {
    merged.deletedFiles += result.deletedFiles;
    merged.freedBytes += result.freedBytes;
    merged.keptClips += result.keptClips;
    merged.failedClips += result.failedClips;
    merged.usedBy.push(...result.usedBy.filter((name) => !merged.usedBy.includes(name)));
  }
  return merged;
}
