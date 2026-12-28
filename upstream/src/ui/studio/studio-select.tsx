import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Plural, Trans } from '@lingui/react/macro';
import clsx from 'clsx';
import { Game } from 'csdm/common/types/counter-strike';
import type { Match } from 'csdm/common/types/match';
import type { MatchTable } from 'csdm/common/types/match-table';
import type { StudioMatchSelection, StudioRequest } from 'csdm/server/handlers/renderer-process/video/studio-handler';
import { RendererClientMessageName } from 'csdm/server/messages/renderer-client-message-name';
import { Button, ButtonVariant } from 'csdm/ui/components/buttons/button';
import { Checkbox } from 'csdm/ui/components/inputs/checkbox';
import { Select } from 'csdm/ui/components/inputs/select';
import { useWebSocketClient } from 'csdm/ui/hooks/use-web-socket-client';
import { useGetMapThumbnailSrc } from 'csdm/ui/maps/use-get-map-thumbnail-src';
import { useGetDemoSourceName } from 'csdm/ui/demos/use-demo-sources';
import { useGetGameModeTranslation } from 'csdm/ui/hooks/use-get-game-mode-translation';
import { useMatches } from 'csdm/ui/matches/use-matches';
import { RoutePath } from 'csdm/ui/routes-paths';
import { buildMatchStudioPreview } from './studio-preview';
import { DurationLabel } from './studio-shared';

type ModeOption = NonNullable<StudioRequest['mode']>;

type SelectedMatchState = {
  checksum: string;
  mapName: string;
  steamId: string;
  playerName: string;
  mode: ModeOption;
  minimum: number;
  victim: boolean;
  rounds: number[];
  segmentCount: number;
  estimatedSeconds: number;
};

let cachedSelectMatches: MatchTable[] | undefined;
const cachedSelectMatchByChecksum = new Map<string, Match>();

