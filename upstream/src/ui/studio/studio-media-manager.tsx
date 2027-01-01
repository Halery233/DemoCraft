import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Trans, useLingui } from '@lingui/react/macro';
import clsx from 'clsx';
import { Game } from 'csdm/common/types/counter-strike';
import type { LibraryJob, StudioMedia } from 'csdm/server/handlers/renderer-process/video/studio-handler';
import type { StudioDeleteMediaResult } from 'csdm/server/studio-media-removal';
import { RendererClientMessageName } from 'csdm/server/messages/renderer-client-message-name';
import { Button } from 'csdm/ui/components/buttons/button';
import { Checkbox } from 'csdm/ui/components/inputs/checkbox';
import { Select } from 'csdm/ui/components/inputs/select';
import { useWebSocketClient } from 'csdm/ui/hooks/use-web-socket-client';
import { useGetMapThumbnailSrc } from 'csdm/ui/maps/use-get-map-thumbnail-src';
import { RoutePath } from 'csdm/ui/routes-paths';
import { DurationLabel, FileSizeLabel } from './studio-shared';
import { toLocalFileUrl } from './editor/editor-types';
import { formatCleanClipTitle, useVideoThumbnails } from './editor/video-thumbnails';
import {
  getMediaEntries,
  groupEntriesByQueue,
  matchesSearch,
  mergeRemovalResults,
  type MediaEntry,
} from './media-search';

type DeletePrompt =
  | {
      kind: 'clips';
      entries: MediaEntry[];
    }
  | {
      kind: 'queue';
      job: LibraryJob;
      entries: MediaEntry[];
    };

const ALL_QUEUES = 'all';
// Cards decode a cover each, so a large library is shown a page at a time.
const PAGE_SIZE = 60;

function RemovalError({ result }: { result: StudioDeleteMediaResult }) {
  const names = result.usedBy.join(', ');
  switch (result.error) {
    case 'busy':
      return <Trans>This queue is running. Wait for it to finish, then try again.</Trans>;
    case 'unreadable-media':
      return <Trans>The records of this queue could not be read. Nothing was changed.</Trans>;
    case 'unreadable-references':
      return names ? (
        <Trans>Could not check whether these still use the files, so nothing was deleted: {names}</Trans>
      ) : (
        <Trans>Could not check which projects use the files, so nothing was deleted.</Trans>
      );
    case 'write-failed':
      return <Trans>The media records could not be saved. Check the disk, then try again.</Trans>;
    default:
      return <Trans>Could not delete selected media.</Trans>;
  }
}

function RemovalNotice({ result }: { result: StudioDeleteMediaResult }) {
  const { deletedFiles, keptClips, failedClips } = result;
  const names = result.usedBy.join(', ');
  return (
    <div className="flex min-w-0 flex-col gap-4 tabular-nums">
      {deletedFiles > 0 && (
        <p>
          <Trans>Removed {deletedFiles} video file(s) and freed</Trans> <FileSizeLabel bytes={result.freedBytes} />
        </p>
      )}
      {keptClips > 0 && (
        <p className="wrap-break-word">
          <Trans>
            Kept {keptClips} clip(s) still used by: {names}
          </Trans>
        </p>
      )}
      {failedClips > 0 && (
        <p>
          <Trans>Could not delete {failedClips} file(s). They may be open in another program.</Trans>
        </p>
      )}
      {deletedFiles + keptClips + failedClips === 0 && (
        <p>
          <Trans>Removed from media library.</Trans>
        </p>
      )}
    </div>
  );
}

