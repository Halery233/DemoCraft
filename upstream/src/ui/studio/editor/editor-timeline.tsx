import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { Trans } from '@lingui/react/macro';
import {
  canSplitAudioClipAtTime,
  canSplitClipAtTime,
  formatTimecode,
  getAudioClipDuration,
  getClipTimelineDuration,
  getVideoDuration,
  timelineKills,
  getTimelineDisplayDuration,
  normalizeDocAudioClips,
  type EditorAudioClip,
  type EditorClip,
  type EditorDocument,
  type EditorDragMediaPayload,
  type EditorSelection,
  type EditorTextOverlay,
  type LiteCutTransitionType,
} from './editor-types';
import { canDropMedia, dropEditorMedia } from './editor-drop';
import { preciseTime } from './editor-time';
import { audioRows } from './editor-audio';
import { AudioWaveform } from './audio-waveform';
import { ProSlider } from './pro-slider';
import { EditorTooltip } from './editor-tooltip';
import { formatCleanClipTitle, useVideoThumbnails } from './video-thumbnails';
import type { PlaybackClock } from './playback-clock';

const MIN_PX_PER_SEC = 4;
const MAX_PX_PER_SEC = 720;
const ZOOM_RATIO = MAX_PX_PER_SEC / MIN_PX_PER_SEC;

function pxPerSecToNorm(px: number): number {
  const clamped = Math.max(MIN_PX_PER_SEC, Math.min(MAX_PX_PER_SEC, px));
  return Math.round((Math.log(clamped / MIN_PX_PER_SEC) / Math.log(ZOOM_RATIO)) * 100);
}

function normToPxPerSec(norm: number): number {
  const clamped = Math.max(0, Math.min(100, norm));
  return MIN_PX_PER_SEC * ZOOM_RATIO ** (clamped / 100);
}

function pickRulerSteps(pxPerSec: number): { major: number; minor: number } {
  if (pxPerSec >= 480) return { major: 0.2, minor: 0.05 };
  if (pxPerSec >= 220) return { major: 0.5, minor: 0.1 };
  if (pxPerSec >= 110) return { major: 1, minor: 0.2 };
  if (pxPerSec >= 55) return { major: 2, minor: 0.5 };
  if (pxPerSec >= 24) return { major: 5, minor: 1 };
  if (pxPerSec >= 11) return { major: 10, minor: 2 };
  if (pxPerSec >= 6) return { major: 15, minor: 5 };
  return { major: 30, minor: 10 };
}

type Props = {
  doc: EditorDocument;
  clock: PlaybackClock;
  playheadSec: number;
  selection: EditorSelection;
  canUndo: boolean;
  canRedo: boolean;
  razorMode: boolean;
  onToggleRazorMode: () => void;
  onPlayheadChange: (sec: number) => void;
  onSelect: (selection: EditorSelection) => void;
  onUndo: () => void;
  onRedo: () => void;
  onSplitAtTime: (timeSec: number, preferredTrack?: 'video' | 'audio', audioId?: string) => void;
  onFreezeAtTime: (timeSec: number) => void;
  onDeleteSelected: () => void;
  onDeleteClip: (id: string) => void;
  onDeleteAudioClip: (id: string) => void;
  onFitAudioClipToVideoEnd: (id: string) => void;
  onAddQuickText: () => void;
  onGenerateKillCaptions: () => void;
  onImportBgm: () => void;
  onTrimClip: (id: string, trimIn: number, trimOut: number, recordHistory: boolean) => void;
  onReorderClips: (fromIndex: number, toIndex: number) => void;
  onDropPanelMedia: (payload: EditorDragMediaPayload, insertIndex: number) => void;
  onDropLocalFiles: (filePaths: string[], insertIndex: number) => void;
  onMoveOverlay: (id: string, timelineStart: number, duration: number, recordHistory: boolean) => void;
  onUpdateAudioClip: (id: string, patch: Partial<EditorAudioClip>, recordHistory?: boolean) => void;
};

/* oxlint-disable lingui/no-unlocalized-strings */
const TRANSITION_BADGE_MAP: Record<LiteCutTransitionType, string> = {
  cut: '|',
  fade: '◐',
  flash: '⚡',
  dip: '■',
  zoom: '◉',
  wipe_l: '◀',
  wipe_r: '▶',
  slide_up: '↑',
  slide_down: '↓',
};
/* oxlint-enable lingui/no-unlocalized-strings */

function VideoClipStrip({
  clip,
  left,
  width,
  selected,
  isDragging,
  animateSlide,
  razorMode,
  pxPerSec,
  onSelect,
  onStartReorder,
  onStartTrim,
  onRazorClick,
  onContextMenu,
  onJumpToMarker,
}: {
  clip: EditorClip;
  left: number;
  width: number;
  selected: boolean;
  isDragging: boolean;
  animateSlide: boolean;
  razorMode: boolean;
  pxPerSec: number;
  onSelect: () => void;
  onStartReorder: (e: React.PointerEvent) => void;
  onStartTrim: (e: React.PointerEvent, edge: 'left' | 'right') => void;
  onRazorClick: (e: React.MouseEvent) => void;
  onContextMenu: (e: React.MouseEvent) => void;
  onJumpToMarker: (sec: number) => void;
}) {
  const thumbs = useVideoThumbnails(clip.filePath);
  const dur = getClipTimelineDuration(clip);
  const freezeSec = Math.max(0, clip.freezeFrameSec ?? 0);
  const freezeWidth = freezeSec > 0 ? Math.min(width * 0.85, freezeSec * pxPerSec) : 0;
  const cleanTitle = formatCleanClipTitle(clip.name, clip.kills);
  const frames = thumbs?.strip ?? [];

  const innerKills = timelineKills(clip).map(({ marker: m, offset: localSec, time }, idx) => {
    return {
      id: `${clip.id}-k-${idx}`,
      x: localSec * pxPerSec,
      timelineSec: time,
      /* oxlint-disable lingui/no-unlocalized-strings */
      label: m.weapon ? `${m.weapon}${m.headshot ? ' (HS)' : ''}` : 'Kill',
      /* oxlint-enable lingui/no-unlocalized-strings */
    };
  });

  return (
    <div
      onPointerDown={(e) => {
        if (razorMode) return;
        e.stopPropagation();
        onSelect();
        onStartReorder(e);
      }}
      onClick={(e) => {
        if (razorMode) {
          e.stopPropagation();
          onRazorClick(e);
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onSelect();
        onContextMenu(e);
      }}
      style={{ left, width }}
      className={clsx(
        'group absolute inset-y-4 overflow-hidden rounded-8 bg-gray-100',
        razorMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing',
        animateSlide && 'transition-[left] duration-150 ease-out',
        isDragging
          ? 'pointer-events-none z-30 opacity-95 shadow-lg ring-2 ring-blue-500'
          : selected
            ? 'z-10 ring-2 ring-blue-500'
            : 'ring-1 ring-gray-300/80 hover:ring-gray-500',
      )}
    >
      {/* Filmstrip thumbnails background */}
      {frames.length > 0 && (
        <div className="pointer-events-none absolute inset-0 flex overflow-hidden opacity-95">
          {frames.map((src, i) => (
            <img key={i} src={src} alt="" className="h-full min-w-0 flex-1 object-cover" />
          ))}
        </div>
      )}
      <div className="pointer-events-none absolute inset-0 bg-linear-to-b from-black/80 via-black/5 to-black/55" />

      {/* Visual freeze-tail highlight on the right portion of the clip */}
      {freezeWidth > 2 && (
        <div
          style={{ width: freezeWidth }}
          className="pointer-events-none absolute inset-y-0 right-0 z-10 border-l border-l-blue-400/80 bg-blue-500/20"
        />
      )}

      {/* Trim handles on selected or hovered clip (hidden in razor mode) */}
      {!razorMode && !isDragging && (
        <>
          <div
            onPointerDown={(e) => onStartTrim(e, 'left')}
            className={clsx(
              'absolute inset-y-0 left-0 z-20 flex w-10 cursor-ew-resize items-center justify-center transition-opacity',
              selected ? 'bg-blue-400 opacity-100' : 'bg-white/70 opacity-0 group-hover:opacity-100',
            )}
          >
            <span className="h-16 w-2 rounded-full bg-black/70" />
          </div>
          <div
            onPointerDown={(e) => onStartTrim(e, 'right')}
            className={clsx(
              'absolute inset-y-0 right-0 z-20 flex w-10 cursor-ew-resize items-center justify-center transition-opacity',
              selected ? 'bg-blue-400 opacity-100' : 'bg-white/70 opacity-0 group-hover:opacity-100',
            )}
          >
            <span className="h-16 w-2 rounded-full bg-black/70" />
          </div>
        </>
      )}

      {/* Top info strip (padded clear of transition badges) */}
      <div className="pointer-events-none relative z-10 flex items-center justify-between gap-4 px-16 pt-4">
        <span className="truncate text-caption font-medium text-white drop-shadow-sm">{cleanTitle}</span>
        <span className="shrink-0 text-[10px] text-white/80 tabular-nums drop-shadow-sm">{dur.toFixed(1)}s</span>
      </div>

      {/* Bottom subtle status pills */}
      <div className="pointer-events-none absolute inset-x-16 bottom-4 z-10 flex items-center gap-4 text-[10px] tabular-nums">
        {clip.speed !== 1 && <span className="rounded-4 bg-black/65 px-4 py-2 text-white">{clip.speed}x</span>}
        {clip.reverse && (
          <span className="rounded-4 bg-black/65 px-4 py-2 text-orange-400">
            <Trans>REV</Trans>
          </span>
        )}
        {freezeSec > 0 && (
          <span className="rounded-4 bg-blue-600/85 px-4 py-2 text-white">
            <Trans>Freeze {freezeSec}s</Trans>
          </span>
        )}
        {clip.filterPreset !== 'none' && (
          <span className="rounded-4 bg-black/65 px-4 py-2 text-white">{clip.filterPreset}</span>
        )}
      </div>

      {/* Subtle kill marker pins along bottom edge */}
      {innerKills.map((mk) => (
        <EditorTooltip key={mk.id} label={mk.label}>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onJumpToMarker(mk.timelineSec);
            }}
            style={{ left: mk.x }}
            className="absolute bottom-2 z-20 h-8 w-[3px] -translate-x-1/2 cursor-pointer rounded-full bg-orange-400 shadow-xs transition-transform hover:scale-y-150"
          />
        </EditorTooltip>
      ))}
    </div>
  );
}

