import { expect, test, vi } from 'vite-plus/test';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { sql } from 'kysely';
import { createDatabaseConnection, db, destroyDatabaseConnection } from 'csdm/node/database/database';
import { Game } from 'csdm/common/types/counter-strike';
import type { Match } from 'csdm/common/types/match';
import { extractClips, planStudioHandler, studioStatusHandler } from './studio-handler';

test('keeps death compilations distinct from extra victim replays when loading a recording queue', () => {
  const shot = { tick: 140, round: 1, killer: { name: 'A' }, victim: { name: 'B' } };
  const segment = { round: 1, start_tick: 50, end_tick: 220, perspective: 'victim', anchor_ticks: [140] };
  const clips = extractClips(
    ['death', 'replay'].map((request_id) => ({ request_id, segments: [segment] })),
    {
      requests: [
        {
          request_id: 'death',
          request_type: 'death_compilation',
          events: [shot, { ...shot, tick: 180, killer: { name: 'C' } }],
        },
        { request_id: 'replay', request_type: 'highlight', events: [shot] },
      ],
    },
  );
  expect(clips[0]).toMatchObject({ deathCompilation: true, killers: ['A'] });
  expect(clips[1].deathCompilation).toBeFalsy();
  expect(clips[1].victims).toEqual(['B']);
});

test('rejects empty match selections before contacting the database', async () => {
  expect(await planStudioHandler({ checksums: [], steamId: '0', victim: false, preset: 'clean', minimum: 2 })).toEqual({
    error: 'invalid-request',
  });
  expect(
    await planStudioHandler({
      checksums: ['abc'],
      steamId: '76561198863589023',
      victim: false,
      preset: 'clean',
      minimum: 2,
      rounds: [0],
    }),
  ).toEqual({
    error: 'invalid-request',
  });
});

test.skipIf(!process.env.STUDIO_TEST_PORT)(
  'plans three real matches in an isolated PostgreSQL cluster',
  async () => {
    vi.stubGlobal('logger', console);
    const steamId = process.env.STUDIO_TEST_PLAYER!;
    const folder = path.join(process.env.CS2_STUDIO_ROOT!, 'runs', steamId);
    createDatabaseConnection({
      hostname: '127.0.0.1',
      port: Number(process.env.STUDIO_TEST_PORT),
      database: 'postgres',
      username: 'studio_test',
      password: process.env.STUDIO_TEST_PASSWORD!,
    });
    try {
      await sql.raw('CREATE TABLE matches(checksum text primary key,demo_path text)').execute(db);
      await sql
        .raw('CREATE TABLE demos(checksum text primary key,game text,tick_count integer,tickrate real,map_name text)')
        .execute(db);
      await sql
        .raw(
          'CREATE TABLE rounds(match_checksum text,number integer,start_tick integer,end_tick integer,freeze_time_end_tick integer)',
        )
        .execute(db);
      await sql
        .raw(
          'CREATE TABLE kills(match_checksum text,tick integer,round_number integer,killer_name text,killer_steam_id text,killer_side integer,victim_name text,victim_steam_id text,victim_side integer,weapon_name text,is_headshot boolean)',
        )
        .execute(db);
      const checksums: string[] = [];
      for (const file of (await readdir(folder)).filter((f) => f.endsWith('.match.json')).sort()) {
        const m: Match = JSON.parse(await readFile(path.join(folder, file), 'utf8'));
        checksums.push(file);
        await sql`INSERT INTO matches VALUES (${file},${m.demoFilePath})`.execute(db);
        await sql`INSERT INTO demos VALUES (${file},${Game.CS2},${m.tickCount},${m.tickrate},${m.mapName})`.execute(db);
        for (const r of m.rounds) {
          await sql`INSERT INTO rounds VALUES (${file},${r.number},${r.startTick},${r.endTick},${r.freezetimeEndTick ?? null})`.execute(
            db,
          );
        }
        for (const k of m.kills) {
          await sql`INSERT INTO kills VALUES (${file},${k.tick},${k.roundNumber},${k.killerName},${k.killerSteamId},${k.killerSide},${k.victimName},${k.victimSteamId},${k.victimSide},${k.weaponName},${k.isHeadshot})`.execute(
            db,
          );
        }
      }
      const result = await planStudioHandler({ checksums, steamId, minimum: 3, victim: false, preset: 'rain' });
      if ('error' in result) throw new Error(result.error);
      const status = await studioStatusHandler(result.id);
      expect(status).toMatchObject({ total: 7, segments: 12, completed: 0, errors: [], steamId });
      expect(status.remaining).toHaveLength(7);
      const clips = await readFile(
        path.join(process.env.CS2_STUDIO_ROOT!, 'runs', 'library', result.id, 'clips.csv'),
        'utf8',
      );
      expect(clips).not.toContain('None');
    } finally {
      await destroyDatabaseConnection();
      vi.unstubAllGlobals();
    }
  },
  120000,
);

test.skipIf(!process.env.STUDIO_EXPORT_JOB)(
  'exports an indexed clip without starting a recording',
  async () => {
    const { controlJob, isStudioBusy } = await import('csdm/server/studio-session');
    const { studioLibraryHandler } = await import('./studio-handler');
    const id = process.env.STUDIO_EXPORT_JOB!;
    expect(await controlJob({ id, action: 'export' }, () => true)).toEqual({ accepted: false, reason: 'busy' });
    expect(await controlJob({ id, action: 'export' }, () => false)).toEqual({ accepted: true });
    expect(await controlJob({ id, action: 'start' }, () => false)).toEqual({ accepted: false, reason: 'busy' });
    await vi.waitFor(() => expect(isStudioBusy()).toBe(false), { timeout: 150000, interval: 500 });
    const job = (await studioLibraryHandler()).find((item) => item.id === id);
    expect(job?.phase).toBe('completed');
    expect(job?.media.map((m) => m.kind)).toEqual(expect.arrayContaining(['clip', 'montage']));
    expect(await controlJob({ id, action: 'quick-cut' }, () => false)).toEqual({ accepted: true });
    await vi.waitFor(() => expect(isStudioBusy()).toBe(false), { timeout: 150000, interval: 500 });
    const updated = (await studioLibraryHandler()).find((item) => item.id === id);
    expect(updated?.media).toHaveLength(3);
    expect(await controlJob({ id, action: 'litecut' }, () => false)).toEqual({ accepted: true });
    await vi.waitFor(() => expect(isStudioBusy()).toBe(false), { timeout: 30000, interval: 250 });
    const edited = (await studioLibraryHandler()).find((item) => item.id === id);
    expect(edited?.phase).toBe('completed');
    expect(edited?.edits).toHaveLength((updated?.edits.length ?? 0) + 1);
    expect(edited?.edits[0]).toMatchObject({ tracks: [1, 1], markers: 1, labels: 1 });
    expect(updated?.media.every((item) => item.kills === 1)).toBe(true);
  },
  160000,
);
