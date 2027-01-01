import { useSyncExternalStore } from 'react';
import type { Match } from 'csdm/common/types/match';
import type { StudioRequest } from 'csdm/server/handlers/renderer-process/video/studio-handler';
import { buildMatchStudioPreview, type MatchStudioPreviewSource, type RoundPreview } from './studio-preview';

export type StudioMode = NonNullable<StudioRequest['mode']>;

type SelectedRound = {
  roundNumber: number;
  kills: number;
  segments: number;
  seconds: number;
};

export type SelectedMatchState = {
  checksum: string;
  mapName: string;
  steamId: string;
  playerName: string;
  mode: StudioMode;
  minimum: number;
  victim: boolean;
  rounds: number[];
  segmentCount: number;
  estimatedSeconds: number;
  // Missing in drafts saved by older versions until verifySelectionDraft() has loaded the match.
  roundDetails?: SelectedRound[];
};

// Both records are keyed by getSelectionKey().
export type SelectionDraft = {
  selections: Record<string, SelectedMatchState>;
  minimums: Record<string, number>;
};

type DraftMatch = Pick<Match, 'checksum' | 'mapName'> &
  MatchStudioPreviewSource & { players: { steamId: string; name: string }[] };

const storageKey = 'democraft.studio.selectionDraft';
const modes: StudioMode[] = ['highlight', 'kill_compilation', 'death_compilation'];
const listeners = new Set<() => void>();
// Kept outside the page so that leaving it, even while a queue is being created, never loses or restores clips.
let draft: SelectionDraft | undefined;

export function getSelectionKey(checksum: string, steamId: string, mode: StudioMode) {
  return `${checksum}:${steamId}:${mode}`;
}

export function createSelection(
  match: Pick<DraftMatch, 'checksum' | 'mapName'>,
  player: { steamId: string; name: string },
  mode: StudioMode,
  minimum: number,
  chosen: RoundPreview[],
): SelectedMatchState {
  const roundDetails = chosen.map((item) => ({
    roundNumber: item.roundNumber,
    kills: item.kills,
    segments: item.totalSegments,
    seconds: item.estimatedSeconds,
  }));
  return {
    checksum: match.checksum,
    mapName: match.mapName,
    steamId: player.steamId,
    playerName: player.name,
    mode,
    minimum,
    victim: false,
    ...summarizeRounds(roundDetails),
  };
}

function summarizeRounds(roundDetails: SelectedRound[]) {
  return {
    rounds: roundDetails.map((item) => item.roundNumber),
    segmentCount: roundDetails.reduce((sum, item) => sum + item.segments, 0),
    estimatedSeconds: roundDetails.reduce((sum, item) => sum + item.seconds, 0),
    roundDetails,
  };
}

function isMinimum(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 5;
}

function isRoundDetails(value: unknown) {
  if (value === undefined) return true;
  return (
    Array.isArray(value) &&
    value.every((item: Partial<SelectedRound> | null) =>
      [item?.roundNumber, item?.kills, item?.segments, item?.seconds].every((number) => Number.isFinite(number)),
    )
  );
}

function isSelection(value: unknown): value is SelectedMatchState {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Partial<SelectedMatchState>;
  return (
    [item.checksum, item.steamId, item.mapName, item.playerName].every((text) => typeof text === 'string') &&
    modes.includes(item.mode as StudioMode) &&
    isMinimum(item.minimum) &&
    typeof item.victim === 'boolean' &&
    Array.isArray(item.rounds) &&
    item.rounds.length > 0 &&
    item.rounds.every((round) => Number.isInteger(round)) &&
    Number.isFinite(item.segmentCount) &&
    Number.isFinite(item.estimatedSeconds) &&
    isRoundDetails(item.roundDetails)
  );
}

function readDraft(): SelectionDraft {
  const empty: SelectionDraft = { selections: {}, minimums: {} };
  try {
    const saved = JSON.parse(window.localStorage.getItem(storageKey) ?? 'null') as Partial<SelectionDraft> | null;
    for (const item of Object.values(saved?.selections ?? {})) {
      if (isSelection(item)) empty.selections[getSelectionKey(item.checksum, item.steamId, item.mode)] = item;
    }
    for (const [key, minimum] of Object.entries(saved?.minimums ?? {})) {
      if (isMinimum(minimum)) empty.minimums[key] = minimum;
    }
  } catch {
    // A damaged or unavailable draft only means starting with an empty selection.
  }
  return empty;
}

