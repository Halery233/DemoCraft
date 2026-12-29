import React, { useMemo, useState } from 'react';
import clsx from 'clsx';
import { Trans } from '@lingui/react/macro';
import type { LibraryJob, StudioMedia } from 'csdm/server/handlers/renderer-process/video/studio-handler';
import { DurationLabel } from '../studio-shared';
import {
  EDITOR_DRAG_MEDIA_MIME,
  FILTER_SWATCH_MAP,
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
import { EditorTooltip } from './editor-tooltip';

type TabKey = 'media' | 'text' | 'transitions' | 'filters' | 'audio';

type Props = {
  jobs: LibraryJob[];
  doc: EditorDocument;
  selection: EditorSelection;
  isImporting: boolean;
  onAddRecordedClip: (media: StudioMedia) => void;
  onAddExternalVideo: (media: EditorExternalMedia) => void;
  onImportLocalVideo: () => void;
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

const FILTER_ITEMS: { id: LiteCutFilterId; label: React.ReactNode }[] = [
  { id: 'none', label: <Trans>Original</Trans> },
  { id: 'esports', label: <Trans>Esports</Trans> },
  { id: 'cold', label: <Trans>Cool</Trans> },
  { id: 'warm', label: <Trans>Warm</Trans> },
  { id: 'vintage', label: <Trans>Vintage</Trans> },
  { id: 'highcon', label: <Trans>High contrast</Trans> },
  { id: 'fade', label: <Trans>Faded</Trans> },
  { id: 'night', label: <Trans>Night ops</Trans> },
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
        <svg viewBox="0 0 20 20" className="size-16" fill="none" aria-hidden="true">
          <rect x="3" y="4.5" width="14" height="11" rx="2" stroke="currentColor" strokeWidth="1.4" />
          <path d="M8.5 8L12.5 10L8.5 12V8Z" fill="currentColor" />
        </svg>
      );
    case 'text':
      return (
        <svg viewBox="0 0 20 20" className="size-16" fill="none" aria-hidden="true">
          <path d="M4.5 5.5H15.5M10 5.5V15M7.5 15H12.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'transitions':
      return (
        <svg viewBox="0 0 20 20" className="size-16" fill="none" aria-hidden="true">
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
        <svg viewBox="0 0 20 20" className="size-16" fill="none" aria-hidden="true">
          <circle cx="8" cy="10" r="4.5" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="12" cy="10" r="4.5" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      );
    case 'audio':
      return (
        <svg viewBox="0 0 20 20" className="size-16" fill="none" aria-hidden="true">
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
  dragPayload,
  onAdd,
}: {
  filePath: string;
  title: string;
  seconds: number;
  badge?: string;
  dragPayload: EditorDragMediaPayload;
  onAdd: () => void;
}) {
  const thumbs = useVideoThumbnails(filePath);
  return (
    <div
      draggable={true}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = 'copy';
        event.dataTransfer.setData(EDITOR_DRAG_MEDIA_MIME, JSON.stringify(dragPayload));
        /* oxlint-disable lingui/no-unlocalized-strings */
        event.dataTransfer.setData('text/plain', title);
        /* oxlint-enable lingui/no-unlocalized-strings */
      }}
      className="group flex cursor-grab flex-col gap-4 drag-element active:cursor-grabbing"
    >
      <div className="relative aspect-video w-full overflow-hidden rounded-8 bg-gray-100 ring-1 ring-gray-300/60 transition-all group-hover:ring-gray-500">
        {thumbs?.cover ? (
          <img src={thumbs.cover} alt={title} className="size-full object-cover" />
        ) : (
          <div className="flex size-full items-center justify-center text-gray-500">
            <svg viewBox="0 0 20 20" className="size-20 opacity-40" fill="none" aria-hidden="true">
              <rect x="3" y="4.5" width="14" height="11" rx="2" stroke="currentColor" strokeWidth="1.4" />
              <path d="M8.5 8L12.5 10L8.5 12V8Z" fill="currentColor" />
            </svg>
          </div>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-linear-to-t from-black/80 to-transparent" />
        {badge && (
          <span className="pointer-events-none absolute top-4 left-4 rounded-4 bg-black/70 px-4 py-2 text-[10px] font-medium text-orange-400 tabular-nums">
            {badge}
          </span>
        )}
        <span className="pointer-events-none absolute bottom-4 left-4 text-[10px] text-white/90 tabular-nums">
          <DurationLabel seconds={seconds} />
        </span>
        <EditorTooltip label={<Trans>Add to timeline</Trans>}>
          <button
            type="button"
            onClick={onAdd}
            className="absolute right-4 bottom-4 flex size-20 cursor-pointer items-center justify-center rounded-full bg-white text-black opacity-0 shadow-sm transition-opacity group-hover:opacity-100 hover:scale-105"
          >
            <svg viewBox="0 0 16 16" className="size-12" fill="none" aria-hidden="true">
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
  onImportLocalVideo,
  onImportLocalBgm,
  onDropLocalFiles,
  onDeleteAudioClip,
  onSelectAudioClip,
  onAddTextPreset,
  onGenerateKillCaptions,
  onApplyTransition,
  onApplyFilter,
}: Props) {
  const [tab, setTab] = useState<TabKey>('media');
  const [queueChoice, setQueueChoice] = useState<{ projectId: string; queueId: string } | null>(null);
  const [isFileDragOver, setIsFileDragOver] = useState(false);

  const jobsWithClips = useMemo(() => jobs.filter((item) => item.media.some((m) => m.kind === 'clip')), [jobs]);
  const defaultQueueId = useMemo(() => {
    if (jobsWithClips.length === 0) return '';
    if (doc.clips.length > 0) {
      const docPaths = new Set(doc.clips.map((c) => c.filePath.toLowerCase()));
      const matched = jobsWithClips.find((j) =>
        j.media.some((m) => m.kind === 'clip' && docPaths.has(m.path.toLowerCase())),
      );
      if (matched) return matched.id;
    }
    return jobsWithClips[0].id;
  }, [doc.clips, jobsWithClips]);

  const manualQueueId = queueChoice && queueChoice.projectId === doc.jobId ? queueChoice.queueId : null;
  const effectiveQueueId =
    manualQueueId === 'all' && jobsWithClips.length > 1
      ? 'all'
      : manualQueueId && jobsWithClips.some((j) => j.id === manualQueueId)
        ? manualQueueId
        : defaultQueueId;

  const activeQueue =
    effectiveQueueId === 'all' ? undefined : (jobsWithClips.find((j) => j.id === effectiveQueueId) ?? jobsWithClips[0]);
  const allRecordedClips = jobsWithClips.flatMap((j) => j.media.filter((m) => m.kind === 'clip'));
  const recordedClips =
    effectiveQueueId === 'all' ? allRecordedClips : (activeQueue?.media.filter((m) => m.kind === 'clip') ?? []);
  const externalVideos = doc.externalMedia.filter((item) => item.kind === 'video');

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
        'relative flex w-[276px] shrink-0 flex-col overflow-hidden border-r border-r-gray-300/70 bg-gray-75',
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
      {/* CapCut-style icon + label navigation bar */}
      <div className="grid shrink-0 grid-cols-5 border-b border-b-gray-300/70 bg-gray-75 px-4 pt-4">
        {tabs.map((item) => {
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={clsx(
                'relative flex cursor-pointer flex-col items-center gap-2 pt-4 pb-8 text-[11px] transition-colors',
                active ? 'font-medium text-gray-900' : 'text-gray-600 hover:text-gray-800',
              )}
            >
              <TabIcon tab={item.key} />
              <span className="truncate">{item.label}</span>
              {active && <span className="absolute inset-x-8 bottom-0 h-2 rounded-full bg-gray-900" />}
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
                  className="h-28 min-w-0 flex-1 appearance-none rounded-4 bg-gray-100 px-8 pr-24 text-[11px] text-gray-900 ring-1 ring-gray-300/70 disabled:opacity-50"
                >
                  {jobsWithClips.length === 0 && (
                    <option value="">
                      <Trans>No recorded queues</Trans>
                    </option>
                  )}
                  {jobsWithClips.map((q) => {
                    const count = q.media.filter((m) => m.kind === 'clip').length;
                    return (
                      <option key={q.id} value={q.id}>
                        {q.maps?.[0] ?? q.id.slice(0, 8)} · {q.player || q.id.slice(0, 6)} ({count})
                      </option>
                    );
                  })}
                  {jobsWithClips.length > 1 && (
                    <option value="all">
                      <Trans>All recorded queues</Trans> ({allRecordedClips.length})
                    </option>
                  )}
                </select>
                <button
                  type="button"
                  disabled={isImporting}
                  onClick={onImportLocalVideo}
                  className="h-28 shrink-0 cursor-pointer rounded-4 bg-gray-200/70 px-8 text-[11px] text-gray-800 transition-colors hover:bg-gray-200 hover:text-gray-900 disabled:opacity-50"
                >
                  {isImporting ? <Trans>Importing...</Trans> : <Trans>+ Import</Trans>}
                </button>
              </div>
            </div>

            {recordedClips.length > 0 ? (
              <div className="grid grid-cols-2 gap-8">
                {recordedClips.map((clip) => (
                  <MediaThumbCard
                    key={clip.path}
                    filePath={clip.path}
                    title={formatCleanClipTitle(clip.name, clip.kills)}
                    seconds={clip.seconds}
                    badge={clip.kills > 0 ? `${clip.kills}K` : undefined}
                    dragPayload={{ kind: 'recorded', path: clip.path }}
                    onAdd={() => onAddRecordedClip(clip)}
                  />
                ))}
              </div>
            ) : (
              <p className="rounded-8 bg-gray-100/70 p-12 text-center text-[11px] leading-relaxed text-gray-500">
                <Trans>No recorded clips yet. Record clips in Studio or drag local videos here to import.</Trans>
              </p>
            )}

            {externalVideos.length > 0 && (
              <div className="flex flex-col gap-8 border-t border-t-gray-300/60 pt-12">
                <span className="text-caption font-medium text-gray-700">
                  <Trans>Imported videos</Trans> ({externalVideos.length})
                </span>
                <div className="grid grid-cols-2 gap-8">
                  {externalVideos.map((item) => (
                    <MediaThumbCard
                      key={item.path}
                      filePath={item.path}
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
              <p className="mt-4 text-[11px] leading-relaxed text-gray-600">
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
                  <span className="truncate px-8 py-4 text-[11px] text-gray-700 group-hover:text-gray-900">
                    <TextPresetLabel id={preset.id} />
                  </span>
                </button>
              ))}
            </div>
          </>
        )}

        {tab === 'transitions' && (
          <>
            <p className="text-[11px] leading-relaxed text-gray-600">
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
                    <span className="flex size-24 shrink-0 items-center justify-center rounded-4 bg-gray-75 text-[11px] text-gray-800">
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
            <p className="text-[11px] leading-relaxed text-gray-600">
              {selectedClip ? (
                <Trans>Click a filter to apply to the selected video clip.</Trans>
              ) : (
                <Trans>Click a filter to apply to all video clips on the timeline.</Trans>
              )}
            </p>
            <div className="grid grid-cols-2 gap-8">
              {FILTER_ITEMS.map((item) => {
                const isActive = selectedClip?.filterPreset === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onApplyFilter(item.id, !selectedClip)}
                    className={clsx(
                      'flex cursor-pointer flex-col overflow-hidden rounded-8 text-left transition-all',
                      isActive ? 'ring-2 ring-gray-900' : 'ring-1 ring-gray-300/60 hover:ring-gray-500',
                    )}
                  >
                    <div style={{ background: FILTER_SWATCH_MAP[item.id] }} className="h-[46px] w-full" />
                    <span className="bg-gray-100 px-8 py-4 text-[11px] text-gray-800">{item.label}</span>
                  </button>
                );
              })}
            </div>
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
                  <p className="text-[11px] leading-relaxed text-gray-600">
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
                      <p className="text-[11px] text-gray-600 tabular-nums">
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
