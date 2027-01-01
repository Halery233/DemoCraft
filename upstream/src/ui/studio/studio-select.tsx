import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Plural, Trans, useLingui } from '@lingui/react/macro';
import clsx from 'clsx';
import { Game } from 'csdm/common/types/counter-strike';
import type { Match } from 'csdm/common/types/match';
import type { MatchTable } from 'csdm/common/types/match-table';
import type { StudioMatchSelection } from 'csdm/server/handlers/renderer-process/video/studio-handler';
import { RendererClientMessageName } from 'csdm/server/messages/renderer-client-message-name';
import { useActivePlayerIdentity } from 'csdm/ui/hooks/use-active-player-identity';
import { useFormatDate } from 'csdm/ui/hooks/use-format-date';
import { Button } from 'csdm/ui/components/buttons/button';
import { Select } from 'csdm/ui/components/inputs/select';
import { useWebSocketClient } from 'csdm/ui/hooks/use-web-socket-client';
import { useGetMapThumbnailSrc } from 'csdm/ui/maps/use-get-map-thumbnail-src';
import { useGetDemoSourceName } from 'csdm/ui/demos/use-demo-sources';
import { useGetGameModeTranslation } from 'csdm/ui/hooks/use-get-game-mode-translation';
import { useMatches } from 'csdm/ui/matches/use-matches';
import { RoutePath } from 'csdm/ui/routes-paths';
import { buildMatchStudioPreview } from './studio-preview';
import {
  clearSelections,
  createSelection,
  getSelectionKey,
  updateSelectionDraft,
  useSelectionDraft,
  verifySelectionDraft,
  type StudioMode,
} from './studio-selection-draft';
import { DurationLabel } from './studio-shared';
import { StudioSelectionDrawer } from './studio-selection-drawer';

const previewColumnsKey = 'democraft.studio.previewColumns';

function readPreviewColumns() {
  try {
    return window.localStorage.getItem(previewColumnsKey) === '2' ? 2 : 1;
  } catch {
    return 1;
  }
}

let cachedSelectMatches: MatchTable[] | undefined;
const cachedSelectMatchByChecksum = new Map<string, Match>();
const maxCachedSelectMatches = 8;

type MatchCardProps = {
  item: MatchTable;
  date: string;
  activeCard: React.RefObject<HTMLButtonElement | null>;
  isSelected: boolean;
  pending: boolean;
  chosenRoundsForMatch: number;
  onSelect: (checksum: string) => void;
};

const MatchCard = React.memo(function MatchCard({
  item,
  date,
  activeCard,
  isSelected,
  pending,
  chosenRoundsForMatch,
  onSelect,
}: MatchCardProps) {
  const getMapThumbnailSrc = useGetMapThumbnailSrc();
  const getGameModeTranslation = useGetGameModeTranslation();
  const getDemoSourceName = useGetDemoSourceName();
  const gameMode = getGameModeTranslation(item.gameMode);
  const duration = Math.max(0, Math.round(item.duration));
  return (
    <button
      title={[date, gameMode].join(' · ')}
      ref={isSelected ? activeCard : undefined}
      disabled={pending}
      type="button"
      aria-pressed={isSelected}
      onClick={() => onSelect(item.checksum)}
      className={clsx(
        'flex w-studio-library shrink-0 cursor-pointer items-center gap-10 overflow-hidden rounded-12 border p-8 text-left text-gray-900 transition-colors duration-85 focus-visible:-outline-offset-2 focus-visible:outline-blue-500 md:w-full',
        isSelected ? 'border-blue-500/60 bg-blue-500/10' : 'border-transparent hover:bg-gray-100',
      )}
    >
      <span className="relative size-48 shrink-0 overflow-hidden rounded-8 xl:aspect-video xl:w-auto">
        <img
          src={getMapThumbnailSrc(item.mapName, item.game)}
          alt=""
          loading="lazy"
          className="size-full object-cover"
        />
        <span className="absolute inset-x-0 bottom-0 bg-black/70 text-center text-caption text-white tabular-nums">
          {Math.floor(duration / 60)}:{String(duration % 60).padStart(2, '0')}
        </span>
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="flex items-center justify-between gap-8">
          <span className="truncate text-body-strong">{item.mapName}</span>
          <span className="shrink-0 text-body-strong tabular-nums">
            {item.teamAScore}:{item.teamBScore}
          </span>
        </div>
        <div className="flex items-center gap-4 text-caption text-gray-700">
          <span className="truncate rounded-full bg-gray-200 px-8 py-px text-gray-800">
            {getDemoSourceName(item.source)}
          </span>
          <span className="truncate">{gameMode}</span>
          {chosenRoundsForMatch > 0 && (
            <span className="ml-auto shrink-0 rounded-full bg-blue-500/20 px-8 py-px font-semibold text-blue-700 tabular-nums dark:text-blue-400">
              {chosenRoundsForMatch}
            </span>
          )}
        </div>
        <span className="truncate text-caption text-gray-700 tabular-nums">{date}</span>
      </div>
    </button>
  );
});

