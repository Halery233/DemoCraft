import React, { useMemo, useState } from 'react';
import clsx from 'clsx';
import { Trans, useLingui } from '@lingui/react/macro';
import type { LibraryJob, StudioMedia } from 'csdm/server/handlers/renderer-process/video/studio-handler';
import { DurationLabel } from '../studio-shared';
import {
  EDITOR_DRAG_MEDIA_MIME,
  getAudioClipDuration,
  normalizeDocAudioClips,
  TEXT_PRESETS,
  type EditorDocument,
  type EditorDragMediaPayload,
  type EditorExternalMedia,
  type EditorSelection,
  type LiteCutFilterId,
  type LiteCutTextPresetId,
  type LiteCutTransitionType,
} from './editor-types';
import { formatCleanClipTitle, useVideoThumbnails } from './video-thumbnails';
import { getMediaEntries, matchesSearch } from '../media-search';
import { FilterGallery } from './filter-gallery';
import { EditorTooltip } from './editor-tooltip';

type TabKey = 'media' | 'text' | 'transitions' | 'filters' | 'audio';

type Props = {
  jobs: LibraryJob[];
  doc: EditorDocument;
  selection: EditorSelection;
  isImporting: boolean;
  onAddRecordedClip: (media: StudioMedia) => void;
  onAddExternalVideo: (media: EditorExternalMedia) => void;
  onImportLocalMedia: () => void;
  onImportLocalBgm: () => void;
  onDropLocalFiles: (filePaths: string[]) => void;
  onDeleteAudioClip: (id: string) => void;
  onSelectAudioClip: (id: string) => void;
  onAddTextPreset: (presetId: LiteCutTextPresetId) => void;
  onGenerateKillCaptions: () => void;
  onApplyTransition: (type: LiteCutTransitionType, applyAll: boolean) => void;
  onApplyFilter: (filterId: LiteCutFilterId, applyAll: boolean) => void;
};

const TRANSITION_ITEMS: { id: LiteCutTransitionType; glyph: string; label: React.ReactNode }[] = [
  { id: 'cut', glyph: '|', label: <Trans>Hard cut</Trans> },
  { id: 'fade', glyph: '◐', label: <Trans>Cross fade</Trans> },
  { id: 'flash', glyph: '⚡', label: <Trans>White flash</Trans> },
  { id: 'dip', glyph: '■', label: <Trans>Dip to black</Trans> },
  { id: 'zoom', glyph: '◉', label: <Trans>Zoom punch</Trans> },
  { id: 'wipe_l', glyph: '◀', label: <Trans>Wipe left</Trans> },
  { id: 'wipe_r', glyph: '▶', label: <Trans>Wipe right</Trans> },
  { id: 'slide_up', glyph: '↑', label: <Trans>Slide up</Trans> },
  { id: 'slide_down', glyph: '↓', label: <Trans>Slide down</Trans> },
];

function TextPresetLabel({ id }: { id: LiteCutTextPresetId }) {
  switch (id) {
    case 'plain':
      return <Trans>Plain text</Trans>;
    case 'ace':
      return <Trans>ACE Esports</Trans>;
    case 'clutch':
      return <Trans>Clutch</Trans>;
    case 'namecard':
      return <Trans>CS2 Namecard</Trans>;
    case 'creator':
      return <Trans>Creator</Trans>;
    case 'large-title':
      return <Trans>Big title</Trans>;
    case 'retro':
      return <Trans>Retro</Trans>;
    case 'bubble':
      return <Trans>Bubble</Trans>;
  }
}

