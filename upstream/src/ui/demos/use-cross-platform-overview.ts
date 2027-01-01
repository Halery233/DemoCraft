import { useMemo } from 'react';
import { DemoSource, type Game, TeamNumber } from 'csdm/common/types/counter-strike';
import type { Demo } from 'csdm/common/types/demo';
import type { MatchTable } from 'csdm/common/types/match-table';
import { DownloadStatus } from 'csdm/common/types/download-status';
import { DownloadSource, type Download } from 'csdm/common/download/download-types';
import { buildDownloadFromValveMatch } from 'csdm/common/download/build-download-from-valve-match';
import { ValveMatchResult } from 'csdm/common/types/valve-match';
import { isBlankString } from 'csdm/common/string/is-empty-string';
import { useValveState } from 'csdm/ui/downloads/valve/use-valve-state';
import { useFaceitState } from 'csdm/ui/downloads/faceit/use-faceit-state';
import { use5EPlayState } from 'csdm/ui/downloads/five-eplay/use-5eplay-state';
import { RoutePath } from 'csdm/ui/routes-paths';
import { useActivePlayerIdentity } from 'csdm/ui/hooks/use-active-player-identity';
import { getPlayerOrientedScores, type PlayerMatchOutcome } from './demos-overview-bento';

export type PlatformFilter = 'all' | 'Valve' | 'FACEIT' | '5EPlay';
export type OriginFilter = 'all' | 'local' | 'cloud';

export type CrossPlatformMatchItem = {
  id: string;
  platform: 'Valve' | 'FACEIT' | '5EPlay' | 'other';
  origin: 'analyzed' | 'downloaded' | 'cloud';
  game: Game;
  mapName: string;
  date: string;
  timestamp: number;
  durationSeconds: number;
  myScore?: number;
  enemyScore?: number;
  outcome: PlayerMatchOutcome;
  kills?: number;
  assists?: number;
  deaths?: number;
  headshots?: number;
  headshotPercentage?: number;
  kd?: number;
  adr?: number;
  kast?: number;
  rating2?: number;
  multiKills: number;
  maxMultiKill: 0 | 3 | 4 | 5;
  checksum?: string;
  demoFilePath?: string;
  cloudMatchId?: string;
  downloadRoute?: string;
  downloadStatus?: DownloadStatus;
  downloadPayload?: Download;
};

export type CrossPlatformMapStat = {
  mapName: string;
  game: Game;
  total: number;
  wins: number;
  decided: number;
  winRate: number | null;
  avgAdr: number | null;
  avgKd: number | null;
};

function mapDemoSourceToPlatform(source: DemoSource): 'Valve' | 'FACEIT' | '5EPlay' | 'other' {
  if (source === DemoSource.Valve) return 'Valve';
  if (source === DemoSource.FaceIt) return 'FACEIT';
  if (source === DemoSource.FiveEPlay) return '5EPlay';
  return 'other';
}

function normalizeKast(value: number | undefined): number | undefined {
  if (value === undefined || !Number.isFinite(value) || value <= 0) {
    return undefined;
  }
  return value <= 1 ? value * 100 : value;
}

function isNearDuplicate(
  existingKeys: Array<{ mapName: string; timestamp: number }>,
  mapName: string,
  timestamp: number,
) {
  const normalizedMap = mapName.toLowerCase();
  const fiveMinutes = 5 * 60 * 1000;
  return existingKeys.some(
    (entry) => entry.mapName === normalizedMap && Math.abs(entry.timestamp - timestamp) <= fiveMinutes,
  );
}