export const EditorTimeline = React.memo(function EditorTimeline({
  doc,
  clock,
  playheadSec,
  selection,
  canUndo,
  canRedo,
  razorMode,
  onToggleRazorMode,
  onPlayheadChange,
  onSelect,
  onUndo,
  onRedo,
  onSplitAtTime,
  onFreezeAtTime,
  onDeleteSelected,
  onDeleteClip,
  onDeleteAudioClip,
  onFitAudioClipToVideoEnd,
  onAddQuickText,
  onGenerateKillCaptions,
  onImportBgm,
  onTrimClip,
  onReorderClips,
  onDropPanelMedia,
  onDropLocalFiles,
  onMoveOverlay,
  onUpdateAudioClip,
}: Props) {
  const [manualZoom, setManualZoom] = useState<number | null>(null);
  const [viewportWidth, setViewportWidth] = useState(960);
  const [rulerPage, setRulerPage] = useState(0);
  const [dragReorder, setDragReorder] = useState<{
    fromIndex: number;
    overIndex: number;
    dragLeft: number;
    width: number;
  } | null>(null);
  const [externalDrop, setExternalDrop] = useState<{ insertIndex: number; indicatorX: number } | null>(null);
  const [razorHover, setRazorHover] = useState<{
    track: 'video' | 'audio';
    row?: number;
    sec: number;
    x: number;
    valid: boolean;
  } | null>(null);
  const [clipMenu, setClipMenu] = useState<{
    track: 'video' | 'audio';
    x: number;
    y: number;
    clipId: string;
    timeSec: number;
  } | null>(null);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [snapGuideX, setSnapGuideX] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const rulerRef = useRef<HTMLDivElement | null>(null);
  const needleRef = useRef<HTMLDivElement | null>(null);
  const timecodeRef = useRef<HTMLDivElement | null>(null);
  const contentDuration = useMemo(() => getTimelineDisplayDuration(doc), [doc]);
  const fitZoom = Math.max(MIN_PX_PER_SEC, Math.min(MAX_PX_PER_SEC, (viewportWidth - 48) / (contentDuration || 30)));
  const pxPerSec = manualZoom ?? fitZoom;
  const pxPerSecRef = useRef(pxPerSec);
  const playheadRef = useRef(playheadSec);
  const pendingScrollLeftRef = useRef<number | null>(null);

  // Close clip context menu on outside click or Escape
  useEffect(() => {
    if (!clipMenu) return;
    const onDismiss = () => setClipMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setClipMenu(null);
    };
    window.addEventListener('pointerdown', onDismiss);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDismiss);
      window.removeEventListener('keydown', onKey);
    };
  }, [clipMenu]);

  const audioClips = useMemo(() => normalizeDocAudioClips(doc), [doc]);
  const rows = useMemo(() => {
    const packed = audioRows(audioClips);
    return packed.length ? packed : [[]];
  }, [audioClips]);
  const audioHeaders = useRef<HTMLDivElement>(null);
  const audioViewport = useRef<HTMLDivElement>(null);
  const selectedAudio = selection.kind === 'bgm' ? selection.id : undefined;
  const selectedRow = selectedAudio ? rows.findIndex((items) => items.some((item) => item.id === selectedAudio)) : -1;
  useLayoutEffect(() => {
    const viewport = audioViewport.current;
    if (!viewport || selectedRow < 0) return;
    const item = viewport.children[selectedRow];
    if (!(item instanceof HTMLElement)) return;
    const reveal = () => {
      if (item.offsetTop < viewport.scrollTop) viewport.scrollTop = item.offsetTop;
      else if (item.offsetTop + item.offsetHeight > viewport.scrollTop + viewport.clientHeight) {
        viewport.scrollTop = item.offsetTop + item.offsetHeight - viewport.clientHeight;
      }
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [selectedRow, selectedAudio]);
  const videoDuration = useMemo(() => getVideoDuration(doc), [doc]);

  useLayoutEffect(() => {
    pxPerSecRef.current = pxPerSec;
    playheadRef.current = clock.get();
    const sec = clock.get();
    if (needleRef.current) {
      /* oxlint-disable lingui/no-unlocalized-strings */
      needleRef.current.style.transform = `translate3d(${sec * pxPerSec}px, 0, 0) translateX(-50%)`;
      /* oxlint-enable lingui/no-unlocalized-strings */
    }
    if (timecodeRef.current) {
      timecodeRef.current.textContent = preciseTime(sec);
    }
  }, [pxPerSec, playheadSec, clock]);

  // Direct 60fps DOM updates for playhead needle and timecode with ZERO React re-renders
  useEffect(() => {
    return clock.subscribe((sec) => {
      playheadRef.current = sec;
      if (needleRef.current) {
        /* oxlint-disable lingui/no-unlocalized-strings */
        needleRef.current.style.transform = `translate3d(${sec * pxPerSecRef.current}px, 0, 0) translateX(-50%)`;
        /* oxlint-enable lingui/no-unlocalized-strings */
      }
      if (timecodeRef.current) {
        timecodeRef.current.textContent = preciseTime(sec);
      }
    });
  }, [clock]);

  // Bring keyboard jumps and typed timecodes back into view without overriding manual panning.
  useLayoutEffect(() => {
    const viewport = scrollRef.current;
    if (!viewport) return;
    const x = playheadSec * pxPerSecRef.current;
    if (x < viewport.scrollLeft || x > viewport.scrollLeft + viewport.clientWidth) {
      viewport.scrollLeft = Math.max(0, x - viewport.clientWidth / 2);
    }
  }, [playheadSec]);

  // Apply anchor-preserving scrollLeft right after pxPerSec updates
  useLayoutEffect(() => {
    if (!scrollRef.current) return;
    if (pendingScrollLeftRef.current !== null) {
      scrollRef.current.scrollLeft = Math.max(0, pendingScrollLeftRef.current);
      pendingScrollLeftRef.current = null;
    }
    setRulerPage(Math.floor(scrollRef.current.scrollLeft / viewportWidth));
  }, [pxPerSec, viewportWidth]);

  // Keep the full edit visible across resizes until the user zooms manually.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 100) setViewportWidth(Math.floor(entry.contentRect.width));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Anchor-preserving zoom helper
  const zoomTo = useCallback((nextPxRaw: number, anchorClientX?: number) => {
    const nextPx = Math.max(MIN_PX_PER_SEC, Math.min(MAX_PX_PER_SEC, nextPxRaw));
    const el = scrollRef.current;
    const prevPx = pxPerSecRef.current;
    if (el && Math.abs(nextPx - prevPx) > 0.01) {
      const rect = el.getBoundingClientRect();
      if (anchorClientX !== undefined) {
        const offsetX = anchorClientX - rect.left;
        const anchorSec = (el.scrollLeft + offsetX) / prevPx;
        pendingScrollLeftRef.current = Math.max(0, anchorSec * nextPx - offsetX);
      } else {
        // Keep playhead anchored if it is visible, otherwise anchor viewport center
        const playheadX = playheadRef.current * prevPx - el.scrollLeft;
        const isPlayheadVisible = playheadX >= 0 && playheadX <= rect.width;
        const offsetX = isPlayheadVisible ? playheadX : rect.width / 2;
        const anchorSec = isPlayheadVisible ? playheadRef.current : (el.scrollLeft + offsetX) / prevPx;
        pendingScrollLeftRef.current = Math.max(0, anchorSec * nextPx - offsetX);
      }
    }
    setManualZoom(nextPx);
  }, []);

  // Mouse wheel zoom (vertical wheel or Ctrl+wheel zooms around pointer; Shift+wheel or horizontal wheel pans)
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const handleWheel = (event: WheelEvent) => {
      const isHorizontalPan = event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY);
      if (isHorizontalPan && !event.ctrlKey) {
        const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
        if (delta !== 0) {
          event.preventDefault();
          el.scrollLeft += delta;
        }
        return;
      }
      const audio = audioViewport.current;
      if (!event.ctrlKey && audio && audio.scrollHeight > audio.clientHeight && audio.contains(event.target as Node))
        return;
      if (event.deltaY !== 0) {
        event.preventDefault();
        const factor = Math.exp(-event.deltaY * 0.0018);
        zoomTo(pxPerSecRef.current * factor, event.clientX);
      }
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [zoomTo]);

  const handleFitToView = () => {
    pendingScrollLeftRef.current = null;
    setRulerPage(0);
    if (scrollRef.current) scrollRef.current.scrollLeft = 0;
    setManualZoom(null);
  };

  const timelineWidth = Math.max(viewportWidth, Math.ceil(contentDuration * pxPerSec) + 48);
  // Only render a few viewports of ticks even at frame-level zoom.
  const rulerStartSec = Math.max(0, ((rulerPage - 1) * viewportWidth) / pxPerSec);
  const rulerEndSec = Math.min(timelineWidth, (rulerPage + 2) * viewportWidth) / pxPerSec;

  const { major: majorStep, minor: minorStep } = pickRulerSteps(pxPerSec);
  const rulerTicks = useMemo(() => {
    const majors: number[] = [];
    const minors: number[] = [];
    const totalSteps = Math.ceil(rulerEndSec / minorStep);
    for (let i = Math.floor(rulerStartSec / minorStep); i <= totalSteps; i++) {
      const sec = Math.round(i * minorStep * 1000) / 1000;
      if (sec > rulerEndSec) break;
      const ratio = sec / majorStep;
      if (Math.abs(ratio - Math.round(ratio)) < 0.001) {
        majors.push(sec);
      } else {
        minors.push(sec);
      }
    }
    return { majors, minors };
  }, [rulerStartSec, rulerEndSec, majorStep, minorStep]);

  const transitionMap = useMemo(() => {
    const map = new Map<string, LiteCutTransitionType>();
    for (const tr of doc.transitions) {
      map.set(`${tr.fromClipId}::${tr.toClipId}`, tr.type);
    }
    return map;
  }, [doc.transitions]);

  const snapTargets = useMemo(() => {
    const set = new Set<number>([0]);
    for (const clip of doc.clips) {
      const start = Math.round(clip.timelineStart * 1000) / 1000;
      const end = Math.round((clip.timelineStart + getClipTimelineDuration(clip)) * 1000) / 1000;
      set.add(start);
      set.add(end);
      for (const { time } of timelineKills(clip)) set.add(time);
    }
    for (const audio of audioClips) {
      const start = Math.round(audio.timelineStart * 1000) / 1000;
      const end = Math.round((audio.timelineStart + getAudioClipDuration(audio)) * 1000) / 1000;
      set.add(start);
      set.add(end);
    }
    for (const ov of doc.overlays) {
      set.add(Math.round(ov.timelineStart * 1000) / 1000);
      set.add(Math.round((ov.timelineStart + ov.duration) * 1000) / 1000);
    }
    return [...set];
  }, [doc.clips, doc.overlays, audioClips]);

  const snapTimeSec = useCallback(
    (
      rawSec: number,
      opts?: { altKey?: boolean; includePlayhead?: boolean; excludeSec?: number },
    ): { sec: number; snapped: boolean } => {
      if (!snapEnabled || opts?.altKey) {
        return { sec: Math.round(rawSec * 1000) / 1000, snapped: false };
      }
      const thresholdSec = 9 / Math.max(4, pxPerSec);
      let bestSec = rawSec;
      let bestDist = thresholdSec + 0.0001;
      let snapped = false;

      const consider = (candidate: number) => {
        if (opts?.excludeSec !== undefined && Math.abs(candidate - opts.excludeSec) < 0.001) return;
        const dist = Math.abs(rawSec - candidate);
        if (dist < bestDist) {
          bestDist = dist;
          bestSec = candidate;
          snapped = true;
        }
      };

      for (const target of snapTargets) {
        consider(target);
      }
      if (opts?.includePlayhead) {
        consider(playheadRef.current);
      }

      return {
        sec: Math.round(bestSec * 1000) / 1000,
        snapped,
      };
    },
    [snapEnabled, pxPerSec, snapTargets],
  );

  const scrubFromClientX = (clientX: number, altKey = false) => {
    const ruler = rulerRef.current;
    if (!ruler) return;
    const rect = ruler.getBoundingClientRect();
    const x = Math.max(0, clientX - rect.left);
    const maxScrub = contentDuration;
    const rawSec = Math.max(0, Math.min(maxScrub, x / pxPerSec));
    const { sec, snapped } = snapTimeSec(rawSec, { altKey });
    setSnapGuideX(snapped ? sec * pxPerSec : null);
    onPlayheadChange(sec);
  };

  const onRulerPointerDown = (event: React.PointerEvent) => {
    if (event.button !== 0) return;
    event.preventDefault();
    scrubFromClientX(event.clientX, event.altKey);
    const onMove = (e: PointerEvent) => scrubFromClientX(e.clientX, e.altKey);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      setSnapGuideX(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  // Freeze the scale during a drag. Only its first update creates an undo point.
  const trackEdit = (update: (event: PointerEvent, recordHistory: boolean) => void) => {
    let first = true;
    const onMove = (event: PointerEvent) => {
      if (first) setManualZoom(pxPerSec);
      update(event, first);
      first = false;
    };
    const stop = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      window.removeEventListener('blur', stop);
      setSnapGuideX(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    window.addEventListener('blur', stop);
  };

  const startClipTrim = (event: React.PointerEvent, clip: EditorClip, edge: 'left' | 'right') => {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    onSelect({ kind: 'clip', id: clip.id });
    const startX = event.clientX;
    const origIn = clip.trimIn;
    const origOut = clip.trimOut;
    const speed = Math.max(0.25, clip.speed || 1);

    trackEdit((e, recordHistory) => {
      const deltaTimelineSec = (e.clientX - startX) / pxPerSec;
      const deltaSourceSec = deltaTimelineSec * speed * (clip.reverse ? -1 : 1);
      if ((edge === 'left') !== clip.reverse) {
        const nextIn = Math.max(0, Math.min(origOut - 0.25, origIn + deltaSourceSec));
        onTrimClip(clip.id, Math.round(nextIn * 1000) / 1000, origOut, recordHistory);
      } else {
        const nextOut = Math.min(clip.sourceDuration, Math.max(origIn + 0.25, origOut + deltaSourceSec));
        onTrimClip(clip.id, origIn, Math.round(nextOut * 1000) / 1000, recordHistory);
      }
    });
  };

  const startClipReorder = (event: React.PointerEvent, fromIndex: number) => {
    if (event.button !== 0 || razorMode) return;
    const ruler = rulerRef.current;
    const clip = doc.clips[fromIndex];
    if (!ruler || !clip) return;

    const startClientX = event.clientX;
    const origLeft = clip.timelineStart * pxPerSec;
    const clipWidth = Math.max(36, getClipTimelineDuration(clip) * pxPerSec);
    const startTimelineX = startClientX - ruler.getBoundingClientRect().left;
    const grabOffsetX = startTimelineX - origLeft;

    // Precompute other clips' durations so overIndex stays jitter-free during real-time sliding
    const others = doc.clips.filter((_, i) => i !== fromIndex);
    let moved = false;
    let currentOver = fromIndex;

    const onMove = (e: PointerEvent) => {
      if (!moved && Math.abs(e.clientX - startClientX) < 8) return;
      moved = true;

      // Edge auto-scroll inside timeline scroll container
      const scroller = scrollRef.current;
      if (scroller) {
        const sRect = scroller.getBoundingClientRect();
        if (e.clientX < sRect.left + 44) {
          scroller.scrollLeft = Math.max(0, scroller.scrollLeft - 14);
        } else if (e.clientX > sRect.right - 44) {
          scroller.scrollLeft += 14;
        }
      }

      const r = rulerRef.current;
      if (!r) return;
      const pointerTimelineX = e.clientX - r.getBoundingClientRect().left;
      const dragLeft = Math.max(0, pointerTimelineX - grabOffsetX);
      const dragCenterSec = (dragLeft + clipWidth / 2) / pxPerSec;

      let cursorSec = 0;
      let targetIdx = others.length;
      for (let i = 0; i < others.length; i++) {
        const otherDur = getClipTimelineDuration(others[i]);
        if (dragCenterSec < cursorSec + otherDur / 2) {
          targetIdx = i;
          break;
        }
        cursorSec += otherDur;
      }
      currentOver = targetIdx;
      setDragReorder({ fromIndex, overIndex: targetIdx, dragLeft, width: clipWidth });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (moved && currentOver !== fromIndex) {
        onReorderClips(fromIndex, currentOver);
      }
      setDragReorder(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Compute live real-time preview positions while dragging to reorder
  const liveReorderLayout = useMemo(() => {
    if (!dragReorder) return null;
    const { fromIndex, overIndex } = dragReorder;
    const ordered = [...doc.clips];
    const [moving] = ordered.splice(fromIndex, 1);
    if (!moving) return null;
    ordered.splice(overIndex, 0, moving);

    const leftById = new Map<string, number>();
    let cursorSec = 0;
    let slotLeft = 0;
    let slotWidth = dragReorder.width;
    for (const item of ordered) {
      const leftPx = cursorSec * pxPerSec;
      const dur = getClipTimelineDuration(item);
      leftById.set(item.id, leftPx);
      if (item.id === moving.id) {
        slotLeft = leftPx;
        slotWidth = Math.max(36, dur * pxPerSec);
      }
      cursorSec += dur;
    }
    return { leftById, slotLeft, slotWidth, movingId: moving.id };
  }, [dragReorder, doc.clips, pxPerSec]);

  const computeDropInsertion = (clientX: number): { insertIndex: number; indicatorX: number } => {
    const ruler = rulerRef.current;
    if (!ruler || doc.clips.length === 0) {
      return { insertIndex: 0, indicatorX: 0 };
    }
    const x = Math.max(0, clientX - ruler.getBoundingClientRect().left);
    const sec = x / pxPerSec;
    for (let i = 0; i < doc.clips.length; i++) {
      const clip = doc.clips[i];
      const dur = getClipTimelineDuration(clip);
      if (sec < clip.timelineStart + dur / 2) {
        return { insertIndex: i, indicatorX: clip.timelineStart * pxPerSec };
      }
    }
    const last = doc.clips.at(-1);
    if (!last) {
      return { insertIndex: 0, indicatorX: 0 };
    }
    const endPx = (last.timelineStart + getClipTimelineDuration(last)) * pxPerSec;
    return { insertIndex: doc.clips.length, indicatorX: endPx };
  };

  const handleTimelineDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    if (!canDropMedia(event.dataTransfer)) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'copy';
    setExternalDrop(computeDropInsertion(event.clientX));
  };

  const handleTimelineDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setExternalDrop(null);
  };

  const handleTimelineDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setExternalDrop(null);
    const { insertIndex } = computeDropInsertion(event.clientX);
    dropEditorMedia(event.dataTransfer, insertIndex, onDropPanelMedia, onDropLocalFiles);
  };

  const startOverlayDrag = (event: React.PointerEvent, ov: EditorTextOverlay, mode: 'move' | 'left' | 'right') => {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    onSelect({ kind: 'overlay', id: ov.id });
    const startX = event.clientX;
    const origStart = ov.timelineStart;
    const origDur = ov.duration;

    trackEdit((e, recordHistory) => {
      const delta = (e.clientX - startX) / pxPerSec;
      if (mode === 'move') {
        onMoveOverlay(ov.id, Math.max(0, Math.round((origStart + delta) * 1000) / 1000), origDur, recordHistory);
      } else if (mode === 'left') {
        const clampedDelta = Math.min(origDur - 0.2, Math.max(-origStart, delta));
        onMoveOverlay(
          ov.id,
          Math.round((origStart + clampedDelta) * 1000) / 1000,
          Math.round((origDur - clampedDelta) * 1000) / 1000,
          recordHistory,
        );
      } else {
        onMoveOverlay(ov.id, origStart, Math.max(0.2, Math.round((origDur + delta) * 1000) / 1000), recordHistory);
      }
    });
  };

  const startAudioClipDrag = (
    event: React.PointerEvent,
    audioClip: EditorAudioClip,
    mode: 'move' | 'left' | 'right',
  ) => {
    if (event.button !== 0 || razorMode) return;
    event.stopPropagation();
    event.preventDefault();
    onSelect({ kind: 'bgm', id: audioClip.id });
    const startX = event.clientX;
    const origStart = audioClip.timelineStart;
    const origIn = audioClip.trimIn;
    const origOut = audioClip.trimOut;

    trackEdit((e, recordHistory) => {
      const delta = (e.clientX - startX) / pxPerSec;
      if (mode === 'move') {
        const rawStart = Math.max(0, origStart + delta);
        const { sec: snappedStart, snapped } = snapTimeSec(rawStart, { altKey: e.altKey, includePlayhead: true });
        setSnapGuideX(snapped ? snappedStart * pxPerSec : null);
        onUpdateAudioClip(audioClip.id, { timelineStart: Math.max(0, snappedStart) }, recordHistory);
      } else if (mode === 'left') {
        const minDelta = Math.max(-origIn, -origStart);
        const maxDelta = origOut - origIn - 0.2;
        const clamped = Math.max(minDelta, Math.min(maxDelta, delta));
        const rawStart = origStart + clamped;
        const { sec: snappedStart, snapped } = snapTimeSec(rawStart, { altKey: e.altKey, includePlayhead: true });
        const effectiveDelta = snapped ? Math.max(minDelta, Math.min(maxDelta, snappedStart - origStart)) : clamped;
        setSnapGuideX(snapped ? (origStart + effectiveDelta) * pxPerSec : null);
        onUpdateAudioClip(
          audioClip.id,
          {
            timelineStart: Math.round((origStart + effectiveDelta) * 1000) / 1000,
            trimIn: Math.round((origIn + effectiveDelta) * 1000) / 1000,
          },
          recordHistory,
        );
      } else {
        const rawOut = Math.min(audioClip.sourceDuration, Math.max(origIn + 0.2, origOut + delta));
        const rawEndOnTimeline = origStart + (rawOut - origIn);
        const { sec: snappedEnd, snapped } = snapTimeSec(rawEndOnTimeline, {
          altKey: e.altKey,
          includePlayhead: true,
        });
        let nextOut = rawOut;
        if (snapped) {
          const candidateOut = origIn + (snappedEnd - origStart);
          if (candidateOut >= origIn + 0.2 && candidateOut <= audioClip.sourceDuration) {
            nextOut = candidateOut;
            setSnapGuideX(snappedEnd * pxPerSec);
          } else {
            setSnapGuideX(null);
          }
        } else {
          setSnapGuideX(null);
        }
        onUpdateAudioClip(audioClip.id, { trimOut: Math.round(nextOut * 1000) / 1000 }, recordHistory);
      }
    });
  };

  const canDelete = selection.kind === 'clip' || selection.kind === 'overlay' || selection.kind === 'bgm';
  const zoomNorm = pxPerSecToNorm(pxPerSec);

  return (
    <section className="isolate mx-8 mb-8 flex shrink-0 flex-col overflow-hidden rounded-12 border border-gray-300/70 bg-gray-75 select-none max-md:mx-4 max-md:mb-4">
      {/* Timeline toolbar */}
      <div className="flex h-48 shrink-0 items-center justify-between gap-12 overflow-x-auto border-b border-gray-300 px-12 whitespace-nowrap max-md:gap-4 max-md:px-4 max-md:[&_button]:justify-center max-md:[&_button]:px-4">
        <div className="flex shrink-0 items-center gap-4">
          <EditorTooltip label={<Trans>Undo</Trans>} shortcut="Ctrl+Z">
            <button
              type="button"
              disabled={!canUndo}
              onClick={onUndo}
              className="flex h-32 cursor-pointer items-center gap-4 rounded-6 px-8 text-caption text-gray-700 transition-colors hover:bg-gray-200/70 hover:text-gray-900 disabled:cursor-not-allowed disabled:opacity-35"
            >
              <svg viewBox="0 0 20 20" className="size-20 fill-none" aria-hidden="true">
                <path
                  d="M7.5 6L3.5 10L7.5 14M4 10H12.5C14.7 10 16.5 11.8 16.5 14"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="max-lg:sr-only">
                <Trans>Undo</Trans>
              </span>
            </button>
          </EditorTooltip>

          <EditorTooltip label={<Trans>Redo</Trans>} shortcut="Ctrl+Y">
            <button
              type="button"
              disabled={!canRedo}
              onClick={onRedo}
              className="flex h-32 cursor-pointer items-center gap-4 rounded-6 px-8 text-caption text-gray-700 transition-colors hover:bg-gray-200/70 hover:text-gray-900 disabled:cursor-not-allowed disabled:opacity-35"
            >
              <svg viewBox="0 0 20 20" className="size-20 fill-none" aria-hidden="true">
                <path
                  d="M12.5 6L16.5 10L12.5 14M16 10H7.5C5.3 10 3.5 11.8 3.5 14"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="max-lg:sr-only">
                <Trans>Redo</Trans>
              </span>
            </button>
          </EditorTooltip>

          <div className="mx-4 h-20 w-px bg-gray-300" />

          <EditorTooltip label={<Trans>Split clip at playhead</Trans>} shortcut="Ctrl+B">
            <button
              type="button"
              disabled={doc.clips.length === 0 && audioClips.length === 0}
              onClick={() => onSplitAtTime(clock.get())}
              className="flex h-32 cursor-pointer items-center gap-4 rounded-6 px-8 text-caption text-gray-800 transition-colors hover:bg-gray-200/70 hover:text-gray-900 disabled:cursor-not-allowed disabled:opacity-35"
            >
              <svg viewBox="0 0 20 20" className="size-20 fill-none" aria-hidden="true">
                <circle cx="6" cy="6.5" r="2" stroke="currentColor" strokeWidth="1.4" />
                <circle cx="6" cy="13.5" r="2" stroke="currentColor" strokeWidth="1.4" />
                <path d="M7.7 7.6L16 14M7.7 12.4L16 6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
              <span className="max-lg:sr-only">
                <Trans>Split</Trans>
              </span>
            </button>
          </EditorTooltip>

          <EditorTooltip label={<Trans>Razor tool — click anywhere on a clip to cut (Esc to exit)</Trans>} shortcut="B">
            <button
              type="button"
              aria-pressed={razorMode}
              onClick={onToggleRazorMode}
              className={clsx(
                'flex h-32 cursor-pointer items-center gap-4 rounded-6 px-10 text-caption transition-colors',
                razorMode
                  ? 'bg-blue-500/15 font-semibold text-blue-700 dark:text-blue-400'
                  : 'text-gray-700 hover:bg-gray-200/70 hover:text-gray-900',
              )}
            >
              <svg viewBox="0 0 20 20" className="size-20 fill-none" aria-hidden="true">
                <path
                  d="M10 3V17M6.5 6.5L13.5 13.5M13.5 6.5L6.5 13.5"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </svg>
              <span className="max-lg:sr-only">
                <Trans>Razor</Trans>
              </span>
            </button>
          </EditorTooltip>

          <EditorTooltip label={<Trans>Freeze current frame for 2s (adjustable in right panel)</Trans>}>
            <button
              type="button"
              disabled={doc.clips.length === 0}
              onClick={() => onFreezeAtTime(clock.get())}
              className="flex h-32 cursor-pointer items-center gap-4 rounded-6 px-8 text-caption text-gray-700 transition-colors hover:bg-gray-200/70 hover:text-gray-900 disabled:cursor-not-allowed disabled:opacity-35"
            >
              <svg viewBox="0 0 20 20" className="size-20 fill-none" aria-hidden="true">
                <path
                  d="M10 3V17M3 10H17M5.2 5.2L14.8 14.8M14.8 5.2L5.2 14.8"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </svg>
              <span className="max-lg:sr-only">
                <Trans>Freeze</Trans>
              </span>
            </button>
          </EditorTooltip>

          {/* oxlint-disable lingui/no-unlocalized-strings */}
          <EditorTooltip label={<Trans>Delete selected</Trans>} shortcut="Del">
            {/* oxlint-enable lingui/no-unlocalized-strings */}
            <button
              type="button"
              disabled={!canDelete}
              onClick={onDeleteSelected}
              className="flex h-32 cursor-pointer items-center gap-4 rounded-6 px-8 text-caption text-gray-700 transition-colors hover:bg-red-600/15 hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-35"
            >
              <svg
                viewBox="0 0 20 20"
                className="size-20 fill-none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M4 6h12M8 6V4h4v2M6 6l1 10h6l1-10" />
              </svg>
              <span className="max-lg:sr-only">
                <Trans>Delete</Trans>
              </span>
            </button>
          </EditorTooltip>

          <div className="mx-4 h-20 w-px bg-gray-300" />

          <button
            type="button"
            onClick={onAddQuickText}
            className="flex h-32 cursor-pointer items-center gap-4 rounded-6 px-8 text-caption text-gray-700 transition-colors hover:bg-gray-200/70 hover:text-gray-900"
          >
            <Trans>+ Text</Trans>
          </button>

          <button
            type="button"
            disabled={doc.clips.length === 0}
            onClick={onGenerateKillCaptions}
            className="flex h-32 cursor-pointer items-center gap-4 rounded-6 px-8 text-caption text-gray-700 transition-colors hover:bg-gray-200/70 hover:text-gray-900 disabled:cursor-not-allowed disabled:opacity-35"
          >
            <svg
              viewBox="0 0 20 20"
              className="size-20 fill-none max-md:hidden"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <rect x="2.5" y="4" width="15" height="12" rx="2" />
              <path d="M5.5 9H8m3 0h3.5m-9 3h9" />
            </svg>
            <Trans>Auto kill captions</Trans>
          </button>
        </div>

        {/* CapCut-style snap + zoom bar: Snap | Fit | - | log slider | + */}
        <div className="flex shrink-0 items-center gap-4">
          <EditorTooltip label={<Trans>Magnetic snap (hold Alt to temporarily disable)</Trans>}>
            <button
              type="button"
              aria-pressed={snapEnabled}
              onClick={() => setSnapEnabled((prev) => !prev)}
              className={clsx(
                'flex h-32 cursor-pointer items-center gap-4 rounded-6 px-10 text-caption transition-colors',
                snapEnabled
                  ? 'bg-blue-500/15 font-medium text-blue-700 hover:bg-blue-500/25 dark:text-blue-400'
                  : 'text-gray-700 hover:bg-gray-200/70 hover:text-gray-900',
              )}
            >
              <svg viewBox="0 0 20 20" className="size-20 fill-none" aria-hidden="true">
                <path
                  d="M6 4.5V10.5C6 12.7 7.8 14.5 10 14.5C12.2 14.5 14 12.7 14 10.5V4.5M4.5 7.5H7.5M12.5 7.5H15.5"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="max-lg:sr-only">
                <Trans>Snap</Trans>
              </span>
            </button>
          </EditorTooltip>

          <div className="mx-2 h-12 w-px bg-gray-300/70" />

          <EditorTooltip label={<Trans>Fit timeline to window</Trans>}>
            <button
              type="button"
              aria-pressed={manualZoom === null}
              onClick={handleFitToView}
              className="flex h-32 cursor-pointer items-center gap-4 rounded-6 px-8 text-caption text-gray-700 transition-colors hover:bg-gray-200/70 hover:text-gray-900 aria-pressed:bg-blue-500/10 aria-pressed:text-blue-700 dark:aria-pressed:text-blue-400"
            >
              <svg viewBox="0 0 20 20" className="size-20 fill-none" aria-hidden="true">
                <path
                  d="M3.5 7.5V4.5H6.5M16.5 7.5V4.5H13.5M3.5 12.5V15.5H6.5M16.5 12.5V15.5H13.5"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="max-lg:sr-only">
                <Trans>Fit view</Trans>
              </span>
            </button>
          </EditorTooltip>

          <div className="mx-2 h-12 w-px bg-gray-300/70" />

          <EditorTooltip label={<Trans>Zoom out (or scroll wheel)</Trans>}>
            <button
              type="button"
              onClick={() => zoomTo(pxPerSec * 0.78)}
              className="flex size-24 cursor-pointer items-center justify-center rounded-6 text-gray-700 transition-colors hover:bg-gray-200/70 hover:text-gray-900"
            >
              <svg viewBox="0 0 20 20" className="size-20 fill-none" aria-hidden="true">
                <path d="M5.5 10H14.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </button>
          </EditorTooltip>

          <ProSlider
            min={0}
            max={100}
            step={1}
            value={zoomNorm}
            defaultValue={pxPerSecToNorm(28)}
            widthClassName="hidden sm:flex w-48 xl:w-[104px]"
            onChange={(norm) => zoomTo(normToPxPerSec(norm))}
          />

          <EditorTooltip label={<Trans>Zoom in (or scroll wheel)</Trans>}>
            <button
              type="button"
              onClick={() => zoomTo(pxPerSec * 1.28)}
              className="flex size-24 cursor-pointer items-center justify-center rounded-6 text-gray-700 transition-colors hover:bg-gray-200/70 hover:text-gray-900"
            >
              <svg viewBox="0 0 20 20" className="size-20 fill-none" aria-hidden="true">
                <path d="M10 5.5V14.5M5.5 10H14.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </button>
          </EditorTooltip>
        </div>
      </div>

      {/* Track headers + scrollable multi-track lane */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Fixed track headers */}
        <div className="flex w-[84px] shrink-0 flex-col border-r border-gray-300 bg-gray-75 pb-8">
          <div
            ref={timecodeRef}
            className="flex h-28 items-center justify-center border-b border-b-gray-300/50 text-caption font-medium text-blue-700 tabular-nums dark:text-blue-400"
          >
            {preciseTime(playheadSec)}
          </div>
          <div className="flex h-40 items-center gap-4 border-b border-b-gray-300/40 px-10 text-caption">
            <span className="font-medium text-orange-700 dark:text-orange-400">T1</span>
            <span className="truncate text-gray-700">
              <Trans>Text</Trans>
            </span>
          </div>
          <div className="flex h-editor-track items-center gap-4 border-b border-b-gray-300/40 px-10 text-caption">
            <span className="font-medium text-gray-900">V1</span>
            <span className="truncate text-gray-700">
              <Trans>Video</Trans>
            </span>
          </div>
          <div ref={audioHeaders} className="max-h-editor-audio shrink-0 overflow-hidden">
            {rows.map((_, index) => (
              <div key={index} className="flex h-48 items-center gap-4 px-10 text-caption">
                {/* oxlint-disable-next-line lingui/no-unlocalized-strings -- Track identifiers */}
                <span className="font-medium text-green-700 dark:text-green-400">{`A${index + 1}`}</span>
                <span className="truncate text-gray-700">
                  <Trans>BGM</Trans>
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Scrollable timeline canvas */}
        <div
          ref={scrollRef}
          onScroll={(e) => setRulerPage(Math.floor(e.currentTarget.scrollLeft / viewportWidth))}
          onDragOver={handleTimelineDragOver}
          onDragLeave={handleTimelineDragLeave}
          onDrop={handleTimelineDrop}
          className={clsx(
            'relative flex-1 overflow-x-auto overflow-y-hidden bg-gray-50',
            externalDrop && 'ring-2 ring-blue-500/80 ring-inset',
          )}
        >
          <div style={{ width: timelineWidth }} className="relative flex h-full flex-col">
            {/* Full-width adaptive ruler */}
            <div
              ref={rulerRef}
              onPointerDown={onRulerPointerDown}
              className="relative h-28 w-full shrink-0 cursor-pointer overflow-hidden border-b border-b-gray-300/50 bg-gray-75/60"
            >
              {rulerTicks.minors.map((sec) => (
                <div
                  key={`m-${sec}`}
                  style={{ left: sec * pxPerSec }}
                  className="pointer-events-none absolute bottom-0 h-4 w-px bg-gray-400"
                />
              ))}
              {rulerTicks.majors.map((sec) => (
                <div
                  key={`M-${sec}`}
                  style={{ left: sec * pxPerSec }}
                  className="pointer-events-none absolute inset-y-0 flex flex-col justify-between pl-4 text-caption text-gray-700 tabular-nums"
                >
                  <span className="pt-2 whitespace-nowrap">
                    {majorStep < 1 ? formatTimecode(sec) : formatTimecode(sec).split('.')[0]}
                  </span>
                  <span className="h-[7px] w-px bg-gray-400/70" />
                </div>
              ))}
            </div>

            {/* T1 Text Track */}
            <div className="relative h-40 w-full shrink-0 border-b border-b-gray-300/40">
              {doc.overlays.map((ov) => {
                const left = ov.timelineStart * pxPerSec;
                const width = Math.max(36, ov.duration * pxPerSec);
                const selected = selection.kind === 'overlay' && selection.id === ov.id;
                return (
                  <div
                    key={ov.id}
                    onPointerDown={(e) => startOverlayDrag(e, ov, 'move')}
                    style={{ left, width }}
                    className={clsx(
                      'absolute inset-y-4 flex cursor-grab items-center rounded-4 px-8 text-caption transition-all active:cursor-grabbing',
                      selected
                        ? 'bg-orange-400/30 text-gray-900 ring-1 ring-blue-500'
                        : 'bg-orange-400/15 text-orange-400 ring-1 ring-orange-400/35 hover:bg-orange-400/22',
                    )}
                  >
                    <div
                      onPointerDown={(e) => startOverlayDrag(e, ov, 'left')}
                      className="absolute inset-y-0 left-0 w-8 cursor-ew-resize rounded-l-4 hover:bg-white/40"
                    />
                    <span className="truncate">{ov.content}</span>
                    <div
                      onPointerDown={(e) => startOverlayDrag(e, ov, 'right')}
                      className="absolute inset-y-0 right-0 w-8 cursor-ew-resize rounded-r-4 hover:bg-white/40"
                    />
                  </div>
                );
              })}
            </div>

            {/* V1 Filmstrip Video Track */}
            <div
              onPointerDown={(e) => {
                if (razorMode) return;
                if (e.target === e.currentTarget) {
                  scrubFromClientX(e.clientX);
                }
              }}
              onMouseMove={(e) => {
                if (!razorMode) {
                  if (razorHover) setRazorHover(null);
                  return;
                }
                const ruler = rulerRef.current;
                if (!ruler) return;
                const x = Math.max(0, e.clientX - ruler.getBoundingClientRect().left);
                const rawSec = x / pxPerSec;
                const { sec } = snapTimeSec(rawSec, { altKey: e.altKey, includePlayhead: true });
                setRazorHover({ track: 'video', sec, x: sec * pxPerSec, valid: canSplitClipAtTime(doc, sec) });
              }}
              onMouseLeave={() => {
                if (razorHover?.track === 'video') setRazorHover(null);
              }}
              className={clsx(
                'relative h-editor-track w-full shrink-0 border-b border-b-gray-300/40',
                razorMode && 'cursor-crosshair',
              )}
            >
              {/* Empty state hint encouraging drag-and-drop */}
              {doc.clips.length === 0 && (
                <div className="pointer-events-none flex size-full items-center px-16 text-caption text-gray-700">
                  <Trans>Drag clips from the left library or drop local video files here</Trans>
                </div>
              )}

              {/* Live ghost drop slot during real-time clip reorder */}
              {liveReorderLayout && (
                <div
                  style={{ left: liveReorderLayout.slotLeft, width: liveReorderLayout.slotWidth }}
                  className="pointer-events-none absolute inset-y-4 z-0 rounded-8 border-2 border-dashed border-blue-500 bg-blue-600/12 transition-[left] duration-150 ease-out"
                />
              )}

              {doc.clips.map((clip, idx) => {
                const dur = getClipTimelineDuration(clip);
                const isDragging = dragReorder?.fromIndex === idx;
                const left = isDragging
                  ? dragReorder.dragLeft
                  : (liveReorderLayout?.leftById.get(clip.id) ?? clip.timelineStart * pxPerSec);
                const width = Math.max(36, dur * pxPerSec);
                const selected = selection.kind === 'clip' && selection.id === clip.id;
                const nextClip = doc.clips[idx + 1];
                const trType = nextClip ? (transitionMap.get(`${clip.id}::${nextClip.id}`) ?? 'fade') : undefined;
                const isTrSelected =
                  nextClip &&
                  selection.kind === 'transition' &&
                  selection.fromClipId === clip.id &&
                  selection.toClipId === nextClip.id;

                return (
                  <React.Fragment key={clip.id}>
                    <VideoClipStrip
                      clip={clip}
                      left={left}
                      width={width}
                      selected={selected}
                      isDragging={isDragging}
                      animateSlide={Boolean(dragReorder && !isDragging)}
                      razorMode={razorMode}
                      pxPerSec={pxPerSec}
                      onSelect={() => onSelect({ kind: 'clip', id: clip.id })}
                      onStartReorder={(e) => startClipReorder(e, idx)}
                      onStartTrim={(e, edge) => startClipTrim(e, clip, edge)}
                      onRazorClick={(e) => {
                        const ruler = rulerRef.current;
                        if (!ruler) return;
                        const x = Math.max(0, e.clientX - ruler.getBoundingClientRect().left);
                        const { sec } = snapTimeSec(x / pxPerSec, { altKey: e.altKey, includePlayhead: true });
                        onSplitAtTime(sec, 'video');
                      }}
                      onContextMenu={(e) => {
                        const ruler = rulerRef.current;
                        const sec = ruler
                          ? Math.round(
                              (Math.max(0, e.clientX - ruler.getBoundingClientRect().left) / pxPerSec) * 1000,
                            ) / 1000
                          : clock.get();
                        setClipMenu({ track: 'video', x: e.clientX, y: e.clientY, clipId: clip.id, timeSec: sec });
                      }}
                      onJumpToMarker={onPlayheadChange}
                    />

                    {!dragReorder && !razorMode && nextClip && trType && (
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => onSelect({ kind: 'transition', fromClipId: clip.id, toClipId: nextClip.id })}
                        style={{ left: left + width }}
                        className={clsx(
                          'absolute top-1/2 z-30 flex size-20 -translate-1/2 cursor-pointer items-center justify-center rounded-4 text-[10px] shadow-sm transition-all',
                          isTrSelected
                            ? 'bg-white text-black ring-2 ring-blue-500'
                            : trType === 'cut'
                              ? 'bg-gray-100/90 text-gray-500 ring-1 ring-gray-400/60 hover:bg-gray-200 hover:text-gray-900'
                              : 'bg-gray-900 text-gray-50 ring-1 ring-gray-500 hover:scale-110',
                        )}
                      >
                        {TRANSITION_BADGE_MAP[trType]}
                      </button>
                    )}
                  </React.Fragment>
                );
              })}

              {/* Live razor cut preview line with floating timecode */}
              {razorMode && razorHover?.track === 'video' && (
                <div
                  style={{ left: razorHover.x }}
                  className="pointer-events-none absolute inset-y-0 z-30 -translate-x-1/2"
                >
                  <div
                    className={clsx('mx-auto h-full w-2', razorHover.valid ? 'bg-red-500 shadow-xs' : 'bg-gray-500/50')}
                  />
                  {razorHover.valid && (
                    <span className="absolute -top-20 left-1/2 -translate-x-1/2 rounded-4 bg-red-600 px-4 py-2 text-[10px] font-medium whitespace-nowrap text-white tabular-nums shadow-sm">
                      {preciseTime(razorHover.sec)}
                    </span>
                  )}
                </div>
              )}

              {/* Live blue insertion line when dragging media from left panel or Explorer */}
              {externalDrop && (
                <div
                  style={{ left: externalDrop.indicatorX }}
                  className="pointer-events-none absolute inset-y-0 z-40 -translate-x-1/2"
                >
                  <div className="mx-auto size-8 -translate-y-2 rounded-full bg-blue-500 shadow-sm" />
                  <div className="mx-auto h-full w-2 bg-blue-500 shadow-sm" />
                </div>
              )}
            </div>

            <div
              ref={audioViewport}
              onScroll={(e) => {
                if (audioHeaders.current) audioHeaders.current.scrollTop = e.currentTarget.scrollTop;
              }}
              className="relative max-h-editor-audio w-full shrink-0 overflow-x-hidden overflow-y-auto overscroll-contain"
            >
              {rows.map((row, index) => (
                <div
                  key={index}
                  onPointerDown={(e) => {
                    if (razorMode) return;
                    if (e.target === e.currentTarget) {
                      scrubFromClientX(e.clientX);
                    }
                  }}
                  onMouseMove={(e) => {
                    if (!razorMode) {
                      if (razorHover?.track === 'audio') setRazorHover(null);
                      return;
                    }
                    const ruler = rulerRef.current;
                    if (!ruler) return;
                    const x = Math.max(0, e.clientX - ruler.getBoundingClientRect().left);
                    const { sec } = snapTimeSec(x / pxPerSec, { altKey: e.altKey, includePlayhead: true });
                    const id = (e.target as Element).closest<HTMLElement>('[data-audio-id]')?.dataset.audioId;
                    setRazorHover({
                      track: 'audio',
                      row: index,
                      sec,
                      x: sec * pxPerSec,
                      valid: Boolean(id && canSplitAudioClipAtTime(doc, sec, id)),
                    });
                  }}
                  onMouseLeave={() => {
                    if (razorHover?.track === 'audio') setRazorHover(null);
                  }}
                  className={clsx('relative h-48 w-full shrink-0', razorMode && 'cursor-crosshair')}
                >
                  {row.length > 0 ? (
                    row.map((audioClip) => {
                      const dur = getAudioClipDuration(audioClip);
                      const isSelected = selection.kind === 'bgm' && (selection.id === audioClip.id || !selection.id);
                      return (
                        <div
                          key={audioClip.id}
                          data-audio-id={audioClip.id}
                          onPointerDown={(e) => startAudioClipDrag(e, audioClip, 'move')}
                          onClick={(e) => {
                            if (razorMode) {
                              e.stopPropagation();
                              const ruler = rulerRef.current;
                              if (!ruler) return;
                              const x = Math.max(0, e.clientX - ruler.getBoundingClientRect().left);
                              const { sec } = snapTimeSec(x / pxPerSec, { altKey: e.altKey, includePlayhead: true });
                              onSplitAtTime(sec, 'audio', audioClip.id);
                            }
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            onSelect({ kind: 'bgm', id: audioClip.id });
                            const ruler = rulerRef.current;
                            const sec = ruler
                              ? Math.round(
                                  (Math.max(0, e.clientX - ruler.getBoundingClientRect().left) / pxPerSec) * 1000,
                                ) / 1000
                              : clock.get();
                            setClipMenu({
                              track: 'audio',
                              x: e.clientX,
                              y: e.clientY,
                              clipId: audioClip.id,
                              timeSec: sec,
                            });
                          }}
                          style={{
                            left: audioClip.timelineStart * pxPerSec,
                            width: Math.max(2, dur * pxPerSec),
                          }}
                          className={clsx(
                            'group absolute inset-y-4 flex items-start justify-between gap-8 overflow-hidden rounded-4 text-caption',
                            dur * pxPerSec >= 36 && 'px-12',
                            razorMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing',
                            isSelected
                              ? 'z-10 bg-green-500/28 text-gray-900 ring-2 ring-blue-500'
                              : 'bg-green-500/14 text-green-700 ring-1 ring-green-500/35 hover:bg-green-500/20 dark:text-green-400',
                          )}
                        >
                          {!razorMode && dur * pxPerSec >= 24 && (
                            <>
                              <div
                                onPointerDown={(e) => startAudioClipDrag(e, audioClip, 'left')}
                                className={clsx(
                                  'absolute inset-y-0 left-0 z-20 flex w-8 cursor-ew-resize items-center justify-center transition-opacity',
                                  isSelected
                                    ? 'bg-white/90 opacity-100'
                                    : 'bg-white/65 opacity-0 group-hover:opacity-100',
                                )}
                              >
                                <span className="h-12 w-2 rounded-full bg-black/70" />
                              </div>
                              <div
                                onPointerDown={(e) => startAudioClipDrag(e, audioClip, 'right')}
                                className={clsx(
                                  'absolute inset-y-0 right-0 z-20 flex w-8 cursor-ew-resize items-center justify-center transition-opacity',
                                  isSelected
                                    ? 'bg-white/90 opacity-100'
                                    : 'bg-white/65 opacity-0 group-hover:opacity-100',
                                )}
                              >
                                <span className="h-12 w-2 rounded-full bg-black/70" />
                              </div>
                            </>
                          )}
                          <AudioWaveform clip={audioClip} width={dur * pxPerSec} />
                          <span className="truncate font-medium">{audioClip.name}</span>
                          <span className="shrink-0 text-[10px] tabular-nums opacity-80">
                            {/* oxlint-disable lingui/no-unlocalized-strings */}
                            {`${dur.toFixed(1)}s · ${audioClip.muted ? 0 : Math.round(audioClip.volume * 100)}%`}
                            {/* oxlint-enable lingui/no-unlocalized-strings */}
                          </span>
                        </div>
                      );
                    })
                  ) : (
                    <button
                      type="button"
                      onClick={onImportBgm}
                      className="m-8 cursor-pointer rounded-4 border border-dashed border-gray-300/70 px-12 py-4 text-caption text-gray-700 transition-colors hover:border-gray-500 hover:text-gray-800"
                    >
                      <Trans>+ Add background music (BGM)</Trans>
                    </button>
                  )}

                  {/* Keep the cut preview on the hovered audio row. */}
                  {razorMode && razorHover?.track === 'audio' && razorHover.row === index && (
                    <div
                      style={{ left: razorHover.x }}
                      className="pointer-events-none absolute inset-y-0 z-30 -translate-x-1/2"
                    >
                      <div
                        className={clsx(
                          'mx-auto h-full w-2',
                          razorHover.valid ? 'bg-red-500 shadow-xs' : 'bg-gray-500/50',
                        )}
                      />
                      {razorHover.valid && (
                        <span className="absolute top-0 left-1/2 -translate-x-1/2 rounded-4 bg-red-600 px-4 py-2 text-[10px] font-medium whitespace-nowrap text-white tabular-nums shadow-sm">
                          {preciseTime(razorHover.sec)}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
            {/* Full-height magnetic snap guide line */}
            {snapGuideX !== null && (
              <div
                style={{ left: snapGuideX }}
                className="pointer-events-none absolute inset-y-0 z-30 w-2 -translate-x-1/2 bg-blue-400/90 shadow-xs"
              />
            )}

            {/* The cap scrubs, while the line lets pointer events reach clip trim handles. */}
            <div
              ref={needleRef}
              style={{ transform: `translate3d(${playheadSec * pxPerSec}px, 0, 0) translateX(-50%)` }}
              className="pointer-events-none absolute inset-y-0 left-0 z-40 flex flex-col items-center will-change-transform"
            >
              <div
                onPointerDown={onRulerPointerDown}
                className="pointer-events-auto absolute top-0 flex h-28 w-12 cursor-ew-resize justify-center"
              >
                <svg
                  viewBox="0 0 12 12"
                  className="block size-12 shrink-0 text-blue-600 drop-shadow-sm"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M1 0H11V7L6 12L1 7V0Z" />
                </svg>
              </div>
              <div className="mt-10 w-2 flex-1 bg-blue-600 shadow-xs" />
            </div>
          </div>
        </div>
      </div>

      {/* Lightweight right-click context menu on video or audio clips */}
      {clipMenu && (
        <div
          style={{ left: clipMenu.x, top: clipMenu.y }}
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed z-50 flex min-w-[164px] -translate-y-full flex-col gap-2 rounded-8 border border-gray-300 bg-gray-75 p-4 shadow-lg"
        >
          <button
            type="button"
            disabled={
              clipMenu.track === 'audio'
                ? !canSplitAudioClipAtTime(doc, clipMenu.timeSec, clipMenu.clipId)
                : !canSplitClipAtTime(doc, clipMenu.timeSec)
            }
            onClick={() => {
              const targetSec = clipMenu.timeSec;
              const targetTrack = clipMenu.track;
              setClipMenu(null);
              onSplitAtTime(targetSec, targetTrack, targetTrack === 'audio' ? clipMenu.clipId : undefined);
            }}
            className="flex w-full cursor-pointer items-center justify-between gap-8 rounded-4 px-8 py-4 text-left text-caption text-gray-900 transition-colors hover:bg-gray-200 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span>
              <Trans>Split here</Trans>
            </span>
            <span className="text-[10px] text-gray-500 tabular-nums">{preciseTime(clipMenu.timeSec)}</span>
          </button>
          {clipMenu.track === 'video' && (
            <button
              type="button"
              onClick={() => {
                const targetSec = clipMenu.timeSec;
                setClipMenu(null);
                onFreezeAtTime(targetSec);
              }}
              className="flex w-full cursor-pointer items-center rounded-4 px-8 py-4 text-left text-caption text-gray-900 transition-colors hover:bg-gray-200"
            >
              <Trans>Freeze frame here (+2s)</Trans>
            </button>
          )}
          {clipMenu.track === 'audio' && videoDuration > 0 && (
            <button
              type="button"
              onClick={() => {
                const id = clipMenu.clipId;
                setClipMenu(null);
                onFitAudioClipToVideoEnd(id);
              }}
              className="flex w-full cursor-pointer items-center rounded-4 px-8 py-4 text-left text-caption text-gray-900 transition-colors hover:bg-gray-200"
            >
              <Trans>Trim to video end</Trans>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const id = clipMenu.clipId;
              const targetTrack = clipMenu.track;
              setClipMenu(null);
              if (targetTrack === 'audio') {
                onDeleteAudioClip(id);
              } else {
                onDeleteClip(id);
              }
            }}
            className="flex w-full cursor-pointer items-center rounded-4 px-8 py-4 text-left text-caption text-red-500 transition-colors hover:bg-red-500/15"
          >
            {clipMenu.track === 'audio' ? <Trans>Delete audio clip</Trans> : <Trans>Delete clip</Trans>}
          </button>
        </div>
      )}
    </section>
  );
});
