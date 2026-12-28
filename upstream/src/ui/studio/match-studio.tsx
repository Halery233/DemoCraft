import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Plural, Trans } from '@lingui/react/macro';
import clsx from 'clsx';
import { Game } from 'csdm/common/types/counter-strike';
import type { StudioRequest } from 'csdm/server/handlers/renderer-process/video/studio-handler';
import { RendererClientMessageName } from 'csdm/server/messages/renderer-client-message-name';
import { Button, ButtonVariant } from 'csdm/ui/components/buttons/button';
import { Checkbox } from 'csdm/ui/components/inputs/checkbox';
import { Select } from 'csdm/ui/components/inputs/select';
import { useCurrentMatch } from 'csdm/ui/match/use-current-match';
import { useWebSocketClient } from 'csdm/ui/hooks/use-web-socket-client';
import { useGetMapThumbnailSrc } from 'csdm/ui/maps/use-get-map-thumbnail-src';
import { RoutePath } from 'csdm/ui/routes-paths';
import { buildMatchStudioPreview } from './studio-preview';
import { DurationLabel, PresetLabel } from './studio-shared';

const presetOptions: StudioRequest['preset'][] = [
  'clean',
  'aurora',
  'pov',
  'tactical',
  'reflection',
  'rain',
  'winter',
  'storm',
];

type PreflightState =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'ready' }
  | { status: 'missing'; errors: string[] }
  | { status: 'error' };

