import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Plural, Trans } from '@lingui/react/macro';
import clsx from 'clsx';
import type { LibraryJob } from 'csdm/server/handlers/renderer-process/video/studio-handler';
import type { StudioControl, StudioTransition } from 'csdm/server/studio-session';
import { RendererClientMessageName } from 'csdm/server/messages/renderer-client-message-name';
import { Button, ButtonVariant } from 'csdm/ui/components/buttons/button';
import { RevealButton } from 'csdm/ui/components/buttons/reveal-button';
import { useWebSocketClient } from 'csdm/ui/hooks/use-web-socket-client';
import { RoutePath } from 'csdm/ui/routes-paths';
import { useSettingsOverlay } from 'csdm/ui/settings/use-settings-overlay';
import { SettingsCategory } from 'csdm/ui/settings/settings-category';
import { DurationLabel, FileSizeLabel, isStudioPhaseActive, JobStatusBadge } from './studio-shared';

const TRANSITIONS: { value: StudioTransition; label: React.ReactNode }[] = [
  { value: 'none', label: <Trans>None</Trans> },
  { value: 'fade', label: <Trans>Fade</Trans> },
  { value: 'flash', label: <Trans>Flash</Trans> },
  { value: 'dip_black', label: <Trans>Dip to black</Trans> },
];

type ExportAction = Extract<StudioControl['action'], 'export' | 'quick-cut' | 'litecut' | 'keys-overlay'>;

function toFileUrl(filePath: string) {
  const normalized = filePath.replace(/\\/g, '/');
  return encodeURI(normalized.startsWith('/') ? `file://${normalized}` : `file:///${normalized}`);
}