export function StudioSelect() {
  const client = useWebSocketClient();
  const navigate = useNavigate();
  const getMapThumbnailSrc = useGetMapThumbnailSrc();
  const getDemoSourceName = useGetDemoSourceName();
  const getGameModeTranslation = useGetGameModeTranslation();

  const storeMatches = useMatches();
  const initialMatches = useMemo(() => {
    if (cachedSelectMatches) return cachedSelectMatches;
    const cs2 = storeMatches.filter((m) => m.game === Game.CS2);
    return cs2.length > 0 ? cs2.toSorted((a, b) => b.date.localeCompare(a.date)) : undefined;
  }, [storeMatches]);

  const [matches, setMatches] = useState<MatchTable[] | undefined>(initialMatches);
  const [selectedChecksum, setSelectedChecksum] = useState<string | undefined>(initialMatches?.[0]?.checksum);
  const [match, setMatch] = useState<Match | undefined>(
    initialMatches?.[0] ? cachedSelectMatchByChecksum.get(initialMatches[0].checksum) : undefined,
  );
  const [loadingMatch, setLoadingMatch] = useState(false);

  const [player, setPlayer] = useState<string>();
  const [mode, setMode] = useState<ModeOption>('kill_compilation');
  const [minimum, setMinimum] = useState(2);
  const [victim, setVictim] = useState(false);

  // Cross-demo selection map keyed by `${checksum}:${steamId}:${mode}` — default empty (nothing pre-selected!)
  const [selectionsMap, setSelectionsMap] = useState<Record<string, SelectedMatchState>>({});

  const [pending, setPending] = useState(false);
  const [error, setError] = useState<React.ReactNode>();

  useEffect(() => {
    let cancelled = false;
    void client
      .send({
        name: RendererClientMessageName.FetchMatchesTable,
        payload: {
          games: [Game.CS2],
          demoSources: [],
          demoTypes: [],
          gameModes: [],
          ranking: 'all',
          tagIds: [],
          maxRounds: [],
          startDate: undefined,
          endDate: undefined,
        },
      })
      .then((result) => {
        if (cancelled) return;
        const sorted = result.toSorted((a, b) => b.date.localeCompare(a.date));
        cachedSelectMatches = sorted;
        setMatches(sorted);
        if (sorted.length > 0) {
          setSelectedChecksum((previous) => previous ?? sorted[0].checksum);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMatches([]);
          setError(<Trans>Could not load analyzed CS2 matches.</Trans>);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [client]);

  useEffect(() => {
    if (!selectedChecksum) return;
    const cached = cachedSelectMatchByChecksum.get(selectedChecksum);
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cached) {
        setMatch(cached);
        setLoadingMatch(false);
        return;
      }
      setLoadingMatch(true);
      setError(undefined);
      void client
        .send({
          name: RendererClientMessageName.FetchMatchByChecksum,
          payload: selectedChecksum,
        })
        .then((result) => {
          if (cancelled) return;
          cachedSelectMatchByChecksum.set(selectedChecksum, result);
          setMatch(result);
        })
        .catch(() => {
          if (!cancelled) {
            setError(<Trans>Could not load match details.</Trans>);
          }
        })
        .finally(() => {
          if (!cancelled) {
            setLoadingMatch(false);
          }
        });
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [client, selectedChecksum]);

  const players = useMemo(() => {
    if (!match) return [];
    return match.players.filter((item) => /^\d{17}$/.test(item.steamId)).toSorted((a, b) => b.killCount - a.killCount);
  }, [match]);

  const selectedPlayer = players.find(({ steamId }) => steamId === player) ?? players[0];

  const roundPreviews = useMemo(() => {
    if (!match || !selectedPlayer) return [];
    const effectiveMin = mode === 'highlight' ? minimum : 1;
    return buildMatchStudioPreview(match, selectedPlayer.steamId, effectiveMin, victim && mode !== 'death_compilation');
  }, [match, selectedPlayer, mode, minimum, victim]);

  const currentSelectionKey = match && selectedPlayer ? `${match.checksum}:${selectedPlayer.steamId}:${mode}` : '';
  const currentSelectedRounds = useMemo(() => {
    const entry = selectionsMap[currentSelectionKey];
    return new Set(entry?.rounds ?? []);
  }, [selectionsMap, currentSelectionKey]);

  const allSelections = useMemo(() => Object.values(selectionsMap), [selectionsMap]);
  const selectedMatchCount = useMemo(() => new Set(allSelections.map((s) => s.checksum)).size, [allSelections]);
  const totalSelectedRounds = useMemo(
    () => allSelections.reduce((sum, s) => sum + s.rounds.length, 0),
    [allSelections],
  );
  const totalSelectedSegments = useMemo(
    () => allSelections.reduce((sum, s) => sum + s.segmentCount, 0),
    [allSelections],
  );
  const totalSelectedSeconds = useMemo(
    () => allSelections.reduce((sum, s) => sum + s.estimatedSeconds, 0),
    [allSelections],
  );

  const selectedCountByChecksum = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of allSelections) {
      map.set(item.checksum, (map.get(item.checksum) ?? 0) + item.rounds.length);
    }
    return map;
  }, [allSelections]);

  function updateCurrentRounds(nextRoundNumbers: number[]) {
    if (!match || !selectedPlayer || !currentSelectionKey) return;
    const roundSet = new Set(nextRoundNumbers);
    const chosen = roundPreviews.filter((item) => roundSet.has(item.roundNumber));
    setSelectionsMap((previous) => {
      const next = { ...previous };
      if (chosen.length === 0) {
        delete next[currentSelectionKey];
        return next;
      }
      next[currentSelectionKey] = {
        checksum: match.checksum,
        mapName: match.mapName,
        steamId: selectedPlayer.steamId,
        playerName: selectedPlayer.name,
        mode,
        minimum,
        victim: victim && mode !== 'death_compilation',
        rounds: chosen.map((item) => item.roundNumber),
        segmentCount: chosen.reduce((sum, item) => sum + item.totalSegments, 0),
        estimatedSeconds: chosen.reduce((sum, item) => sum + item.estimatedSeconds, 0),
      };
      return next;
    });
  }

  function toggleRound(roundNumber: number) {
    const next = new Set(currentSelectedRounds);
    if (next.has(roundNumber)) {
      next.delete(roundNumber);
    } else {
      next.add(roundNumber);
    }
    updateCurrentRounds([...next]);
  }

  async function submitToQueue() {
    if (pending || allSelections.length === 0) return;
    const selections: StudioMatchSelection[] = allSelections.map((item) => ({
      checksum: item.checksum,
      steamId: item.steamId,
      mode: item.mode,
      minimum: item.minimum,
      victim: item.victim,
      rounds: item.rounds,
    }));

    setPending(true);
    setError(undefined);
    try {
      const first = selections[0];
      const result = await client.send({
        name: RendererClientMessageName.PlanStudio,
        payload: {
          checksums: [...new Set(selections.map((s) => s.checksum))],
          steamId: first.steamId,
          preset: 'clean',
          mode: first.mode,
          minimum: first.minimum,
          victim: first.victim,
          rounds: first.rounds,
          selections,
        },
      });
      if ('error' in result) {
        setError(
          result.error === 'no-clips' ? (
            <Trans>No clips match this selection. Try a lower kill threshold.</Trans>
          ) : result.error === 'queue-limit' ? (
            <Trans>Too many clips in a single plan. Deselect some rounds and try again.</Trans>
          ) : (
            <Trans>The recording plan could not be created. Check the selection and try again.</Trans>
          ),
        );
        return;
      }
      setSelectionsMap({});
      await navigate({ pathname: RoutePath.Studio, search: new URLSearchParams({ job: result.id }).toString() });
    } catch {
      setError(<Trans>Could not connect to the recording planner. Check the Studio runtime.</Trans>);
    } finally {
      setPending(false);
    }
  }

  const playerKills = selectedPlayer?.killCount ?? 0;
  const playerDeaths = selectedPlayer?.deathCount ?? 0;
  const playerAssists = selectedPlayer?.assistCount ?? 0;
  const playerAdr = selectedPlayer ? Math.round(selectedPlayer.averageDamagePerRound) : 0;
  const playerHsPercent = selectedPlayer ? Math.round(selectedPlayer.headshotPercentage) : 0;
  const currentSelectedCount = currentSelectedRounds.size;
  const totalCount = roundPreviews.length;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-gray-50 p-16">
      <header className="mb-12 flex flex-wrap items-baseline justify-between gap-12">
        <div className="flex flex-wrap items-baseline gap-12">
          <h1 className="text-subtitle text-gray-900">
            <Trans>Clip selector</Trans>
          </h1>
          <p className="text-caption text-gray-600">
            <Trans>
              Click any round across one or multiple CS2 demos to select clips, then build the recording queue below.
            </Trans>
          </p>
        </div>
      </header>

      {error && (
        <p role="alert" className="mb-12 text-caption text-red-600">
          {error}
        </p>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-16 lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="flex min-h-0 flex-col rounded-12 bg-gray-75 p-12">
          <h2 className="mb-8 px-4 text-body-strong text-gray-900">
            <Trans>Analyzed CS2 matches</Trans>
          </h2>
          {matches === undefined ? (
            <p className="p-8 text-caption text-gray-600">
              <Trans>Loading matches…</Trans>
            </p>
          ) : matches.length === 0 ? (
            <p className="p-8 text-caption text-gray-600">
              <Trans>No analyzed CS2 matches yet. Download and analyze a demo first.</Trans>
            </p>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto pr-4">
              {matches.map((item) => {
                const isSelected = item.checksum === selectedChecksum;
                const chosenRoundsForMatch = selectedCountByChecksum.get(item.checksum) ?? 0;
                return (
                  <button
                    key={item.checksum}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedChecksum(item.checksum)}
                    className={clsx(
                      'flex w-full cursor-pointer items-center gap-10 rounded-8 p-8 text-left transition-colors duration-85',
                      isSelected ? 'bg-blue-600/12 text-blue-600' : 'bg-gray-100/70 text-gray-900 hover:bg-gray-200/70',
                    )}
                  >
                    <img
                      src={getMapThumbnailSrc(item.mapName, item.game)}
                      alt={item.mapName}
                      className="h-40 shrink-0 rounded-6 object-cover"
                      style={{ width: 64 }}
                    />
                    <div className="flex min-w-0 flex-1 flex-col gap-4">
                      <div className="flex items-center justify-between gap-8">
                        <span className="truncate text-body-strong">{item.mapName}</span>
                        <span className="shrink-0 text-body-strong tabular-nums">
                          {item.teamAScore}:{item.teamBScore}
                        </span>
                      </div>
                      <div className="flex items-center gap-4 text-caption text-gray-600">
                        <span className="rounded-4 bg-gray-200 px-4 py-px text-gray-800">
                          {getDemoSourceName(item.source)}
                        </span>
                        <span className="truncate">{getGameModeTranslation(item.gameMode)}</span>
                        {chosenRoundsForMatch > 0 && (
                          <span className="ml-auto shrink-0 rounded-4 bg-blue-600 px-4 py-px text-white tabular-nums">
                            {chosenRoundsForMatch}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-8 text-caption text-gray-500 tabular-nums">
                        <span>{item.date.slice(0, 10)}</span>
                        <span>
                          <DurationLabel seconds={item.duration} />
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        <section className="flex min-h-0 flex-col gap-12">
          {loadingMatch || !match ? (
            <div className="flex flex-1 items-center justify-center rounded-12 bg-gray-75 p-24">
              <p className="text-caption text-gray-600">
                {loadingMatch ? <Trans>Loading match rounds…</Trans> : <Trans>Select a CS2 match to start.</Trans>}
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-12 rounded-12 bg-gray-75 p-16">
                <div className="flex flex-wrap items-center justify-between gap-12">
                  <div className="flex flex-wrap items-center gap-12">
                    <Select
                      label={<Trans>Player viewpoint</Trans>}
                      value={selectedPlayer?.steamId}
                      options={players.map(({ steamId, name, killCount, deathCount }) => ({
                        value: steamId,
                        label: `${name} (${killCount}/${deathCount})`,
                      }))}
                      onChange={(value) => setPlayer(value)}
                      isDisabled={!players.length || pending}
                    />
                    {selectedPlayer && (
                      <div className="flex flex-wrap items-center gap-8 text-caption tabular-nums">
                        <span className="rounded-6 bg-gray-100 px-8 py-4 text-gray-800">
                          <Trans>
                            K/D/A {playerKills}/{playerDeaths}/{playerAssists}
                          </Trans>
                        </span>
                        <span className="rounded-6 bg-gray-100 px-8 py-4 text-gray-800">
                          <Trans>ADR {playerAdr}</Trans>
                        </span>
                        <span className="rounded-6 bg-gray-100 px-8 py-4 text-gray-800">
                          <Trans>HS {playerHsPercent}%</Trans>
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-12 border-t border-t-gray-200 pt-12">
                  <div className="flex flex-wrap items-center gap-16">
                    <div className="flex items-center gap-8">
                      <span className="text-caption text-gray-600">
                        <Trans>Recording mode</Trans>
                      </span>
                      <div className="flex items-center gap-4 rounded-8 bg-gray-100 p-4">
                        {(
                          [
                            { value: 'kill_compilation', label: <Trans>All kills compilation</Trans> },
                            { value: 'highlight', label: <Trans>Highlight rounds</Trans> },
                            { value: 'death_compilation', label: <Trans>Deaths compilation</Trans> },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            disabled={pending}
                            onClick={() => setMode(opt.value)}
                            className={clsx(
                              'cursor-pointer rounded-6 px-10 py-4 text-caption transition-colors duration-85 disabled:opacity-50',
                              mode === opt.value ? 'bg-blue-600 text-white' : 'text-gray-700 hover:bg-gray-200',
                            )}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {mode === 'highlight' && (
                      <div className="flex items-center gap-8">
                        <span className="text-caption text-gray-600">
                          <Trans>Minimum kills</Trans>
                        </span>
                        <div className="flex items-center gap-4 rounded-8 bg-gray-100 p-4">
                          {[1, 2, 3, 4, 5].map((value) => (
                            <button
                              key={value}
                              type="button"
                              disabled={pending}
                              onClick={() => setMinimum(value)}
                              className={clsx(
                                'cursor-pointer rounded-6 px-10 py-4 text-caption tabular-nums transition-colors duration-85 disabled:opacity-50',
                                minimum === value ? 'bg-blue-600 text-white' : 'text-gray-700 hover:bg-gray-200',
                              )}
                            >
                              <Trans>{value}K+</Trans>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {mode !== 'death_compilation' && (
                    <Checkbox
                      label={<Trans>Include victim viewpoints</Trans>}
                      isChecked={victim}
                      onChange={(event) => setVictim(event.target.checked)}
                      isDisabled={pending}
                    />
                  )}
                </div>
              </div>

              <div className="flex min-h-0 flex-1 flex-col gap-12 rounded-12 bg-gray-75 p-16">
                <div className="flex flex-wrap items-center justify-between gap-8">
                  <div>
                    <h2 className="text-body-strong text-gray-900">
                      <Trans>Clips to record</Trans>
                    </h2>
                    <p className="text-caption text-gray-600 tabular-nums">
                      <Trans>
                        {currentSelectedCount} of {totalCount} rounds selected in this match
                      </Trans>
                    </p>
                  </div>
                  {roundPreviews.length > 0 && (
                    <div className="flex items-center gap-8">
                      <Button
                        isDisabled={pending || currentSelectedCount === roundPreviews.length}
                        onClick={() => updateCurrentRounds(roundPreviews.map((item) => item.roundNumber))}
                      >
                        <Trans>Select all</Trans>
                      </Button>
                      <Button
                        isDisabled={pending || currentSelectedCount === 0}
                        onClick={() => updateCurrentRounds([])}
                      >
                        <Trans>Clear</Trans>
                      </Button>
                    </div>
                  )}
                </div>

                {roundPreviews.length === 0 ? (
                  <p className="py-16 text-caption text-gray-600">
                    <Trans>
                      No rounds match this kill threshold. Lower the minimum kills per round to preview clips.
                    </Trans>
                  </p>
                ) : (
                  <ul className="flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto pr-4">
                    {roundPreviews.map((item) => {
                      const {
                        roundNumber,
                        kills,
                        headshots,
                        totalSegments: roundSegments,
                        estimatedSeconds,
                        clutchOpponents,
                      } = item;
                      const isSelected = currentSelectedRounds.has(roundNumber);
                      const isMajorHighlight = kills >= 3 || clutchOpponents !== undefined;
                      const isMultiKill = kills >= 2;
                      return (
                        <li
                          key={roundNumber}
                          onClick={() => !pending && toggleRound(roundNumber)}
                          className={clsx(
                            'flex cursor-pointer flex-col gap-8 rounded-8 border-l-2 px-12 py-10 transition-colors duration-85',
                            isSelected
                              ? 'border-l-blue-600 bg-blue-600/12'
                              : isMajorHighlight
                                ? 'border-l-orange-500 bg-orange-400/8 hover:bg-orange-400/14'
                                : isMultiKill
                                  ? 'border-l-blue-500/70 bg-gray-100/80 hover:bg-gray-200/70'
                                  : 'border-l-transparent bg-gray-100/80 hover:bg-gray-200/70',
                          )}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-12">
                            <div className="flex flex-wrap items-center gap-8">
                              <span
                                className={clsx(
                                  'flex size-16 shrink-0 items-center justify-center rounded-4 text-caption',
                                  isSelected ? 'bg-blue-600 text-white' : 'bg-gray-300 text-transparent',
                                )}
                                aria-hidden="true"
                              >
                                ✓
                              </span>
                              <span className="text-body-strong text-gray-900">
                                <Trans>Round {roundNumber}</Trans>
                              </span>
                              {kills >= 5 ? (
                                <span className="rounded-6 bg-orange-500 px-8 py-2 text-caption font-semibold text-white">
                                  <Trans>ACE highlight</Trans>
                                </span>
                              ) : kills >= 3 ? (
                                <span className="rounded-6 bg-orange-400/20 px-8 py-2 text-caption font-semibold text-orange-700 tabular-nums">
                                  <Trans>{kills}K highlight</Trans>
                                </span>
                              ) : kills === 2 ? (
                                <span className="rounded-6 bg-blue-600/15 px-8 py-2 text-caption font-semibold text-blue-600 tabular-nums">
                                  <Trans>2K highlight</Trans>
                                </span>
                              ) : null}
                              <span className="rounded-6 bg-blue-600/12 px-8 py-2 text-caption text-blue-700 tabular-nums">
                                <Plural value={kills} one="# kill" other="# kills" />
                                {headshots > 0 && (
                                  <>
                                    {' '}
                                    <Trans>({headshots} HS)</Trans>
                                  </>
                                )}
                              </span>
                              {clutchOpponents !== undefined && (
                                <span className="rounded-6 bg-orange-400/15 px-8 py-2 text-caption text-orange-700">
                                  <Trans>1v{clutchOpponents} clutch</Trans>
                                </span>
                              )}
                              {item.hasNoScope && (
                                <span className="rounded-6 bg-gray-200 px-8 py-2 text-caption text-gray-800">
                                  <Trans>No-scope</Trans>
                                </span>
                              )}
                              {item.hasThroughSmoke && (
                                <span className="rounded-6 bg-gray-200 px-8 py-2 text-caption text-gray-800">
                                  <Trans>Through smoke</Trans>
                                </span>
                              )}
                              {item.hasWallbang && (
                                <span className="rounded-6 bg-gray-200 px-8 py-2 text-caption text-gray-800">
                                  <Trans>Wallbang</Trans>
                                </span>
                              )}
                              {item.hasBlinded && (
                                <span className="rounded-6 bg-gray-200 px-8 py-2 text-caption text-gray-800">
                                  <Trans>Blinded kill</Trans>
                                </span>
                              )}
                              <span className="rounded-6 bg-gray-75 px-8 py-2 text-caption text-gray-700">
                                {item.victimSegments > 0 ? (
                                  <Trans>Player + Victim POV</Trans>
                                ) : (
                                  <Trans>Player POV</Trans>
                                )}
                              </span>
                            </div>
                            <div className="flex shrink-0 items-center gap-12 text-caption text-gray-700 tabular-nums">
                              <span>
                                <Plural value={roundSegments} one="# segment" other="# segments" />
                              </span>
                              <span className="text-body-strong text-gray-900">
                                <DurationLabel seconds={estimatedSeconds} />
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-8 pl-24 text-caption text-gray-700">
                            {item.killDetails.map((detail, index) => (
                              <span
                                key={`${detail.tick}-${index}`}
                                className="inline-flex items-center gap-4 rounded-6 bg-gray-75 px-8 py-2"
                              >
                                <span className="text-gray-600">{detail.weaponName}</span>
                                {detail.victimName && <span className="text-gray-900">{detail.victimName}</span>}
                                {detail.isHeadshot && (
                                  <span className="text-red-600">
                                    <Trans>HS</Trans>
                                  </span>
                                )}
                              </span>
                            ))}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}

                <div className="flex flex-wrap items-center justify-between gap-12 border-t border-t-gray-200 pt-12">
                  <div className="text-caption text-gray-700 tabular-nums">
                    {totalSelectedRounds > 0 ? (
                      <>
                        <Trans>
                          Selected {totalSelectedRounds} rounds across {selectedMatchCount} matches ·{' '}
                          {totalSelectedSegments} segments · Est.
                        </Trans>{' '}
                        <DurationLabel seconds={totalSelectedSeconds} />
                      </>
                    ) : (
                      <Trans>Click rounds above to select clips for recording.</Trans>
                    )}
                  </div>
                  <div className="flex items-center gap-8">
                    {totalSelectedRounds > 0 && (
                      <Button isDisabled={pending} onClick={() => setSelectionsMap({})}>
                        <Trans>Clear all selected</Trans>
                      </Button>
                    )}
                    <Button
                      variant={ButtonVariant.Primary}
                      isDisabled={pending || totalSelectedRounds === 0}
                      onClick={submitToQueue}
                    >
                      {pending ? (
                        <Trans>Adding to queue…</Trans>
                      ) : (
                        <Trans>Create recording queue ({totalSelectedSegments})</Trans>
                      )}
                    </Button>
                  </div>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
