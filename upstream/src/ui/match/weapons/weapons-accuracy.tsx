import React, { useMemo, useState, type ReactNode } from 'react';
import { Trans, useLingui } from '@lingui/react/macro';
import clsx from 'clsx';
import { HitGroup, WeaponType, type WeaponName } from 'csdm/common/types/counter-strike';
import type { Damage } from 'csdm/common/types/damage';
import type { Match } from 'csdm/common/types/match';
import type { MatchPlayer } from 'csdm/common/types/match-player';
import { Body } from './body';
import { useCurrentMatch } from '../use-current-match';
import { roundNumber } from 'csdm/common/math/round-number';
import { ArrowUpLongIcon } from 'csdm/ui/icons/arrow-up-long-icon';
import { ArrowDownLongIcon } from 'csdm/ui/icons/arrow-down-long-icon';
import { LeftArrowIcon } from 'csdm/ui/icons/left-arrow-icon';
import { RightArrowIcon } from 'csdm/ui/icons/right-arrow-icon';
import { sumBy } from 'csdm/common/math/sum-by';
import { WEAPONS_ICONS } from 'csdm/ui/components/weapons-icons';
import { Avatar } from 'csdm/ui/components/avatar';
import { Tooltip } from 'csdm/ui/components/tooltip';
import { getTeamScoreClassName } from 'csdm/ui/styles/get-team-score-class-name';

type HitGroupData = {
  killCount: number;
  hitCount: number;
  damageCount: number;
  accuracy: number;
};

function buildHitGroupData(damages: Damage[], totalDamageCount: number): HitGroupData {
  return {
    hitCount: damages.length,
    killCount: damages.filter((damage) => damage.victimNewHealth === 0).length,
    damageCount: sumBy(damages, (damage) => damage.healthDamage),
    accuracy: totalDamageCount > 0 ? roundNumber((damages.length / totalDamageCount) * 100, 1) : 0,
  };
}

function getFilteredDamages(steamId: string, damages: Damage[], weaponName?: WeaponName) {
  let filteredDamages: Damage[] = damages.filter((damage) => {
    if (damage.attackerSteamId !== steamId) {
      return false;
    }
    if (damage.weaponType === WeaponType.Melee) {
      return true;
    }
    return damage.hitgroup !== HitGroup.Generic && damage.hitgroup !== HitGroup.Gear;
  });

  if (weaponName) {
    filteredDamages = filteredDamages.filter((damage) => damage.weaponName === weaponName);
  }

  return filteredDamages;
}

function getBodyDataForPlayer(steamId: string, damages: Damage[]): HumanBodyData {
  const filteredDamages = getFilteredDamages(steamId, damages);
  const totalDamageCount = filteredDamages.length;
  return {
    leftArm: buildHitGroupData(
      filteredDamages.filter((d) => d.hitgroup === HitGroup.LeftArm),
      totalDamageCount,
    ),
    rightArm: buildHitGroupData(
      filteredDamages.filter((d) => d.hitgroup === HitGroup.RightArm),
      totalDamageCount,
    ),
    chest: buildHitGroupData(
      filteredDamages.filter((d) => d.hitgroup === HitGroup.Chest),
      totalDamageCount,
    ),
    head: buildHitGroupData(
      filteredDamages.filter((d) => d.hitgroup === HitGroup.Head),
      totalDamageCount,
    ),
    neck: buildHitGroupData(
      filteredDamages.filter((d) => d.hitgroup === HitGroup.Neck),
      totalDamageCount,
    ),
    leftLeg: buildHitGroupData(
      filteredDamages.filter((d) => d.hitgroup === HitGroup.LeftLeg),
      totalDamageCount,
    ),
    rightLeg: buildHitGroupData(
      filteredDamages.filter((d) => d.hitgroup === HitGroup.RightLeg),
      totalDamageCount,
    ),
    stomach: buildHitGroupData(
      filteredDamages.filter((d) => d.hitgroup === HitGroup.Stomach),
      totalDamageCount,
    ),
  };
}