function formatClock(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const PLAYBACK_RATES = [0.5, 1, 1.5, 2] as const;

let cachedEditorJobs: LibraryJob[] | undefined;

export function StudioEditor() {
  const client = useWebSocketClient();
  const { openSettings } = useSettingsOverlay();
  const [params, setParams] = useSearchParams();
  const [jobs, setJobs] = useState<LibraryJob[] | undefined>(cachedEditorJobs);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<React.ReactNode>();
  const [previewPath, setPreviewPath] = useState<string>();
  const [pendingAction, setPendingAction] = useState<ExportAction>();
  const [completedAction, setCompletedAction] = useState<{ action: ExportAction; filePath?: string }>();
  const [clipOrderByJob, setClipOrderByJob] = useState<Record<string, string[]>>({});
  const [transitionsByJob, setTransitionsByJob] = useState<Record<string, StudioTransition[]>>({});
  const [dragState, setDragState] = useState<{ fromIndex: number; overIndex: number } | null>(null);
  const clipRowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const pointerDragRef = useRef<{
    fromIndex: number;
    overIndex: number;
    startY: number;
    active: boolean;
    clipPath: string;
  } | null>(null);
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const wasExportingRef = useRef(false);
  const request = useRef(0);

  const editableJobs = useMemo(
    () =>
      (jobs ?? []).filter(
        (job) => job.phase === 'completed' || job.phase === 'exporting' || job.media.length > 0 || job.edits.length > 0,
      ),
    [jobs],
  );

  const selected = editableJobs.find((job) => job.id === params.get('job')) ?? editableJobs[0];
  const isSelectedExporting = Boolean(selected && isStudioPhaseActive(selected.phase));
  const isAnyExporting = editableJobs.some((job) => isStudioPhaseActive(job.phase));

  const rawClips = useMemo(() => {
    if (!selected) return [];
    const clips = selected.media.filter((item) => item.kind === 'clip');
    const savedOrder = clipOrderByJob[selected.id];
    if (!savedOrder || savedOrder.length === 0) return clips;
    const byKey = new Map(clips.map((c) => [c.requestId ?? c.path, c]));
    const ordered = savedOrder.map((k) => byKey.get(k)).filter((c): c is NonNullable<typeof c> => Boolean(c));
    const seen = new Set(ordered.map((c) => c.requestId ?? c.path));
    for (const c of clips) {
      if (!seen.has(c.requestId ?? c.path)) ordered.push(c);
    }
    return ordered;
  }, [selected, clipOrderByJob]);

  const exportedVideos = useMemo(
    () => (selected ? selected.media.filter((item) => item.kind === 'montage') : []),
    [selected],
  );

  const gapTransitions = useMemo(() => {
    if (!selected || rawClips.length <= 1) return [];
    const saved = transitionsByJob[selected.id] ?? [];
    return Array.from({ length: rawClips.length - 1 }, (_, idx) => saved[idx] ?? 'fade');
  }, [selected, rawClips.length, transitionsByJob]);

  const activeMedia = useMemo(() => {
    if (!selected || selected.media.length === 0) return undefined;
    if (previewPath) {
      const matched = selected.media.find((item) => item.path === previewPath);
      if (matched) return matched;
    }
    return exportedVideos[0] ?? rawClips[0] ?? selected.media[0];
  }, [selected, previewPath, exportedVideos, rawClips]);

  // Pause inactive preloaded video elements and sync transport state when switching active clip
  useEffect(() => {
    for (const [mediaPath, el] of Object.entries(videoRefs.current)) {
      if (el && mediaPath !== activeMedia?.path && !el.paused) {
        el.pause();
      }
    }
    const activeEl = activeMedia ? videoRefs.current[activeMedia.path] : null;
    if (activeEl) {
      activeEl.volume = volume;
      activeEl.muted = muted;
      activeEl.playbackRate = playbackRate;
      const syncTimer = setTimeout(() => {
        setCurrentTime(activeEl.currentTime || 0);
        setDuration(Number.isFinite(activeEl.duration) ? activeEl.duration : (activeMedia?.seconds ?? 0));
        setIsPlaying(!activeEl.paused);
      }, 0);
      return () => clearTimeout(syncTimer);
    }
  }, [activeMedia, volume, muted, playbackRate]);

  function getActiveVideo() {
    return activeMedia ? videoRefs.current[activeMedia.path] : null;
  }

  function togglePlay() {
    const el = getActiveVideo();
    if (!el) return;
    if (el.paused) {
      void el.play();
    } else {
      el.pause();
    }
  }

  function seekTo(nextTime: number) {
    const el = getActiveVideo();
    if (!el) return;
    const clamped = Math.max(0, Math.min(duration || activeMedia?.seconds || 0, nextTime));
    el.currentTime = clamped;
    setCurrentTime(clamped);
  }

  function toggleFullscreen() {
    const stage = stageRef.current;
    if (!stage) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void stage.requestFullscreen();
    }
  }

  const refresh = useCallback(async () => {
    const version = ++request.current;
    try {
      const result = await client.send({ name: RendererClientMessageName.StudioLibrary });
      if (version === request.current) {
        cachedEditorJobs = result;
        setJobs(result);
      }
    } catch {
      if (version === request.current) {
        setError(<Trans>Could not load the recording library.</Trans>);
      }
    }
  }, [client]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void refresh();
    }, 0);
    return () => clearTimeout(timer);
  }, [refresh]);

  useEffect(() => {
    if (!isAnyExporting) return;
    const interval = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 1200);
    return () => clearInterval(interval);
  }, [isAnyExporting, refresh]);

  useEffect(() => {
    if (isSelectedExporting) {
      wasExportingRef.current = true;
      return;
    }
    if (wasExportingRef.current && selected && pendingAction) {
      wasExportingRef.current = false;
      const newestExport = selected.media.find((m) => m.kind === 'montage');
      const producedPath = pendingAction === 'litecut' ? selected.edits[0]?.path : newestExport?.path;
      const finishedAction = pendingAction;
      const timer = setTimeout(() => {
        if (newestExport && finishedAction !== 'litecut') {
          setPreviewPath(newestExport.path);
        }
        setCompletedAction({ action: finishedAction, filePath: producedPath });
        setPendingAction(undefined);
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [isSelectedExporting, pendingAction, selected]);

  const reorderClips = useCallback(
    (fromIndex: number, toIndex: number) => {
      if (!selected || fromIndex === toIndex || toIndex < 0 || toIndex >= rawClips.length) return;
      const keys = rawClips.map((c) => c.requestId ?? c.path);
      const [moved] = keys.splice(fromIndex, 1);
      keys.splice(toIndex, 0, moved);
      setClipOrderByJob((prev) => ({ ...prev, [selected.id]: keys }));
    },
    [selected, rawClips],
  );

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const state = pointerDragRef.current;
      if (!state) return;
      if (!state.active && Math.abs(e.clientY - state.startY) >= 4) {
        state.active = true;
        setDragState({ fromIndex: state.fromIndex, overIndex: state.overIndex });
      }
      if (!state.active) return;

      let nextOver = state.overIndex;
      for (let i = 0; i < clipRowRefs.current.length; i++) {
        const el = clipRowRefs.current[i];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        const midY = rect.top + rect.height / 2;
        if (e.clientY < midY) {
          nextOver = i;
          break;
        }
        nextOver = i;
      }
      if (nextOver !== state.overIndex) {
        state.overIndex = nextOver;
        setDragState({ fromIndex: state.fromIndex, overIndex: nextOver });
      }
    };

    const handlePointerUp = () => {
      const state = pointerDragRef.current;
      if (!state) return;
      pointerDragRef.current = null;
      setDragState(null);
      if (state.active) {
        if (state.fromIndex !== state.overIndex) {
          reorderClips(state.fromIndex, state.overIndex);
        }
      } else {
        setPreviewPath(state.clipPath);
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [reorderClips]);

  function updateGapTransition(gapIndex: number, value: StudioTransition) {
    if (!selected) return;
    const next = [...gapTransitions];
    next[gapIndex] = value;
    setTransitionsByJob((prev) => ({ ...prev, [selected.id]: next }));
  }

  async function runExport(action: ExportAction) {
    if (!selected || busy) return;
    setBusy(true);
    setError(undefined);
    setCompletedAction(undefined);
    setPendingAction(action);
    wasExportingRef.current = true;
    try {
      const clipOrder = rawClips.map((c) => c.requestId).filter((id): id is string => Boolean(id));
      const options: StudioControl['options'] =
        action === 'export'
          ? {
              transition: gapTransitions[0] ?? 'fade',
              transitionSeconds: 0.35,
              clipOrder,
              transitions: gapTransitions,
            }
          : action === 'quick-cut'
            ? { clipOrder }
            : action === 'keys-overlay'
              ? { clipRequestId: activeMedia?.requestId ?? rawClips[0]?.requestId }
              : undefined;
      const result = await client.send({
        name: RendererClientMessageName.StudioControl,
        payload: { id: selected.id, action, options },
      });
      if (!result.accepted) {
        setPendingAction(undefined);
        wasExportingRef.current = false;
        setError(
          result.reason === 'busy' ? (
            <Trans>Another video task is running.</Trans>
          ) : (
            <Trans>This action is unavailable for the current task.</Trans>
          ),
        );
      }
    } catch {
      setPendingAction(undefined);
      wasExportingRef.current = false;
      setError(<Trans>The recording service could not perform this action.</Trans>);
    } finally {
      await refresh();
      setBusy(false);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-gray-50 p-16">
      <header className="mb-12 flex flex-wrap items-center justify-between gap-12">
        <div className="flex items-baseline gap-12">
          <h1 className="text-subtitle text-gray-900">
            <Trans>Edit workstation</Trans>
          </h1>
          <p className="text-caption text-gray-600">
            <Trans>Drag clips to reorder, set transitions between cuts, and export montages.</Trans>
          </p>
        </div>
        <div className="flex items-center gap-8">
          <Button onClick={() => openSettings(SettingsCategory.Video)}>
            <Trans>Output folders</Trans>
          </Button>
          {activeMedia && (
            <Button onClick={() => window.csdm.browseToFile(activeMedia.path)}>
              <Trans>Open output folder</Trans>
            </Button>
          )}
          <Link
            to={RoutePath.Studio}
            className="rounded-8 bg-gray-200 px-12 py-8 text-caption text-gray-900 no-underline hover:bg-gray-300"
          >
            <Trans>Recording queue</Trans>
          </Link>
          <Button
            onClick={() => {
              setError(undefined);
              void refresh();
            }}
          >
            <Trans>Refresh</Trans>
          </Button>
        </div>
      </header>

      {error && (
        <p role="alert" className="mb-12 text-caption text-red-600">
          {error}
        </p>
      )}

      {(isSelectedExporting || (busy && pendingAction)) && (
        <div
          role="status"
          className="mb-12 flex items-center gap-10 rounded-8 bg-blue-600/12 px-12 py-8 text-caption text-blue-600"
        >
          <span className="size-8 animate-pulse rounded-full bg-blue-600" />
          <span className="text-body-strong">
            {pendingAction === 'quick-cut' ? (
              <Trans>Rendering quick-cut highlight video…</Trans>
            ) : pendingAction === 'keys-overlay' ? (
              <Trans>Rendering keystrokes overlay video…</Trans>
            ) : pendingAction === 'litecut' ? (
              <Trans>Building LiteCut multi-track project…</Trans>
            ) : (
              <Trans>Exporting montage video… Please wait.</Trans>
            )}
          </span>
        </div>
      )}

      {completedAction && !isSelectedExporting && (
        <div
          role="status"
          className="mb-12 flex flex-wrap items-center justify-between gap-8 rounded-8 bg-green-400/15 px-12 py-8 text-caption text-green-700"
        >
          <span className="text-body-strong">
            {completedAction.action === 'litecut' ? (
              <Trans>LiteCut project created successfully.</Trans>
            ) : (
              <Trans>Export finished! Preview updated below.</Trans>
            )}
          </span>
          {completedAction.filePath && (
            <Button onClick={() => window.csdm.browseToFile(completedAction.filePath!)}>
              <Trans>Open output folder</Trans>
            </Button>
          )}
        </div>
      )}

      {jobs === undefined ? (
        <p role="status" className="text-caption text-gray-600">
          <Trans>Loading recorded media…</Trans>
        </p>
      ) : editableJobs.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-12 rounded-12 bg-gray-75 p-24">
          <p className="text-body text-gray-700">
            <Trans>No recorded clips ready for editing yet.</Trans>
          </p>
          <Link
            to={RoutePath.StudioSelect}
            className="rounded-8 bg-blue-600 px-16 py-8 text-body-strong text-white no-underline hover:bg-blue-700"
          >
            <Trans>Select clips to record</Trans>
          </Link>
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-12 lg:grid-cols-[210px_minmax(0,1fr)] xl:grid-cols-[210px_minmax(0,1fr)_380px]">
          <aside className="flex min-h-0 flex-col rounded-12 bg-gray-75 p-12">
            <h2 className="mb-8 px-4 text-body-strong text-gray-900">
              <Trans>Recorded sessions</Trans>
            </h2>
            <div className="flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto pr-4">
              {editableJobs.map((job) => {
                const isSelected = job.id === selected?.id;
                const title = job.maps?.join(' · ') || job.id.slice(0, 8);
                const mediaCount = job.media.length;
                const editCount = job.edits.length;
                return (
                  <button
                    key={job.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setPreviewPath(undefined);
                      setCompletedAction(undefined);
                      setParams({ job: job.id });
                    }}
                    className={clsx(
                      'flex w-full cursor-pointer flex-col gap-4 rounded-8 p-10 text-left transition-colors duration-85',
                      isSelected ? 'bg-blue-600/12 text-blue-600' : 'bg-gray-100/70 text-gray-900 hover:bg-gray-200/70',
                    )}
                  >
                    <div className="flex items-start justify-between gap-8">
                      <span className="truncate text-body-strong">{title}</span>
                      <JobStatusBadge phase={job.phase} />
                    </div>
                    <span className="truncate text-caption text-gray-600">{job.player ?? job.steamId}</span>
                    <span className="text-caption text-gray-600 tabular-nums">
                      <Trans>
                        {mediaCount} clips · {editCount} projects
                      </Trans>
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>

          {selected && (
            <section className="flex min-h-0 min-w-0 flex-col gap-12">
              <div className="flex min-h-0 flex-1 flex-col gap-10 rounded-12 bg-gray-75 p-12">
                <div className="flex flex-wrap items-start justify-between gap-8">
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex items-center gap-8">
                      <h2 className="truncate text-body-strong text-gray-900">
                        {activeMedia ? activeMedia.name : selected.maps?.join(' · ') || selected.id.slice(0, 8)}
                      </h2>
                      <JobStatusBadge phase={selected.phase} />
                    </div>
                    {activeMedia && (
                      <p className="truncate text-caption text-gray-500" title={activeMedia.path}>
                        {activeMedia.path}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-8 text-caption text-gray-600 tabular-nums">
                    {activeMedia ? (
                      <>
                        <span>
                          {activeMedia.width} × {activeMedia.height}
                        </span>
                        <span>·</span>
                        <DurationLabel seconds={activeMedia.seconds} />
                        <span>·</span>
                        <FileSizeLabel bytes={activeMedia.bytes} />
                        <RevealButton onClick={() => window.csdm.browseToFile(activeMedia.path)} />
                      </>
                    ) : (
                      <span>
                        {selected.player ?? selected.steamId} · <DurationLabel seconds={selected.seconds} />
                      </span>
                    )}
                  </div>
                </div>

                <div
                  ref={stageRef}
                  className="relative isolate flex min-h-0 flex-1 flex-col overflow-hidden rounded-8 bg-black"
                >
                  <div className="relative min-h-0 flex-1 cursor-pointer" onClick={togglePlay}>
                    {!activeMedia ? (
                      <div className="flex h-full items-center justify-center">
                        <p className="text-caption text-gray-500">
                          <Trans>No video files exported yet.</Trans>
                        </p>
                      </div>
                    ) : (
                      <video
                        key={activeMedia.path}
                        ref={(el) => {
                          videoRefs.current[activeMedia.path] = el;
                        }}
                        src={toFileUrl(activeMedia.path)}
                        controls={false}
                        playsInline={true}
                        preload="auto"
                        onLoadedMetadata={(e) => {
                          setDuration(e.currentTarget.duration || activeMedia.seconds);
                        }}
                        onTimeUpdate={(e) => {
                          setCurrentTime(e.currentTarget.currentTime);
                        }}
                        onPlay={() => setIsPlaying(true)}
                        onPause={() => setIsPlaying(false)}
                        onEnded={() => setIsPlaying(false)}
                        className="absolute inset-0 z-10 size-full object-contain"
                      />
                    )}
                  </div>

                  {activeMedia && (
                    <div className="z-20 flex flex-col gap-8 bg-gray-100/95 px-12 py-8">
                      <div className="flex items-center gap-10">
                        <span className="w-40 text-caption text-gray-700 tabular-nums">{formatClock(currentTime)}</span>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(0.1, duration || activeMedia.seconds || 0.1)}
                          step={0.05}
                          value={Math.min(currentTime, duration || activeMedia.seconds || 0)}
                          onChange={(e) => seekTo(Number(e.target.value))}
                          className="h-4 flex-1 cursor-pointer accent-blue-600"
                        />
                        <span className="w-40 text-right text-caption text-gray-500 tabular-nums">
                          {formatClock(duration || activeMedia.seconds)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-8">
                        <div className="flex items-center gap-4">
                          <button
                            type="button"
                            onClick={togglePlay}
                            className="cursor-pointer rounded-6 bg-blue-600 px-12 py-4 text-caption text-white transition-colors hover:bg-blue-700"
                          >
                            {isPlaying ? <Trans>Pause</Trans> : <Trans>Play</Trans>}
                          </button>
                          <button
                            type="button"
                            onClick={() => seekTo(currentTime - 1)}
                            className="cursor-pointer rounded-6 bg-gray-200 px-8 py-4 text-caption text-gray-800 tabular-nums hover:bg-gray-300"
                          >
                            -1s
                          </button>
                          <button
                            type="button"
                            onClick={() => seekTo(currentTime + 1)}
                            className="cursor-pointer rounded-6 bg-gray-200 px-8 py-4 text-caption text-gray-800 tabular-nums hover:bg-gray-300"
                          >
                            +1s
                          </button>
                          <div className="ml-4 flex items-center gap-2 rounded-6 bg-gray-75 p-2">
                            {PLAYBACK_RATES.map((rate) => (
                              <button
                                key={rate}
                                type="button"
                                onClick={() => setPlaybackRate(rate)}
                                className={clsx(
                                  'cursor-pointer rounded-4 px-8 py-2 text-caption tabular-nums transition-colors',
                                  playbackRate === rate ? 'bg-blue-600 text-white' : 'text-gray-700 hover:bg-gray-200',
                                )}
                              >
                                {rate}×
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center gap-8">
                          <button
                            type="button"
                            onClick={() => setMuted((prev) => !prev)}
                            className="cursor-pointer rounded-6 bg-gray-200 px-8 py-4 text-caption text-gray-800 hover:bg-gray-300"
                          >
                            {muted || volume === 0 ? <Trans>Unmute</Trans> : <Trans>Mute</Trans>}
                          </button>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            value={muted ? 0 : volume}
                            onChange={(e) => {
                              const next = Number(e.target.value);
                              setVolume(next);
                              if (next > 0 && muted) setMuted(false);
                            }}
                            className="cursor-pointer accent-blue-600"
                            style={{ width: 72 }}
                          />
                          <button
                            type="button"
                            onClick={toggleFullscreen}
                            className="cursor-pointer rounded-6 bg-gray-200 px-8 py-4 text-caption text-gray-800 hover:bg-gray-300"
                          >
                            <Trans>Fullscreen</Trans>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-8 border-t border-t-gray-200 pt-10">
                  <span className="text-caption text-gray-600">
                    <Trans>Quick tools</Trans>
                  </span>
                  <div className="flex flex-wrap items-center gap-8">
                    <Button isDisabled={busy || isSelectedExporting} onClick={() => void runExport('quick-cut')}>
                      <Trans>Quick cut</Trans>
                    </Button>
                    <Button isDisabled={busy || isSelectedExporting} onClick={() => void runExport('keys-overlay')}>
                      <Trans>Keys overlay</Trans>
                    </Button>
                    <Button isDisabled={busy || isSelectedExporting} onClick={() => void runExport('litecut')}>
                      <Trans>Create LiteCut project</Trans>
                    </Button>
                  </div>
                </div>

                {selected.error && (
                  <p role="alert" className="text-caption text-red-700">
                    {selected.error}
                  </p>
                )}
              </div>
            </section>
          )}

          {selected && (
            <aside className="flex min-h-0 flex-col gap-12 overflow-y-auto pr-4">
              <div className="flex shrink-0 flex-col gap-10 rounded-12 bg-gray-75 p-12">
                <div className="flex items-center justify-between gap-8 px-4">
                  <h3 className="text-body-strong text-gray-900">
                    <Trans>Montage sequence</Trans>
                  </h3>
                  <span className="text-caption text-gray-600">
                    <Trans>Drag to reorder</Trans>
                  </span>
                </div>

                {rawClips.length === 0 ? (
                  <p className="p-8 text-caption text-gray-600">
                    <Trans>No recorded clips found in this session.</Trans>
                  </p>
                ) : (
                  <div className="flex flex-col gap-4">
                    {rawClips.map((item, idx) => {
                      const isPreviewing = activeMedia?.path === item.path;
                      const isDragging = dragState?.fromIndex === idx;
                      const isDropTarget =
                        dragState !== null && dragState.overIndex === idx && dragState.fromIndex !== idx;
                      return (
                        <React.Fragment key={item.path}>
                          <div
                            ref={(el) => {
                              clipRowRefs.current[idx] = el;
                            }}
                            onPointerDown={(e) => {
                              if (e.button !== 0) return;
                              const target = e.target as HTMLElement;
                              if (target.closest('[data-no-drag="true"]')) return;
                              e.preventDefault();
                              pointerDragRef.current = {
                                fromIndex: idx,
                                overIndex: idx,
                                startY: e.clientY,
                                active: false,
                                clipPath: item.path,
                              };
                            }}
                            className={clsx(
                              'flex cursor-grab items-center gap-8 rounded-8 px-10 py-8 transition-colors duration-85 select-none active:cursor-grabbing',
                              isPreviewing ? 'bg-blue-600/15' : 'bg-gray-100/80 hover:bg-gray-200/70',
                              isDragging && 'opacity-50 ring-2 ring-blue-600',
                              isDropTarget && 'ring-2 ring-blue-600/70',
                            )}
                          >
                            <span className="text-caption text-gray-500" aria-hidden="true">
                              ⋮⋮
                            </span>
                            <span className="rounded-4 bg-gray-200 px-4 py-px text-caption text-gray-800 tabular-nums">
                              {idx + 1}
                            </span>
                            <div className="min-w-0 flex-1 text-left">
                              <p className="truncate text-caption text-gray-900" title={item.name}>
                                {item.name}
                              </p>
                              <p className="text-caption text-gray-600 tabular-nums">
                                <DurationLabel seconds={item.seconds} /> · <FileSizeLabel bytes={item.bytes} />
                                {item.kills > 0 && (
                                  <>
                                    {' '}
                                    · <Plural value={item.kills} one="# kill" other="# kills" />
                                  </>
                                )}
                              </p>
                            </div>
                            <div data-no-drag="true" className="flex shrink-0 items-center gap-4">
                              <RevealButton onClick={() => window.csdm.browseToFile(item.path)} />
                            </div>
                          </div>

                          {idx < rawClips.length - 1 && (
                            <div className="flex items-center justify-between gap-8 px-12 py-2">
                              <span className="text-caption text-gray-500">
                                <Trans>Transition</Trans>
                              </span>
                              <div className="flex items-center gap-4">
                                {TRANSITIONS.map((tOpt) => (
                                  <button
                                    key={tOpt.value}
                                    type="button"
                                    onClick={() => updateGapTransition(idx, tOpt.value)}
                                    className={clsx(
                                      'cursor-pointer rounded-4 px-8 py-2 text-caption transition-colors duration-85',
                                      gapTransitions[idx] === tOpt.value
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200',
                                    )}
                                  >
                                    {tOpt.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                )}

                <div className="border-t border-t-gray-200 pt-10">
                  <Button
                    variant={ButtonVariant.Primary}
                    isDisabled={busy || isSelectedExporting || rawClips.length === 0}
                    onClick={() => void runExport('export')}
                  >
                    {isSelectedExporting && pendingAction === 'export' ? (
                      <Trans>Exporting…</Trans>
                    ) : (
                      <Trans>Export montage</Trans>
                    )}
                  </Button>
                </div>
              </div>

              <div className="flex shrink-0 flex-col gap-8 rounded-12 bg-gray-75 p-12">
                <h3 className="px-4 text-body-strong text-gray-900">
                  <Trans>Exported videos & projects</Trans>
                </h3>
                {exportedVideos.length === 0 && selected.edits.length === 0 ? (
                  <p className="p-8 text-caption text-gray-600">
                    <Trans>Click Export montage above to render your edited highlight video here.</Trans>
                  </p>
                ) : (
                  <ul className="flex flex-col gap-8">
                    {exportedVideos.map((item) => {
                      const isPreviewing = activeMedia?.path === item.path;
                      return (
                        <li
                          key={item.path}
                          className={clsx(
                            'flex items-center justify-between gap-8 rounded-8 px-10 py-8 transition-colors duration-85',
                            isPreviewing ? 'bg-blue-600/15' : 'bg-gray-100/80 hover:bg-gray-200/70',
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => setPreviewPath(item.path)}
                            className="min-w-0 flex-1 cursor-pointer text-left"
                          >
                            <p className="truncate text-caption text-gray-900" title={item.name}>
                              {item.name}
                            </p>
                            <p className="text-caption text-gray-600 tabular-nums">
                              <DurationLabel seconds={item.seconds} /> · <FileSizeLabel bytes={item.bytes} />
                            </p>
                          </button>
                          <RevealButton onClick={() => window.csdm.browseToFile(item.path)} />
                        </li>
                      );
                    })}
                    {selected.edits.map((edit) => (
                      <li
                        key={edit.path}
                        className="flex items-center justify-between gap-8 rounded-8 bg-gray-100/80 px-10 py-8"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-caption text-gray-900">
                            <Trans>LiteCut project</Trans>
                          </p>
                          <p className="text-caption text-gray-600 tabular-nums">
                            <Plural value={edit.markers} one="# kill marker" other="# kill markers" />
                          </p>
                        </div>
                        <RevealButton onClick={() => window.csdm.browseToFile(edit.path)} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
