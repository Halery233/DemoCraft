import React, { useEffect, useState } from 'react';
import clsx from 'clsx';
import { WeaponName, type DemoSource } from 'csdm/common/types/counter-strike';
import { useDispatch } from 'csdm/ui/store/use-dispatch';
import {
  periodChanged,
  mapRemoved,
  mapSelected,
  playerRemoved,
  playerSelected,
  searchError,
  searchStart,
  searchSuccess,
  demoSourcesChanged,
  roundTagIdsChanged,
  matchTagIdsChanged,
  victimSelected,
  victimRemoved,
  weaponNamesChanged,
} from './search-actions';
import { useSearchState } from './use-search-state';
import { Button, ButtonVariant } from 'csdm/ui/components/buttons/button';
import { useWebSocketClient } from 'csdm/ui/hooks/use-web-socket-client';
import { RendererClientMessageName } from 'csdm/server/messages/renderer-client-message-name';
import type { ErrorCode } from 'csdm/common/error-code';
import { SearchPlayersInput } from './filters/search-players-input';
import { SearchResults } from './search-results';
import { Status } from 'csdm/common/types/status';
import { SearchEventInput } from './filters/search-event-input';
import { SearchMapsInput } from './filters/search-maps-input';
import { PeriodFilter } from 'csdm/ui/components/dropdown-filter/period-filter';
import { formatDate, type DateRange } from 'csdm/common/date/date-range';
import { SourcesFilter } from 'csdm/ui/components/dropdown-filter/sources-filter';
import type { PlayerResult } from 'csdm/common/types/search/player-result';
import { Trans } from '@lingui/react/macro';
import { TagsFilter } from '../components/dropdown-filter/tags-filter';
import { isCtrlOrCmdEvent } from '../keyboard/keyboard';
import { WeaponsFilter } from '../components/dropdown-filter/weapons-filter';
import { KillsFilter } from './filters/kills-filter';
import { SearchEvent } from 'csdm/common/types/search/search-event';

