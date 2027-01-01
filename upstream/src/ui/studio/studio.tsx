import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Plural, Trans } from '@lingui/react/macro';
import { useVirtualizer } from '@tanstack/react-virtual';
import clsx from 'clsx';
import { Game } from 'csdm/common/types/counter-strike';
import type {
  LibraryJob,
  StudioClip,
  StudioEnvCheck,
  StudioRecordingBlocker,
  StudioVisualOverrides,
} from 'csdm/server/handlers/renderer-process/video/studio-handler';
import type { StudioControl } from 'csdm/server/studio-session';
import { RendererClientMessageName } from 'csdm/server/messages/renderer-client-message-name';
import { Button, ButtonVariant } from 'csdm/ui/components/buttons/button';
import { Checkbox } from 'csdm/ui/components/inputs/checkbox';
import { useFormatDate } from 'csdm/ui/hooks/use-format-date';
import { useWebSocketClient } from 'csdm/ui/hooks/use-web-socket-client';
import { useGetMapThumbnailSrc } from 'csdm/ui/maps/use-get-map-thumbnail-src';
import { RoutePath } from 'csdm/ui/routes-paths';
import { useSettingsOverlay } from 'csdm/ui/settings/use-settings-overlay';
import { SettingsCategory } from 'csdm/ui/settings/settings-category';
import { DurationLabel, isStudioPhaseActive, isStudioPhaseRetryable, JobStatusBadge } from './studio-shared';
import { VisualEffectsSection } from './studio-visual-effects';
import { RecordingFailure, RecordingTimeLeft } from './recording-details';
import { mergeRecordingStatus, pollRecordingStatus } from './recording-status';

type ParamsDraft = {
  overrides: StudioVisualOverrides;
  dirty?: boolean;
};

function buildInitialDraft(job: LibraryJob): ParamsDraft {
  const saved = job.settings ?? {};
  return {
    dirty: false,
    overrides: {
      skybox: saved.skybox ?? 'default',
      material: saved.material ?? 'default',
      weather: saved.weather ?? 'default',
      crosshair: saved.crosshair ?? 'default',
      hud: saved.hud ?? 'clean',
      keys: saved.keys ?? false,
      keys_position: saved.keys_position ?? 'bottom_center',
      keys_audio: saved.keys_audio ?? false,
      stats: saved.stats ?? false,
      radar: saved.radar ?? false,
      radar_mode: saved.radar_mode ?? 0,
      teamcounter_numeric: saved.teamcounter_numeric ?? false,
      xray: saved.xray ?? false,
      trajectory: saved.trajectory ?? false,
      hide_clan_tags: saved.hide_clan_tags ?? true,
      tv_nochat: saved.tv_nochat ?? true,
      persistent_killfeed: saved.persistent_killfeed ?? false,
      resolution: saved.resolution ?? 'native',
      voice: saved.voice ?? 'mute',
      flash: saved.flash ?? 1,
      fov: saved.fov ?? 0,
      viewmodel_fov_68: saved.viewmodel_fov_68 ?? false,
      third_person: saved.third_person ?? false,
      before: saved.before ?? 3,
      after: saved.after ?? 2,
      victim: saved.victim ?? false,
      victim_pre: saved.victim_pre ?? 3,
      victim_post: saved.victim_post ?? 1.5,
      victim_interleave: saved.victim_interleave ?? false,
    },
  };
}