function buildWeaponsStats(steamId: string, match: Match) {
  const weaponsStats: Record<string, WeaponStat> = {};
  for (const { weaponName, weaponType, attackerSteamId } of match.damages) {
    if (attackerSteamId !== steamId || weaponsStats[weaponName]) {
      continue;
    }

    const damages = getFilteredDamages(steamId, match.damages, weaponName);
    const damageCount = sumBy(damages, (damage) => damage.healthDamage);
    if (damageCount === 0) {
      continue;
    }

    const killCount = match.kills.filter(
      (kill) => kill.weaponName === weaponName && kill.killerSteamId === steamId,
    ).length;
    const shotCount = match.shots.filter(
      (shot) => shot.weaponName === weaponName && shot.playerSteamId === steamId,
    ).length;
    const hitCount = damages.length;
    const headshotCount = damages.filter((damage) => damage.hitgroup === HitGroup.Head).length;

    weaponsStats[weaponName] = {
      name: weaponName,
      type: weaponType,
      killCount,
      hitCount,
      shotCount,
      damageCount,
      headshotCount,
      accuracy: shotCount > 0 ? roundNumber((hitCount / shotCount) * 100, 1) : 0,
      headshotPercentage: hitCount > 0 ? roundNumber((headshotCount / hitCount) * 100, 1) : 0,
    };
  }
  const allStats = Object.values(weaponsStats);
  return {
    rifles: allStats.filter((w) => w.type === WeaponType.Rifle),
    pistols: allStats.filter((w) => w.type === WeaponType.Pistol),
    smgs: allStats.filter((w) => w.type === WeaponType.SMG),
    snipers: allStats.filter((w) => w.type === WeaponType.Sniper),
    machineGuns: allStats.filter((w) => w.type === WeaponType.MachineGun),
    melee: allStats.filter((w) => w.type === WeaponType.Melee),
  };
}

export type HumanBodyData = {
  head: HitGroupData;
  neck: HitGroupData;
  chest: HitGroupData;
  stomach: HitGroupData;
  leftLeg: HitGroupData;
  rightLeg: HitGroupData;
  leftArm: HitGroupData;
  rightArm: HitGroupData;
};

type WeaponStat = {
  type: WeaponType;
  name: WeaponName;
  killCount: number;
  shotCount: number;
  hitCount: number;
  damageCount: number;
  headshotCount: number;
  accuracy: number;
  headshotPercentage: number;
};

type Sort = {
  column: keyof WeaponStat;
  direction: 'asc' | 'desc';
};

function HitGroupStats({ text, value }: { text: ReactNode; value: HitGroupData }) {
  return (
    <div className="grid grid-cols-[minmax(68px,1fr)_56px_64px_56px] items-center gap-8 border-b border-b-gray-200 py-8 text-caption tabular-nums last:border-b-0">
      <p className="text-body-strong text-gray-900">{text}</p>
      <p className="selectable text-right text-gray-800">{value.damageCount}</p>
      <p className="selectable text-right text-gray-700">{value.hitCount}</p>
      <p className="selectable text-right text-body-strong text-gray-900">{value.killCount}</p>
    </div>
  );
}

function HeaderCell({
  children,
  onClick,
  sortDirection,
  alignRight,
}: {
  children: ReactNode;
  onClick: () => void;
  sortDirection?: 'asc' | 'desc';
  alignRight?: boolean;
}) {
  return (
    <button
      type="button"
      className={clsx(
        'flex cursor-pointer items-center gap-4 px-8 text-caption text-gray-700 hover:text-gray-900',
        alignRight ? 'justify-end' : 'justify-start',
      )}
      onClick={onClick}
    >
      <span>{children}</span>
      {sortDirection && (
        <span>{sortDirection === 'desc' ? <ArrowDownLongIcon height={12} /> : <ArrowUpLongIcon height={12} />}</span>
      )}
    </button>
  );
}