export function Search() {
  const dispatch = useDispatch();
  const client = useWebSocketClient();
  const {
    status,
    event,
    players,
    victims,
    mapNames,
    startDate,
    endDate,
    demoSources,
    roundTagIds,
    matchTagIds,
    weaponNames,
    headshot,
    noScope,
    wallbang,
    jump,
    throughSmoke,
    teamKill,
    collateralKill,
  } = useSearchState();
  const [showAdvanced, setShowAdvanced] = useState(false);
  const isLoading = status === Status.Loading;
  const isEventWithKills = event.toLowerCase().includes('kill');
  const canFilterOnVictims = isEventWithKills;
  const canFilterOnWeapons = isEventWithKills;
  const activeAdvancedCount =
    (canFilterOnWeapons && weaponNames.length > 0 ? 1 : 0) +
    (demoSources.length > 0 ? 1 : 0) +
    (matchTagIds.length > 0 ? 1 : 0) +
    (roundTagIds.length > 0 ? 1 : 0) +
    (startDate || endDate ? 1 : 0);
  const weapons = [
    WeaponName.Knife,
    WeaponName.Zeus,
    WeaponName.AK47,
    WeaponName.AUG,
    WeaponName.AWP,
    WeaponName.CZ75,
    WeaponName.Deagle,
    WeaponName.DualBerettas,
    WeaponName.Famas,
    WeaponName.FiveSeven,
    WeaponName.G3SG1,
    WeaponName.GalilAR,
    WeaponName.Glock,
    WeaponName.M249,
    WeaponName.M4A1,
    WeaponName.M4A4,
    WeaponName.MAG7,
    WeaponName.MP5,
    WeaponName.MP7,
    WeaponName.Mac10,
    WeaponName.Negev,
    WeaponName.Nova,
    WeaponName.P2000,
    WeaponName.P250,
    WeaponName.P90,
    WeaponName.PPBizon,
    WeaponName.Revolver,
    WeaponName.SG553,
    WeaponName.SawedOff,
    WeaponName.Scar20,
    WeaponName.Scout,
    WeaponName.Tec9,
    WeaponName.UMP45,
    WeaponName.USP,
    WeaponName.XM1014,
    WeaponName.Decoy,
    WeaponName.Flashbang,
    WeaponName.HEGrenade,
    WeaponName.Incendiary,
    WeaponName.Molotov,
    WeaponName.Smoke,
  ];

  const onPlayerSelected = (player: PlayerResult) => {
    dispatch(playerSelected({ player }));
  };

  const onPlayerRemoved = (player: PlayerResult) => {
    dispatch(playerRemoved({ steamId: player.steamId }));
  };

  const onVictimSelected = (victim: PlayerResult) => {
    dispatch(victimSelected({ victim }));
  };

  const onVictimRemoved = (victim: PlayerResult) => {
    dispatch(victimRemoved({ steamId: victim.steamId }));
  };

  const onMapSelected = (mapName: string) => {
    dispatch(mapSelected({ mapName }));
  };

  const onMapRemoved = (mapName: string) => {
    dispatch(mapRemoved({ mapName }));
  };

  const onDemoSourcesChanged = (demoSources: DemoSource[]) => {
    dispatch(demoSourcesChanged({ demoSources }));
  };

  const onRoundTagIdsChanged = (tagIds: string[]) => {
    dispatch(roundTagIdsChanged({ tagIds }));
  };

  const onMatchTagIdsChanged = (tagIds: string[]) => {
    dispatch(matchTagIdsChanged({ tagIds }));
  };

  const onWeaponNamesChanged = (weaponNames: WeaponName[]) => {
    dispatch(weaponNamesChanged({ weaponNames }));
  };

  const search = async () => {
    try {
      dispatch(searchStart());
      const steamIds = players.map((player) => player.steamId);
      const victimSteamIds = victims.map((victim) => victim.steamId);
      const result = await client.send({
        name: RendererClientMessageName.SearchEvent,
        payload: {
          event,
          steamIds,
          mapNames,
          weaponNames,
          startDate,
          endDate,
          demoSources,
          roundTagIds,
          matchTagIds,
          victimSteamIds,
          headshot,
          noScope,
          wallbang,
          jump,
          throughSmoke,
          teamKill,
          collateralKill,
        },
      });

      dispatch(searchSuccess({ result }));
    } catch (errorCode) {
      dispatch(searchError({ errorCode: errorCode as ErrorCode }));
    }
  };

  const onPeriodChange = (range: DateRange | undefined) => {
    const startDate = formatDate(range?.from);
    const endDate = formatDate(range?.to);
    dispatch(periodChanged({ startDate, endDate }));
  };

  useEffect(() => {
    const onKeyDown = async (e: KeyboardEvent) => {
      if (e.key === 'Enter' && isCtrlOrCmdEvent(e)) {
        await search();
      }
    };

    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  });

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-[1440px] flex-1 flex-col gap-16 overflow-hidden px-24 pt-8 pb-20">
      <section className="flex shrink-0 flex-col gap-12 rounded-20 border border-gray-300/30 bg-gray-75 p-20">
        <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12">
          <div className="lg:col-span-3">
            <SearchEventInput />
          </div>
          <div className={canFilterOnVictims ? 'lg:col-span-3' : 'lg:col-span-4'}>
            <SearchPlayersInput
              isDisabled={isLoading}
              selectedPlayers={players}
              onPlayerSelected={onPlayerSelected}
              onPlayerRemoved={onPlayerRemoved}
            />
          </div>
          {canFilterOnVictims && (
            <div className="lg:col-span-2">
              <SearchPlayersInput
                label={<Trans context="Input label">Victims</Trans>}
                isDisabled={isLoading}
                selectedPlayers={victims}
                onPlayerSelected={onVictimSelected}
                onPlayerRemoved={onVictimRemoved}
              />
            </div>
          )}
          <div className={canFilterOnVictims ? 'lg:col-span-2' : 'lg:col-span-3'}>
            <div className="flex flex-col gap-y-8">
              <Trans context="Input label">Maps</Trans>
              <SearchMapsInput
                isDisabled={isLoading}
                selectedMaps={mapNames}
                onMapSelected={onMapSelected}
                onMapRemoved={onMapRemoved}
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-8 self-end lg:col-span-2">
            <button
              type="button"
              onClick={() => setShowAdvanced((prev) => !prev)}
              className={clsx(
                'flex h-32 cursor-pointer items-center gap-4 rounded-full border px-12 text-caption font-medium transition-all duration-85 focus-visible:outline-2 focus-visible:outline-blue-500 active:scale-[0.98]',
                showAdvanced || activeAdvancedCount > 0
                  ? 'border-blue-500/35 bg-blue-500/15 text-blue-400'
                  : 'border-gray-300/60 bg-gray-100 text-gray-800 hover:bg-gray-200 hover:text-gray-900',
              )}
            >
              <Trans>More filters</Trans>
              {activeAdvancedCount > 0 && <span className="tabular-nums">({activeAdvancedCount})</span>}
            </button>
            <Button variant={ButtonVariant.Primary} onClick={search} isDisabled={isLoading}>
              <Trans context="Button">Search</Trans>
            </Button>
          </div>
        </div>

        {event === SearchEvent.Kills && (
          <div className="border-t border-gray-200 pt-10">
            <KillsFilter isVisible={true} />
          </div>
        )}

        {showAdvanced && (
          <div className="grid max-h-[340px] grid-cols-1 gap-16 overflow-y-auto border-t border-gray-200 pt-12 xl:grid-cols-3">
            <div className="flex flex-col gap-12">
              {canFilterOnWeapons && (
                <WeaponsFilter
                  weapons={weapons}
                  selectedWeapons={weaponNames}
                  hasActiveFilter={weaponNames.length > 0}
                  onChange={onWeaponNamesChanged}
                />
              )}
              <SourcesFilter
                selectedSources={demoSources}
                onChange={onDemoSourcesChanged}
                hasActiveFilter={demoSources.length > 0}
              />
            </div>
            <div className="flex flex-col gap-12">
              <TagsFilter
                selectedTagIds={matchTagIds}
                onChange={onMatchTagIdsChanged}
                hasActiveFilter={matchTagIds.length > 0}
              />
              <TagsFilter
                selectedTagIds={roundTagIds}
                onChange={onRoundTagIdsChanged}
                hasActiveFilter={roundTagIds.length > 0}
                title={<Trans context="Round tags filter label">Round tags</Trans>}
              />
            </div>
            <div className="flex flex-col gap-8">
              <p className="text-caption text-gray-700">
                <Trans context="Input label">Period</Trans>
              </p>
              <PeriodFilter
                isDisabled={isLoading}
                startDate={startDate}
                endDate={endDate}
                onRangeChange={onPeriodChange}
                showFilterIndicator={false}
              />
            </div>
          </div>
        )}
      </section>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <SearchResults />
      </div>
    </div>
  );
}