function TabIcon({ tab }: { tab: TabKey }) {
  switch (tab) {
    case 'media':
      return (
        <svg viewBox="0 0 20 20" className="size-20 fill-none" aria-hidden="true">
          <rect x="3" y="4.5" width="14" height="11" rx="2" stroke="currentColor" strokeWidth="1.4" />
          <path d="M8.5 8L12.5 10L8.5 12V8Z" fill="currentColor" />
        </svg>
      );
    case 'text':
      return (
        <svg viewBox="0 0 20 20" className="size-20 fill-none" aria-hidden="true">
          <path d="M4.5 5.5H15.5M10 5.5V15M7.5 15H12.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'transitions':
      return (
        <svg viewBox="0 0 20 20" className="size-20 fill-none" aria-hidden="true">
          <path
            d="M4 5.5L9.5 10L4 14.5V5.5ZM16 5.5L10.5 10L16 14.5V5.5Z"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'filters':
      return (
        <svg viewBox="0 0 20 20" className="size-20 fill-none" aria-hidden="true">
          <circle cx="8" cy="10" r="4.5" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="12" cy="10" r="4.5" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      );
    case 'audio':
      return (
        <svg viewBox="0 0 20 20" className="size-20 fill-none" aria-hidden="true">
          <path
            d="M8 14.5V6L15 4.5V13"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="6.2" cy="14.5" r="1.8" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="13.2" cy="13" r="1.8" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      );
  }
}

function MediaThumbCard({
  filePath,
  title,
  seconds,
  badge,
  used,
  dragPayload,
  onAdd,
}: {
  filePath: string;
  title: string;
  seconds: number;
  badge?: string;
  used: boolean;
  dragPayload: EditorDragMediaPayload;
  onAdd: () => void;
}) {
  const { t } = useLingui();
  const thumbs = useVideoThumbnails(filePath);
  const [frameIndex, setFrameIndex] = useState<number | null>(null);
  return (
    <div
      title={title}
      draggable={true}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = 'copy';
        event.dataTransfer.setData(EDITOR_DRAG_MEDIA_MIME, JSON.stringify(dragPayload));
        /* oxlint-disable lingui/no-unlocalized-strings */
        event.dataTransfer.setData('text/plain', title);
        /* oxlint-enable lingui/no-unlocalized-strings */
      }}
      className="group flex min-w-0 cursor-grab flex-col gap-4 drag-element active:cursor-grabbing"
    >
      <div
        onPointerLeave={() => setFrameIndex(null)}
        className="relative aspect-video w-full overflow-hidden rounded-8 bg-gray-100 ring-1 ring-gray-300/60 transition-shadow group-hover:ring-2 group-hover:ring-blue-500"
      >
        {thumbs?.cover ? (
          <>
            <img
              draggable={false}
              src={frameIndex === null ? thumbs.cover : (thumbs.strip[frameIndex] ?? thumbs.cover)}
              alt={title}
              className="size-full object-cover"
            />
            <div aria-hidden="true" className="absolute inset-0 flex">
              {thumbs.strip.map((_, index) => (
                <span
                  key={index}
                  onPointerEnter={() => setFrameIndex(index)}
                  className="flex-1 border-b-2 border-transparent hover:border-blue-400"
                />
              ))}
            </div>
          </>
        ) : (
          <div className="flex size-full items-center justify-center text-gray-700">
            <svg viewBox="0 0 20 20" className="size-20 fill-none opacity-40" aria-hidden="true">
              <rect x="3" y="4.5" width="14" height="11" rx="2" stroke="currentColor" strokeWidth="1.4" />
              <path d="M8.5 8L12.5 10L8.5 12V8Z" fill="currentColor" />
            </svg>
          </div>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-linear-to-t from-black/90 to-transparent" />
        {used && (
          <span className="pointer-events-none absolute top-4 right-4 flex size-16 items-center justify-center rounded-full bg-blue-400 text-black">
            <svg viewBox="0 0 16 16" className="size-12 fill-none" aria-hidden="true">
              <path
                d="m3 8 3 3 7-7"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
        )}
        {badge && (
          <span className="pointer-events-none absolute top-4 left-4 rounded-4 bg-black/70 px-4 py-2 text-caption font-medium text-orange-400 tabular-nums">
            {badge}
          </span>
        )}
        <span className="pointer-events-none absolute bottom-4 left-8 text-caption text-white tabular-nums">
          <DurationLabel seconds={seconds} />
        </span>
        <EditorTooltip label={<Trans>Add to timeline</Trans>}>
          <button
            type="button"
            aria-label={`${t`Add to timeline`} · ${title}`}
            onClick={onAdd}
            className="absolute right-4 bottom-4 flex size-24 cursor-pointer items-center justify-center rounded-full bg-black/70 text-white ring-1 ring-white/40 transition-colors hover:bg-blue-400 hover:text-black focus-visible:bg-blue-400 focus-visible:text-black"
          >
            <svg viewBox="0 0 16 16" className="size-12 fill-none" aria-hidden="true">
              <path d="M8 3.5V12.5M3.5 8H12.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        </EditorTooltip>
      </div>
      <p className="truncate px-2 text-caption text-gray-800">{title}</p>
    </div>
  );
}

export const EditorMediaPanel = React.memo(function EditorMediaPanel({
  jobs,
  doc,
  selection,
  isImporting,
  onAddRecordedClip,
  onAddExternalVideo,
  onImportLocalMedia,
  onImportLocalBgm,
  onDropLocalFiles,
  onDeleteAudioClip,
  onSelectAudioClip,
  onAddTextPreset,
  onGenerateKillCaptions,
  onApplyTransition,
  onApplyFilter,
}: Props) {
  const { t } = useLingui();
  const searchLabel = t({ message: 'Search', context: 'Tooltip' });
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<TabKey>('media');
  const [queueChoice, setQueueChoice] = useState<{ projectId: string; queueId: string } | null>(null);
  const [isFileDragOver, setIsFileDragOver] = useState(false);

  const jobsWithClips = useMemo(() => jobs.filter((item) => item.media.some((m) => m.kind === 'clip')), [jobs]);
  const docPaths = useMemo(() => new Set(doc.clips.map((clip) => clip.filePath.toLowerCase())), [doc.clips]);
  const defaultQueueId = useMemo(() => {
    if (jobsWithClips.length === 0) return '';
    if (docPaths.size > 0) {
      const matched = jobsWithClips.find((j) =>
        j.media.some((m) => m.kind === 'clip' && docPaths.has(m.path.toLowerCase())),
      );
      if (matched) return matched.id;
    }
    return jobsWithClips[0].id;
  }, [docPaths, jobsWithClips]);

  const manualQueueId = queueChoice && queueChoice.projectId === doc.jobId ? queueChoice.queueId : null;
  const effectiveQueueId =
    manualQueueId === 'all' && jobsWithClips.length > 1
      ? 'all'
      : manualQueueId && jobsWithClips.some((j) => j.id === manualQueueId)
        ? manualQueueId
        : defaultQueueId;

  const recordedQueues = useMemo(
    () => jobsWithClips.map((job) => ({ job, clips: getMediaEntries(job) })),
    [jobsWithClips],
  );
  const query = search.trim();
  const { recordedClips, externalVideos } = useMemo(() => {
    return {
      recordedClips: recordedQueues.flatMap(({ job, clips }) =>
        effectiveQueueId === 'all' || job.id === effectiveQueueId
          ? clips.filter(({ terms }) => matchesSearch(terms, query))
          : [],
      ),
      externalVideos: doc.externalMedia.filter(
        (item) => item.kind === 'video' && matchesSearch(item.name.toLowerCase(), query),
      ),
    };
  }, [query, recordedQueues, effectiveQueueId, doc.externalMedia]);

  const selectedClip = selection.kind === 'clip' ? doc.clips.find((c) => c.id === selection.id) : undefined;
  const selectedTransition =
    selection.kind === 'transition'
      ? doc.transitions.find((t) => t.fromClipId === selection.fromClipId && t.toClipId === selection.toClipId)
      : undefined;

  const tabs: { key: TabKey; label: React.ReactNode }[] = [
    { key: 'media', label: <Trans>Media</Trans> },
    { key: 'text', label: <Trans>Text</Trans> },
    { key: 'transitions', label: <Trans>Transitions</Trans> },
    { key: 'filters', label: <Trans>Filters</Trans> },
    { key: 'audio', label: <Trans>Audio</Trans> },
  ];

  const handlePanelDragOver = (event: React.DragEvent<HTMLElement>) => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'copy';
    if (!isFileDragOver) {
      setIsFileDragOver(true);
    }
  };

  const handlePanelDragLeave = (event: React.DragEvent<HTMLElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setIsFileDragOver(false);
  };

  const handlePanelDrop = (event: React.DragEvent<HTMLElement>) => {
    if (!event.dataTransfer.files || event.dataTransfer.files.length === 0) return;
    event.preventDefault();
    event.stopPropagation();
    setIsFileDragOver(false);
    const paths: string[] = [];
    for (const file of event.dataTransfer.files) {
      const filePath = window.csdm.getWebFilePath(file);
      if (filePath) {
        paths.push(filePath);
      }
    }
    if (paths.length > 0) {
      onDropLocalFiles(paths);
    }
  };

  return (
    <aside
      onDragOver={handlePanelDragOver}
      onDragLeave={handlePanelDragLeave}
      onDrop={handlePanelDrop}
      className={clsx(
        'relative flex h-full w-editor-panel shrink-0 flex-col overflow-hidden rounded-12 border border-gray-300/70 bg-gray-75',
        isFileDragOver && 'ring-2 ring-blue-500 ring-inset',
      )}
    >
      {isFileDragOver && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-blue-600/15 p-16 backdrop-blur-[1px]">
          <div className="rounded-12 border border-dashed border-blue-500 bg-gray-75/95 px-16 py-12 text-center shadow-md">
            <p className="text-body-strong text-gray-900">
              <Trans>Drop files to import</Trans>
            </p>
            <p className="mt-4 text-caption text-gray-600">
              <Trans>Supports local videos and BGM audio</Trans>
            </p>
          </div>
        </div>
      )}
      <div className="grid shrink-0 grid-cols-5 gap-2 border-b border-gray-300/70 p-8">
        {tabs.map((item) => {
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              aria-pressed={active}
              onClick={() => setTab(item.key)}
              className={clsx(
                'flex min-w-0 cursor-pointer flex-col items-center gap-4 rounded-8 py-8 text-caption transition-colors',
                active
                  ? 'bg-blue-500/15 font-medium text-blue-700 dark:text-blue-400'
                  : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900',
              )}
            >
              <TabIcon tab={item.key} />
              <span className="max-w-full truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Panel body */}
      <div className="flex min-h-0 flex-1 flex-col gap-16 overflow-y-auto p-12">
        {tab === 'media' && (
          <>
            <div className="flex flex-col gap-8">
              <div className="flex items-center gap-8">
                <select
                  value={effectiveQueueId}
                  onChange={(e) => setQueueChoice({ projectId: doc.jobId, queueId: e.target.value })}
                  disabled={jobsWithClips.length === 0}
                  className="h-32 min-w-0 flex-1 cursor-pointer rounded-6 bg-gray-100 px-8 text-caption text-gray-900 ring-1 ring-gray-300/70 disabled:opacity-50"
                >
                  {jobsWithClips.length === 0 && (
                    <option value="">
                      <Trans>No recorded queues</Trans>
                    </option>
                  )}
                  {recordedQueues.map(({ job: q, clips }) => {
                    const count = clips.length;
                    return (
                      <option key={q.id} value={q.id}>
                        {q.maps?.[0] ?? q.id.slice(0, 8)} · {q.player || q.id.slice(0, 6)} ({count})
                      </option>
                    );
                  })}
                  {jobsWithClips.length > 1 && (
                    <option value="all">
                      <Trans>All recorded queues</Trans> (
                      {recordedQueues.reduce((count, queue) => count + queue.clips.length, 0)})
                    </option>
                  )}
                </select>
                <button
                  type="button"
                  disabled={isImporting}
                  onClick={onImportLocalMedia}
                  className="h-32 shrink-0 cursor-pointer rounded-6 bg-blue-500/15 px-12 text-caption font-medium text-blue-700 transition-colors hover:bg-blue-500/25 disabled:opacity-50 dark:text-blue-400"
                >
                  {isImporting ? <Trans>Importing...</Trans> : <Trans>+ Import</Trans>}
                </button>
              </div>
              <label className="flex h-32 items-center gap-8 rounded-6 border border-gray-300 bg-gray-50/60 px-8 text-caption text-gray-700 focus-within:border-blue-500">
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
                  onChange={(event) => setSearch(event.target.value)}
                  className="min-w-0 flex-1 bg-transparent text-gray-900 outline-hidden placeholder:text-gray-700"
                />
                {query && <span className="tabular-nums">{recordedClips.length + externalVideos.length}</span>}
              </label>
            </div>

            {recordedClips.length > 0 ? (
              <div className="grid grid-cols-2 gap-12">
                {recordedClips.map(({ media: clip, title }) => (
                  <MediaThumbCard
                    key={clip.path}
                    filePath={clip.path}
                    used={docPaths.has(clip.path.toLowerCase())}
                    title={title}
                    seconds={clip.seconds}
                    badge={clip.kills > 0 && !title.includes(`${clip.kills}K`) ? `${clip.kills}K` : undefined}
                    dragPayload={{ kind: 'recorded', path: clip.path }}
                    onAdd={() => onAddRecordedClip(clip)}
                  />
                ))}
              </div>
            ) : query ? (
              externalVideos.length === 0 && (
                <p role="status" className="py-12 text-center text-caption text-gray-700">
                  <Trans>No results found.</Trans>
                </p>
              )
            ) : (
              <p className="rounded-8 bg-gray-100/70 p-12 text-center text-caption leading-relaxed text-gray-700">
                <Trans>No recorded clips yet. Record clips in Studio or drag local videos here to import.</Trans>
              </p>
            )}

            {externalVideos.length > 0 && (
              <div className="flex flex-col gap-8 border-t border-t-gray-300/60 pt-12">
                <span className="text-caption font-medium text-gray-700">
                  <Trans>Imported videos</Trans> ({externalVideos.length})
                </span>
                <div className="grid grid-cols-2 gap-12">
                  {externalVideos.map((item) => (
                    <MediaThumbCard
                      key={item.path}
                      filePath={item.path}
                      used={docPaths.has(item.path.toLowerCase())}
                      title={formatCleanClipTitle(item.name)}
                      seconds={item.durationSec}
                      dragPayload={{ kind: 'external', path: item.path }}
                      onAdd={() => onAddExternalVideo(item)}
                    />
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {tab === 'text' && (
          <>
            <button
              type="button"
              onClick={onGenerateKillCaptions}
              className="w-full cursor-pointer rounded-8 bg-gray-100 p-12 text-left ring-1 ring-gray-300/70 transition-colors hover:bg-gray-200/70"
            >
              <p className="text-caption font-medium text-gray-900">
                <Trans>Auto-generate kill captions</Trans>
              </p>
              <p className="mt-4 text-caption leading-relaxed text-gray-600">
                <Trans>Places 01 KILL / ACE!! callouts at every recorded kill marker.</Trans>
              </p>
            </button>

            <div className="grid grid-cols-2 gap-8">
              {TEXT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onAddTextPreset(preset.id)}
                  className="group flex cursor-pointer flex-col overflow-hidden rounded-8 bg-gray-100 text-left ring-1 ring-gray-300/60 transition-all hover:ring-gray-500"
                >
                  <div
                    style={{ background: preset.background }}
                    className="flex h-[52px] w-full items-center justify-center px-4"
                  >
                    <span
                      style={{ color: preset.fillColor, fontWeight: preset.fontWeight }}
                      className="truncate text-body-strong drop-shadow-sm"
                    >
                      {preset.sample}
                    </span>
                  </div>
                  <span className="truncate px-8 py-4 text-caption text-gray-700 group-hover:text-gray-900">
                    <TextPresetLabel id={preset.id} />
                  </span>
                </button>
              ))}
            </div>
          </>
        )}

        {tab === 'transitions' && (
          <>
            <p className="text-caption leading-relaxed text-gray-600">
              {selectedTransition ? (
                <Trans>Click a transition to apply to the selected cut point.</Trans>
              ) : (
                <Trans>Click a transition to apply to all cut points, or click a cut badge on V1 first.</Trans>
              )}
            </p>
            <div className="grid grid-cols-2 gap-8">
              {TRANSITION_ITEMS.map((item) => {
                const isActive = selectedTransition?.type === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onApplyTransition(item.id, !selectedTransition)}
                    className={clsx(
                      'flex cursor-pointer items-center gap-8 rounded-8 p-8 text-left transition-all',
                      isActive
                        ? 'bg-gray-200 text-gray-900 ring-1 ring-gray-600'
                        : 'bg-gray-100 text-gray-700 ring-1 ring-gray-300/60 hover:bg-gray-200/60 hover:text-gray-900',
                    )}
                  >
                    <span className="flex size-24 shrink-0 items-center justify-center rounded-4 bg-gray-75 text-caption text-gray-800">
                      {item.glyph}
                    </span>
                    <span className="truncate text-caption">{item.label}</span>
                  </button>
                );
              })}
            </div>
            {selectedTransition && (
              <button
                type="button"
                onClick={() => onApplyTransition(selectedTransition.type, true)}
                className="w-full cursor-pointer rounded-8 bg-gray-100 px-12 py-8 text-caption text-gray-800 ring-1 ring-gray-300/70 hover:bg-gray-200"
              >
                <Trans>Apply selected transition to all cuts</Trans>
              </button>
            )}
          </>
        )}

        {tab === 'filters' && (
          <>
            <p className="text-caption leading-relaxed text-gray-600">
              {selectedClip ? (
                <Trans>Click a filter to apply to the selected video clip.</Trans>
              ) : (
                <Trans>Click a filter to apply to all video clips on the timeline.</Trans>
              )}
            </p>
            <FilterGallery
              clips={doc.clips}
              selectedClip={selectedClip}
              onApply={(id) => onApplyFilter(id, !selectedClip)}
            />
            {selectedClip && (
              <button
                type="button"
                onClick={() => onApplyFilter(selectedClip.filterPreset, true)}
                className="w-full cursor-pointer rounded-8 bg-gray-100 px-12 py-8 text-caption text-gray-800 ring-1 ring-gray-300/70 hover:bg-gray-200"
              >
                <Trans>Apply filter to all clips</Trans>
              </button>
            )}
          </>
        )}

        {tab === 'audio' && (
          <>
            <button
              type="button"
              disabled={isImporting}
              onClick={onImportLocalBgm}
              className="w-full cursor-pointer rounded-8 bg-gray-200/80 px-12 py-8 text-caption font-medium text-gray-900 transition-colors hover:bg-gray-200 disabled:opacity-50"
            >
              {isImporting ? <Trans>Importing...</Trans> : <Trans>+ Import local BGM music</Trans>}
            </button>

            {(() => {
              const audioClips = normalizeDocAudioClips(doc);
              if (audioClips.length === 0) {
                return (
                  <p className="text-caption leading-relaxed text-gray-600">
                    <Trans>Supports MP3, WAV, M4A, AAC, FLAC and OGG. Drag directly or split/trim on A1.</Trans>
                  </p>
                );
              }
              return (
                <div className="flex flex-col gap-8">
                  {audioClips.map((audioClip) => (
                    <div
                      key={audioClip.id}
                      className="flex flex-col gap-8 rounded-8 bg-gray-100 p-12 ring-1 ring-gray-300/70"
                    >
                      <p className="truncate text-caption font-medium text-gray-900">{audioClip.name}</p>
                      <p className="text-caption text-gray-600 tabular-nums">
                        <DurationLabel seconds={getAudioClipDuration(audioClip)} /> ·{' '}
                        {Math.round(audioClip.volume * 100)}%
                      </p>
                      <div className="flex items-center gap-8">
                        <button
                          type="button"
                          onClick={() => onSelectAudioClip(audioClip.id)}
                          className="flex-1 cursor-pointer rounded-4 bg-gray-200/70 px-8 py-4 text-caption text-gray-900 hover:bg-gray-200"
                        >
                          <Trans>Edit audio</Trans>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteAudioClip(audioClip.id)}
                          className="cursor-pointer rounded-4 px-8 py-4 text-caption text-red-400 hover:bg-red-600/15"
                        >
                          <Trans>Remove</Trans>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </>
        )}
      </div>
    </aside>
  );
});