function WeaponsTable({ weapons, title }: { title: string; weapons: WeaponStat[] }) {
  const [sort, setSort] = useState<Sort>({ column: 'killCount', direction: 'desc' });
  const isAscSort = sort.direction === 'asc';
  const sortedWeapons = weapons.toSorted((a, b) => {
    const valueA = a[sort.column];
    const valueB = b[sort.column];
    if (typeof valueA === 'string' && typeof valueB === 'string') {
      return isAscSort ? valueA.localeCompare(valueB) : valueB.localeCompare(valueA);
    }
    return (isAscSort ? 1 : -1) * (Number(valueA) - Number(valueB));
  });

  const updateSort = (column: keyof WeaponStat) => {
    setSort({ column, direction: sort.direction === 'asc' ? 'desc' : 'asc' });
  };

  return (
    <section className="rounded-12 bg-gray-75 p-12">
      <h2 className="mb-8 text-body-strong text-gray-900">{title}</h2>
      <div className="overflow-hidden rounded-8">
        <div className="grid grid-cols-[minmax(150px,1.8fr)_repeat(5,1fr)] bg-gray-100 py-8">
          <HeaderCell
            onClick={() => updateSort('name')}
            sortDirection={sort.column === 'name' ? sort.direction : undefined}
          >
            <Trans context="Table header">Name</Trans>
          </HeaderCell>
          <HeaderCell
            alignRight={true}
            onClick={() => updateSort('killCount')}
            sortDirection={sort.column === 'killCount' ? sort.direction : undefined}
          >
            <Trans context="Table header">Kills</Trans>
          </HeaderCell>
          <HeaderCell
            alignRight={true}
            onClick={() => updateSort('damageCount')}
            sortDirection={sort.column === 'damageCount' ? sort.direction : undefined}
          >
            <Trans context="Table header">Damage</Trans>
          </HeaderCell>
          <HeaderCell
            alignRight={true}
            onClick={() => updateSort('hitCount')}
            sortDirection={sort.column === 'hitCount' ? sort.direction : undefined}
          >
            <Trans context="Table header">Hits</Trans>
          </HeaderCell>
          <HeaderCell
            alignRight={true}
            onClick={() => updateSort('accuracy')}
            sortDirection={sort.column === 'accuracy' ? sort.direction : undefined}
          >
            <Trans context="Table header">Accuracy</Trans>
          </HeaderCell>
          <HeaderCell
            alignRight={true}
            onClick={() => updateSort('headshotPercentage')}
            sortDirection={sort.column === 'headshotPercentage' ? sort.direction : undefined}
          >
            <Trans context="Table header">HS%</Trans>
          </HeaderCell>
        </div>
        {sortedWeapons.map((weapon) => {
          const WeaponIcon = WEAPONS_ICONS[weapon.name];
          return (
            <div
              key={weapon.name}
              className="grid grid-cols-[minmax(150px,1.8fr)_repeat(5,1fr)] items-center border-b border-b-gray-200 py-8 text-body tabular-nums last:border-b-0 hover:bg-gray-100/70"
            >
              <div className="flex items-center gap-x-8 px-8">
                {WeaponIcon ? <WeaponIcon height={18} /> : <span>?</span>}
                <span className="selectable truncate text-body-strong text-gray-900">{weapon.name}</span>
              </div>
              <div className="selectable px-8 text-right text-body-strong text-gray-900">{weapon.killCount}</div>
              <div className="selectable px-8 text-right text-gray-800">{weapon.damageCount}</div>
              <div className="selectable px-8 text-right text-gray-700">{weapon.hitCount}</div>
              <div className="selectable px-8 text-right text-gray-700">{weapon.accuracy}%</div>
              <div className="selectable px-8 text-right text-gray-700">{weapon.headshotPercentage}%</div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function PlayerTooltip({ player }: { player: MatchPlayer }) {
  const { killCount, deathCount, assistCount } = player;
  return (
    <div className="flex flex-col">
      <p className="text-body-strong">{player.name}</p>
      <p className="text-caption tabular-nums">
        <Trans context="Player kills / deaths / assists">
          {killCount} K / {deathCount} D / {assistCount} A
        </Trans>
      </p>
    </div>
  );
}

export function WeaponsAccuracy() {
  const match = useCurrentMatch();
  const { t } = useLingui();

  const teams = useMemo(() => {
    return [
      { team: match.teamA, oppositeTeam: match.teamB },
      { team: match.teamB, oppositeTeam: match.teamA },
    ].map(({ team, oppositeTeam }) => ({
      name: team.name,
      score: team.score,
      oppositeScore: oppositeTeam.score,
      players: match.players.filter((player) => player.teamName === team.name).toSorted((a, b) => b.score - a.score),
    }));
  }, [match]);

  const allPlayers = useMemo(() => teams.flatMap((team) => team.players), [teams]);
  const [selectedSteamId, setSelectedSteamId] = useState<string>(allPlayers[0]?.steamId ?? '');
  const selectedPlayer = allPlayers.find((p) => p.steamId === selectedSteamId) ?? allPlayers[0];

  if (!selectedPlayer) {
    return null;
  }

  const currentIndex = allPlayers.findIndex((p) => p.steamId === selectedPlayer.steamId);
  const stepPlayer = (offset: number) => {
    const next = allPlayers[(currentIndex + offset + allPlayers.length) % allPlayers.length];
    if (next) {
      setSelectedSteamId(next.steamId);
    }
  };

  const bodyData = getBodyDataForPlayer(selectedPlayer.steamId, match.damages);
  const { rifles, pistols, smgs, snipers, machineGuns, melee } = buildWeaponsStats(selectedPlayer.steamId, match);
  const hasAnyWeapons =
    rifles.length + pistols.length + smgs.length + snipers.length + machineGuns.length + melee.length > 0;
  const playerKills = selectedPlayer.killCount;
  const playerDeaths = selectedPlayer.deathCount;
  const playerAssists = selectedPlayer.assistCount;
  const playerAdr = Math.round(selectedPlayer.averageDamagePerRound);

  return (
    <div className="flex flex-col gap-16">
      <section className="grid grid-cols-1 items-center gap-12 rounded-12 bg-gray-75 px-16 py-12 xl:grid-cols-[1fr_auto_1fr]">
        <div className="flex min-w-0 items-center gap-12 justify-self-start">
          <Avatar
            avatarUrl={selectedPlayer.avatar}
            playerName={selectedPlayer.name}
            playerColor={selectedPlayer.color}
            size={44}
          />
          <div className="flex min-w-0 flex-col gap-2">
            <h2 className="truncate text-subtitle text-gray-900">{selectedPlayer.name}</h2>
            <p className="text-caption text-gray-600 tabular-nums">
              <Trans>
                K/D/A: {playerKills}/{playerDeaths}/{playerAssists}
              </Trans>
              <span className="mx-8">·</span>
              <Trans>ADR: {playerAdr}</Trans>
            </p>
          </div>
        </div>

        <nav className="flex flex-wrap items-center gap-x-10 justify-self-center rounded-12 bg-gray-100/80 px-12 py-8">
          <button
            type="button"
            aria-label={t`Previous player`}
            onClick={() => stepPlayer(-1)}
            className="flex size-32 cursor-pointer items-center justify-center rounded-8 text-gray-800 transition-colors duration-85 hover:bg-gray-200 hover:text-gray-900"
          >
            <LeftArrowIcon height={16} />
          </button>
          {teams.map((team, index) => {
            const isSecondTeam = index === 1;
            const name = <p className="text-body-strong whitespace-nowrap text-gray-900">{team.name}</p>;
            const score = (
              <p className={clsx('text-title tabular-nums', getTeamScoreClassName(team.score, team.oppositeScore))}>
                {team.score}
              </p>
            );

            return (
              <div key={team.name} className="flex items-center gap-x-10">
                {isSecondTeam && <p className="-mx-4 text-subtitle text-gray-500">:</p>}
                {isSecondTeam ? score : name}
                <div className="flex items-center gap-x-4">
                  {team.players.map((teamPlayer) => {
                    const isActive = teamPlayer.steamId === selectedPlayer.steamId;
                    return (
                      <Tooltip key={teamPlayer.steamId} content={<PlayerTooltip player={teamPlayer} />} delay={100}>
                        <button
                          type="button"
                          onClick={() => setSelectedSteamId(teamPlayer.steamId)}
                          className={clsx(
                            'flex cursor-pointer flex-col items-center rounded-6 pb-4 transition-all duration-85',
                            isActive ? 'opacity-100' : 'opacity-55 hover:opacity-100',
                          )}
                        >
                          <div className="overflow-hidden rounded-6">
                            <Avatar
                              avatarUrl={teamPlayer.avatar}
                              playerName={teamPlayer.name}
                              playerColor={teamPlayer.color}
                              size={36}
                              showNameOnHover={false}
                            />
                          </div>
                          <span
                            className={clsx(
                              'mt-4 h-2 w-20 rounded-full transition-colors duration-85',
                              isActive ? 'bg-blue-600' : 'bg-transparent',
                            )}
                          />
                        </button>
                      </Tooltip>
                    );
                  })}
                </div>
                {isSecondTeam ? name : score}
              </div>
            );
          })}
          <button
            type="button"
            aria-label={t`Next player`}
            onClick={() => stepPlayer(1)}
            className="flex size-32 cursor-pointer items-center justify-center rounded-8 text-gray-800 transition-colors duration-85 hover:bg-gray-200 hover:text-gray-900"
          >
            <RightArrowIcon height={16} />
          </button>
        </nav>
      </section>

      <div className="grid grid-cols-1 items-start gap-16 xl:grid-cols-[1fr_360px]">
        <div className="flex min-w-0 flex-col gap-12">
          {rifles.length > 0 && <WeaponsTable title={t`Rifles`} weapons={rifles} />}
          {snipers.length > 0 && <WeaponsTable title={t`Snipers`} weapons={snipers} />}
          {pistols.length > 0 && <WeaponsTable title={t`Pistols`} weapons={pistols} />}
          {smgs.length > 0 && <WeaponsTable title={t`SMGs`} weapons={smgs} />}
          {machineGuns.length > 0 && <WeaponsTable title={t`Machine guns`} weapons={machineGuns} />}
          {melee.length > 0 && <WeaponsTable title={t`Melee`} weapons={melee} />}
          {!hasAnyWeapons && (
            <div className="rounded-12 bg-gray-75 p-24 text-center text-body text-gray-600">
              <Trans>No weapon damage recorded for this player.</Trans>
            </div>
          )}
        </div>

        <section className="flex flex-col gap-12 rounded-16 border border-gray-300/35 bg-gray-75 p-16 xl:sticky xl:top-16">
          <div className="flex items-center justify-center">
            <Body data={bodyData} width={170} />
          </div>
          <div className="flex flex-col">
            <div className="grid grid-cols-[minmax(68px,1fr)_56px_64px_56px] gap-8 border-b border-b-gray-300 pb-8 text-caption whitespace-nowrap text-gray-600">
              <span />
              <span className="text-right">
                <Trans>Damage</Trans>
              </span>
              <span className="text-right">
                <Trans>Hits</Trans>
              </span>
              <span className="text-right">
                <Trans>Kills</Trans>
              </span>
            </div>
            <HitGroupStats text={<Trans>Head</Trans>} value={bodyData.head} />
            <HitGroupStats text={<Trans>Neck</Trans>} value={bodyData.neck} />
            <HitGroupStats text={<Trans>Chest</Trans>} value={bodyData.chest} />
            <HitGroupStats text={<Trans>Stomach</Trans>} value={bodyData.stomach} />
            <HitGroupStats text={<Trans>Left arm</Trans>} value={bodyData.leftArm} />
            <HitGroupStats text={<Trans>Right arm</Trans>} value={bodyData.rightArm} />
            <HitGroupStats text={<Trans>Left leg</Trans>} value={bodyData.leftLeg} />
            <HitGroupStats text={<Trans>Right leg</Trans>} value={bodyData.rightLeg} />
          </div>
        </section>
      </div>
    </div>
  );
}
