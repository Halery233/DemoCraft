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

  it('adds victim segments and duration when victim viewpoints are enabled', () => {
    const withoutVictim = buildMatchStudioPreview(baseMatch, '76561198863589023', 1, false);
    const withVictim = buildMatchStudioPreview(baseMatch, '76561198863589023', 1, true);
    expect(withoutVictim).toHaveLength(2);
    expect(withVictim[0].victimSegments).toBe(3);
    expect(withVictim[0].totalSegments).toBe(withVictim[0].killerSegments + 3);
    expect(withVictim[0].estimatedSeconds).toBeGreaterThan(withoutVictim[0].estimatedSeconds);
  });
});