export function getSelectionDraft(): SelectionDraft {
  draft ??= readDraft();
  return draft;
}

export function updateSelectionDraft(update: (current: SelectionDraft) => SelectionDraft) {
  const current = getSelectionDraft();
  const next = update(current);
  if (next === current) return;
  draft = next;
  try {
    if (Object.keys(next.selections).length + Object.keys(next.minimums).length === 0) {
      window.localStorage.removeItem(storageKey);
    } else {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    }
  } catch {
    // The selection still works for this session even if it cannot be saved.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useSelectionDraft() {
  return useSyncExternalStore(subscribe, getSelectionDraft);
}

// Clears the given selections with their thresholds, unless they were changed in the meantime.
export function clearSelections(selections: SelectedMatchState[]) {
  updateSelectionDraft((current) => {
    const next = { selections: { ...current.selections }, minimums: { ...current.minimums } };
    for (const item of selections) {
      const key = getSelectionKey(item.checksum, item.steamId, item.mode);
      if (next.selections[key] !== item) continue;
      delete next.selections[key];
      delete next.minimums[key];
    }
    return next;
  });
}

function setSelection(key: string, selection: SelectedMatchState | undefined) {
  updateSelectionDraft((current) => {
    const selections = { ...current.selections };
    if (selection) {
      selections[key] = selection;
    } else {
      delete selections[key];
    }
    return { ...current, selections };
  });
}

export function removeSelectedRound(selection: SelectedMatchState, roundNumber: number) {
  const roundDetails = selection.roundDetails?.filter((item) => item.roundNumber !== roundNumber);
  if (!roundDetails) return;
  if (roundDetails.length === 0) {
    clearSelections([selection]);
    return;
  }
  setSelection(getSelectionKey(selection.checksum, selection.steamId, selection.mode), {
    ...selection,
    ...summarizeRounds(roundDetails),
  });
}

// The order of the record is the order in which the clips are recorded.
export function reorderSelections(ordered: SelectedMatchState[]) {
  updateSelectionDraft((current) => {
    const keys = ordered.map((item) => getSelectionKey(item.checksum, item.steamId, item.mode));
    const selections: SelectionDraft['selections'] = {};
    for (const key of [...keys, ...Object.keys(current.selections)]) {
      if (current.selections[key]) selections[key] = current.selections[key];
    }
    return { ...current, selections };
  });
}

function refreshSelection(selection: SelectedMatchState, match: DraftMatch) {
  const player = match.players.find(({ steamId }) => steamId === selection.steamId);
  if (!player) return undefined;
  const chosen = buildMatchStudioPreview(match, player.steamId, selection.minimum, false, selection.mode).filter(
    (item) => item.kills >= selection.minimum && selection.rounds.includes(item.roundNumber),
  );
  return chosen.length > 0 ? createSelection(match, player, selection.mode, selection.minimum, chosen) : undefined;
}

// Drops what no longer exists. A match that fails to load is left as it is, since that says nothing about its clips.
export async function verifySelectionDraft(options: {
  checksums: Set<string>;
  loadMatch: (checksum: string) => Promise<DraftMatch>;
  isCancelled: () => boolean;
  onSkipped: (selection: SelectedMatchState) => void;
}) {
  const { checksums, loadMatch, isCancelled, onSkipped } = options;
  const { selections, minimums } = getSelectionDraft();
  const missing = Object.values(selections).filter((item) => !checksums.has(item.checksum));
  const staleMinimums = Object.keys(minimums).filter((key) => !checksums.has(key.split(':')[0]));
  if (missing.length + staleMinimums.length > 0) {
    clearSelections(missing);
    updateSelectionDraft((current) => ({
      ...current,
      minimums: Object.fromEntries(Object.entries(current.minimums).filter(([key]) => !staleMinimums.includes(key))),
    }));
    for (const item of missing) onSkipped(item);
  }

  const remaining = new Set(Object.values(getSelectionDraft().selections).map((item) => item.checksum));
  for (const checksum of remaining) {
    let match: DraftMatch;
    try {
      match = await loadMatch(checksum);
    } catch {
      continue;
    }
    if (isCancelled()) return;
    for (const [key, item] of Object.entries(getSelectionDraft().selections)) {
      if (item.checksum !== checksum) continue;
      const refreshed = refreshSelection(item, match);
      if (JSON.stringify(refreshed) === JSON.stringify(item)) continue;
      setSelection(key, refreshed);
      if (refreshed?.rounds.length !== item.rounds.length) onSkipped(item);
    }
  }
}
