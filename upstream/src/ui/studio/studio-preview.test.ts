import { describe, expect, it } from 'vite-plus/test';
import { TeamNumber } from 'csdm/common/types/counter-strike';
import { WeaponName } from 'csdm/common/types/counter-strike';
import { buildMatchStudioPreview } from './studio-preview';

describe('buildMatchStudioPreview', () => {
  const baseMatch = {
    tickrate: 64,
    tickCount: 100000,
    rounds: [
      { number: 1, startTick: 1000, freezetimeEndTick: 1500, endTick: 8000 },
      { number: 5, startTick: 20000, freezetimeEndTick: 20500, endTick: 28000 },
    ],
    kills: [
      {
        tick: 3000,
        roundNumber: 1,
        killerSteamId: '76561198863589023',
        killerSide: TeamNumber.CT,
        victimSteamId: '76561198000000001',
        victimSide: TeamNumber.T,
        weaponName: WeaponName.AK47,
        isHeadshot: true,
      },
      {
        tick: 3200,
        roundNumber: 1,
        killerSteamId: '76561198863589023',
        killerSide: TeamNumber.CT,
        victimSteamId: '76561198000000002',
        victimSide: TeamNumber.T,
        weaponName: WeaponName.AK47,
        isHeadshot: false,
      },
      // Team kill should be ignored
      {
        tick: 3300,
        roundNumber: 1,
        killerSteamId: '76561198863589023',
        killerSide: TeamNumber.CT,
        victimSteamId: '76561198000000003',
        victimSide: TeamNumber.CT,
        weaponName: WeaponName.AK47,
        isHeadshot: false,
      },
      // Separate segment in same round
      {
        tick: 5600,
        roundNumber: 1,
        killerSteamId: '76561198863589023',
        killerSide: TeamNumber.CT,
        victimSteamId: '76561198000000004',
        victimSide: TeamNumber.T,
        weaponName: WeaponName.Deagle,
        isHeadshot: true,
      },
      // Single kill round
      {
        tick: 22000,
        roundNumber: 5,
        killerSteamId: '76561198863589023',
        killerSide: TeamNumber.CT,
        victimSteamId: '76561198000000005',
        victimSide: TeamNumber.T,
        weaponName: WeaponName.AWP,
        isHeadshot: false,
      },
    ],
  };

  it('groups valid enemy kills by round, merges nearby kills, and filters by minimum kills', () => {
    const result = buildMatchStudioPreview(baseMatch, '76561198863589023', 2, false);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      roundNumber: 1,
      kills: 3,
      headshots: 2,
      weapons: [WeaponName.AK47, WeaponName.Deagle],
      killerSegments: 2,
      victimSegments: 0,
      totalSegments: 2,
    });
    expect(result[0].estimatedSeconds).toBeGreaterThan(10);
  });

  it('shows deaths against opponents only, with the killer name and no extra victim replay', () => {
    const player = baseMatch.kills[0].victimSteamId;
    const event = { ...baseMatch.kills[0], killerName: 'Opponent' };
    const match = {
      ...baseMatch,
      kills: [
        event,
        { ...event, killerSide: event.victimSide },
        { ...event, killerSteamId: player },
        baseMatch.kills[4],
      ],
    };
    const previews = buildMatchStudioPreview(match, player, 3, true, 'death_compilation');
    expect(previews).toHaveLength(1);
    expect(previews[0]).toMatchObject({
      roundNumber: 1,
      victimSegments: 0,
      estimatedSeconds: 3.5,
      killDetails: [{ opponentName: 'Opponent' }],
    });
    expect(buildMatchStudioPreview(match, event.killerSteamId, 1, false, 'death_compilation')).toEqual([]);
  });

  it('merges kills within ten seconds and clamps compilation windows at the demo bounds', () => {
    const kill = baseMatch.kills[0];
    const match = { ...baseMatch, tickCount: 2000, kills: [0, 640, 1281, 1960].map((tick) => ({ ...kill, tick })) };
    const previews = buildMatchStudioPreview(match, kill.killerSteamId, 5, false, 'kill_compilation');
    expect(previews[0]).toMatchObject({ killerSegments: 3, estimatedSeconds: 17.6 });
  });

  it('adds victim segments and duration when victim viewpoints are enabled', () => {
    const withoutVictim = buildMatchStudioPreview(baseMatch, '76561198863589023', 1, false);
    const withVictim = buildMatchStudioPreview(baseMatch, '76561198863589023', 1, true);
    expect(withoutVictim).toHaveLength(2);
    expect(withVictim[0].victimSegments).toBe(3);
    expect(withVictim[0].totalSegments).toBe(withVictim[0].killerSegments + 3);
    expect(withVictim[0].estimatedSeconds).toBeGreaterThan(withoutVictim[0].estimatedSeconds);
  });
});
