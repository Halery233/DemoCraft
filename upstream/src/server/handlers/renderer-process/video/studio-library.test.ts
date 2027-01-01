import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { sql } from 'kysely';
import { expect, test, vi } from 'vite-plus/test';
import { createDatabaseConnection, db, destroyDatabaseConnection } from 'csdm/node/database/database';
import { fetchCollateralKillCountPerMatch } from 'csdm/node/database/matches/fetch-collateral-kill-count-per-match';
import { fetchChecksumTags } from 'csdm/node/database/tags/fetch-checksum-tags';
import { fetchComments } from 'csdm/node/database/comments/fetch-comments';
import { studioLibrary } from 'csdm/server/studio-session';
import { studioLibraryHandler } from './studio-handler';

// Run via verify_library.py --queries. The runner provides an isolated database and a fresh library.
test.skipIf(!process.env.STUDIO_TEST_METRICS || !process.env.STUDIO_TEST_PORT || !process.env.CS2_STUDIO_LIBRARY)(
  'filters matches and reads a large library without reordering media',
  async () => {
    vi.stubGlobal('logger', { error: vi.fn(), warn: vi.fn() });
    createDatabaseConnection({
      hostname: '127.0.0.1',
      port: Number(process.env.STUDIO_TEST_PORT),
      database: 'postgres',
      username: 'studio_test',
      password: process.env.STUDIO_TEST_PASSWORD!,
    });
    try {
      await sql`CREATE TABLE kills(match_checksum text, tick int, killer_steam_id text, weapon_type text)`.execute(db);
      await sql`CREATE TABLE checksum_tags(checksum text, tag_id bigint)`.execute(db);
      await sql`CREATE TABLE comments(checksum text, comment text)`.execute(db);
      await sql`INSERT INTO kills VALUES
        ('a',1,'p','rifle'),('a',1,'p','rifle'),('a',2,'p','rifle'),('a',2,'p','rifle'),('a',2,'p','rifle'),
        ('a',3,'p','grenade'),('a',3,'p','grenade'),('a',4,'p','rifle'),('a',4,'q','rifle'),
        ('b',1,'p','rifle'),('b',1,'p','rifle')`.execute(db);
      await sql`INSERT INTO checksum_tags VALUES ('a',1),('a',9007199254740993),('b',2)`.execute(db);
      await sql`INSERT INTO comments VALUES ('a','first'),('b','second')`.execute(db);
      expect(await fetchCollateralKillCountPerMatch(['a'])).toEqual({ a: 2 });
      expect(await fetchCollateralKillCountPerMatch([])).toEqual({});
      expect(await fetchComments(['a'])).toEqual(new Map([['a', 'first']]));
      const checksums = Array.from({ length: 66000 }, (_, i) => String(i));
      const tags = await fetchChecksumTags([...checksums, 'a']);
      expect(tags.size).toBe(1);
      expect(tags.get('a')?.sort()).toEqual(['1', '9007199254740993']);
    } finally {
      await destroyDatabaseConnection();
    }

    await mkdir(studioLibrary);
    const metrics = [];
    let count = 0;
    for (const size of [10, 100, 500]) {
      while (count < size) {
        const id = randomUUID();
        const dir = path.join(studioLibrary, id);
        await mkdir(dir);
        const summary = { id, createdAt: new Date(++count * 1000).toISOString() };
        const media = ['summary.json', 'missing.mp4', 'progress.json'].map((name) => ({
          name,
          path: path.join(dir, name),
          kind: 'clip',
        }));
        await Promise.all([
          writeFile(path.join(dir, 'summary.json'), JSON.stringify(summary)),
          writeFile(path.join(dir, 'progress.json'), '{}'),
          writeFile(path.join(dir, 'media.json'), JSON.stringify(media)),
        ]);
      }
      const start = performance.now();
      const jobs = await studioLibraryHandler();
      const middle = performance.now();
      const refreshed = await studioLibraryHandler();
      const end = performance.now();
      expect(jobs).toHaveLength(size);
      expect(jobs[0].createdAt).toBe(new Date(size * 1000).toISOString());
      expect(jobs.every((job) => job.media.map((m) => m.name).join(',') === 'summary.json,progress.json')).toBe(true);
      expect(refreshed).toEqual(jobs);
      metrics.push({ size, firstMs: Math.round(middle - start), refreshMs: Math.round(end - middle) });
    }
    await writeFile(process.env.STUDIO_TEST_METRICS!, JSON.stringify(metrics));
    vi.unstubAllGlobals();
  },
  60000,
);
