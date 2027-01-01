import type { Clutch } from 'csdm/common/types/clutch';
import type { Kill } from 'csdm/common/types/kill';
import type { Round } from 'csdm/common/types/round';

export type MatchStudioPreviewSource = {
  tickrate: number;
  tickCount: number;
  rounds: Pick<Round, 'number' | 'startTick' | 'endTick' | 'freezetimeEndTick'>[];
  kills: (Pick<
    Kill,
    | 'tick'
    | 'roundNumber'
    | 'killerSteamId'
    | 'killerSide'
    | 'victimSteamId'
    | 'victimSide'
    | 'weaponName'
    | 'isHeadshot'
  > &
    Partial<
      Pick<
        Kill,
        | 'killerName'
        | 'victimName'
        | 'isThroughSmoke'
        | 'penetratedObjects'
        | 'isNoScope'
        | 'isKillerBlinded'
        | 'isKillerAirborne'
      >
    >)[];
  clutches?: Pick<Clutch, 'roundNumber' | 'clutcherSteamId' | 'opponentCount' | 'won'>[];
};

export type KillPreviewDetail = {
  tick: number;
  opponentName: string;
  weaponName: string;
  isHeadshot: boolean;
  isThroughSmoke: boolean;
  isWallbang: boolean;
  isNoScope: boolean;
  isBlinded: boolean;
  isAirborne: boolean;
};

export type RoundPreview = {
  roundNumber: number;
  kills: number;
  headshots: number;
  weapons: string[];
  killerSegments: number;
  victimSegments: number;
  totalSegments: number;
  estimatedSeconds: number;
  clutchOpponents?: number;
  hasNoScope: boolean;
  hasThroughSmoke: boolean;
  hasWallbang: boolean;
  hasBlinded: boolean;
  hasAirborne: boolean;
  killDetails: KillPreviewDetail[];
};

const defaultPreSeconds = 3;
const defaultPostSeconds = 2;
const mergeGapSeconds = 1;

function mergeRanges(ranges: [number, number][], maxGapTicks: number) {
  if (ranges.length === 0) return [];
  const sorted = ranges.toSorted((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [sorted[0]];
  for (let index = 1; index < sorted.length; index += 1) {
    const [start, end] = sorted[index];
    const previous = merged.at(-1)!;
    if (start <= previous[1] + maxGapTicks) {
      previous[1] = Math.max(previous[1], end);
    } else {
      merged.push([start, end]);
    }
  }
  return merged;
}

export function buildMatchStudioPreview(
  match: MatchStudioPreviewSource,
  steamId: string,
  minimum: number,
  includeVictim: boolean,
  mode: 'highlight' | 'kill_compilation' | 'death_compilation' = 'highlight',
): RoundPreview[] {
  const tickrate = match.tickrate > 0 ? match.tickrate : 64;
  const deaths = mode === 'death_compilation';
  const compilation = mode !== 'highlight';
  // Compilation windows use demo bounds and the default planner timing.
  const preTicks = Math.floor((compilation ? 2 : defaultPreSeconds) * tickrate);
  const postTicks = Math.floor((compilation ? 1.5 : defaultPostSeconds) * tickrate);
  const mergeGapTicks =
    mode === 'kill_compilation'
      ? Math.floor(10 * tickrate) - preTicks - postTicks
      : Math.floor((deaths ? 2 : mergeGapSeconds) * tickrate);
  const roundMap = new Map(match.rounds.map((round) => [round.number, round]));
  const clutchByRound = new Map<number, number>();
  for (const clutch of match.clutches ?? []) {
    if (clutch.clutcherSteamId === steamId && clutch.won && clutch.opponentCount > 0) {
      clutchByRound.set(clutch.roundNumber, clutch.opponentCount);
    }
  }

  const killsByRound = new Map<number, MatchStudioPreviewSource['kills']>();
  for (const kill of match.kills) {
    if ((deaths ? kill.victimSteamId : kill.killerSteamId) !== steamId) continue;
    if (kill.killerSteamId === kill.victimSteamId || kill.killerSide === kill.victimSide) continue;
    const list = killsByRound.get(kill.roundNumber);
    if (list) {
      list.push(kill);
    } else {
      killsByRound.set(kill.roundNumber, [kill]);
    }
  }

  const previews: RoundPreview[] = [];
  const sortedRoundNumbers = [...killsByRound.keys()].toSorted((a, b) => a - b);

  for (const roundNumber of sortedRoundNumbers) {
    const roundKills = (killsByRound.get(roundNumber) ?? []).toSorted((a, b) => a.tick - b.tick);
    if (!compilation && roundKills.length < minimum) continue;
    const round = compilation ? undefined : roundMap.get(roundNumber);
    const minTick = round ? Math.max(0, round.freezetimeEndTick || round.startTick) : 0;
    const maxTick = round ? Math.max(minTick, round.endTick) : match.tickCount;

    const rawRanges: [number, number][] = roundKills.map((kill) => [
      Math.max(minTick, kill.tick - preTicks),
      Math.min(maxTick, kill.tick + postTicks),
    ]);
    const killerRanges = mergeRanges(rawRanges, mergeGapTicks);
    const killerTicks = killerRanges.reduce((sum, [start, end]) => sum + Math.max(0, end - start), 0);

    const victimSegments = includeVictim && !deaths ? roundKills.length : 0;
    const victimTicks =
      includeVictim && !deaths ? rawRanges.reduce((sum, [start, end]) => sum + Math.max(0, end - start), 0) : 0;

    const weapons = [...new Set(roundKills.map((kill) => kill.weaponName).filter(Boolean))];
    const headshots = roundKills.filter((kill) => kill.isHeadshot).length;
    const killDetails: KillPreviewDetail[] = roundKills.map((kill) => ({
      tick: kill.tick,
      opponentName: (deaths ? kill.killerName : kill.victimName) ?? '',
      weaponName: kill.weaponName,
      isHeadshot: kill.isHeadshot,
      isThroughSmoke: Boolean(kill.isThroughSmoke),
      isWallbang: (kill.penetratedObjects ?? 0) > 0,
      isNoScope: Boolean(kill.isNoScope),
      isBlinded: Boolean(kill.isKillerBlinded),
      isAirborne: Boolean(kill.isKillerAirborne),
    }));

    previews.push({
      roundNumber,
      kills: roundKills.length,
      headshots,
      weapons,
      killerSegments: killerRanges.length,
      victimSegments,
      totalSegments: killerRanges.length + victimSegments,
      estimatedSeconds: Math.round(((killerTicks + victimTicks) / tickrate) * 10) / 10,
      clutchOpponents: deaths ? undefined : clutchByRound.get(roundNumber),
      hasNoScope: killDetails.some((item) => item.isNoScope),
      hasThroughSmoke: killDetails.some((item) => item.isThroughSmoke),
      hasWallbang: killDetails.some((item) => item.isWallbang),
      hasBlinded: killDetails.some((item) => item.isBlinded),
      hasAirborne: killDetails.some((item) => item.isAirborne),
      killDetails,
    });
  }

  return previews;
}