function PillRow<T extends string | number>({
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  label: React.ReactNode;
  value: T;
  options: readonly { value: T; label: React.ReactNode }[];
  disabled: boolean;
  onChange: (next: T) => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <span className="text-caption text-gray-700">{label}</span>
      <div className="flex flex-wrap gap-4">
        {options.map((opt) => (
          <button
            key={String(opt.value)}
            type="button"
            disabled={disabled}
            aria-pressed={value === opt.value}
            onClick={() => onChange(opt.value)}
            className={clsx(
              'min-h-28 cursor-pointer rounded-8 px-10 py-4 text-caption font-medium transition-colors duration-85 focus-visible:outline-2 focus-visible:outline-blue-500 disabled:opacity-50',
              value === opt.value
                ? 'bg-blue-500/15 font-semibold text-blue-700 dark:text-blue-400'
                : 'bg-gray-75 text-gray-700 hover:bg-gray-200 hover:text-gray-900',
            )}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function groupClipsByRound(clips: StudioClip[]): StudioClip[] {
  const grouped = new Map<string, StudioClip>();
  for (const clip of clips) {
    const key = `${clip.requestId}::${clip.mapName}::${clip.round}::${clip.perspective}`;
    const existing = grouped.get(key);
    if (!existing) {
      grouped.set(key, {
        ...clip,
        weapons: [...clip.weapons],
        victims: [...clip.victims],
      });
    } else {
      existing.seconds = Math.round((existing.seconds + clip.seconds) * 10) / 10;
      existing.kills += clip.kills;
      existing.headshots += clip.headshots;
      for (const weapon of clip.weapons) {
        if (!existing.weapons.includes(weapon)) {
          existing.weapons.push(weapon);
        }
      }
      if (clip.killers) existing.killers = [...new Set([...(existing.killers ?? []), ...clip.killers])];
      for (const victim of clip.victims) {
        if (!existing.victims.includes(victim)) {
          existing.victims.push(victim);
        }
      }
    }
  }
  return [...grouped.values()];
}

const JobQueueItem = memo(function JobQueueItem({
  job,
  isSelected,
  onSelect,
}: {
  job: LibraryJob;
  isSelected: boolean;
  onSelect: (id: string) => void;
}) {
  const getMapThumbnailSrc = useGetMapThumbnailSrc();
  const formatDate = useFormatDate();
  const { completed, total, seconds } = job;
  const clipCount = useMemo(() => groupClipsByRound(job.clips).length, [job.clips]);
  const title = job.maps?.join(' · ') || job.id.slice(0, 8);
  const primaryMap = job.maps?.[0];
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (isSelected) ref.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [isSelected]);

  return (
    <button
      type="button"
      ref={ref}
      aria-pressed={isSelected}
      onClick={() => onSelect(job.id)}
      className={clsx(
        'flex w-studio-library shrink-0 cursor-pointer flex-col gap-8 overflow-hidden rounded-12 border p-10 text-left transition-colors duration-85 focus-visible:-outline-offset-2 focus-visible:outline-blue-500 xl:w-full',
        isSelected ? 'border-blue-500/60 bg-blue-500/10' : 'border-transparent hover:bg-gray-100',
      )}
    >
      <div className="flex w-full items-center gap-8">
        {primaryMap && (
          <img
            src={getMapThumbnailSrc(primaryMap, Game.CS2)}
            alt=""
            loading="lazy"
            className="size-40 shrink-0 rounded-8 object-cover"
          />
        )}
        <span className="flex min-w-0 flex-1 flex-col gap-4">
          <span className="flex items-center justify-between gap-8">
            <span className="truncate text-body-strong text-gray-900" title={title}>
              {title}
            </span>
            <JobStatusBadge phase={job.phase} />
          </span>
          <span className="flex flex-wrap items-center gap-4 text-caption text-gray-700">
            <span className="truncate">{job.player ?? job.steamId}</span>
            <span>·</span>
            <span className="tabular-nums">
              <Trans>{clipCount} clips</Trans>
            </span>
          </span>
        </span>
      </div>

      <div className="flex w-full flex-col gap-4">
        {job.phase !== 'completed' && (
          <progress className="h-4 w-full accent-blue-600" value={completed} max={Math.max(1, total)} />
        )}
        <span className="text-caption text-gray-700 tabular-nums">
          {job.phase === 'completed' && job.createdAt ? (
            formatDate(job.createdAt)
          ) : (
            <Trans>
              {completed}/{total} tasks
            </Trans>
          )}{' '}
          · <DurationLabel seconds={seconds} />
        </span>
      </div>
    </button>
  );
});

function VirtualClipList({
  clips,
  remaining,
  failures,
  canRecord,
  canRemove,
  busy,
  onRecord,
  onRemove,
}: {
  clips: StudioClip[];
  remaining: string[];
  failures: LibraryJob['failures'];
  canRecord: boolean;
  canRemove: boolean;
  busy: boolean;
  onRecord: (requestId: string) => void;
  onRemove: (requestId: string) => void;
}) {
  const parentRef = useRef<HTMLDivElement>(null);
  const remainingSet = useMemo(() => new Set(remaining), [remaining]);
  const [confirmRequest, setConfirmRequest] = useState<string>();
  const clipCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const clip of clips) counts.set(clip.requestId, (counts.get(clip.requestId) ?? 0) + 1);
    return counts;
  }, [clips]);
  // oxlint-disable-next-line react/incompatible-library -- TanStack Virtual is not compatible with the React Compiler
  const virtualizer = useVirtualizer({
    count: clips.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 68,
    gap: 8,
    overscan: 8,
  });

  if (clips.length === 0) {
    return (
      <p className="py-16 text-caption text-gray-700">
        <Trans>No clip schedule metadata found for this task.</Trans>
      </p>
    );
  }

  return (
    <div ref={parentRef} className="min-h-0 flex-1 overflow-y-auto pr-4">
      <div className="relative w-full" style={{ height: `${virtualizer.getTotalSize()}px` }}>
        {virtualizer.getVirtualItems().map((virtualRow) => {
          const clip = clips[virtualRow.index];
          const { round, headshots, kills } = clip;
          const isPending = remainingSet.has(clip.requestId);
          const failure = isPending ? failures?.[clip.requestId] : undefined;
          const clipCount = clipCounts.get(clip.requestId) ?? 1;
          const victimsText = clip.victims.join(' · ');
          return (
            <div
              key={`${clip.requestId}-${virtualRow.index}`}
              data-index={virtualRow.index}
              ref={virtualizer.measureElement}
              className="absolute top-0 left-0 flex w-full flex-wrap items-center justify-between gap-8 rounded-12 border border-gray-300/50 bg-gray-100/50 px-12 py-10"
              style={{ transform: `translateY(${virtualRow.start}px)` }}
            >
              <div className="flex min-w-0 flex-1 basis-studio-library flex-col gap-4">
                <div className="flex min-w-0 flex-wrap items-center gap-8">
                  <span className="shrink-0 text-body-strong text-gray-900">
                    <Trans>Round {round}</Trans>
                  </span>
                  {clip.deathCompilation ? (
                    <span className="rounded-full bg-red-500/10 px-8 py-px text-caption text-red-700 dark:text-red-400">
                      <Trans>Died</Trans>
                    </span>
                  ) : kills >= 3 ? (
                    <span className="shrink-0 rounded-full bg-blue-500/15 px-8 py-px text-caption font-semibold text-blue-700 tabular-nums dark:text-blue-400">
                      <Trans>{kills}K highlight</Trans>
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full bg-gray-200 px-8 py-px text-caption text-gray-800 tabular-nums">
                      <Plural value={kills} one="# kill" other="# kills" />
                    </span>
                  )}
                  {clip.mapName && (
                    <span className="shrink-0 rounded-full bg-gray-200 px-8 py-px text-caption text-gray-800">
                      {clip.mapName}
                    </span>
                  )}
                  {clip.playerName && <span className="truncate text-caption text-gray-700">{clip.playerName}</span>}
                  <span className="shrink-0 text-caption text-gray-700">
                    {!clip.deathCompilation && clip.perspective === 'victim' ? (
                      <Trans>Victim POV</Trans>
                    ) : (
                      <Trans>Player POV</Trans>
                    )}
                  </span>
                </div>

                <div className="flex min-w-0 items-center gap-8 text-caption text-gray-700">
                  {clip.weapons.length > 0 && (
                    <span
                      className="max-w-1/2 shrink-0 truncate rounded-full bg-gray-75 px-8 py-px text-gray-800"
                      title={clip.weapons.join(' / ')}
                    >
                      {clip.weapons.join(' / ')}
                    </span>
                  )}
                  {headshots > 0 && (
                    <span className="shrink-0 rounded-full bg-blue-500/15 px-8 py-px text-blue-700 tabular-nums dark:text-blue-400">
                      <Trans>{headshots} HS</Trans>
                    </span>
                  )}
                  {clip.deathCompilation ? (
                    <span className="truncate" title={clip.killers?.join(' · ')}>
                      <Trans context="Table header">Killer</Trans> {clip.killers?.join(' · ') || '—'}
                    </span>
                  ) : (
                    victimsText && (
                      <span className="truncate text-gray-700" title={victimsText}>
                        <Trans>Kills: {victimsText}</Trans>
                      </span>
                    )
                  )}
                </div>
                {failure && (
                  <p className="text-caption wrap-break-word text-red-700 dark:text-red-400">
                    <RecordingFailure error={failure} />
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-8 tabular-nums">
                <span className="text-caption text-gray-700">
                  <DurationLabel seconds={clip.seconds} />
                </span>
                <span
                  className={clsx(
                    'rounded-6 px-8 py-2 text-caption',
                    failure
                      ? 'bg-red-500/15 text-red-700 dark:text-red-400'
                      : isPending
                        ? 'bg-gray-200 text-gray-700'
                        : 'bg-green-400/15 text-green-700',
                  )}
                >
                  {failure ? <Trans>Failed</Trans> : isPending ? <Trans>Pending</Trans> : <Trans>Recorded</Trans>}
                </span>
                {canRecord && isPending && confirmRequest !== clip.requestId && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onRecord(clip.requestId)}
                    className="min-h-28 cursor-pointer rounded-6 bg-gray-200 px-8 py-2 text-caption text-gray-900 transition-colors hover:bg-blue-500/15 hover:text-blue-700 focus-visible:outline-blue-500 disabled:opacity-50 dark:hover:text-blue-400"
                  >
                    {failure ? <Trans>Record again</Trans> : <Trans>Record only this</Trans>}
                  </button>
                )}
                {canRemove &&
                  isPending &&
                  (confirmRequest === clip.requestId ? (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmRequest(undefined)}
                        className="min-h-28 cursor-pointer rounded-6 px-8 text-caption text-gray-800 hover:bg-gray-200 focus-visible:outline-blue-500"
                      >
                        <Trans>Cancel</Trans>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setConfirmRequest(undefined);
                          onRemove(clip.requestId);
                        }}
                        className="min-h-28 cursor-pointer rounded-6 bg-red-500/15 px-8 text-caption text-red-700 focus-visible:outline-blue-500 dark:text-red-400"
                      >
                        <Trans context="Button">Confirm</Trans> · <Trans>{clipCount} clips</Trans>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => (clipCount > 1 ? setConfirmRequest(clip.requestId) : onRemove(clip.requestId))}
                      className="min-h-28 cursor-pointer rounded-6 bg-gray-200 px-8 py-2 text-caption text-gray-700 transition-colors hover:bg-red-500/15 hover:text-red-600 focus-visible:outline-blue-500 disabled:opacity-50"
                    >
                      <Trans>Remove</Trans>
                    </button>
                  ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function RecordingConfigPanel({
  draft,
  editable,
  busy,
  savedNotice,
  onChange,
  onSave,
}: {
  draft: ParamsDraft;
  editable: boolean;
  busy: boolean;
  savedNotice: boolean;
  onChange: (next: ParamsDraft) => void;
  onSave: () => Promise<void>;
}) {
  const { overrides, dirty } = draft;
  const [panel, setPanel] = useState<'effects' | 'hud' | 'advanced' | 'resolution'>('effects');
  const hud = overrides.hud ?? 'clean';
  const flashPercent = Math.round((hud === 'pov' ? 1 : (overrides.flash ?? 1)) * 100);
  const statsEligible = hud === 'pov' || Boolean(overrides.keys) || (overrides.voice ?? 'mute') !== 'mute';
  const disabled = !editable || busy;
  const activeAdvancedCount =
    Number(Boolean(overrides.victim)) +
    Number(Boolean(overrides.keys)) +
    Number(Boolean(overrides.stats && statsEligible)) +
    Number(Boolean(overrides.xray)) +
    Number(Boolean(overrides.trajectory)) +
    Number(Boolean(overrides.persistent_killfeed)) +
    Number(Boolean(overrides.teamcounter_numeric)) +
    Number(Boolean(overrides.viewmodel_fov_68)) +
    Number(Boolean(overrides.third_person)) +
    Number((overrides.voice ?? 'mute') !== 'mute') +
    Number((overrides.crosshair ?? 'default') !== 'default') +
    Number((overrides.fov ?? 0) > 0) +
    Number(hud !== 'pov' && (overrides.flash ?? 1) < 1);

  const patch = (partial: Partial<StudioVisualOverrides>) => {
    onChange({
      overrides: { ...overrides, ...partial },
    });
  };

  return (
    <aside className="flex min-h-0 min-w-0 flex-col gap-12 rounded-16 border border-gray-300/60 bg-gray-75 p-12">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-8 px-4">
        <div className="flex flex-wrap items-center gap-8" role="status">
          <h2 className="text-body-strong text-gray-900">
            <Trans>Recording settings</Trans>
          </h2>
          {savedNotice && !dirty && (
            <span className="text-caption text-green-700">
              <Trans>Saved</Trans>
            </span>
          )}
          {dirty && (
            <span className="text-caption text-orange-700">
              <Trans>Unsaved</Trans>
            </span>
          )}
        </div>
        {editable && (
          <Button
            variant={dirty ? ButtonVariant.Primary : undefined}
            isDisabled={busy || !dirty}
            onClick={() => void onSave()}
          >
            <Trans>Save parameters</Trans>
          </Button>
        )}
      </div>

      <div className="flex shrink-0 flex-wrap gap-4 rounded-12 bg-gray-100 p-4">
        {(
          [
            { value: 'effects', label: <Trans>Visual effects</Trans> },
            { value: 'hud', label: <Trans>HUD &amp; overlays</Trans> },
            { value: 'advanced', label: <Trans>Advanced options</Trans> },
            { value: 'resolution', label: <Trans>Resolution</Trans> },
          ] as const
        ).map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={panel === value}
            onClick={() => setPanel(value)}
            className={clsx(
              'min-h-32 flex-auto cursor-pointer rounded-8 px-8 text-caption font-medium focus-visible:outline-blue-500',
              panel === value ? 'bg-blue-500/15 text-blue-700 dark:text-blue-400' : 'text-gray-700 hover:text-gray-900',
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <div key={panel} className="flex min-h-0 flex-col gap-12 lg:flex-1 lg:overflow-y-auto lg:pr-4">
        {panel === 'effects' && (
          <VisualEffectsSection
            skybox={overrides.skybox ?? 'default'}
            material={overrides.material ?? 'default'}
            weather={overrides.weather ?? 'default'}
            disabled={disabled}
            onPatch={patch}
          />
        )}

        {panel === 'hud' && (
          <section className="flex flex-col gap-10 rounded-16 bg-gray-100/70 p-12">
            <h3 className="text-body-strong text-gray-900">
              <Trans>In-game HUD mode</Trans>
            </h3>
            <div className="flex flex-col gap-4">
              {(
                [
                  {
                    value: 'clean',
                    title: <Trans>Deathnotices only</Trans>,
                    desc: <Trans>Hides all HUD except top-right killfeed for clean fragmovies.</Trans>,
                  },
                  {
                    value: 'spectator',
                    title: <Trans>Spectator HUD</Trans>,
                    desc: <Trans>Keeps standard CS2 GOTV spectator interface for review.</Trans>,
                  },
                  {
                    value: 'pov',
                    title: <Trans>First-person POV HUD</Trans>,
                    desc: <Trans>Rebuilds real match POV HUD with radar, live keystrokes, and combat stats.</Trans>,
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  disabled={disabled}
                  aria-pressed={hud === opt.value}
                  onClick={() =>
                    patch({
                      hud: opt.value,
                      ...(opt.value === 'pov'
                        ? { flash: 1, radar: true, radar_mode: 0, keys: false, stats: false }
                        : {}),
                    })
                  }
                  className={clsx(
                    'flex cursor-pointer flex-col gap-2 rounded-12 px-12 py-8 text-left transition-colors duration-85 disabled:opacity-50',
                    hud === opt.value
                      ? 'bg-blue-500/15 text-blue-700 ring-1 ring-blue-500/30 dark:text-blue-400'
                      : 'bg-gray-75 text-gray-900 hover:bg-gray-200',
                  )}
                >
                  <span className="text-caption font-semibold">{opt.title}</span>
                  <span className="text-caption text-gray-700">{opt.desc}</span>
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-8 rounded-8 bg-gray-75 p-10">
                <Checkbox
                  label={<Trans>Radar</Trans>}
                  isDisabled={disabled}
                  isChecked={Boolean(overrides.radar)}
                  onChange={(e) => patch({ radar: e.target.checked, radar_mode: e.target.checked ? 0 : -1 })}
                />
                {overrides.radar && (
                  <div className="flex items-center gap-4">
                    {(
                      [
                        { value: 0, label: <Trans>Match default</Trans> },
                        { value: 1, label: <Trans>Always expanded</Trans> },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={disabled}
                        aria-pressed={(overrides.radar_mode ?? 0) === opt.value}
                        onClick={() => patch({ radar_mode: opt.value })}
                        className={clsx(
                          'min-h-28 cursor-pointer rounded-8 px-10 py-4 text-caption font-medium transition-colors duration-85 focus-visible:outline-2 focus-visible:outline-blue-500 disabled:opacity-50',
                          (overrides.radar_mode ?? 0) === opt.value
                            ? 'bg-blue-500/15 font-semibold text-blue-700 dark:text-blue-400'
                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200 hover:text-gray-900',
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {panel === 'advanced' && (
          <section className="flex flex-col gap-10 rounded-16 bg-gray-100/70 p-12">
            <div className="flex items-center gap-8">
              <h3 className="text-body-strong text-gray-900">
                <Trans>Advanced options</Trans>
              </h3>
              {activeAdvancedCount > 0 && (
                <span className="rounded-6 bg-blue-600/15 px-8 py-2 text-caption text-blue-600 tabular-nums">
                  <Trans>{activeAdvancedCount} active</Trans>
                </span>
              )}
            </div>
            <div className="flex flex-col gap-10">
              <div className="grid grid-cols-2 gap-8 rounded-8 bg-gray-75 p-10">
                <Checkbox
                  label={<Trans>Keystrokes HUD</Trans>}
                  isDisabled={disabled}
                  isChecked={Boolean(overrides.keys)}
                  onChange={(e) => patch({ keys: e.target.checked })}
                />
                <Checkbox
                  label={<Trans>Combat stats HUD</Trans>}
                  isDisabled={disabled || !statsEligible}
                  isChecked={Boolean(overrides.stats && statsEligible)}
                  onChange={(e) => patch({ stats: e.target.checked })}
                />
                <Checkbox
                  label={<Trans>Numeric team counter</Trans>}
                  isDisabled={disabled || hud !== 'pov'}
                  isChecked={Boolean(overrides.teamcounter_numeric)}
                  onChange={(e) => patch({ teamcounter_numeric: e.target.checked })}
                />
                <Checkbox
                  label={<Trans>X-Ray</Trans>}
                  isDisabled={disabled}
                  isChecked={Boolean(overrides.xray)}
                  onChange={(e) => patch({ xray: e.target.checked })}
                />
                <Checkbox
                  label={<Trans>Grenade trajectory</Trans>}
                  isDisabled={disabled}
                  isChecked={Boolean(overrides.trajectory)}
                  onChange={(e) => patch({ trajectory: e.target.checked })}
                />
                <Checkbox
                  label={<Trans>Hide clan tags</Trans>}
                  isDisabled={disabled}
                  isChecked={overrides.hide_clan_tags !== false}
                  onChange={(e) => patch({ hide_clan_tags: e.target.checked })}
                />
                <Checkbox
                  label={<Trans>Hide in-game chat</Trans>}
                  isDisabled={disabled}
                  isChecked={overrides.tv_nochat !== false}
                  onChange={(e) => patch({ tv_nochat: e.target.checked })}
                />
                <Checkbox
                  label={<Trans>Persistent killfeed</Trans>}
                  isDisabled={disabled}
                  isChecked={Boolean(overrides.persistent_killfeed)}
                  onChange={(e) => patch({ persistent_killfeed: e.target.checked })}
                />
                <Checkbox
                  label={<Trans>Viewmodel FOV 68</Trans>}
                  isDisabled={disabled}
                  isChecked={Boolean(overrides.viewmodel_fov_68)}
                  onChange={(e) => patch({ viewmodel_fov_68: e.target.checked })}
                />
                <Checkbox
                  label={<Trans>Third-person camera</Trans>}
                  isDisabled={disabled}
                  isChecked={Boolean(overrides.third_person)}
                  onChange={(e) => patch({ third_person: e.target.checked })}
                />
                {overrides.keys && (
                  <Checkbox
                    label={<Trans>Keystroke audio</Trans>}
                    isDisabled={disabled}
                    isChecked={Boolean(overrides.keys_audio)}
                    onChange={(e) => patch({ keys_audio: e.target.checked })}
                  />
                )}
                <div className="col-span-2 flex flex-col gap-2 border-t border-t-gray-200 pt-8">
                  <Checkbox
                    label={<Trans>Include victim viewpoints</Trans>}
                    isDisabled={disabled}
                    isChecked={Boolean(overrides.victim)}
                    onChange={(e) => patch({ victim: e.target.checked })}
                  />
                  <span className="pl-24 text-caption text-gray-700">
                    <Trans>Also records each killed opponent&apos;s first-person POV for kill clips.</Trans>
                  </span>
                </div>
              </div>

              {(() => {
                const beforeSec = overrides.before ?? 3;
                const afterSec = overrides.after ?? 2;
                const victimPreSec = overrides.victim_pre ?? 3;
                const victimPostSec = overrides.victim_post ?? 1.5;
                return (
                  <div className="flex flex-col gap-10 rounded-8 bg-gray-75 p-10">
                    <div className="grid grid-cols-2 gap-12">
                      <label className="flex flex-col gap-4">
                        <div className="flex items-center justify-between gap-4 text-caption">
                          <span className="text-gray-700">
                            <Trans>Pre-kill padding</Trans>
                          </span>
                          <span className="text-gray-900 tabular-nums">
                            <Trans>{beforeSec}s</Trans>
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={5}
                          step={0.5}
                          disabled={disabled}
                          value={beforeSec}
                          onChange={(e) => patch({ before: Number(e.target.value) })}
                          className="w-full accent-blue-600"
                        />
                      </label>

                      <label className="flex flex-col gap-4">
                        <div className="flex items-center justify-between gap-4 text-caption">
                          <span className="text-gray-700">
                            <Trans>Post-kill padding</Trans>
                          </span>
                          <span className="text-gray-900 tabular-nums">
                            <Trans>{afterSec}s</Trans>
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.5}
                          max={10}
                          step={0.5}
                          disabled={disabled}
                          value={afterSec}
                          onChange={(e) => patch({ after: Number(e.target.value) })}
                          className="w-full accent-blue-600"
                        />
                      </label>
                    </div>

                    {overrides.victim && (
                      <div className="flex flex-col gap-10 border-t border-t-gray-200 pt-8">
                        <div className="grid grid-cols-2 gap-12">
                          <label className="flex flex-col gap-4">
                            <div className="flex items-center justify-between gap-4 text-caption">
                              <span className="text-gray-700">
                                <Trans>Victim pre-kill</Trans>
                              </span>
                              <span className="text-gray-900 tabular-nums">
                                <Trans>{victimPreSec}s</Trans>
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={5}
                              step={0.5}
                              disabled={disabled}
                              value={victimPreSec}
                              onChange={(e) => patch({ victim_pre: Number(e.target.value) })}
                              className="w-full accent-blue-600"
                            />
                          </label>

                          <label className="flex flex-col gap-4">
                            <div className="flex items-center justify-between gap-4 text-caption">
                              <span className="text-gray-700">
                                <Trans>Victim post-kill</Trans>
                              </span>
                              <span className="text-gray-900 tabular-nums">
                                <Trans>{victimPostSec}s</Trans>
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0.5}
                              max={5}
                              step={0.5}
                              disabled={disabled}
                              value={victimPostSec}
                              onChange={(e) => patch({ victim_post: Number(e.target.value) })}
                              className="w-full accent-blue-600"
                            />
                          </label>
                        </div>

                        <PillRow
                          label={<Trans>Victim POV order</Trans>}
                          value={overrides.victim_interleave ? 'interleave' : 'after'}
                          disabled={disabled}
                          onChange={(value) => patch({ victim_interleave: value === 'interleave' })}
                          options={[
                            { value: 'after', label: <Trans>After killer clips</Trans> },
                            { value: 'interleave', label: <Trans>Interleave per kill (K→V)</Trans> },
                          ]}
                        />
                      </div>
                    )}
                  </div>
                );
              })()}

              {overrides.keys && (
                <PillRow
                  label={<Trans>Keystrokes position</Trans>}
                  value={overrides.keys_position ?? 'bottom_center'}
                  disabled={disabled}
                  onChange={(value) => patch({ keys_position: value })}
                  options={[
                    { value: 'bottom_center', label: <Trans>Bottom center</Trans> },
                    { value: 'minimap_below', label: <Trans>Below radar</Trans> },
                    { value: 'weapon_right', label: <Trans>Right of weapon</Trans> },
                  ]}
                />
              )}

              <PillRow
                label={<Trans>Voice audio</Trans>}
                value={overrides.voice ?? 'mute'}
                disabled={disabled}
                onChange={(value) => patch({ voice: value })}
                options={[
                  { value: 'mute', label: <Trans>Muted</Trans> },
                  { value: 'team', label: <Trans>Team only</Trans> },
                  { value: 'enemy', label: <Trans>Enemy only</Trans> },
                  { value: 'all', label: <Trans>All players</Trans> },
                ]}
              />

              <PillRow
                label={<Trans>Crosshair preset</Trans>}
                value={overrides.crosshair ?? 'default'}
                disabled={disabled}
                onChange={(value) => patch({ crosshair: value })}
                options={[
                  { value: 'default', label: <Trans>Game default</Trans> },
                  { value: 'white', label: <Trans>White</Trans> },
                  { value: 'green', label: <Trans>Green</Trans> },
                  { value: 'cyan', label: <Trans>Cyan</Trans> },
                  { value: 'yellow', label: <Trans>Yellow</Trans> },
                  { value: 'none', label: <Trans>Hidden</Trans> },
                ]}
              />

              <PillRow
                label={<Trans>Camera FOV</Trans>}
                value={overrides.fov ?? 0}
                disabled={disabled}
                onChange={(value) => patch({ fov: value })}
                options={[
                  { value: 0, label: <Trans>Game default</Trans> },
                  { value: 90, label: '90°' },
                  { value: 100, label: '100°' },
                  { value: 110, label: '110°' },
                ]}
              />

              <label className="flex flex-col gap-4">
                <span className="text-caption text-gray-700 tabular-nums">
                  <Trans>Flash opacity ({flashPercent}%)</Trans>
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  disabled={disabled || hud === 'pov'}
                  value={hud === 'pov' ? 1 : (overrides.flash ?? 1)}
                  onChange={(e) => patch({ flash: Number(e.target.value) })}
                  className="accent-blue-600"
                />
              </label>
            </div>
          </section>
        )}

        {panel === 'resolution' && (
          <section className="flex flex-col gap-12 rounded-16 bg-gray-100/70 p-12">
            <h3 className="text-body-strong text-gray-900">
              <Trans>Resolution</Trans>
            </h3>

            <div className="flex flex-col gap-4">
              {(() => {
                const currentRes = overrides.resolution ?? 'native';
                const presetResolutions = ['1280x960', '1440x1080', '1920x1080'] as const;
                const isCustom =
                  currentRes !== 'native' &&
                  !presetResolutions.includes(currentRes as (typeof presetResolutions)[number]);
                const [customW, customH] = isCustom
                  ? currentRes.split('x').map((part) => Number(part) || 0)
                  : [1920, 1080];
                return (
                  <>
                    <div className="grid grid-cols-3 gap-4">
                      {(
                        [
                          { value: '1280x960', label: '1280×960' },
                          { value: '1440x1080', label: '1440×1080' },
                          { value: '1920x1080', label: '1920×1080' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          disabled={disabled}
                          aria-pressed={currentRes === opt.value}
                          onClick={() => patch({ resolution: opt.value })}
                          className={clsx(
                            'min-h-28 cursor-pointer rounded-8 px-8 py-4 text-center text-caption font-medium tabular-nums transition-colors duration-85 focus-visible:outline-2 focus-visible:outline-blue-500 disabled:opacity-50',
                            currentRes === opt.value
                              ? 'bg-blue-500/15 font-semibold text-blue-700 dark:text-blue-400'
                              : 'bg-gray-75 text-gray-700 hover:bg-gray-200 hover:text-gray-900',
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <button
                        type="button"
                        disabled={disabled}
                        aria-pressed={currentRes === 'native'}
                        onClick={() => patch({ resolution: 'native' })}
                        className={clsx(
                          'min-h-28 cursor-pointer rounded-8 px-8 py-4 text-center text-caption font-medium transition-colors duration-85 focus-visible:outline-2 focus-visible:outline-blue-500 disabled:opacity-50',
                          currentRes === 'native'
                            ? 'bg-blue-500/15 font-semibold text-blue-700 dark:text-blue-400'
                            : 'bg-gray-75 text-gray-700 hover:bg-gray-200 hover:text-gray-900',
                        )}
                      >
                        <Trans>Native</Trans>
                      </button>
                      <button
                        type="button"
                        disabled={disabled}
                        aria-pressed={isCustom}
                        onClick={() => {
                          if (!isCustom) {
                            patch({ resolution: '2560x1440' });
                          }
                        }}
                        className={clsx(
                          'min-h-28 cursor-pointer rounded-8 px-8 py-4 text-center text-caption font-medium transition-colors duration-85 focus-visible:outline-2 focus-visible:outline-blue-500 disabled:opacity-50',
                          isCustom
                            ? 'bg-blue-500/15 font-semibold text-blue-700 dark:text-blue-400'
                            : 'bg-gray-75 text-gray-700 hover:bg-gray-200 hover:text-gray-900',
                        )}
                      >
                        <Trans>Custom</Trans>
                      </button>
                    </div>
                    {isCustom && (
                      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-8">
                        <label className="flex items-center gap-4 rounded-6 bg-gray-75 px-8 py-4">
                          <span className="shrink-0 text-caption text-gray-700">
                            <Trans>W</Trans>
                          </span>
                          <input
                            type="number"
                            min={640}
                            max={7680}
                            step={1}
                            disabled={disabled}
                            value={customW || ''}
                            onChange={(e) => {
                              const nextW = Math.min(7680, Math.max(640, Number(e.target.value) || 640));
                              patch({ resolution: `${nextW}x${customH || 1080}` });
                            }}
                            className="w-full min-w-0 bg-transparent text-caption text-gray-900 tabular-nums outline-hidden"
                          />
                        </label>
                        <span className="text-caption text-gray-700">×</span>
                        <label className="flex items-center gap-4 rounded-6 bg-gray-75 px-8 py-4">
                          <span className="shrink-0 text-caption text-gray-700">
                            <Trans>H</Trans>
                          </span>
                          <input
                            type="number"
                            min={480}
                            max={4320}
                            step={1}
                            disabled={disabled}
                            value={customH || ''}
                            onChange={(e) => {
                              const nextH = Math.min(4320, Math.max(480, Number(e.target.value) || 480));
                              patch({ resolution: `${customW || 1920}x${nextH}` });
                            }}
                            className="w-full min-w-0 bg-transparent text-caption text-gray-900 tabular-nums outline-hidden"
                          />
                        </label>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </section>
        )}
      </div>
    </aside>
  );
}

let cachedStudioJobs: LibraryJob[] | undefined;
let cachedStudioEnv: StudioEnvCheck | undefined;

export function Studio() {
  const client = useWebSocketClient();
  const { openSettings } = useSettingsOverlay();
  const getMapThumbnailSrc = useGetMapThumbnailSrc();
  const [params, setParams] = useSearchParams();
  const [jobs, setJobs] = useState<LibraryJob[] | undefined>(cachedStudioJobs);
  const [env, setEnv] = useState<StudioEnvCheck | undefined>(cachedStudioEnv);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<React.ReactNode>();
  const [savedJob, setSavedJob] = useState<string>();
  const [draftsByJob, setDraftsByJob] = useState<Record<string, ParamsDraft>>({});
  const [checkingBlockers, setCheckingBlockers] = useState(false);
  const [blockerModal, setBlockerModal] = useState<{
    job: LibraryJob;
    action: 'start' | 'resume';
    onlyRequestId?: string;
    blockers: StudioRecordingBlocker[];
    stillBlocked: boolean;
  } | null>(null);
  const request = useRef({ version: 0, loading: false, environment: 0 });

  const filteredJobs = useMemo(
    () => (jobs ?? []).filter((job) => job.phase !== 'completed' && job.phase !== 'cancelled'),
    [jobs],
  );
  const completedJobs = useMemo(() => (jobs ?? []).filter((job) => job.phase === 'completed'), [jobs]);

  const selectedId = params.get('job');
  const showHistory =
    completedJobs.length > 0 && (filteredJobs.length === 0 || completedJobs.some((job) => job.id === selectedId));
  const visibleJobs = showHistory ? completedJobs : filteredJobs;
  const selected = visibleJobs.find((job) => job.id === selectedId) ?? visibleJobs[0];
  // A progress update should not restart the poll when the set of UUIDs is unchanged.
  const activeJobIds = useMemo(
    () =>
      (jobs ?? [])
        .filter((job) => isStudioPhaseActive(job.phase))
        .map((job) => job.id)
        .sort()
        .join(','),
    [jobs],
  );

  const refreshEnv = useCallback(async () => {
    const version = ++request.current.environment;
    try {
      const result = await client.send({ name: RendererClientMessageName.StudioEnvCheck });
      if (version !== request.current.environment) return undefined;
      cachedStudioEnv = result;
      setEnv(result);
      return result;
    } catch {
      // Ignore transient env check errors.
      return undefined;
    }
  }, [client]);

  const refreshLibrary = useCallback(async () => {
    const state = request.current;
    const version = ++state.version;
    state.loading = true;
    try {
      const result = await client.send({ name: RendererClientMessageName.StudioLibrary });
      if (version === state.version) {
        cachedStudioJobs = result;
        setJobs(result);
      }
    } catch {
      if (version === state.version) {
        setError(<Trans>Could not load the recording library.</Trans>);
      }
    } finally {
      if (version === state.version) state.loading = false;
    }
  }, [client]);

  useEffect(() => {
    const state = request.current;
    const scheduled = setTimeout(() => {
      void refreshLibrary();
      void refreshEnv();
    }, 0);
    return () => {
      state.version++;
      state.environment++;
      clearTimeout(scheduled);
    };
  }, [refreshLibrary, refreshEnv]);

  useEffect(() => {
    if (busy || !activeJobIds) return;
    return pollRecordingStatus({
      ids: activeJobIds.split(','),
      read: (id) => client.send({ name: RendererClientMessageName.StudioStatus, payload: id }),
      version: () => (request.current.loading ? undefined : request.current.version),
      visibility: document,
      apply: (updates) => {
        setJobs((previous) => previous && mergeRecordingStatus(previous, updates));
        if (updates.some((update) => !isStudioPhaseActive(update.phase))) void refreshLibrary();
      },
    });
  }, [activeJobIds, busy, client, refreshLibrary]);

  const handleSelect = useCallback(
    (id: string) => {
      setSavedJob(undefined);
      setParams({ job: id });
    },
    [setParams],
  );

  const run = useCallback(
    async (id: string, action: StudioControl['action']) => {
      if (busy) return;
      setBusy(true);
      setError(undefined);
      try {
        const result = await client.send({
          name: RendererClientMessageName.StudioControl,
          payload: { id, action },
        });
        if (!result.accepted) {
          setError(
            result.reason === 'busy' ? (
              <Trans>Another video task is running.</Trans>
            ) : (
              <Trans>This action is unavailable for the current task.</Trans>
            ),
          );
        } else {
          setParams({ job: id });
        }
      } catch {
        setError(<Trans>The recording service could not perform this action.</Trans>);
      } finally {
        await refreshLibrary();
        setBusy(false);
      }
    },
    [busy, client, refreshLibrary, setParams],
  );

  const normalizeOverrides = (overrides: StudioVisualOverrides): StudioVisualOverrides => {
    const hud = overrides.hud ?? 'clean';
    const radar = Boolean(overrides.radar);
    return {
      ...overrides,
      flash: hud === 'pov' ? 1 : (overrides.flash ?? 1),
      radar,
      radar_mode: radar ? (overrides.radar_mode ?? 0) : -1,
      stats: Boolean(overrides.stats && (hud === 'pov' || overrides.keys || overrides.voice !== 'mute')),
    };
  };

  const handleSaveDraft = useCallback(
    async (job: LibraryJob) => {
      if (busy) return;
      const draft = draftsByJob[job.id] ?? buildInitialDraft(job);
      setBusy(true);
      setError(undefined);
      setSavedJob(undefined);
      try {
        const updated = await client.send({
          name: RendererClientMessageName.StudioUpdateJob,
          payload: {
            jobId: job.id,
            preset: 'clean',
            visualOverrides: normalizeOverrides(draft.overrides),
            fast: true,
          },
        });
        if ('error' in updated) {
          setError(<Trans>Could not update recording parameters.</Trans>);
        } else {
          setDraftsByJob((prev) => ({
            ...prev,
            [job.id]: { ...draft, dirty: false },
          }));
          setSavedJob(job.id);
        }
      } catch {
        setError(<Trans>Could not update recording parameters.</Trans>);
      } finally {
        await refreshLibrary();
        setBusy(false);
      }
    },
    [busy, client, draftsByJob, refreshLibrary],
  );

  const handleStartWithDraft = useCallback(
    async (job: LibraryJob, action: 'start' | 'resume', onlyRequestId?: string, skipBlockerCheck = false) => {
      if (busy) return;
      if (!skipBlockerCheck) {
        setCheckingBlockers(true);
        const liveEnv = await refreshEnv();
        setCheckingBlockers(false);
        if (!liveEnv) {
          setError(<Trans>The recording service could not perform this action.</Trans>);
          return;
        }
        if (liveEnv.blockers.length > 0) {
          setBlockerModal({
            job,
            action,
            onlyRequestId,
            blockers: liveEnv.blockers,
            stillBlocked: false,
          });
          return;
        }
      }
      const draft = draftsByJob[job.id] ?? buildInitialDraft(job);
      setBusy(true);
      setError(undefined);
      try {
        const updated = await client.send({
          name: RendererClientMessageName.StudioUpdateJob,
          payload: {
            jobId: job.id,
            preset: 'clean',
            visualOverrides: normalizeOverrides(draft.overrides),
            fast: false,
          },
        });
        if ('error' in updated) {
          setError(<Trans>Could not update recording parameters.</Trans>);
          return;
        }
        if (updated.errors.length > 0) {
          setError(updated.errors.join(' · '));
          return;
        }
        setDraftsByJob((prev) => ({
          ...prev,
          [job.id]: { ...draft, dirty: false },
        }));
        const controlResult = await client.send({
          name: RendererClientMessageName.StudioControl,
          payload: { id: job.id, action, options: { onlyRequestId } },
        });
        if (!controlResult.accepted) {
          setError(
            controlResult.reason === 'busy' ? (
              <Trans>Another video task is running.</Trans>
            ) : controlResult.reason === 'cs2-not-found' ? (
              <>
                <Trans>CS2 executable path (cs2.exe)</Trans> · <Trans>File not found</Trans>
              </>
            ) : (
              <Trans>This action is unavailable for the current task.</Trans>
            ),
          );
        } else {
          setParams({ job: job.id });
        }
      } catch {
        setError(<Trans>The recording service could not perform this action.</Trans>);
      } finally {
        await refreshLibrary();
        setBusy(false);
      }
    },
    [busy, client, draftsByJob, refreshEnv, refreshLibrary, setParams],
  );

  const handleRecheckAndStart = useCallback(async () => {
    if (!blockerModal || checkingBlockers) return;
    setCheckingBlockers(true);
    const liveEnv = await refreshEnv();
    setCheckingBlockers(false);
    if (!liveEnv) {
      setBlockerModal(null);
      setError(<Trans>The recording service could not perform this action.</Trans>);
      return;
    }
    if (liveEnv.blockers.length > 0) {
      setBlockerModal({
        ...blockerModal,
        blockers: liveEnv.blockers,
        stillBlocked: true,
      });
      return;
    }
    const { job, action, onlyRequestId } = blockerModal;
    setBlockerModal(null);
    await handleStartWithDraft(job, action, onlyRequestId, true);
  }, [blockerModal, checkingBlockers, handleStartWithDraft, refreshEnv]);

  const handleRemoveClip = useCallback(
    async (jobId: string, removeRequestId: string) => {
      if (busy) return;
      setBusy(true);
      setError(undefined);
      try {
        const result = await client.send({
          name: RendererClientMessageName.StudioUpdateJob,
          payload: { jobId, removeRequestId },
        });
        if ('error' in result) {
          setError(<Trans>Could not update recording parameters.</Trans>);
        }
      } catch {
        setError(<Trans>Could not update recording parameters.</Trans>);
      } finally {
        await refreshLibrary();
        setBusy(false);
      }
    },
    [busy, client, refreshLibrary],
  );

  const queueCount = filteredJobs.length;
  const envBlockers = env?.blockers ?? [];
  const hasAntiCheatBlocker = envBlockers.some((b) => b.severity === 'error');
  const blockerNames = envBlockers.map((b) => b.name).join(' / ');
  const envOk = Boolean(
    env && env.cs2Ready && env.ffmpegReady && env.obsConfigured && env.toolsReady && envBlockers.length === 0,
  );
  const selectedEditable = Boolean(selected && (selected.phase === 'ready' || isStudioPhaseRetryable(selected.phase)));
  const savedDraft = useMemo(() => selected && buildInitialDraft(selected), [selected]);
  const selectedDraft = selected && selectedEditable ? (draftsByJob[selected.id] ?? savedDraft) : savedDraft;
  const selectedUniqueRequests = useMemo(
    () => (selected ? new Set(selected.clips.map((c) => c.requestId)).size : 0),
    [selected],
  );
  const selectedGroupedClips = useMemo(() => (selected ? groupClipsByRound(selected.clips) : []), [selected]);
  const completed = selected?.completed ?? 0;
  const total = selected?.total ?? 0;
  const clipCount = selectedGroupedClips.length;
  const hasClips = selected?.media.some((item) => item.kind === 'clip');

  return (
    <div className="mx-auto flex size-full min-h-0 max-w-match-table flex-col overflow-y-auto bg-gray-50 px-16 pt-8 pb-16 lg:px-24">
      <header className="mb-12 flex shrink-0 flex-wrap items-center justify-between gap-12 rounded-16 border border-gray-300/60 bg-gray-75 px-16 py-12">
        <div className="flex flex-wrap items-center gap-10">
          <h1 className="text-subtitle text-gray-900">
            <Trans>Recording queue</Trans>
          </h1>
          {env && (
            <div className="flex flex-wrap items-center gap-8">
              <span
                className={clsx(
                  'inline-flex items-center gap-4 rounded-6 px-8 py-4 text-caption',
                  envOk ? 'bg-green-400/15 text-green-700' : 'bg-red-500/15 text-red-600',
                )}
              >
                {envOk ? (
                  <svg className="size-12 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path
                      d="M3.5 8.5L6.5 11.5L12.5 4.5"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                ) : (
                  <svg className="size-12 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path
                      d="M8 4.5V8.5M8 11.5H8.01M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0Z"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
                {envOk ? <Trans>Environment ready</Trans> : <Trans>Environment incomplete</Trans>}
              </span>
              <Button onClick={() => openSettings(SettingsCategory.Video)}>
                <Trans>Configure environment</Trans>
              </Button>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-8">
          <Link
            to={RoutePath.StudioSelect}
            className="inline-flex h-32 items-center rounded-full bg-blue-700 px-16 text-caption font-semibold text-white hover:opacity-90 focus-visible:outline-blue-500 dark:bg-blue-400 dark:text-black"
          >
            <Trans>Add clips</Trans>
          </Link>
          <Button
            onClick={() => {
              setError(undefined);
              void refreshLibrary();
              void refreshEnv();
            }}
          >
            <Trans>Refresh</Trans>
          </Button>
        </div>
      </header>

      {envBlockers.length > 0 && (
        <div
          role="status"
          className={clsx(
            'mb-12 flex flex-wrap items-center justify-between gap-12 rounded-12 border px-16 py-10',
            hasAntiCheatBlocker
              ? 'border-orange-500/40 bg-orange-500/12 text-orange-700'
              : 'border-blue-500/30 bg-blue-600/10 text-blue-700',
          )}
        >
          <div className="flex min-w-0 flex-1 items-start gap-10">
            <svg className="mt-2 size-16 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M8 2.2L14.2 13.2H1.8L8 2.2Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
              <path d="M8 6.2V9.4M8 11.4H8.01" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <div className="flex min-w-0 flex-col gap-2">
              <p className="text-body-strong">
                {hasAntiCheatBlocker ? (
                  <Trans>Anti-cheat detected ({blockerNames}) — please exit it before recording</Trans>
                ) : (
                  <Trans>{blockerNames} is currently running</Trans>
                )}
              </p>
              <p className="text-caption opacity-90">
                {hasAntiCheatBlocker ? (
                  <Trans>
                    Kernel anti-cheat blocks automated CS2 recording launches (Access Denied). Right-click its tray icon
                    to exit, then click Re-check.
                  </Trans>
                ) : (
                  <Trans>
                    Close the running CS2 window first so DemoCraft can launch it cleanly for demo recording.
                  </Trans>
                )}
              </p>
            </div>
          </div>
          <Button
            isDisabled={checkingBlockers}
            onClick={() => {
              setCheckingBlockers(true);
              void refreshEnv().finally(() => setCheckingBlockers(false));
            }}
          >
            {checkingBlockers ? <Trans>Checking…</Trans> : <Trans>I have exited — Re-check</Trans>}
          </Button>
        </div>
      )}

      {error && (
        <p role="alert" className="mb-12 text-caption text-red-600">
          {error}
        </p>
      )}

      {jobs ? (
        visibleJobs.length > 0 ? (
          <div className="grid min-w-0 flex-1 grid-cols-1 content-start gap-12 lg:min-h-studio-workspace lg:grid-cols-[minmax(0,1fr)_var(--spacing-studio-settings)] lg:grid-rows-[auto_minmax(0,1fr)] xl:grid-cols-[var(--spacing-studio-queue)_minmax(0,1fr)_var(--spacing-studio-settings)] xl:grid-rows-1">
            <aside
              className="flex min-h-0 min-w-0 flex-col gap-8 rounded-16 border border-gray-300/60 bg-gray-75 p-10 lg:col-span-2 xl:col-span-1"
              aria-labelledby="studio-queue"
            >
              <h2 id="studio-queue" className="sr-only">
                <Trans>Recording tasks</Trans>
              </h2>
              <div className="flex shrink-0 flex-wrap items-center gap-4 rounded-12 bg-gray-100 p-4">
                {(
                  [
                    { history: false, job: filteredJobs[0], label: <Trans>Pending queue ({queueCount})</Trans> },
                    {
                      history: true,
                      job: completedJobs[0],
                      label: (
                        <>
                          <Trans>Completed</Trans> · {completedJobs.length}
                        </>
                      ),
                    },
                  ] as const
                ).map(({ history, job, label }) => (
                  <button
                    key={String(history)}
                    type="button"
                    disabled={!job}
                    aria-pressed={showHistory === history}
                    onClick={() => handleSelect(job.id)}
                    className={clsx(
                      'min-h-28 cursor-pointer rounded-8 px-8 text-caption font-medium focus-visible:outline-blue-500 disabled:cursor-default disabled:opacity-60 xl:flex-1',
                      showHistory === history
                        ? 'bg-blue-500/15 text-blue-700 dark:text-blue-400'
                        : 'text-gray-700 enabled:hover:text-gray-900',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex min-h-0 gap-4 overflow-x-auto xl:flex-1 xl:flex-col xl:overflow-y-auto xl:pr-4">
                {visibleJobs.map((job) => (
                  <JobQueueItem key={job.id} job={job} isSelected={selected?.id === job.id} onSelect={handleSelect} />
                ))}
              </div>
            </aside>

            {selected && (
              <section className="flex min-h-0 min-w-0 flex-col gap-12 lg:overflow-y-auto">
                <div className="flex shrink-0 flex-col gap-12 rounded-16 border border-gray-300/60 bg-gray-75 p-16">
                  <div className="flex flex-wrap items-center justify-between gap-12">
                    <div className="flex min-w-0 items-center gap-12">
                      {selected.maps?.[0] && (
                        <img
                          src={getMapThumbnailSrc(selected.maps[0], Game.CS2)}
                          alt=""
                          className="aspect-video h-48 shrink-0 rounded-8 object-cover"
                        />
                      )}
                      <div className="flex min-w-0 flex-col gap-4">
                        <div className="flex flex-wrap items-center gap-8">
                          <h2 className="text-subtitle break-all text-gray-900">
                            {selected.maps?.join(' · ') || selected.id.slice(0, 8)}
                          </h2>
                          <JobStatusBadge phase={selected.phase} />
                        </div>
                        <div className="flex flex-wrap items-center gap-8 text-caption text-gray-700 tabular-nums">
                          <span className="rounded-6 bg-gray-100 px-8 py-2 text-gray-900">
                            {selected.player ?? selected.steamId}
                          </span>
                          <span className="rounded-6 bg-gray-100 px-8 py-2 text-gray-800">
                            <Trans>{clipCount} clips</Trans>
                          </span>
                          <span className="rounded-6 bg-gray-100 px-8 py-2 text-gray-800">
                            <DurationLabel seconds={selected.seconds} />
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-8">
                      {showHistory && (
                        <>
                          {hasClips && (
                            <Link
                              to={{
                                pathname: RoutePath.StudioEditor,
                                search: new URLSearchParams({ job: selected.id }).toString(),
                              }}
                              className="inline-flex min-h-32 items-center rounded-full bg-blue-500/15 px-12 text-caption font-semibold text-blue-700 hover:bg-blue-500/25 focus-visible:outline-blue-500 dark:text-blue-400"
                            >
                              <Trans>Open in edit workstation</Trans>
                            </Link>
                          )}
                          <Link
                            to={{
                              pathname: RoutePath.StudioMedia,
                              search: new URLSearchParams({ job: selected.id }).toString(),
                            }}
                            className="inline-flex min-h-32 items-center rounded-full bg-gray-100 px-12 text-caption font-medium text-gray-900 hover:bg-gray-200 focus-visible:outline-blue-500"
                          >
                            <Trans>Manage recorded media</Trans>
                          </Link>
                        </>
                      )}
                      {selected.phase === 'ready' && (
                        <button
                          type="button"
                          disabled={busy || checkingBlockers}
                          onClick={() => void handleStartWithDraft(selected, 'start')}
                          className="inline-flex h-32 cursor-pointer items-center gap-8 rounded-full bg-blue-700 px-20 text-caption font-semibold text-white transition-colors duration-85 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-blue-500 active:scale-[0.98] disabled:opacity-50 dark:bg-blue-400 dark:text-black"
                        >
                          <svg className="size-12 shrink-0" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                            <path d="M4.5 3.2L12.5 8L4.5 12.8V3.2Z" />
                          </svg>
                          <Trans>Start recording</Trans>
                        </button>
                      )}
                      {selected.phase === 'recording' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void run(selected.id, 'pause')}
                          className="inline-flex h-32 cursor-pointer items-center gap-8 rounded-full bg-gray-200 px-16 text-caption font-semibold text-gray-900 transition-colors duration-85 hover:bg-gray-300 focus-visible:outline-2 focus-visible:outline-blue-500 active:scale-[0.98] disabled:opacity-50"
                        >
                          <svg className="size-12 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                            <path
                              d="M5.5 3.5V12.5M10.5 3.5V12.5"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              strokeLinecap="round"
                            />
                          </svg>
                          <Trans>Pause</Trans>
                        </button>
                      )}
                      {isStudioPhaseRetryable(selected.phase) && (
                        <button
                          type="button"
                          disabled={busy || checkingBlockers}
                          onClick={() => void handleStartWithDraft(selected, 'resume')}
                          className="inline-flex h-32 cursor-pointer items-center gap-8 rounded-full bg-blue-700 px-20 text-caption font-semibold text-white transition-colors duration-85 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-blue-500 active:scale-[0.98] disabled:opacity-50 dark:bg-blue-400 dark:text-black"
                        >
                          <svg className="size-12 shrink-0" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                            <path d="M4.5 3.2L12.5 8L4.5 12.8V3.2Z" />
                          </svg>
                          {selected.phase === 'failed' ? (
                            <Trans>Retry recording</Trans>
                          ) : (
                            <Trans>Resume recording</Trans>
                          )}
                        </button>
                      )}
                      {(selected.phase === 'recording' ||
                        selected.phase === 'ready' ||
                        isStudioPhaseRetryable(selected.phase)) && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void run(selected.id, 'cancel')}
                          className="h-32 cursor-pointer rounded-full bg-gray-100 px-16 text-caption font-medium text-gray-700 transition-colors duration-85 hover:bg-red-500/15 hover:text-red-400 focus-visible:outline-2 focus-visible:outline-blue-500 disabled:opacity-50"
                        >
                          <Trans>Cancel task</Trans>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-12">
                    <progress
                      aria-label={`${completed} / ${total}`}
                      className="h-8 min-w-0 flex-1 accent-blue-600"
                      value={selected.completed}
                      max={Math.max(1, selected.total)}
                    />
                    <span className="shrink-0 text-caption text-gray-700 tabular-nums">
                      <Trans>
                        {completed} of {total} tasks
                      </Trans>
                      {selected.phase === 'recording' && selected.finishAt !== undefined && (
                        <>
                          {' · '}
                          <RecordingTimeLeft key={selected.finishAt} finishAt={selected.finishAt} />
                        </>
                      )}
                    </span>
                  </div>

                  {(selected.error || selected.errors.length > 0) && (
                    <div
                      role="alert"
                      className="flex flex-col gap-4 rounded-8 bg-red-400/12 p-12 break-all text-red-700 dark:text-red-400"
                    >
                      {selected.error && (
                        <p className="text-body-strong">
                          <RecordingFailure error={selected.error} />
                        </p>
                      )}
                      {selected.errors.map((item, index) => (
                        <p key={index} className="text-caption">
                          {item}
                        </p>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex min-h-studio-clips flex-1 flex-col gap-12 rounded-16 border border-gray-300/60 bg-gray-75 p-16 max-lg:h-studio-preview max-lg:flex-none">
                  <h3 className="text-body-strong text-gray-900">
                    <Trans>Planned clips ({clipCount})</Trans>
                  </h3>
                  <VirtualClipList
                    key={selected.id}
                    clips={selectedGroupedClips}
                    remaining={selected.remaining}
                    failures={selected.failures}
                    canRecord={selectedEditable && !checkingBlockers && selected.remaining.length > 1}
                    canRemove={selectedEditable && selectedUniqueRequests > 1}
                    busy={busy}
                    onRecord={(requestId) =>
                      void handleStartWithDraft(selected, selected.phase === 'ready' ? 'start' : 'resume', requestId)
                    }
                    onRemove={(requestId) => void handleRemoveClip(selected.id, requestId)}
                  />
                </div>
              </section>
            )}

            {selected && selectedDraft && (
              <RecordingConfigPanel
                key={selected.id}
                draft={selectedDraft}
                editable={selectedEditable}
                busy={busy}
                savedNotice={savedJob === selected.id}
                onChange={(next) => {
                  setSavedJob(undefined);
                  const baseline = savedDraft?.overrides;
                  const dirty = (Object.keys(next.overrides) as (keyof StudioVisualOverrides)[]).some(
                    (key) => next.overrides[key] !== baseline?.[key],
                  );
                  setDraftsByJob((prev) => ({ ...prev, [selected.id]: { overrides: next.overrides, dirty } }));
                }}
                onSave={() => handleSaveDraft(selected)}
              />
            )}
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-16 rounded-16 border border-gray-300/60 bg-gray-75 p-24">
            <p className="text-subtitle text-gray-900">
              <Trans>No recording tasks yet.</Trans>
            </p>
            <Link
              to={RoutePath.StudioSelect}
              className="rounded-full bg-blue-700 px-16 py-8 text-body-strong text-white hover:opacity-90 focus-visible:outline-blue-500 dark:bg-blue-400 dark:text-black"
            >
              <Trans>Select clips to record</Trans>
            </Link>
          </div>
        )
      ) : (
        !error && (
          <p role="status" className="text-caption text-gray-700">
            <Trans>Loading recording tasks…</Trans>
          </p>
        )
      )}

      {blockerModal && (
        <div
          className="fixed inset-0 z-20 flex items-center justify-center bg-black/60 p-16"
          onClick={() => {
            if (!checkingBlockers) setBlockerModal(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="flex w-full max-w-[480px] flex-col gap-16 rounded-12 border border-gray-300 bg-gray-75 p-20 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-12">
              <div className="flex size-32 shrink-0 items-center justify-center rounded-8 bg-orange-500/15 text-orange-600">
                <svg className="size-16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="M8 2.2L14.2 13.2H1.8L8 2.2Z"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinejoin="round"
                  />
                  <path d="M8 6.2V9.4M8 11.4H8.01" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-4">
                <h2 className="text-subtitle text-gray-900">
                  <Trans>Blocking process detected before recording</Trans>
                </h2>
                <p className="text-caption leading-relaxed text-gray-700">
                  <Trans>
                    The following background programs can prevent DemoCraft from launching CS2 for recording (Access
                    Denied). Please exit them from the Windows system tray first.
                  </Trans>
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-8 rounded-8 bg-gray-100 p-12">
              {blockerModal.blockers.map((blocker) => {
                const procText = blocker.processes.join(', ');
                return (
                  <div key={blocker.id} className="flex items-center justify-between gap-8 text-caption">
                    <span className="font-semibold text-gray-900">{blocker.name}</span>
                    <span className="rounded-4 bg-orange-500/15 px-8 py-2 text-orange-700">{procText}</span>
                  </div>
                );
              })}
            </div>

            {blockerModal.stillBlocked && (
              <p className="rounded-8 bg-red-500/12 px-12 py-8 text-caption text-red-600">
                <Trans>Still detected in background. Please make sure the anti-cheat client is fully exited.</Trans>
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-8">
              <Button isDisabled={checkingBlockers} onClick={() => setBlockerModal(null)}>
                <Trans>Cancel</Trans>
              </Button>
              <Button
                isDisabled={checkingBlockers}
                onClick={() => {
                  const { job, action, onlyRequestId } = blockerModal;
                  setBlockerModal(null);
                  void handleStartWithDraft(job, action, onlyRequestId, true);
                }}
              >
                <Trans>Try anyway</Trans>
              </Button>
              <Button
                variant={ButtonVariant.Primary}
                isDisabled={checkingBlockers}
                onClick={() => void handleRecheckAndStart()}
              >
                {checkingBlockers ? <Trans>Checking…</Trans> : <Trans>Re-check and start</Trans>}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
