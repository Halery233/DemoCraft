import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import type { SelectedMatchState } from './studio-selection-draft';

const player = { steamId: '76561198000000001', name: 'A' };
const rival = '76561198000000002';
const storage = new Map<string, string>();

function kill(roundNumber: number, tick: number) {
  return {
    tick,
    roundNumber,
    killerSteamId: player.steamId,
    killerSide: 2 as const,
    victimSteamId: rival,
    victimSide: 3 as const,
    weaponName: 'AK-47' as never,
    isHeadshot: false,
  };
}

function makeMatch(checksum: string) {
  return {
    checksum,
    mapName: 'de_nuke',
    tickrate: 64,
    tickCount: 20_000,
    rounds: [1, 2].map((number) => ({
      number,
      startTick: number * 5000,
      endTick: number * 5000 + 4000,
      freezetimeEndTick: number * 5000 + 100,
    })),
    kills: [kill(1, 6000), kill(1, 6100), kill(2, 11_000)],
    players: [player],
  };
}

// Loading the module again stands for restarting the app: only what was stored is left.
async function restart() {
  vi.resetModules();
  return import('./studio-selection-draft');
}

async function select(checksum: string, rounds: number[], changes: Partial<SelectedMatchState> = {}) {
  const store = await import('./studio-selection-draft');
  const item: SelectedMatchState = {
    checksum,
    mapName: 'de_nuke',
    steamId: player.steamId,
    playerName: player.name,
    mode: 'highlight',
    minimum: 1,
    victim: false,
    rounds,
    segmentCount: rounds.length,
    estimatedSeconds: 5,
    ...changes,
  };
  const key = store.getSelectionKey(item.checksum, item.steamId, item.mode);
  store.updateSelectionDraft((current) => ({
    selections: { ...current.selections, [key]: item },
    minimums: { ...current.minimums, [key]: item.minimum },
  }));
  return { item, key };
}

async function verify(checksums: string[], loadMatch = (checksum: string) => Promise.resolve(makeMatch(checksum))) {
  const store = await import('./studio-selection-draft');
  const skipped: string[] = [];
  await store.verifySelectionDraft({
    checksums: new Set(checksums),
    loadMatch,
    isCancelled: () => false,
    onSkipped: (item) => skipped.push(item.checksum),
  });
  return { skipped, draft: store.getSelectionDraft() };
}

beforeEach(() => {
  vi.resetModules();
  storage.clear();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    },
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

it('restores selections and thresholds of several matches after a restart', async () => {
  const first = await select('one', [1], { minimum: 2 });
  const second = await select('two', [1, 2]);
  const { getSelectionDraft } = await restart();
  expect(getSelectionDraft()).toEqual({
    selections: { [first.key]: first.item, [second.key]: second.item },
    minimums: { [first.key]: 2, [second.key]: 1 },
  });
});

it('skips missing matches, players and rounds, and keeps the rest', async () => {
  await select('gone', [1]);
  const partial = await select('one', [1, 2, 9]);
  await select('one', [1], { steamId: rival });
  const valid = await select('two', [1], { minimum: 2 });
  await restart();
  const { skipped, draft } = await verify(['one', 'two']);
  expect(skipped).toEqual(['gone', 'one', 'one']);
  expect(Object.keys(draft.selections)).toEqual([partial.key, valid.key]);
  expect(draft.selections[partial.key].rounds).toEqual([1, 2]);
  expect(draft.selections[valid.key].rounds).toEqual([1]);
  expect(Object.keys(draft.minimums).some((key) => key.startsWith('gone'))).toBe(false);
});

it('keeps a selection whose match could not be loaded', async () => {
  const { key, item } = await select('one', [1]);
  const { skipped, draft } = await verify(['one'], () => Promise.reject(new Error('offline')));
  expect(skipped).toEqual([]);
  expect(draft.selections[key]).toEqual(item);
});

it('clears only the submitted selections that were not changed since', async () => {
  const submitted = await select('one', [1]);
  const changed = await select('two', [1]);
  const store = await import('./studio-selection-draft');
  const newer = await select('two', [2]);
  store.clearSelections([submitted.item, changed.item]);
  expect(store.getSelectionDraft()).toEqual({
    selections: { [newer.key]: newer.item },
    minimums: { [newer.key]: 1 },
  });
  store.clearSelections([newer.item]);
  expect(storage.size).toBe(0);
});

it.each(['{', '[]', '{"selections":{"x":{"checksum":1}},"minimums":{"x":99}}'])(
  'starts empty from a damaged draft: %s',
  async (saved) => {
    storage.set('democraft.studio.selectionDraft', saved);
    const { getSelectionDraft } = await restart();
    expect(getSelectionDraft()).toEqual({ selections: {}, minimums: {} });
  },
);

it('fills in the round details of an older draft, then removes single rounds with correct totals', async () => {
  const { key } = await select('one', [1, 2]);
  await restart();
  const { skipped, draft } = await verify(['one']);
  expect(skipped).toEqual([]);
  const store = await import('./studio-selection-draft');
  const full = draft.selections[key];
  expect(full.roundDetails?.map((item) => [item.roundNumber, item.kills])).toEqual([
    [1, 2],
    [2, 1],
  ]);

  store.removeSelectedRound(full, 1);
  const partial = store.getSelectionDraft().selections[key];
  expect(partial.rounds).toEqual([2]);
  expect(partial.segmentCount).toBe(full.roundDetails?.[1].segments);
  expect(partial.estimatedSeconds).toBe(full.roundDetails?.[1].seconds);
  expect((await restart()).getSelectionDraft().selections[key]).toEqual(partial);

  store.removeSelectedRound(partial, 2);
  expect(store.getSelectionDraft().selections).toEqual({});
});

it('keeps a new recording order after a restart, including clips that were not part of the sorting', async () => {
  const first = await select('one', [1]);
  const second = await select('two', [1]);
  const third = await select('three', [1]);
  const store = await import('./studio-selection-draft');
  store.reorderSelections([second.item, first.item]);
  expect(Object.keys((await restart()).getSelectionDraft().selections)).toEqual([second.key, first.key, third.key]);
});