function PreflightStatusIcon({ status }: { status: PreflightState['status'] }) {
  if (status === 'ready') {
    return (
      <svg className="size-16 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path
          d="M3.5 8.5L6.5 11.5L12.5 4.5"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (status === 'missing') {
    return (
      <svg className="size-16 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path
          d="M8 4.5V8.5M8 11.5H8.01M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0Z"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (status === 'error') {
    return (
      <svg className="size-16 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path
          d="M8 5.5V8.5M8 11H8.01M7.13 2.5L1.82 12a1 1 0 0 0 .87 1.5h10.62a1 1 0 0 0 .87-1.5L8.87 2.5a1 1 0 0 0-1.74 0Z"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg className="size-16 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="5.5" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.35" />
      <circle cx="8" cy="8" r="2.5" fill="currentColor" />
    </svg>
  );
}

export function MatchStudio() {
  const match = useCurrentMatch();
  const client = useWebSocketClient();
  const navigate = useNavigate();
  const getMapThumbnailSrc = useGetMapThumbnailSrc();

  const players = useMemo(
    () =>
      match.players.filter((player) => /^\d{17}$/.test(player.steamId)).toSorted((a, b) => b.killCount - a.killCount),
    [match.players],
  );
  const [player, setPlayer] = useState<string>();
  const [preset, setPreset] = useState<StudioRequest['preset']>('clean');
  const [minimum, setMinimum] = useState(2);
  const [victim, setVictim] = useState(false);
  const [excludedRounds, setExcludedRounds] = useState<Set<number>>(() => new Set());
  const [preflight, setPreflight] = useState<PreflightState>({ status: 'idle' });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<React.ReactNode>();
  const preflightRequest = useRef(0);

  const selectedPlayer = players.find(({ steamId }) => steamId === player) ?? players[0];
  const mapName = match.mapName;

  const roundPreviews = useMemo(() => {
    if (!selectedPlayer) return [];
    return buildMatchStudioPreview(match, selectedPlayer.steamId, minimum, victim);
  }, [match, selectedPlayer, minimum, victim]);

  const selectedPreviews = useMemo(
    () => roundPreviews.filter((item) => !excludedRounds.has(item.roundNumber)),
    [roundPreviews, excludedRounds],
  );

  const selectedCount = selectedPreviews.length;
  const totalCount = roundPreviews.length;
  const totalSegments = useMemo(
    () => selectedPreviews.reduce((sum, item) => sum + item.totalSegments, 0),
    [selectedPreviews],
  );
  const totalSeconds = useMemo(
    () => selectedPreviews.reduce((sum, item) => sum + item.estimatedSeconds, 0),
    [selectedPreviews],
  );
  const totalKills = useMemo(() => selectedPreviews.reduce((sum, item) => sum + item.kills, 0), [selectedPreviews]);
  const playerKills = selectedPlayer?.killCount ?? 0;
  const playerDeaths = selectedPlayer?.deathCount ?? 0;
  const playerAssists = selectedPlayer?.assistCount ?? 0;
  const playerAdr = selectedPlayer ? Math.round(selectedPlayer.averageDamagePerRound) : 0;

  useEffect(() => {
    if (!selectedPlayer) return;
    const version = ++preflightRequest.current;
    const timer = setTimeout(() => {
      setPreflight({ status: 'checking' });
      void client
        .send({
          name: RendererClientMessageName.PlanStudio,
          payload: {
            checksums: [match.checksum],
            steamId: selectedPlayer.steamId,
            preset,
            minimum,
            victim,
            checkOnly: true,
          },
        })
        .then((result) => {
          if (version !== preflightRequest.current) return;
          if ('error' in result) {
            setPreflight({ status: 'error' });
            return;
          }
          if (result.errors.length > 0) {
            setPreflight({ status: 'missing', errors: result.errors });
          } else {
            setPreflight({ status: 'ready' });
          }
        })
        .catch(() => {
          if (version === preflightRequest.current) {
            setPreflight({ status: 'error' });
          }
        });
    }, 0);
    return () => clearTimeout(timer);
  }, [client, match.checksum, selectedPlayer, preset, minimum, victim]);

  const effectivePreflight: PreflightState = selectedPlayer ? preflight : { status: 'idle' };

  function handlePlayerChange(nextSteamId: string) {
    setPlayer(nextSteamId);
    setExcludedRounds(new Set());
    setError(undefined);
  }

  function handleMinimumChange(nextMinimum: number) {
    setMinimum(nextMinimum);
    setExcludedRounds(new Set());
    setError(undefined);
  }

  function toggleRound(roundNumber: number, checked: boolean) {
    setExcludedRounds((previous) => {
      const next = new Set(previous);
      if (checked) {
        next.delete(roundNumber);
      } else {
        next.add(roundNumber);
      }
      return next;
    });
  }

  function selectAllRounds() {
    setExcludedRounds(new Set());
  }

  function clearSelectedRounds() {
    setExcludedRounds(new Set(roundPreviews.map((item) => item.roundNumber)));
  }

  async function plan() {
    if (!selectedPlayer || pending || selectedPreviews.length === 0) return;
    setPending(true);
    setError(undefined);
    try {
      const rounds = selectedPreviews.map((item) => item.roundNumber);
      const result = await client.send({
        name: RendererClientMessageName.PlanStudio,
        payload: {
          checksums: [match.checksum],
          steamId: selectedPlayer.steamId,
          preset,
          minimum,
          victim,
          rounds,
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
      await navigate({ pathname: RoutePath.Studio, search: new URLSearchParams({ job: result.id }).toString() });
    } catch {
      setError(<Trans>Could not connect to the recording planner. Check the Studio runtime.</Trans>);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-gray-50 p-16">
      <header className="mb-12 flex flex-wrap items-center justify-between gap-12 rounded-12 bg-gray-75 px-16 py-12">
        <div className="flex min-w-0 items-center gap-12">
          <img
            src={getMapThumbnailSrc(mapName, Game.CS2)}
            alt={mapName}
            className="h-40 shrink-0 rounded-6 object-cover"
            style={{ width: 64 }}
          />
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-8">
              <h1 className="text-subtitle text-gray-900">
                <Trans>Plan highlights</Trans>
              </h1>
              <span className="rounded-6 bg-gray-100 px-8 py-2 text-caption text-gray-800">{mapName}</span>
            </div>
            <p className="truncate text-caption text-gray-600" title={match.name}>
              {match.name}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-12">
          <div className="flex items-center gap-8 rounded-8 bg-gray-100 px-12 py-8 text-caption tabular-nums">
            <span className="text-gray-700">
              <Trans>
                {selectedCount}/{totalCount} rounds
              </Trans>
            </span>
            <span className="text-gray-400">·</span>
            <span className="text-gray-700">
              <Plural value={totalSegments} one="# segment" other="# segments" />
            </span>
            <span className="text-gray-400">·</span>
            <span className="text-gray-700">
              <Plural value={totalKills} one="# kill" other="# kills" />
            </span>
            <span className="text-gray-400">·</span>
            <span className="font-semibold text-gray-900">
              <DurationLabel seconds={totalSeconds} />
            </span>
          </div>

          <Link
            to={RoutePath.Studio}
            className="rounded-8 bg-gray-200 px-12 py-8 text-caption text-gray-900 no-underline transition-colors duration-85 hover:bg-gray-300 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <Trans>Recording studio</Trans>
          </Link>
        </div>
      </header>

      {error && (
        <div role="alert" className="mb-12 rounded-8 bg-red-500/12 px-12 py-8 text-caption text-red-700">
          {error}
        </div>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-16 lg:grid-cols-[320px_minmax(0,1fr)]">
        <aside className="flex min-h-0 flex-col gap-12 overflow-y-auto pr-4">
          <section className="flex flex-col gap-12 rounded-12 bg-gray-75 p-16">
            <h2 className="text-body-strong text-gray-900">
              <Trans>Selection filters</Trans>
            </h2>

            <div className="flex flex-col gap-8">
              <Select
                label={<Trans>Player viewpoint</Trans>}
                value={selectedPlayer?.steamId}
                options={players.map(({ steamId, name, killCount, deathCount }) => ({
                  value: steamId,
                  label: `${name} (${killCount}/${deathCount})`,
                }))}
                onChange={handlePlayerChange}
                isDisabled={!players.length || pending}
              />

              {selectedPlayer && (
                <div className="flex flex-wrap items-center gap-8 text-caption text-gray-700 tabular-nums">
                  <span className="rounded-6 bg-gray-100 px-8 py-4">
                    <Trans>
                      K/D/A {playerKills}/{playerDeaths}/{playerAssists}
                    </Trans>
                  </span>
                  <span className="rounded-6 bg-gray-100 px-8 py-4">
                    <Trans>ADR {playerAdr}</Trans>
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-4">
              <span className="text-caption text-gray-600">
                <Trans>Minimum kills per round</Trans>
              </span>
              <div className="grid grid-cols-5 gap-4 rounded-8 bg-gray-100 p-4">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    disabled={pending}
                    onClick={() => handleMinimumChange(value)}
                    className={clsx(
                      'cursor-pointer rounded-6 px-8 py-4 text-center text-caption tabular-nums transition-colors duration-85 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-50',
                      minimum === value ? 'bg-blue-600 text-white' : 'text-gray-700 hover:bg-gray-200',
                    )}
                  >
                    <Trans>{value}K+</Trans>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-4">
              <span className="text-caption text-gray-600">
                <Trans>Visual preset</Trans>
              </span>
              <div className="grid grid-cols-2 gap-4">
                {presetOptions.map((value) => (
                  <button
                    key={value}
                    type="button"
                    disabled={pending}
                    onClick={() => setPreset(value)}
                    className={clsx(
                      'cursor-pointer rounded-6 p-8 text-left text-caption transition-colors duration-85 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-50',
                      preset === value ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-800 hover:bg-gray-200',
                    )}
                  >
                    <PresetLabel preset={value} />
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-8 bg-gray-100 p-10">
              <Checkbox
                label={<Trans>Include victim viewpoints</Trans>}
                isChecked={victim}
                onChange={(event) => setVictim(event.target.checked)}
                isDisabled={pending}
              />
            </div>
          </section>

          <section className="flex flex-col gap-8 rounded-12 bg-gray-75 p-16">
            <h2 className="text-body-strong text-gray-900">
              <Trans>Resource preflight</Trans>
            </h2>

            {effectivePreflight.status === 'checking' && (
              <div
                role="status"
                className="flex items-start gap-8 rounded-8 bg-gray-100 p-10 text-caption text-gray-700"
              >
                <PreflightStatusIcon status="checking" />
                <span>
                  <Trans>Checking visual preset resources for {mapName}…</Trans>
                </span>
              </div>
            )}

            {effectivePreflight.status === 'ready' && (
              <div className="flex items-start gap-8 rounded-8 bg-green-400/15 p-10 text-caption text-green-700">
                <PreflightStatusIcon status="ready" />
                <span>
                  <Trans>Visual resources ready for {mapName}.</Trans>
                </span>
              </div>
            )}

            {effectivePreflight.status === 'missing' && (
              <div role="alert" className="flex flex-col gap-8 rounded-8 bg-red-500/12 p-12 text-red-700">
                <div className="flex items-center gap-8 text-body-strong">
                  <PreflightStatusIcon status="missing" />
                  <span>
                    <Trans>Missing resources for this preset</Trans>
                  </span>
                </div>
                <ul className="flex flex-col gap-4 pl-4 text-caption">
                  {effectivePreflight.errors.map((item, index) => (
                    <li key={index}>{item}</li>
                  ))}
                </ul>
              </div>
            )}

            {effectivePreflight.status === 'error' && (
              <div className="flex items-start gap-8 rounded-8 bg-orange-400/15 p-10 text-caption text-orange-700">
                <PreflightStatusIcon status="error" />
                <span>
                  <Trans>Could not verify preset resources right now. They will be checked when planning.</Trans>
                </span>
              </div>
            )}
          </section>
        </aside>

        <section className="flex min-h-0 flex-col gap-12 rounded-12 bg-gray-75 p-16">
          <div className="flex flex-wrap items-center justify-between gap-12">
            <div>
              <h2 className="text-body-strong text-gray-900">
                <Trans>Clips to record</Trans>
              </h2>
              <p className="text-caption text-gray-600 tabular-nums">
                <Trans>
                  {selectedCount} of {totalCount} rounds selected · {totalSegments} segments · Est.
                </Trans>{' '}
                <DurationLabel seconds={totalSeconds} />
              </p>
            </div>
            {roundPreviews.length > 0 && (
              <div className="flex items-center gap-8">
                <Button isDisabled={pending || excludedRounds.size === 0} onClick={selectAllRounds}>
                  <Trans>Select all</Trans>
                </Button>
                <Button isDisabled={pending || selectedCount === 0} onClick={clearSelectedRounds}>
                  <Trans>Clear</Trans>
                </Button>
              </div>
            )}
          </div>

          {roundPreviews.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-8 bg-gray-100/70 p-24">
              <p className="text-caption text-gray-600">
                <Trans>No rounds match this kill threshold. Lower the minimum kills per round to preview clips.</Trans>
              </p>
            </div>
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
                const isSelected = !excludedRounds.has(roundNumber);
                const isMajorHighlight = kills >= 3 || clutchOpponents !== undefined;
                return (
                  <li
                    key={roundNumber}
                    className={clsx(
                      'flex flex-wrap items-center justify-between gap-12 rounded-8 border-l-2 px-12 py-10 transition-colors duration-85',
                      isSelected
                        ? 'border-l-blue-600 bg-blue-600/10'
                        : isMajorHighlight
                          ? 'border-l-orange-500 bg-gray-100/80'
                          : 'border-l-transparent bg-gray-100/80',
                    )}
                  >
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-8">
                      <Checkbox
                        isChecked={isSelected}
                        isDisabled={pending}
                        onChange={(event) => toggleRound(roundNumber, event.target.checked)}
                        label={<Trans>Round {roundNumber}</Trans>}
                      />
                      {kills >= 5 ? (
                        <span className="rounded-6 bg-orange-500 px-8 py-2 text-caption font-semibold text-white">
                          <Trans>ACE highlight</Trans>
                        </span>
                      ) : kills >= 3 ? (
                        <span className="rounded-6 bg-orange-400/20 px-8 py-2 text-caption font-semibold text-orange-700 tabular-nums">
                          <Trans>{kills}K highlight</Trans>
                        </span>
                      ) : null}
                      <span className="rounded-6 bg-blue-600/12 px-8 py-2 text-caption text-blue-600 tabular-nums">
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
                      <span className="rounded-6 bg-gray-200 px-8 py-2 text-caption text-gray-800">
                        {item.victimSegments > 0 ? <Trans>Player + Victim POV</Trans> : <Trans>Player POV</Trans>}
                      </span>
                      {item.weapons.length > 0 && (
                        <span className="truncate text-caption text-gray-600">{item.weapons.join(' / ')}</span>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-12 text-caption text-gray-700 tabular-nums">
                      <span>
                        <Plural value={roundSegments} one="# segment" other="# segments" />
                      </span>
                      <span className="text-body-strong text-gray-900">
                        <DurationLabel seconds={estimatedSeconds} />
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="flex flex-wrap items-center justify-between gap-12 border-t border-t-gray-200 pt-12">
            <p className="text-caption text-gray-600">
              <Trans>Durations are estimates based on default pre/post kill padding.</Trans>
            </p>
            <Button
              variant={ButtonVariant.Primary}
              isDisabled={pending || !selectedPlayer || selectedCount === 0}
              onClick={plan}
            >
              {pending ? <Trans>Planning…</Trans> : <Trans>Create recording plan</Trans>}
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
