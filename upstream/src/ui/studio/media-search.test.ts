import { describe, expect, it } from 'vite-plus/test';
import type { LibraryJob } from 'csdm/server/handlers/renderer-process/video/studio-handler';
import { getMediaEntries, groupEntriesByQueue, matchesSearch, mergeRemovalResults } from './media-search';

function job(id: string, player: string, maps: string[], paths: string[]): LibraryJob {
  return {
    id,
    player,
    maps,
    phase: 'completed',
    total: paths.length,
    completed: paths.length,
    remaining: [],
    errors: [],
    segments: paths.length,
    seconds: 10,
    preset: 'clean',
    steamId: '1',
    edits: [],
    clips: [],
    media: [
      ...paths.map((path) => ({
        path,
        name: path,
        kind: 'clip' as const,
        seconds: 10,
        width: 1920,
        height: 1080,
        bytes: 100,
        kills: 3,
      })),
      {
        path: 'montage.mp4',
        name: 'montage.mp4',
        kind: 'montage',
        seconds: 20,
        width: 1920,
        height: 1080,
        bytes: 1,
        kills: 6,
      },
    ],
  };
}

const jobs = [
  job('a', 'MoonKuro', ['de_dust2'], ['shared.mp4', 'a.mp4']),
  job('b', 'Other', ['de_inferno', 'de_nuke'], ['shared.mp4']),
];

describe('media search', () => {
  it('finds clips of every queue by player and map, whatever the word order', () => {
    const entries = jobs.flatMap(getMediaEntries);
    const search = (query: string) => entries.filter(({ terms }) => matchesSearch(terms, query)).map(({ id }) => id);
    expect(search('  ')).toEqual(['a:shared.mp4', 'a:a.mp4', 'b:shared.mp4']);
    expect(search('DUST2 moon')).toEqual(['a:shared.mp4', 'a:a.mp4']);
    expect(search('nuke shared')).toEqual(['b:shared.mp4']);
    expect(search('nuke moon')).toEqual([]);
  });

  it('splits a selection by queue and combines the removal results', () => {
    const [a1, a2, b1] = jobs.flatMap(getMediaEntries);
    expect(groupEntriesByQueue([a1, b1, a2])).toEqual([[a1, a2], [b1]]);
    expect(
      mergeRemovalResults([
        { deletedFiles: 1, freedBytes: 100, keptClips: 1, failedClips: 0, usedBy: ['Project'] },
        { deletedFiles: 0, freedBytes: 0, keptClips: 1, failedClips: 2, usedBy: ['Project', 'Queue'] },
      ]),
    ).toEqual({ deletedFiles: 1, freedBytes: 100, keptClips: 2, failedClips: 2, usedBy: ['Project', 'Queue'] });
  });
});