export function useCrossPlatformOverview(
  analyzedMatches: MatchTable[],
  localDemos: Demo[],
  platformFilter: PlatformFilter,
) {
  const { steamId: activeSteamId, profile } = useActivePlayerIdentity();
  const valve = useValveState();
  const faceit = useFaceitState();
  const fiveEPlay = use5EPlayState();

  const { allItems, platformCounts } = useMemo(() => {
    const faceitAccount = faceit.accounts.find((a) => a.isCurrent) ?? faceit.accounts[0];
    const fiveEAccount = fiveEPlay.accounts.find((a) => a.isCurrent) ?? fiveEPlay.accounts[0];

    const chartByDate = new Map<string, { adr: number; kd: number; hs: number }>();
    if (profile) {
      for (const point of profile.chartsData) {
        chartByDate.set(point.matchDate, {
          adr: point.averageDamagePerRound,
          kd: point.killDeathRatio,
          hs: point.headshotPercentage,
        });
      }
    }

    const seenChecksums = new Set<string>();
    const seenShareCodes = new Set<string>();
    const seenNames = new Set<string>();
    const seenTimeKeys: Array<{ mapName: string; timestamp: number }> = [];

    const allItems: CrossPlatformMatchItem[] = [];

    // 1. Locally analyzed matches (richest full data)
    for (const match of analyzedMatches) {
      const ts = Date.parse(match.date) || 0;
      seenChecksums.add(match.checksum);
      if (match.shareCode) seenShareCodes.add(match.shareCode);
      seenNames.add(match.name);
      seenTimeKeys.push({ mapName: match.mapName.toLowerCase(), timestamp: ts });

      const oriented = getPlayerOrientedScores(match, activeSteamId);
      const chartPoint = chartByDate.get(match.date);
      const platform = mapDemoSourceToPlatform(match.source);
      const maxMultiKill: 0 | 3 | 4 | 5 =
        match.fiveKillCount > 0 ? 5 : match.fourKillCount > 0 ? 4 : match.threeKillCount > 0 ? 3 : 0;

      allItems.push({
        id: `db:${match.checksum}`,
        platform,
        origin: 'analyzed',
        game: match.game,
        mapName: match.mapName,
        date: match.date,
        timestamp: ts,
        durationSeconds: match.duration,
        myScore: oriented.left,
        enemyScore: oriented.right,
        outcome: oriented.outcome,
        kd: chartPoint?.kd,
        adr: chartPoint?.adr,
        headshotPercentage: chartPoint?.hs,
        rating2: match.hltvRating2 > 0 ? match.hltvRating2 : undefined,
        multiKills: match.threeKillCount + match.fourKillCount + match.fiveKillCount,
        maxMultiKill,
        checksum: match.checksum,
        demoFilePath: match.demoFilePath,
      });
    }

    // 2. Locally downloaded demos not yet analyzed
    for (const demo of localDemos) {
      if (seenChecksums.has(demo.checksum) || seenNames.has(demo.name)) {
        continue;
      }
      const ts = Date.parse(demo.date) || 0;
      seenChecksums.add(demo.checksum);
      if (demo.shareCode) seenShareCodes.add(demo.shareCode);
      seenNames.add(demo.name);
      seenTimeKeys.push({ mapName: demo.mapName.toLowerCase(), timestamp: ts });

      allItems.push({
        id: `local:${demo.checksum}`,
        platform: mapDemoSourceToPlatform(demo.source),
        origin: 'downloaded',
        game: demo.game,
        mapName: demo.mapName,
        date: demo.date,
        timestamp: ts,
        durationSeconds: demo.duration,
        outcome: 'unknown',
        multiKills: 0,
        maxMultiKill: 0,
        checksum: demo.checksum,
        demoFilePath: demo.filePath,
      });
    }

    // 3. Valve recent matches not yet downloaded/analyzed locally
    for (const match of valve.matches) {
      const ts = Date.parse(match.date) || 0;
      if (
        (match.demoChecksum && seenChecksums.has(match.demoChecksum)) ||
        (match.sharecode && seenShareCodes.has(match.sharecode)) ||
        seenNames.has(match.name) ||
        isNearDuplicate(seenTimeKeys, match.mapName, ts)
      ) {
        continue;
      }

      const player = !isBlankString(activeSteamId) ? match.players.find((p) => p.steamId === activeSteamId) : undefined;
      const startedCT = player ? player.startMatchTeamNumber === TeamNumber.CT : true;
      const myScore = startedCT ? match.scoreTeamStartedCT : match.scoreTeamStartedT;
      const enemyScore = startedCT ? match.scoreTeamStartedT : match.scoreTeamStartedCT;

      let outcome: PlayerMatchOutcome = 'unknown';
      if (player) {
        if (match.result === ValveMatchResult.Tied || myScore === enemyScore) {
          outcome = 'tie';
        } else {
          outcome = myScore > enemyScore ? 'win' : 'loss';
        }
      }

      let multiKills = 0;
      let maxMultiKill: 0 | 3 | 4 | 5 = 0;
      if (player?.rounds) {
        for (const r of player.rounds) {
          if (r.killCount >= 3) {
            multiKills += 1;
            if (r.killCount >= 5) maxMultiKill = 5;
            else if (r.killCount === 4 && maxMultiKill < 4) maxMultiKill = 4;
            else if (r.killCount === 3 && maxMultiKill < 3) maxMultiKill = 3;
          }
        }
      }

      const kd = player ? (player.deathCount > 0 ? player.killCount / player.deathCount : player.killCount) : undefined;
      const hsPct =
        player && player.killCount > 0 ? Math.round((player.headshotCount / player.killCount) * 100) : undefined;

      allItems.push({
        id: `valve:${match.id}`,
        platform: 'Valve',
        origin: 'cloud',
        game: match.game,
        mapName: match.mapName,
        date: match.date,
        timestamp: ts,
        durationSeconds: match.durationInSeconds,
        myScore,
        enemyScore,
        outcome,
        kills: player?.killCount,
        assists: player?.assistCount,
        deaths: player?.deathCount,
        headshots: player?.headshotCount,
        headshotPercentage: hsPct,
        kd,
        multiKills,
        maxMultiKill,
        cloudMatchId: match.id,
        downloadRoute: `${RoutePath.Downloads}/${RoutePath.DownloadsValve}`,
        downloadStatus: match.downloadStatus,
        downloadPayload: match.demoUrl ? buildDownloadFromValveMatch(match) : undefined,
      });
    }

    // 4. FACEIT recent matches not yet downloaded/analyzed locally
    for (const match of faceit.matches) {
      const ts = Date.parse(match.date) || 0;
      if (seenNames.has(match.id) || isNearDuplicate(seenTimeKeys, match.mapName, ts)) {
        continue;
      }

      const player = faceitAccount
        ? match.players.find(
            (p) => p.id === faceitAccount.id || p.name.toLowerCase() === faceitAccount.nickname.toLowerCase(),
          )
        : undefined;
      const myTeam = player ? match.teams.find((t) => t.id === player.teamId) : match.teams[0];
      const enemyTeam = match.teams.find((t) => t.id !== myTeam?.id) ?? match.teams[1];
      const myScore = myTeam?.score ?? 0;
      const enemyScore = enemyTeam?.score ?? 0;

      let outcome: PlayerMatchOutcome = 'unknown';
      if (player && myTeam) {
        if (myScore === enemyScore) outcome = 'tie';
        else outcome = match.winnerId === myTeam.id || myScore > enemyScore ? 'win' : 'loss';
      }

      const multiKills = player ? player.threeKillCount + player.fourKillCount + player.fiveKillCount : 0;
      const maxMultiKill: 0 | 3 | 4 | 5 = player
        ? player.fiveKillCount > 0
          ? 5
          : player.fourKillCount > 0
            ? 4
            : player.threeKillCount > 0
              ? 3
              : 0
        : 0;

      allItems.push({
        id: `faceit:${match.id}`,
        platform: 'FACEIT',
        origin: 'cloud',
        game: match.game,
        mapName: match.mapName,
        date: match.date,
        timestamp: ts,
        durationSeconds: match.durationInSeconds,
        myScore,
        enemyScore,
        outcome,
        kills: player?.killCount,
        assists: player?.assistCount,
        deaths: player?.deathCount,
        headshots: player?.headshotCount,
        headshotPercentage: player?.headshotPercentage,
        kd: player?.killDeathRatio,
        multiKills,
        maxMultiKill,
        cloudMatchId: match.id,
        downloadRoute: `${RoutePath.Downloads}/${RoutePath.DownloadsFaceit}`,
        downloadStatus: match.downloadStatus,
        downloadPayload: match.demoUrl
          ? {
              source: DownloadSource.Faceit,
              game: match.game,
              matchId: match.id,
              fileName: match.id,
              demoUrl: match.demoUrl,
              match,
            }
          : undefined,
      });
    }

    // 5. 5EPlay recent matches not yet downloaded/analyzed locally
    for (const match of fiveEPlay.matches) {
      const ts = Date.parse(match.date) || 0;
      if (seenNames.has(match.id) || isNearDuplicate(seenTimeKeys, match.mapName, ts)) {
        continue;
      }

      const player = fiveEAccount
        ? match.players.find(
            (p) =>
              p.domainId === fiveEAccount.domainId ||
              p.id === fiveEAccount.id ||
              p.name.toLowerCase() === fiveEAccount.nickname.toLowerCase(),
          )
        : undefined;
      const myTeam = player ? match.teams.find((t) => t.playerIds.includes(player.uid)) : match.teams[0];
      const enemyTeam = match.teams.find((t) => t !== myTeam) ?? match.teams[1];
      const myScore = myTeam?.score ?? 0;
      const enemyScore = enemyTeam?.score ?? 0;

      let outcome: PlayerMatchOutcome = 'unknown';
      if (player) {
        if (myScore === enemyScore) outcome = 'tie';
        else outcome = player.hasWon ? 'win' : 'loss';
      }

      const multiKills = player ? player.threeKillCount + player.fourKillCount + player.fiveKillCount : 0;
      const maxMultiKill: 0 | 3 | 4 | 5 = player
        ? player.fiveKillCount > 0
          ? 5
          : player.fourKillCount > 0
            ? 4
            : player.threeKillCount > 0
              ? 3
              : 0
        : 0;

      allItems.push({
        id: `5eplay:${match.id}`,
        platform: '5EPlay',
        origin: 'cloud',
        game: match.game,
        mapName: match.mapName,
        date: match.date,
        timestamp: ts,
        durationSeconds: match.durationInSeconds,
        myScore,
        enemyScore,
        outcome,
        kills: player?.killCount,
        assists: player?.assistCount,
        deaths: player?.deathCount,
        headshots: player?.headshotCount,
        headshotPercentage: player?.headshotPercentage,
        kd: player?.killDeathRatio,
        adr: player?.averageDamagePerRound,
        kast: normalizeKast(player?.kast),
        multiKills,
        maxMultiKill,
        cloudMatchId: match.id,
        downloadRoute: `${RoutePath.Downloads}/${RoutePath.Downloads5EPlay}`,
        downloadStatus: match.downloadStatus,
        downloadPayload: match.demoUrl
          ? {
              source: DownloadSource['5EPlay'],
              game: match.game,
              matchId: match.id,
              fileName: match.id,
              demoUrl: match.demoUrl,
              match,
            }
          : undefined,
      });
    }

    allItems.sort((a, b) => b.timestamp - a.timestamp);

    const platformCounts = {
      all: allItems.length,
      Valve: allItems.filter((i) => i.platform === 'Valve').length,
      FACEIT: allItems.filter((i) => i.platform === 'FACEIT').length,
      '5EPlay': allItems.filter((i) => i.platform === '5EPlay').length,
    };

    return { allItems, platformCounts };
  }, [
    activeSteamId,
    analyzedMatches,
    faceit.accounts,
    faceit.matches,
    fiveEPlay.accounts,
    fiveEPlay.matches,
    localDemos,
    profile,
    valve.matches,
  ]);

  return useMemo(() => {
    const items = platformFilter === 'all' ? allItems : allItems.filter((item) => item.platform === platformFilter);
    const cloudOnlyItems = items.filter((i) => i.origin === 'cloud');
    const analyzedItems = items.filter((i) => i.origin === 'analyzed');
    const localItems = items.filter((i) => i.origin !== 'cloud');

    let wins = 0;
    let losses = 0;
    let ties = 0;
    for (const item of items) {
      if (item.outcome === 'win') wins += 1;
      else if (item.outcome === 'loss') losses += 1;
      else if (item.outcome === 'tie') ties += 1;
    }
    const decided = wins + losses + ties;
    const winRate = decided > 0 ? Math.round((wins / decided) * 100) : null;

    let totalKills = 0;
    let totalDeaths = 0;
    let totalHsKills = 0;
    let totalKillsWithHs = 0;
    let kastWeightedSum = 0;
    let kastCount = 0;
    let adrWeightedSum = 0;
    let adrCount = 0;
    let totalMultiKills = 0;

    if (platformFilter === 'all' && profile && profile.matchCount > 0) {
      totalKills += profile.killCount;
      totalDeaths += profile.deathCount;
      totalHsKills += profile.headshotCount;
      totalKillsWithHs += profile.killCount;
      if (profile.kast > 0) {
        kastWeightedSum += profile.kast * profile.matchCount;
        kastCount += profile.matchCount;
      }
      if (profile.averageDamagePerRound > 0) {
        adrWeightedSum += profile.averageDamagePerRound * profile.matchCount;
        adrCount += profile.matchCount;
      }
      totalMultiKills += profile.threeKillCount + profile.fourKillCount + profile.fiveKillCount;
    } else {
      for (const item of analyzedItems) {
        if (item.adr && item.adr > 0) {
          adrWeightedSum += item.adr;
          adrCount += 1;
        }
        totalMultiKills += item.multiKills;
      }
    }

    for (const item of cloudOnlyItems) {
      if (item.kills !== undefined && item.deaths !== undefined) {
        totalKills += item.kills;
        totalDeaths += item.deaths;
      }
      if (item.headshots !== undefined && item.kills !== undefined && item.kills > 0) {
        totalHsKills += item.headshots;
        totalKillsWithHs += item.kills;
      }
      if (item.kast !== undefined && item.kast > 0) {
        kastWeightedSum += item.kast;
        kastCount += 1;
      }
      if (item.adr !== undefined && item.adr > 0) {
        adrWeightedSum += item.adr;
        adrCount += 1;
      }
      totalMultiKills += item.multiKills;
    }

    let avgKd: number | null = totalDeaths > 0 ? totalKills / totalDeaths : totalKills > 0 ? totalKills : null;
    if (avgKd === null) {
      const kds = items.map((i) => i.kd).filter((v): v is number => v !== undefined && Number.isFinite(v));
      if (kds.length > 0) {
        avgKd = kds.reduce((s, v) => s + v, 0) / kds.length;
      }
    }

    let avgHsPercent: number | null = totalKillsWithHs > 0 ? (totalHsKills / totalKillsWithHs) * 100 : null;
    if (avgHsPercent === null) {
      const hss = items
        .map((i) => i.headshotPercentage)
        .filter((v): v is number => v !== undefined && Number.isFinite(v) && v > 0);
      if (hss.length > 0) {
        avgHsPercent = hss.reduce((s, v) => s + v, 0) / hss.length;
      }
    }

    const avgKast = kastCount > 0 ? kastWeightedSum / kastCount : null;
    const avgAdr = adrCount > 0 ? adrWeightedSum / adrCount : null;

    const ratedMatches = items.filter((i) => i.rating2 !== undefined && i.rating2 > 0);
    const avgRating =
      platformFilter === 'all' && profile && profile.hltvRating2 > 0
        ? profile.hltvRating2
        : ratedMatches.length > 0
          ? ratedMatches.reduce((s, m) => s + (m.rating2 ?? 0), 0) / ratedMatches.length
          : null;

    const recentWithKd = items.filter((i) => i.kd !== undefined).slice(0, 5);
    const kdDelta =
      avgKd !== null && recentWithKd.length >= 3
        ? recentWithKd.reduce((s, i) => s + (i.kd ?? 0), 0) / recentWithKd.length - avgKd
        : null;

    const totalHours = items.reduce((s, m) => s + m.durationSeconds, 0) / 3600;

    const recent12 = items.slice(0, 12).reverse();
    const hasMostlyAdr =
      recent12.filter((m) => m.adr !== undefined && m.adr > 0).length >= Math.ceil(recent12.length / 2);
    const chartMode: 'adr' | 'kd' = hasMostlyAdr ? 'adr' : 'kd';

    const mapGrouped = new Map<
      string,
      {
        game: Game;
        total: number;
        wins: number;
        decided: number;
        adrSum: number;
        adrCount: number;
        kdSum: number;
        kdCount: number;
      }
    >();
    for (const item of items) {
      const entry = mapGrouped.get(item.mapName) ?? {
        game: item.game,
        total: 0,
        wins: 0,
        decided: 0,
        adrSum: 0,
        adrCount: 0,
        kdSum: 0,
        kdCount: 0,
      };
      entry.total += 1;
      if (item.outcome !== 'unknown') {
        entry.decided += 1;
        if (item.outcome === 'win') entry.wins += 1;
      }
      if (item.adr !== undefined && item.adr > 0) {
        entry.adrSum += item.adr;
        entry.adrCount += 1;
      }
      if (item.kd !== undefined && Number.isFinite(item.kd)) {
        entry.kdSum += item.kd;
        entry.kdCount += 1;
      }
      mapGrouped.set(item.mapName, entry);
    }

    const mapStats: CrossPlatformMapStat[] = Array.from(mapGrouped.entries(), ([mapName, s]) => ({
      mapName,
      game: s.game,
      total: s.total,
      wins: s.wins,
      decided: s.decided,
      winRate: s.decided > 0 ? Math.round((s.wins / s.decided) * 100) : null,
      avgAdr: s.adrCount > 0 ? s.adrSum / s.adrCount : null,
      avgKd: s.kdCount > 0 ? s.kdSum / s.kdCount : null,
    }))
      .toSorted((a, b) => b.total - a.total || (b.winRate ?? 0) - (a.winRate ?? 0))
      .slice(0, 6);

    return {
      activeSteamId,
      allItems,
      items,
      recent12,
      chartMode,
      platformCounts,
      totalMatches: items.length,
      localCount: localItems.length,
      analyzedCount: analyzedItems.length,
      cloudOnlyCount: cloudOnlyItems.length,
      wins,
      losses,
      ties,
      winRate,
      avgRating,
      avgKd,
      kdDelta,
      avgHsPercent,
      avgKast,
      avgAdr,
      totalMultiKills,
      totalHours,
      mapStats,
    };
  }, [activeSteamId, allItems, platformCounts, platformFilter, profile]);
}