export function StudioSelect() {
  const [params] = useSearchParams();
  const initialChecksum = params.get('match') ?? undefined;
  const initialPlayer = params.get('player') ?? undefined;
  const { steamId: activeSteamId } = useActivePlayerIdentity();
  const { t } = useLingui();
  const formatDate = useFormatDate();
  const [query, setQuery] = useState('');
  const activeCard = useRef<HTMLButtonElement>(null);
  const client = useWebSocketClient();
  const navigate = useNavigate();
  const getDemoSourceName = useGetDemoSourceName();

  const storeMatches = useMatches();
  const initialMatches = useMemo(() => {
    if (cachedSelectMatches) return cachedSelectMatches;
    const cs2 = storeMatches.filter((m) => m.game === Game.CS2);
    return cs2.length > 0 ? cs2.toSorted((a, b) => b.date.localeCompare(a.date)) : undefined;
  }, [storeMatches]);

  const [matches, setMatches] = useState<MatchTable[] | undefined>(initialMatches);
  const [selectedChecksum, setSelectedChecksum] = useState(initialChecksum ?? initialMatches?.[0]?.checksum);
  const [loadedMatch, setLoadedMatch] = useState(() =>
    selectedChecksum ? cachedSelectMatchByChecksum.get(selectedChecksum) : undefined,
  );
  const match = loadedMatch?.checksum === selectedChecksum ? loadedMatch : undefined;
  const [loadingMatch, setLoadingMatch] = useState(false);

  const [player, setPlayer] = useState(initialPlayer);
  const [mode, setMode] = useState<StudioMode>('kill_compilation');
  const [previewColumns, setPreviewColumns] = useState<1 | 2>(readPreviewColumns);

  function changePreviewColumns(columns: 1 | 2) {
    setPreviewColumns(columns);
    try {
      window.localStorage.setItem(previewColumnsKey, String(columns));
    } catch {
      // Keep the selected layout even if local storage is unavailable.
    }
  }

  // Clips picked across matches, kept when leaving the page or restarting the app.
  const { selections: selectionsMap, minimums } = useSelectionDraft();
  const [skippedSelections, setSkippedSelections] = useState<string[]>([]);

  const [drawerOpen, setDrawerOpen] = useState(false);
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
        setSelectedChecksum((previous) => {
          if (sorted.some((item) => item.checksum === previous)) return previous;
          return initialChecksum ? undefined : sorted[0]?.checksum;
        });
        void verifySelectionDraft({
          checksums: new Set(sorted.map((item) => item.checksum)),
          loadMatch: async (checksum) => {
            const cached = cachedSelectMatchByChecksum.get(checksum);
            if (cached) return cached;
            const loaded = await client.send({
              name: RendererClientMessageName.FetchMatchByChecksum,
              payload: checksum,
            });
            if (cachedSelectMatchByChecksum.size < maxCachedSelectMatches) {
              cachedSelectMatchByChecksum.set(checksum, loaded);
            }
            return loaded;
          },
          isCancelled: () => cancelled,
          onSkipped: ({ mapName, playerName }) => {
            setSkippedSelections((previous) => [...new Set([...previous, `${mapName} · ${playerName}`])]);
          },
        });
      })
      .catch(() => {
        if (!cancelled) {
          setMatches([]);
          setSelectedChecksum(undefined);
          setError(<Trans>Could not load analyzed CS2 matches.</Trans>);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [client, initialChecksum]);

  const datedMatches = useMemo(
    () => matches?.map((item) => ({ item, date: formatDate(item.date) })),
    [matches, formatDate],
  );
  const visibleMatches = useMemo(() => {
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return datedMatches;
    return datedMatches?.filter(({ item, date }) => {
      const text = [
        item.mapName,
        getDemoSourceName(item.source),
        date,
        item.date.slice(0, 10),
        ...item.players.map((p) => p.name),
      ]
        .join(' ')
        .toLowerCase();
      return terms.every((term) => text.includes(term));
    });
  }, [datedMatches, query, getDemoSourceName]);

  useEffect(() => {
    activeCard.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selectedChecksum, matches, query]);

  useEffect(() => {
    if (!selectedChecksum) return;
    const cached = cachedSelectMatchByChecksum.get(selectedChecksum);
    let cancelled = false;
    const timer = setTimeout(() => {
      setError(undefined);
      if (cached) {
        setLoadedMatch(cached);
        setLoadingMatch(false);
        return;
      }
      setLoadingMatch(true);
      void client
        .send({
          name: RendererClientMessageName.FetchMatchByChecksum,
          payload: selectedChecksum,
        })
        .then((result) => {
          if (cancelled) return;
          cachedSelectMatchByChecksum.set(selectedChecksum, result);
          if (cachedSelectMatchByChecksum.size > maxCachedSelectMatches) {
            const oldest = cachedSelectMatchByChecksum.keys().next().value;
            if (oldest !== undefined) cachedSelectMatchByChecksum.delete(oldest);
          }
          setLoadedMatch(result);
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

  const selectedPlayer =
    players.find(({ steamId }) => steamId === player) ??
    players.find(({ steamId }) => steamId === activeSteamId) ??
    players[0];
  const deaths = mode === 'death_compilation';
  const allPreviews = useMemo(() => {
    if (!match || !selectedPlayer) return [];
    return buildMatchStudioPreview(match, selectedPlayer.steamId, 1, false, mode);
  }, [match, selectedPlayer, mode]);

  const currentSelectionKey =
    match && selectedPlayer ? getSelectionKey(match.checksum, selectedPlayer.steamId, mode) : '';
  const minimum = mode === 'highlight' ? (minimums[currentSelectionKey] ?? 2) : 1;
  const roundPreviews = useMemo(
    () => (minimum === 1 ? allPreviews : allPreviews.filter((item) => item.kills >= minimum)),
    [allPreviews, minimum],
  );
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
  const totalSelectedSeconds = useMemo(
    () => allSelections.reduce((sum, s) => sum + s.estimatedSeconds, 0),
    [allSelections],
  );

  const dateByChecksum = useMemo(
    () => new Map(datedMatches?.map(({ item, date }) => [item.checksum, { iso: item.date, label: date }])),
    [datedMatches],
  );

  const selectedCountByChecksum = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of allSelections) {
      map.set(item.checksum, (map.get(item.checksum) ?? 0) + item.rounds.length);
    }
    return map;
  }, [allSelections]);

  function updateCurrentRounds(nextRoundNumbers: number[], nextMinimum = minimum) {
    if (!match || !selectedPlayer || !currentSelectionKey) return;
    const roundSet = new Set(nextRoundNumbers);
    const chosen = allPreviews.filter((item) => item.kills >= nextMinimum && roundSet.has(item.roundNumber));
    updateSelectionDraft((current) => {
      const selections = { ...current.selections };
      if (chosen.length === 0) {
        delete selections[currentSelectionKey];
      } else {
        selections[currentSelectionKey] = createSelection(match, selectedPlayer, mode, nextMinimum, chosen);
      }
      return { ...current, selections };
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
      clearSelections(allSelections);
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
  const skippedNames = skippedSelections.join(', ');

  return (
    <div className="mx-auto flex size-full min-h-0 max-w-match-table flex-col overflow-y-auto bg-gray-50 px-16 pt-8 pb-16 lg:px-24">
      <header className="mb-12 flex shrink-0 flex-wrap items-baseline justify-between gap-12">
        <div className="flex flex-wrap items-baseline gap-12">
          <h1 className="text-subtitle/tight font-semibold tracking-tight text-gray-900">
            <Trans>Clip selector</Trans>
          </h1>
          <p className="hidden text-caption text-gray-700 md:block">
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

      {skippedNames && (
        <div
          role="status"
          className="mb-12 flex shrink-0 items-center justify-between gap-12 rounded-8 bg-orange-400/12 px-12 py-8 text-caption text-orange-700"
        >
          <p className="min-w-0 wrap-break-word">
            <Trans>Some saved clips are no longer available and were skipped: {skippedNames}</Trans>
          </p>
          <button
            type="button"
            onClick={() => setSkippedSelections([])}
            className="shrink-0 cursor-pointer rounded-4 px-8 py-2 hover:bg-gray-500/15 focus-visible:outline-blue-500"
          >
            <Trans>Close</Trans>
          </button>
        </div>
      )}

      <div className="flex flex-1 flex-col gap-12 md:grid md:min-h-0 md:grid-cols-[var(--spacing-studio-library)_minmax(0,1fr)] md:grid-rows-1">
        <aside className="flex min-h-0 shrink-0 flex-col rounded-16 border border-gray-300/60 bg-gray-75 p-10">
          <div className="mb-8 flex flex-wrap items-center gap-8 md:flex-col md:items-stretch">
            <h2 className="px-4 text-body-strong text-gray-900">
              <Trans>Analyzed CS2 matches</Trans>
            </h2>
            <input
              type="search"
              placeholder={t`Filter map or platform…`}
              aria-label={t`Filter map or platform…`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="min-h-32 min-w-0 flex-1 rounded-8 border border-gray-300/60 bg-gray-100 px-10 text-caption text-gray-900 placeholder:text-gray-700 focus-visible:outline-blue-500"
            />
          </div>
          {matches === undefined ? (
            <p className="p-8 text-caption text-gray-700">
              <Trans>Loading matches…</Trans>
            </p>
          ) : matches.length === 0 ? (
            <p className="p-8 text-caption text-gray-700">
              <Trans>No analyzed CS2 matches yet. Download and analyze a demo first.</Trans>
            </p>
          ) : (
            <div className="flex min-h-0 gap-4 overflow-x-auto md:flex-1 md:flex-col md:overflow-y-auto md:pr-4">
              {visibleMatches?.length === 0 && (
                <p className="p-8 text-caption text-gray-700">
                  <Trans>No results found.</Trans>
                </p>
              )}
              {visibleMatches?.map(({ item, date }) => {
                const isSelected = item.checksum === selectedChecksum;
                const chosenRoundsForMatch = selectedCountByChecksum.get(item.checksum) ?? 0;
                return (
                  <MatchCard
                    key={item.checksum}
                    item={item}
                    date={date}
                    activeCard={activeCard}
                    isSelected={isSelected}
                    pending={pending}
                    chosenRoundsForMatch={chosenRoundsForMatch}
                    onSelect={setSelectedChecksum}
                  />
                );
              })}
            </div>
          )}
        </aside>

        <section className="flex min-h-0 min-w-0 flex-col gap-12 md:overflow-y-auto">
          {(loadingMatch && selectedChecksum) || !match ? (
            <div className="flex flex-1 items-center justify-center rounded-12 bg-gray-75 p-24">
              <p className="text-caption text-gray-700">
                {loadingMatch && selectedChecksum ? (
                  <Trans>Loading match rounds…</Trans>
                ) : (
                  <Trans>Select a CS2 match to start.</Trans>
                )}
              </p>
            </div>
          ) : (
            <>
              <div className="flex shrink-0 flex-col gap-10 rounded-16 border border-gray-300/60 bg-gray-75 p-12">
                <div className="flex flex-wrap items-center justify-between gap-12">
                  <div className="flex flex-wrap items-center gap-12">
                    <span className="text-body-strong text-gray-900">{match.mapName}</span>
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
                    <div className="flex flex-wrap items-center gap-8">
                      <span className="text-caption text-gray-700">
                        <Trans>Recording mode</Trans>
                      </span>
                      <div className="flex flex-wrap items-center gap-4 rounded-12 bg-gray-100 p-4">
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
                            aria-pressed={mode === opt.value}
                            onClick={() => setMode(opt.value)}
                            className={clsx(
                              'min-h-28 cursor-pointer rounded-8 px-12 py-4 text-caption font-medium transition-colors duration-85 focus-visible:outline-blue-500 disabled:opacity-50',
                              mode === opt.value
                                ? 'bg-blue-500/15 text-blue-700 dark:text-blue-400'
                                : 'text-gray-700 hover:text-gray-900',
                            )}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {mode === 'highlight' && (
                      <div className="flex flex-wrap items-center gap-8">
                        <span className="text-caption text-gray-700">
                          <Trans>Minimum kills</Trans>
                        </span>
                        <div className="flex flex-wrap items-center gap-4 rounded-12 bg-gray-100 p-4">
                          {[1, 2, 3, 4, 5].map((value) => (
                            <button
                              key={value}
                              type="button"
                              disabled={pending}
                              aria-pressed={minimum === value}
                              onClick={() => {
                                updateSelectionDraft((current) => ({
                                  ...current,
                                  minimums: { ...current.minimums, [currentSelectionKey]: value },
                                }));
                                updateCurrentRounds([...currentSelectedRounds], value);
                              }}
                              className={clsx(
                                'min-h-28 cursor-pointer rounded-8 px-10 py-4 text-caption font-medium tabular-nums transition-colors duration-85 focus-visible:outline-blue-500 disabled:opacity-50',
                                minimum === value
                                  ? 'bg-blue-500/15 text-blue-700 dark:text-blue-400'
                                  : 'text-gray-700 hover:text-gray-900',
                              )}
                            >
                              <Trans>{value}K+</Trans>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex min-h-studio-preview flex-1 flex-col gap-12 rounded-16 border border-gray-300/60 bg-gray-75 p-12 max-md:flex-none">
                <div className="flex flex-wrap items-center justify-between gap-8">
                  <div>
                    <h2 className="text-body-strong text-gray-900">
                      <Trans>Clips to record</Trans>
                    </h2>
                    <p className="text-caption text-gray-700 tabular-nums">
                      <Trans>
                        {currentSelectedCount} of {totalCount} rounds selected in this match
                      </Trans>
                    </p>
                  </div>
                  {roundPreviews.length > 0 && (
                    <div className="flex items-center gap-8">
                      <div className="hidden gap-2 rounded-12 bg-gray-100 p-4 xl:flex">
                        {([1, 2] as const).map((columns) => {
                          const label = columns === 1 ? t`One column` : t`Two columns`;
                          return (
                            <button
                              key={columns}
                              type="button"
                              aria-label={label}
                              title={label}
                              aria-pressed={previewColumns === columns}
                              onClick={() => changePreviewColumns(columns)}
                              className={clsx(
                                'flex h-32 w-40 cursor-pointer items-center justify-center rounded-8 transition-colors duration-85 focus-visible:outline-blue-500',
                                previewColumns === columns
                                  ? 'bg-blue-500/15 text-blue-700 dark:text-blue-400'
                                  : 'text-gray-700 hover:text-gray-900',
                              )}
                            >
                              <svg className="size-16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                                <path
                                  d={
                                    columns === 1
                                      ? 'M1 2h14v5H1zM1 9h14v5H1z'
                                      : 'M1 2h6v5H1zM9 2h6v5H9zM1 9h6v5H1zM9 9h6v5H9z'
                                  }
                                />
                              </svg>
                            </button>
                          );
                        })}
                      </div>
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
                  <p className="py-16 text-caption text-gray-700">
                    {mode !== 'highlight' ? (
                      <Trans>No results found.</Trans>
                    ) : (
                      <Trans>
                        No rounds match this kill threshold. Lower the minimum kills per round to preview clips.
                      </Trans>
                    )}
                  </p>
                ) : (
                  <ul
                    key={currentSelectionKey}
                    className={clsx(
                      'grid min-h-0 flex-1 auto-rows-max grid-cols-1 content-start gap-8 overflow-y-auto pr-4',
                      previewColumns === 2 && 'xl:grid-cols-2',
                    )}
                  >
                    {roundPreviews.map((item) => {
                      const { roundNumber, kills, headshots, estimatedSeconds, clutchOpponents } = item;
                      const isSelected = currentSelectedRounds.has(roundNumber);
                      return (
                        <li key={roundNumber}>
                          <button
                            type="button"
                            aria-pressed={isSelected}
                            disabled={pending}
                            onClick={() => toggleRound(roundNumber)}
                            className={clsx(
                              'flex size-full cursor-pointer flex-col gap-8 rounded-12 border p-12 text-left transition-colors duration-85 focus-visible:-outline-offset-2 focus-visible:outline-blue-500',
                              isSelected
                                ? 'border-blue-500/60 bg-blue-500/10'
                                : 'border-gray-300/50 bg-gray-100/50 hover:bg-gray-100',
                            )}
                          >
                            <div className="flex w-full items-start justify-between gap-8">
                              <div className="flex flex-wrap items-center gap-8">
                                <span
                                  className={clsx(
                                    'flex size-20 shrink-0 items-center justify-center rounded-6 text-caption font-semibold transition-colors',
                                    isSelected
                                      ? 'bg-blue-700 text-white dark:bg-blue-400 dark:text-black'
                                      : 'border border-gray-600 bg-transparent text-transparent',
                                  )}
                                  aria-hidden="true"
                                >
                                  ✓
                                </span>
                                <span className="text-body-strong text-gray-900 tabular-nums">
                                  <Trans>Round {roundNumber}</Trans>
                                </span>
                                {deaths ? (
                                  <span className="rounded-full bg-red-500/10 px-8 py-2 text-caption font-medium text-red-700 dark:text-red-400">
                                    <Trans>Died</Trans>
                                  </span>
                                ) : (
                                  <>
                                    {kills >= 5 ? (
                                      <span className="rounded-full bg-blue-500/20 px-8 py-2 text-caption font-semibold text-blue-700 dark:text-blue-400">
                                        <Trans>ACE highlight</Trans>
                                      </span>
                                    ) : kills >= 3 ? (
                                      <span className="rounded-full bg-blue-500/15 px-8 py-2 text-caption font-semibold text-blue-700 tabular-nums dark:text-blue-400">
                                        <Trans>{kills}K highlight</Trans>
                                      </span>
                                    ) : kills === 2 ? (
                                      <span className="rounded-full bg-gray-200 px-8 py-2 text-caption font-medium text-gray-800 tabular-nums">
                                        <Trans>2K highlight</Trans>
                                      </span>
                                    ) : null}
                                    <span className="text-caption text-gray-700 tabular-nums">
                                      <Plural value={kills} one="# kill" other="# kills" />
                                      {headshots > 0 && (
                                        <>
                                          {' '}
                                          <Trans>({headshots} HS)</Trans>
                                        </>
                                      )}
                                    </span>
                                    {clutchOpponents !== undefined && (
                                      <span className="rounded-full bg-blue-500/15 px-8 py-2 text-caption font-medium text-blue-700 dark:text-blue-400">
                                        <Trans>1v{clutchOpponents} clutch</Trans>
                                      </span>
                                    )}
                                    {item.hasNoScope && (
                                      <span className="rounded-full bg-gray-200 px-8 py-2 text-caption text-gray-800">
                                        <Trans>No-scope</Trans>
                                      </span>
                                    )}
                                    {item.hasThroughSmoke && (
                                      <span className="rounded-full bg-gray-200 px-8 py-2 text-caption text-gray-800">
                                        <Trans>Through smoke</Trans>
                                      </span>
                                    )}
                                    {item.hasWallbang && (
                                      <span className="rounded-full bg-gray-200 px-8 py-2 text-caption text-gray-800">
                                        <Trans>Wallbang</Trans>
                                      </span>
                                    )}
                                    {item.hasBlinded && (
                                      <span className="rounded-full bg-gray-200 px-8 py-2 text-caption text-gray-800">
                                        <Trans>Blinded kill</Trans>
                                      </span>
                                    )}
                                  </>
                                )}
                              </div>
                              <div className="flex shrink-0 items-center gap-12 text-caption text-gray-700 tabular-nums">
                                <span className="text-body-strong text-gray-900">
                                  <DurationLabel seconds={estimatedSeconds} />
                                </span>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-8 pl-28 text-caption text-gray-700">
                              {item.killDetails.map((detail, index) => (
                                <span
                                  key={`${detail.tick}-${index}`}
                                  className="inline-flex max-w-full flex-wrap items-center gap-4 rounded-6 bg-gray-75 px-8 py-2 break-all"
                                >
                                  {deaths && (
                                    <span className="text-gray-700">
                                      <Trans context="Table header">Killer</Trans>
                                    </span>
                                  )}
                                  {detail.opponentName && <span className="text-gray-900">{detail.opponentName}</span>}
                                  <span className="text-gray-700">{detail.weaponName}</span>
                                  {detail.isHeadshot && (
                                    <span className="font-medium text-blue-700 dark:text-blue-400">
                                      <Trans>HS</Trans>
                                    </span>
                                  )}
                                </span>
                              ))}
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}

                <div className="flex flex-wrap items-center justify-between gap-12 border-t border-t-gray-200 pt-12">
                  <div role="status" className="text-caption text-gray-700 tabular-nums">
                    {totalSelectedRounds > 0 ? (
                      <>
                        <Trans>
                          Selected {totalSelectedRounds} rounds across {selectedMatchCount} matches · Est.
                        </Trans>{' '}
                        <DurationLabel seconds={totalSelectedSeconds} />
                      </>
                    ) : (
                      <Trans>Click rounds above to select clips for recording.</Trans>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-8">
                    {totalSelectedRounds > 0 && (
                      <>
                        <Button isDisabled={pending} onClick={() => setDrawerOpen(true)}>
                          <Trans>View selected</Trans>
                        </Button>
                        <Button isDisabled={pending} onClick={() => clearSelections(allSelections)}>
                          <Trans>Clear all selected</Trans>
                        </Button>
                      </>
                    )}
                    <button
                      type="button"
                      className="min-h-32 cursor-pointer rounded-full bg-blue-700 px-16 py-8 text-caption font-semibold text-white hover:opacity-90 focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-400 dark:text-black"
                      disabled={pending || totalSelectedRounds === 0}
                      onClick={submitToQueue}
                    >
                      {pending ? (
                        <Trans>Adding to queue…</Trans>
                      ) : (
                        <Trans>Create recording queue ({totalSelectedRounds} rounds)</Trans>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      {drawerOpen && allSelections.length > 0 && (
        <StudioSelectionDrawer
          selections={allSelections}
          dateByChecksum={dateByChecksum}
          onClose={() => setDrawerOpen(false)}
          onOpen={(selection) => {
            setSelectedChecksum(selection.checksum);
            setPlayer(selection.steamId);
            setMode(selection.mode);
            setDrawerOpen(false);
          }}
        />
      )}
    </div>
  );
}