function formatQueueDate(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${m}-${d} ${hh}:${mm}`;
}

function ClipAssetCard({
  clip,
  queueLabel,
  isSelected,
  onToggleSelect,
  onPreview,
  onReveal,
  onDelete,
}: {
  clip: StudioMedia;
  queueLabel?: string;
  isSelected: boolean;
  onToggleSelect: () => void;
  onPreview: () => void;
  onReveal: () => void;
  onDelete: () => void;
}) {
  const thumbs = useVideoThumbnails(clip.path);
  const title = formatCleanClipTitle(clip.name, clip.kills);
  const resText = clip.width > 0 && clip.height > 0 ? `${clip.width}×${clip.height}` : '';

  return (
    <div
      className={clsx(
        'group flex flex-col overflow-hidden rounded-16 border bg-gray-75 transition-all duration-85',
        isSelected ? 'border-blue-500/80 bg-blue-500/8' : 'border-gray-300/45 hover:border-gray-400/70',
      )}
    >
      <div className="relative aspect-video w-full overflow-hidden bg-gray-200">
        <button
          type="button"
          onClick={onPreview}
          className="relative block size-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          {thumbs?.cover ? (
            <img src={thumbs.cover} alt={title} className="size-full object-cover" />
          ) : (
            <div className="flex size-full items-center justify-center text-gray-500">
              <svg viewBox="0 0 20 20" className="size-24 opacity-40" fill="none" aria-hidden="true">
                <rect x="3" y="4.5" width="14" height="11" rx="2" stroke="currentColor" strokeWidth="1.4" />
                <path d="M8.5 8L12.5 10L8.5 12V8Z" fill="currentColor" />
              </svg>
            </div>
          )}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-linear-to-t from-black/80 to-transparent" />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/25">
            <span className="flex size-32 items-center justify-center rounded-full bg-black/65 text-white opacity-0 transition-opacity group-hover:opacity-100">
              <svg viewBox="0 0 16 16" className="size-12 translate-x-px" fill="currentColor" aria-hidden="true">
                <path d="M4.5 3.2L12.5 8L4.5 12.8V3.2Z" />
              </svg>
            </span>
          </div>
          {clip.kills > 0 && (
            <span className="pointer-events-none absolute top-8 right-8 rounded-4 bg-black/75 px-8 py-2 text-[11px] font-semibold text-orange-400 tabular-nums">
              {clip.kills}K
            </span>
          )}
          <div className="pointer-events-none absolute inset-x-8 bottom-8 flex items-center justify-between text-[11px] text-white/90 tabular-nums">
            <span>
              <DurationLabel seconds={clip.seconds} />
            </span>
            {resText && <span className="text-white/75">{resText}</span>}
          </div>
        </button>

        <button
          type="button"
          aria-pressed={isSelected}
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect();
          }}
          className={clsx(
            'absolute top-8 left-8 flex size-20 cursor-pointer items-center justify-center rounded-4 border transition-colors focus-visible:outline-2 focus-visible:outline-blue-600',
            isSelected
              ? 'border-blue-500 bg-blue-600 text-white'
              : 'border-white/60 bg-black/55 text-transparent hover:border-white',
          )}
        >
          <svg viewBox="0 0 14 14" className="size-12" fill="none" aria-hidden="true">
            <path
              d="M3 7.2L5.8 10L11 4.2"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>

      <div className="flex flex-col gap-8 p-10">
        <div className="flex items-center justify-between gap-8">
          <p className="truncate text-body-strong text-gray-900" title={clip.name}>
            {title}
          </p>
          <span className="shrink-0 text-caption text-gray-600 tabular-nums">
            <FileSizeLabel bytes={clip.bytes} />
          </span>
        </div>
        {queueLabel && (
          <p className="truncate text-caption text-gray-700" title={queueLabel}>
            {queueLabel}
          </p>
        )}

        <div className="flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={onPreview}
            className="cursor-pointer rounded-6 bg-gray-200/80 px-8 py-4 text-caption text-gray-800 transition-colors hover:bg-gray-200 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <Trans>Preview</Trans>
          </button>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onReveal}
              className="cursor-pointer rounded-6 bg-gray-200/70 px-8 py-4 text-caption text-gray-700 transition-colors hover:bg-gray-200 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              <Trans>Reveal</Trans>
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="cursor-pointer rounded-6 bg-gray-200/70 px-8 py-4 text-caption text-gray-700 transition-colors hover:bg-red-500/15 hover:text-red-600 focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              <Trans>Delete</Trans>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function StudioMediaManager() {
  const client = useWebSocketClient();
  const { t } = useLingui();
  const getMapThumbnailSrc = useGetMapThumbnailSrc();
  const [jobs, setJobs] = useState<LibraryJob[] | undefined>(undefined);
  const [params] = useSearchParams();
  const [selectedJobId, setSelectedJobId] = useState(() => params.get('job'));
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [search, setSearch] = useState('');
  const [minimumKills, setMinimumKills] = useState(1);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [previewClip, setPreviewClip] = useState<StudioMedia | null>(null);
  const [deletePrompt, setDeletePrompt] = useState<DeletePrompt | null>(null);
  const [deleteDiskFiles, setDeleteDiskFiles] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<React.ReactNode>();
  const [notice, setNotice] = useState<StudioDeleteMediaResult | null>(null);

  const refreshLibrary = useCallback(async () => {
    try {
      const result = await client.send({ name: RendererClientMessageName.StudioLibrary });
      setJobs(result);
    } catch {
      setError(<Trans>Could not load recorded media.</Trans>);
    }
  }, [client]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refreshLibrary();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refreshLibrary]);

  useEffect(() => {
    if (!previewClip) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPreviewClip(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewClip]);

  const mediaJobs = useMemo(
    () => (jobs ?? []).filter((job) => job.media.some((m) => m.kind === 'clip') || job.phase === 'completed'),
    [jobs],
  );

  const showAll = selectedJobId === ALL_QUEUES;
  const activeJob = useMemo(
    () => (showAll ? undefined : (mediaJobs.find((job) => job.id === selectedJobId) ?? mediaJobs[0])),
    [mediaJobs, selectedJobId, showAll],
  );
  const scopeEntries = useMemo(
    () => (activeJob ? [activeJob] : mediaJobs).flatMap(getMediaEntries),
    [activeJob, mediaJobs],
  );
  const entries = useMemo(
    () =>
      scopeEntries.filter(
        ({ media, terms }) => (minimumKills === 1 || media.kills >= minimumKills) && matchesSearch(terms, search),
      ),
    [scopeEntries, minimumKills, search],
  );

  const totals = useMemo(() => {
    let clips = 0;
    let bytes = 0;
    for (const job of mediaJobs) {
      for (const m of job.media) {
        if (m.kind === 'clip') {
          clips += 1;
          bytes += m.bytes || 0;
        }
      }
    }
    return { queues: mediaJobs.length, clips, bytes };
  }, [mediaJobs]);

  const scopeStats = useMemo(() => {
    const seconds = scopeEntries.reduce((sum, { media }) => sum + (media.seconds || 0), 0);
    const bytes = scopeEntries.reduce((sum, { media }) => sum + (media.bytes || 0), 0);
    return { seconds, bytes };
  }, [scopeEntries]);

  // Clips hidden by the search are never part of a batch action.
  const selectedEntries = useMemo(() => entries.filter(({ id }) => selectedIds.has(id)), [entries, selectedIds]);
  const selectedBytes = selectedEntries.reduce((sum, { media }) => sum + (media.bytes || 0), 0);
  const allSelected = entries.length > 0 && selectedEntries.length === entries.length;

  const handleSelectQueue = (id: string) => {
    setSelectedJobId(id);
    setSelectedIds(new Set());
    setVisibleCount(PAGE_SIZE);
    setNotice(null);
  };

  const handleSearch = (value: string) => {
    // A new search starts over the whole library. Picking a queue afterwards narrows it.
    if (search === '' && value !== '' && !showAll) handleSelectQueue(ALL_QUEUES);
    setSearch(value);
    setVisibleCount(PAGE_SIZE);
  };

  const toggleSelected = (id: string) => {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    setSelectedIds(allSelected ? new Set() : new Set(entries.map(({ id }) => id)));
  };

  const askToDelete = (prompt: DeletePrompt) => {
    setError(undefined);
    setDeleteDiskFiles(false);
    setDeletePrompt(prompt);
  };

  const closeDeletePrompt = () => {
    if (busy) return;
    setDeletePrompt(null);
    setError(undefined);
  };

  const handleConfirmDelete = async () => {
    if (!deletePrompt || busy) return;
    setBusy(true);
    setError(undefined);
    setNotice(null);
    const groups = deletePrompt.kind === 'queue' ? [deletePrompt.entries] : groupEntriesByQueue(deletePrompt.entries);
    const removed: MediaEntry[] = [];
    const results: StudioDeleteMediaResult[] = [];
    let failure: React.ReactNode;
    try {
      for (const entries of groups) {
        // oxlint-disable-next-line no-await-in-loop -- each removal checks the files the other queues still use
        const result = await (deletePrompt.kind === 'queue'
          ? client.send({
              name: RendererClientMessageName.StudioDeleteJob,
              payload: { jobId: deletePrompt.job.id, deleteFiles: deleteDiskFiles },
            })
          : client.send({
              name: RendererClientMessageName.StudioDeleteMediaClips,
              payload: {
                jobId: entries[0].job.id,
                paths: entries.map(({ media }) => media.path),
                deleteFiles: deleteDiskFiles,
              },
            }));
        if (result.error) {
          failure = <RemovalError result={result} />;
          if (result.deletedFiles > 0) results.push(result);
          break;
        }
        results.push(result);
        removed.push(...entries);
      }
    } catch {
      failure = <Trans>Could not delete selected media.</Trans>;
    }

    setError(failure);
    // Nothing changed: leave the question open to try again.
    if (!failure || results.length > 0) {
      setNotice(mergeRemovalResults(results));
      setSelectedIds((previous) => previous.difference(new Set(removed.map(({ id }) => id))));
      if (previewClip && removed.some(({ media }) => media.path === previewClip.path)) {
        setPreviewClip(null);
      }
      setDeletePrompt(null);
      await refreshLibrary();
    }
    setBusy(false);
  };

  const promptBytes = deletePrompt?.entries.reduce((sum, { media }) => sum + (media.bytes || 0), 0) ?? 0;
  const queueCount = totals.queues;
  const totalClipCount = totals.clips;
  const scopeClipCount = scopeEntries.length;
  const matchCount = entries.length;
  const selectedClipCount = selectedEntries.length;
  const promptClipCount = deletePrompt?.entries.length ?? 0;
  const hiddenCount = Math.max(0, matchCount - visibleCount);
  const searchLabel = t`Search clips by player, map or name`;

  return (
    <div className="mx-auto flex size-full min-h-0 max-w-[1480px] flex-col overflow-hidden bg-gray-50 px-24 pt-8 pb-20">
      <header className="mb-12 flex flex-wrap items-center justify-between gap-12 rounded-20 border border-gray-300/30 bg-gray-75 px-20 py-12">
        <div className="flex flex-wrap items-center gap-12">
          <h1 className="text-subtitle/tight font-semibold tracking-tight text-gray-900">
            <Trans>Media library</Trans>
          </h1>
          <div className="flex flex-wrap items-center gap-8 text-caption text-gray-600 tabular-nums">
            <span className="rounded-full bg-gray-100 px-10 py-4 text-gray-800">
              <Trans>{queueCount} queues</Trans>
            </span>
            <span className="rounded-full bg-gray-100 px-10 py-4 text-gray-800">
              <Trans>{totalClipCount} clips</Trans>
            </span>
            <span className="rounded-full bg-gray-100 px-10 py-4 text-gray-800">
              <FileSizeLabel bytes={totals.bytes} />
            </span>
          </div>
        </div>
        <div className="flex items-center gap-8">
          <Link
            to={RoutePath.StudioSelect}
            className="inline-flex h-32 items-center rounded-full border border-gray-300/40 bg-gray-100 px-16 text-caption font-medium text-gray-900 no-underline transition-all duration-85 hover:bg-gray-200 focus-visible:outline-2 focus-visible:outline-blue-500 active:scale-[0.98]"
          >
            <Trans>Record new clips</Trans>
          </Link>
          <Button
            onClick={() => {
              setError(undefined);
              setNotice(null);
              void refreshLibrary();
            }}
          >
            <Trans>Refresh</Trans>
          </Button>
        </div>
      </header>

      {error && !deletePrompt && (
        <p role="alert" className="mb-12 text-caption text-red-600">
          {error}
        </p>
      )}

      {notice && (
        <div
          role="status"
          className={clsx(
            'mb-12 flex items-center justify-between gap-12 rounded-8 px-12 py-8 text-caption',
            notice.keptClips + notice.failedClips > 0
              ? 'bg-orange-400/12 text-orange-700'
              : 'bg-green-400/12 text-green-700',
          )}
        >
          <RemovalNotice result={notice} />
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="shrink-0 cursor-pointer rounded-4 px-8 py-2 hover:bg-gray-500/15"
          >
            <Trans>Close</Trans>
          </button>
        </div>
      )}

      {jobs ? (
        mediaJobs.length > 0 ? (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-16 lg:grid-cols-[276px_minmax(0,1fr)]">
            <aside className="flex min-h-0 flex-col rounded-20 border border-gray-300/30 bg-gray-75 p-12">
              <h2 className="mb-8 px-4 text-body-strong text-gray-900">
                <Trans>Recorded queues</Trans>
              </h2>
              <div className="flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto pr-4 max-lg:max-h-studio-clips">
                {mediaJobs.length > 1 && (
                  <button
                    type="button"
                    aria-pressed={showAll}
                    onClick={() => handleSelectQueue(ALL_QUEUES)}
                    className={clsx(
                      'flex w-full shrink-0 cursor-pointer items-center justify-between gap-8 rounded-12 px-10 py-8 text-left text-body-strong text-gray-900 transition-colors duration-85 focus-visible:outline-2 focus-visible:outline-blue-500',
                      showAll ? 'bg-gray-200 ring-1 ring-gray-400/60' : 'bg-gray-100/60 hover:bg-gray-100',
                    )}
                  >
                    <Trans>All recorded queues</Trans>
                    <span className="text-caption text-gray-700 tabular-nums">{totalClipCount}</span>
                  </button>
                )}
                {mediaJobs.map((job) => {
                  const clips = job.media.filter((m) => m.kind === 'clip');
                  const clipCount = clips.length;
                  const bytes = clips.reduce((sum, c) => sum + (c.bytes || 0), 0);
                  const seconds = clips.reduce((sum, c) => sum + (c.seconds || 0), 0);
                  const primaryMap = job.maps?.[0];
                  const title = job.maps?.join(' · ') || job.id.slice(0, 8);
                  const isSelected = activeJob?.id === job.id;
                  const dateLabel = formatQueueDate(job.createdAt);

                  return (
                    <button
                      key={job.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => handleSelectQueue(job.id)}
                      className={clsx(
                        'relative flex w-full shrink-0 cursor-pointer flex-col gap-8 overflow-hidden rounded-12 p-10 text-left transition-colors duration-85 focus-visible:outline-2 focus-visible:outline-blue-500',
                        isSelected ? 'bg-gray-200 ring-1 ring-gray-400/60' : 'bg-gray-100/60 hover:bg-gray-100',
                      )}
                    >
                      {isSelected && (
                        <span
                          className="pointer-events-none absolute inset-y-10 left-0 w-[3px] rounded-r-full bg-blue-500"
                          aria-hidden="true"
                        />
                      )}
                      <div className="flex items-center gap-10">
                        {primaryMap && (
                          <img
                            src={getMapThumbnailSrc(primaryMap, Game.CS2)}
                            alt={primaryMap}
                            className="h-40 shrink-0 rounded-6 object-cover"
                            style={{ width: 64 }}
                          />
                        )}
                        <div className="flex min-w-0 flex-1 flex-col gap-2">
                          <span className="truncate text-body-strong text-gray-900" title={title}>
                            {title}
                          </span>
                          <span className="truncate text-caption text-gray-600">{job.player ?? job.steamId}</span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-8 text-caption text-gray-600 tabular-nums">
                        <span>
                          <Trans>{clipCount} clips</Trans> · <DurationLabel seconds={seconds} />
                        </span>
                        <span>
                          <FileSizeLabel bytes={bytes} />
                        </span>
                      </div>
                      {dateLabel && <span className="text-[11px] text-gray-500 tabular-nums">{dateLabel}</span>}
                    </button>
                  );
                })}
              </div>
            </aside>

            <section className="flex min-h-0 min-w-0 flex-col gap-16">
              <div className="flex flex-wrap items-center justify-between gap-12 rounded-20 border border-gray-300/30 bg-gray-75 p-20">
                <div className="flex min-w-0 items-center gap-12">
                  {activeJob?.maps?.[0] && (
                    <img
                      src={getMapThumbnailSrc(activeJob.maps[0], Game.CS2)}
                      alt={activeJob.maps[0]}
                      className="h-48 shrink-0 rounded-8 object-cover"
                      style={{ width: 84 }}
                    />
                  )}
                  <div className="flex min-w-0 flex-col gap-4">
                    <h2 className="truncate text-subtitle text-gray-900">
                      {activeJob ? (
                        activeJob.maps?.join(' · ') || activeJob.id.slice(0, 8)
                      ) : (
                        <Trans>All recorded queues</Trans>
                      )}
                    </h2>
                    <div className="flex flex-wrap items-center gap-8 text-caption text-gray-600 tabular-nums">
                      {activeJob && (
                        <span className="rounded-6 bg-gray-100 px-8 py-2 text-gray-900">
                          {activeJob.player ?? activeJob.steamId}
                        </span>
                      )}
                      <span className="rounded-6 bg-gray-100 px-8 py-2 text-gray-800">
                        <Trans>{scopeClipCount} clips</Trans>
                      </span>
                      <span className="rounded-6 bg-gray-100 px-8 py-2 text-gray-800">
                        <DurationLabel seconds={scopeStats.seconds} />
                      </span>
                      <span className="rounded-6 bg-gray-100 px-8 py-2 text-gray-800">
                        <FileSizeLabel bytes={scopeStats.bytes} />
                      </span>
                    </div>
                  </div>
                </div>

                {activeJob && (
                  <div className="flex flex-wrap items-center gap-8">
                    {scopeEntries.length > 0 && (
                      <>
                        <Link
                          to={{
                            pathname: RoutePath.StudioEditor,
                            search: new URLSearchParams({ job: activeJob.id }).toString(),
                          }}
                          className="inline-flex h-32 items-center rounded-full bg-gray-900 px-20 text-caption font-semibold text-gray-50 no-underline transition-all duration-85 hover:bg-gray-800 focus-visible:outline-2 focus-visible:outline-blue-500 active:scale-[0.98]"
                        >
                          <Trans>Edit in workstation</Trans>
                        </Link>
                        <Button onClick={() => window.csdm.browseToFile(scopeEntries[0].media.path)}>
                          <Trans>Open folder</Trans>
                        </Button>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => askToDelete({ kind: 'queue', job: activeJob, entries: scopeEntries })}
                      className="h-32 cursor-pointer rounded-full bg-red-500/15 px-16 text-caption font-medium text-red-700 transition-colors hover:bg-red-500/25 focus-visible:outline-2 focus-visible:outline-blue-500 disabled:opacity-50 dark:text-red-400"
                    >
                      <Trans>Delete queue</Trans>
                    </button>
                  </div>
                )}
              </div>

              <div className="flex min-h-0 flex-1 flex-col gap-12 rounded-20 border border-gray-300/30 bg-gray-75 p-20 max-lg:min-h-studio-clips">
                <div className="flex flex-wrap items-center gap-8">
                  <label className="flex h-32 min-w-0 flex-1 basis-studio-library items-center gap-8 rounded-12 border border-gray-300/70 bg-gray-100 px-12 text-caption text-gray-700 focus-within:border-blue-500">
                    <svg
                      viewBox="0 0 20 20"
                      className="size-16 shrink-0 fill-none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      aria-hidden="true"
                    >
                      <circle cx="8.5" cy="8.5" r="5.5" />
                      <path d="m13 13 4 4" strokeLinecap="round" />
                    </svg>
                    <input
                      type="search"
                      value={search}
                      aria-label={searchLabel}
                      placeholder={searchLabel}
                      onChange={(event) => handleSearch(event.target.value)}
                      className="min-w-0 flex-1 bg-transparent text-gray-900 outline-hidden placeholder:text-gray-700"
                    />
                    {search.trim() && <span className="tabular-nums">{matchCount}</span>}
                  </label>
                  <Select
                    options={[
                      { value: 1, label: <Trans>All kills</Trans> },
                      { value: 2, label: '2K+' },
                      { value: 3, label: '3K+' },
                      { value: 4, label: '4K+' },
                      { value: 5, label: '5K' },
                    ]}
                    value={minimumKills}
                    onChange={(value) => {
                      setMinimumKills(value);
                      setVisibleCount(PAGE_SIZE);
                    }}
                  />
                </div>

                {(entries.length > 0 || selectedClipCount > 0) && (
                  <div className="flex min-h-32 flex-wrap items-center justify-between gap-12">
                    <div className="flex items-center gap-12">
                      <Checkbox
                        label={<Trans>Select all ({matchCount})</Trans>}
                        isChecked={allSelected}
                        onChange={toggleSelectAll}
                      />
                      {selectedClipCount > 0 && (
                        <span className="text-caption text-gray-600 tabular-nums">
                          <Trans>{selectedClipCount} selected</Trans> · <FileSizeLabel bytes={selectedBytes} />
                        </span>
                      )}
                    </div>

                    {selectedClipCount > 0 && (
                      <div className="flex items-center gap-8">
                        <Button onClick={() => setSelectedIds(new Set())}>
                          <Trans>Clear selection</Trans>
                        </Button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => askToDelete({ kind: 'clips', entries: selectedEntries })}
                          className="cursor-pointer rounded-8 bg-red-600 px-12 py-8 text-caption font-medium text-white transition-colors hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-50"
                        >
                          <Trans>Delete selected ({selectedClipCount})</Trans>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {entries.length > 0 ? (
                  <div className="grid min-h-0 flex-1 auto-rows-max grid-cols-1 gap-12 overflow-y-auto pr-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                    {entries.slice(0, visibleCount).map((entry) => (
                      <ClipAssetCard
                        key={entry.id}
                        clip={entry.media}
                        queueLabel={
                          activeJob
                            ? undefined
                            : [entry.job.maps?.join(' · '), entry.job.player].filter(Boolean).join(' · ')
                        }
                        isSelected={selectedIds.has(entry.id)}
                        onToggleSelect={() => toggleSelected(entry.id)}
                        onPreview={() => setPreviewClip(entry.media)}
                        onReveal={() => window.csdm.browseToFile(entry.media.path)}
                        onDelete={() => askToDelete({ kind: 'clips', entries: [entry] })}
                      />
                    ))}
                    {hiddenCount > 0 && (
                      <div className="col-span-full flex justify-center py-8">
                        <Button onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}>
                          <Trans>Show more ({hiddenCount})</Trans>
                        </Button>
                      </div>
                    )}
                  </div>
                ) : activeJob && scopeEntries.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center gap-12 text-center">
                    <p className="text-body-strong text-gray-800">
                      <Trans>No video clips remain in this queue.</Trans>
                    </p>
                    <p className="text-caption text-gray-600">
                      <Trans>You can remove this empty queue record to keep your media library clean.</Trans>
                    </p>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => askToDelete({ kind: 'queue', job: activeJob, entries: [] })}
                      className="cursor-pointer rounded-8 bg-gray-200 px-16 py-8 text-caption font-medium text-gray-900 transition-colors hover:bg-red-500/15 hover:text-red-600"
                    >
                      <Trans>Remove empty queue</Trans>
                    </button>
                  </div>
                ) : (
                  <p className="flex flex-1 items-center justify-center text-caption text-gray-700">
                    <Trans>No results found.</Trans>
                  </p>
                )}
              </div>
            </section>
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-16 rounded-12 bg-gray-75 p-24 text-center">
            <div className="flex flex-col gap-8">
              <p className="text-subtitle text-gray-900">
                <Trans>No recorded media yet</Trans>
              </p>
              <p className="text-caption text-gray-600">
                <Trans>Recorded clips will appear here grouped by recording queue for quick preview and cleanup.</Trans>
              </p>
            </div>
            <Link
              to={RoutePath.StudioSelect}
              className="rounded-8 bg-blue-600 px-16 py-8 text-body-strong text-white no-underline hover:bg-blue-700"
            >
              <Trans>Select clips to record</Trans>
            </Link>
          </div>
        )
      ) : (
        !error && (
          <p role="status" className="text-caption text-gray-600">
            <Trans>Loading recorded media…</Trans>
          </p>
        )
      )}

      {previewClip && (
        <div
          className="fixed inset-0 z-20 flex items-center justify-center bg-black/75 p-20"
          onClick={() => setPreviewClip(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="flex w-full max-w-[960px] flex-col gap-12 rounded-12 border border-gray-300 bg-gray-75 p-16 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-12">
              <div className="flex min-w-0 items-center gap-10">
                <h2 className="truncate text-body-strong text-gray-900">
                  {formatCleanClipTitle(previewClip.name, previewClip.kills)}
                </h2>
                <span className="shrink-0 text-caption text-gray-600 tabular-nums">
                  <DurationLabel seconds={previewClip.seconds} /> · <FileSizeLabel bytes={previewClip.bytes} />
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-8">
                <Button onClick={() => window.csdm.browseToFile(previewClip.path)}>
                  <Trans>Reveal in Explorer</Trans>
                </Button>
                <Button onClick={() => setPreviewClip(null)}>
                  <Trans>Close</Trans>
                </Button>
              </div>
            </div>
            <video
              key={previewClip.path}
              src={toLocalFileUrl(previewClip.path)}
              controls={true}
              autoPlay={true}
              className="max-h-[70vh] w-full rounded-8 bg-black"
            />
          </div>
        </div>
      )}

      {deletePrompt && (
        <div
          className="fixed inset-0 z-20 flex items-center justify-center bg-black/60 p-16"
          onClick={closeDeletePrompt}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="flex w-full max-w-[440px] flex-col gap-16 rounded-12 border border-gray-300 bg-gray-75 p-20 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-col gap-8">
              <h2 className="text-subtitle text-gray-900">
                {deletePrompt.kind === 'queue' ? (
                  <Trans>Remove recording queue?</Trans>
                ) : (
                  <Trans>Remove {promptClipCount} clip(s)?</Trans>
                )}
              </h2>
              <p className="text-caption leading-relaxed text-gray-600">
                {deletePrompt.kind === 'queue' ? (
                  <Trans>
                    The queue will no longer appear in DemoCraft. Its folder, exported montages and editor projects are
                    kept.
                  </Trans>
                ) : (
                  <Trans>
                    The selected clips will be removed from their recording queues. Exported montages will not be
                    affected.
                  </Trans>
                )}
              </p>
            </div>

            {deletePrompt.entries.length > 0 && (
              <div className="flex flex-col gap-4 rounded-8 bg-gray-100 p-12">
                <Checkbox
                  label={<Trans>Also delete original video file(s) from disk</Trans>}
                  isChecked={deleteDiskFiles}
                  onChange={(e) => setDeleteDiskFiles(e.target.checked)}
                />
                <p className="pl-24 text-caption text-gray-600 tabular-nums">
                  {deleteDiskFiles ? (
                    <>
                      <Trans>Frees approximately</Trans> <FileSizeLabel bytes={promptBytes} />
                      <br />
                      <Trans>Files used by an editor project or another queue are kept.</Trans>
                    </>
                  ) : (
                    <Trans>Original MP4 files on disk will be kept.</Trans>
                  )}
                </p>
              </div>
            )}

            {error && (
              <p role="alert" className="text-caption wrap-break-word text-red-600">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-8">
              <Button isDisabled={busy} onClick={closeDeletePrompt}>
                <Trans>Cancel</Trans>
              </Button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmDelete()}
                className="cursor-pointer rounded-8 bg-red-600 px-16 py-8 text-body-strong text-white transition-colors hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-50"
              >
                {busy ? (
                  <Trans>Removing…</Trans>
                ) : deleteDiskFiles ? (
                  <Trans>Delete files</Trans>
                ) : (
                  <Trans>Remove records</Trans>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
