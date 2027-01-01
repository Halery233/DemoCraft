import React, { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { Trans, useLingui } from '@lingui/react/macro';
import {
  computeClipCssFilter,
  formatTimecode,
  getClipMediaDuration,
  getClipTimelineDuration,
  getTimelineDisplayDuration,
  normalizeDocAudioClips,
  toLocalFileUrl,
  type EditorAudioClip,
  type EditorClip,
  type EditorDocument,
  type EditorDragMediaPayload,
  type EditorSelection,
  type EditorTextOverlay,
  type EditorTransition,
} from './editor-types';
import { canDropMedia, dropEditorMedia } from './editor-drop';
import { parseTimelineTime, preciseTime } from './editor-time';
import { audioAtTime, audioRows, clipGain, createAudioPreview, fadedGain } from './editor-audio';
import { createPreviewMixer, type PreviewMixer } from './preview-mixer';
import { ProSlider } from './pro-slider';
import { EditorTooltip } from './editor-tooltip';
import { schedulePlayback, type PlaybackClock } from './playback-clock';

type Props = {
  mediaOpen: boolean;
  inspectorOpen: boolean;
  onTogglePanel: (panel: 'media' | 'inspector') => void;
  isImporting: boolean;
  onImportLocalMedia: () => void;
  onDropPanelMedia: (payload: EditorDragMediaPayload, index: number) => void;
  onDropLocalFiles: (paths: string[], index: number) => void;
  doc: EditorDocument;
  clock: PlaybackClock;
  playheadSec: number;
  seekVersion: number;
  isPlaying: boolean;
  selection: EditorSelection;
  standalonePreview: { path: string; name: string } | null;
  isCanvasPanelOpen: boolean;
  onToggleCanvasPanel: () => void;
  onExitStandalonePreview: () => void;
  onStepFrame: (direction: -1 | 1) => void;
  onSeek: (sec: number) => void;
  onSyncPlayhead: (sec: number) => void;
  onTogglePlay: () => void;
  playButtonRef: React.RefObject<HTMLButtonElement | null>;
  onStopPlayback: (finalSec: number) => void;
  onSelect: (selection: EditorSelection) => void;
  onUpdateOverlay: (id: string, patch: Partial<EditorTextOverlay>) => void;
  onChangeMasterVolume: (vol: number) => void;
};

function findClipIndexAtTime(clips: EditorClip[], sec: number): number {
  if (clips.length === 0) return -1;
  for (let i = 0; i < clips.length; i++) {
    const clip = clips[i];
    const end = clip.timelineStart + getClipTimelineDuration(clip);
    if (sec >= clip.timelineStart - 1e-6 && sec < end - 1e-6) {
      return i;
    }
  }
  return -1;
}

function computeVisibleOverlayIds(overlays: EditorTextOverlay[], sec: number): string {
  let key = '';
  for (const ov of overlays) {
    if (sec >= ov.timelineStart - 0.01 && sec <= ov.timelineStart + ov.duration + 0.01) {
      key = key ? `${key},${ov.id}` : ov.id;
    }
  }
  return key;
}

function applyTransitionPreviewDom(
  sec: number,
  clips: EditorClip[],
  transitions: EditorTransition[],
  layerEl: HTMLDivElement | null,
  overlayEl: HTMLDivElement | null,
) {
  if (!layerEl || !overlayEl) return;

  let activeTransition: EditorTransition | undefined;
  let cutSec = 0;
  let halfDur = 0;

  for (let i = 0; i < clips.length - 1; i++) {
    const clipA = clips[i];
    const clipB = clips[i + 1];
    const durA = getClipTimelineDuration(clipA);
    const durB = getClipTimelineDuration(clipB);
    const boundary = clipA.timelineStart + durA;
    const tr = transitions.find((item) => item.fromClipId === clipA.id && item.toClipId === clipB.id);
    if (!tr || tr.type === 'cut' || tr.durationSec <= 0.01) continue;
    const half = Math.min(tr.durationSec / 2, durA * 0.45, durB * 0.45);
    if (half <= 0.01) continue;
    if (sec >= boundary - half && sec <= boundary + half) {
      activeTransition = tr;
      cutSec = boundary;
      halfDur = half;
      break;
    }
  }

  // Reset defaults when outside any transition zone
  if (!activeTransition) {
    layerEl.style.opacity = '1';
    layerEl.style.transform = '';
    layerEl.style.clipPath = '';
    overlayEl.style.opacity = '0';
    overlayEl.style.backgroundColor = 'transparent';
    return;
  }

  const progress = Math.max(0, Math.min(1, (sec - (cutSec - halfDur)) / (2 * halfDur)));
  const easeBell = Math.sin(progress * Math.PI);
  const isOutgoing = progress < 0.5;
  const halfT = isOutgoing ? progress * 2 : (progress - 0.5) * 2;

  layerEl.style.opacity = '1';
  layerEl.style.transform = '';
  layerEl.style.clipPath = '';
  overlayEl.style.opacity = '0';
  overlayEl.style.backgroundColor = 'transparent';

  /* oxlint-disable lingui/no-unlocalized-strings */
  switch (activeTransition.type) {
    case 'fade': {
      layerEl.style.opacity = String(Math.max(0.12, 1 - easeBell * 0.88));
      break;
    }
    case 'flash': {
      overlayEl.style.backgroundColor = '#ffffff';
      overlayEl.style.opacity = String(Math.min(0.98, Math.pow(easeBell, 1.25) * 0.98));
      break;
    }
    case 'dip': {
      overlayEl.style.backgroundColor = '#000000';
      overlayEl.style.opacity = String(Math.min(1, Math.pow(easeBell, 0.9)));
      break;
    }
    case 'zoom': {
      const scale = isOutgoing ? 1 + 0.28 * halfT * halfT : 1.24 - 0.24 * (1 - (1 - halfT) * (1 - halfT));
      layerEl.style.transform = `scale(${scale.toFixed(4)})`;
      break;
    }
    case 'wipe_l': {
      const pct = Math.round((isOutgoing ? halfT : 1 - halfT) * 100);
      layerEl.style.clipPath = isOutgoing ? `inset(0 ${pct}% 0 0)` : `inset(0 0 0 ${pct}%)`;
      break;
    }
    case 'wipe_r': {
      const pct = Math.round((isOutgoing ? halfT : 1 - halfT) * 100);
      layerEl.style.clipPath = isOutgoing ? `inset(0 0 0 ${pct}%)` : `inset(0 ${pct}% 0 0)`;
      break;
    }
    case 'slide_up': {
      const yPct = isOutgoing ? -halfT * 22 : (1 - halfT) * 22;
      layerEl.style.transform = `translate3d(0, ${yPct.toFixed(2)}%, 0)`;
      layerEl.style.opacity = String(isOutgoing ? 1 - halfT * 0.8 : 0.2 + halfT * 0.8);
      break;
    }
    case 'slide_down': {
      const yPct = isOutgoing ? halfT * 22 : -(1 - halfT) * 22;
      layerEl.style.transform = `translate3d(0, ${yPct.toFixed(2)}%, 0)`;
      layerEl.style.opacity = String(isOutgoing ? 1 - halfT * 0.8 : 0.2 + halfT * 0.8);
      break;
    }
    default:
      break;
  }
  /* oxlint-enable lingui/no-unlocalized-strings */
}

function PanelButton({
  side,
  label,
  open,
  onClick,
}: {
  side: 'left' | 'right';
  label: string;
  open: boolean;
  onClick: () => void;
}) {
  return (
    <EditorTooltip label={label} placement="bottom">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={onClick}
        className={clsx(
          'flex size-28 shrink-0 cursor-pointer items-center justify-center rounded-6 hover:bg-gray-200',
          open ? 'text-blue-700 dark:text-blue-400' : 'text-gray-700',
        )}
      >
        <svg
          viewBox="0 0 20 20"
          className={clsx('size-20 fill-none', side === 'right' && 'rotate-180')}
          stroke="currentColor"
          strokeWidth="1.4"
          aria-hidden="true"
        >
          <rect x="2" y="3" width="16" height="14" rx="2" />
          <path d="M8 3v14" />
          {open && <path d="M3 4h4v12H3z" stroke="none" fill="currentColor" opacity="0.4" />}
        </svg>
      </button>
    </EditorTooltip>
  );
}

function AudioPreview({
  mixer,
  row,
  clock,
  isPlaying,
  master,
  seekVersion,
}: {
  mixer: PreviewMixer;
  row: EditorAudioClip[];
  clock: PlaybackClock;
  isPlaying: boolean;
  master: number;
  seekVersion: number;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const sync = useRef<ReturnType<typeof createAudioPreview> | null>(null);
  const lastSeek = useRef(seekVersion);
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    sync.current = createAudioPreview(audio, mixer);
    return () => {
      audio.pause();
      mixer.release(audio);
      audio.removeAttribute('src');
      audio.load();
      sync.current = null;
    };
  }, [mixer]);
  useEffect(() => {
    if (!isPlaying) {
      sync.current?.(undefined, 0, 0);
      return;
    }
    const update = (time: number) => {
      sync.current?.(audioAtTime(row, time), time, master, lastSeek.current !== seekVersion);
      lastSeek.current = seekVersion;
    };
    update(clock.get());
    return clock.subscribe(update);
  }, [clock, isPlaying, master, row, seekVersion]);
  return <audio ref={audioRef} preload="auto" className="hidden" />;
}

export function EditorCanvas({
  mediaOpen,
  inspectorOpen,
  onTogglePanel,
  isImporting,
  onImportLocalMedia,
  onDropPanelMedia,
  onDropLocalFiles,
  doc,
  clock,
  playheadSec,
  seekVersion,
  isPlaying,
  selection,
  standalonePreview,
  isCanvasPanelOpen,
  onToggleCanvasPanel,
  onExitStandalonePreview,
  onStepFrame,
  onSeek,
  onSyncPlayhead,
  onTogglePlay,
  playButtonRef,
  onStopPlayback,
  onSelect,
  onUpdateOverlay,
  onChangeMasterVolume,
}: Props) {
  const { t } = useLingui();
  const [dragging, setDragging] = useState(false);
  const [mixer] = useState(createPreviewMixer);
  React.useLayoutEffect(() => {
    mixer.setPlaying(isPlaying && !standalonePreview);
  }, [isPlaying, standalonePreview, mixer]);
  useEffect(() => () => mixer.dispose(), [mixer]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const attachVideo = React.useCallback(
    (video: HTMLVideoElement | null) => {
      videoRef.current = video;
      if (!video) return;
      return () => {
        video.pause();
        mixer.release(video);
        videoRef.current = null;
      };
    },
    [mixer],
  );
  const bgVideoRef = useRef<HTMLVideoElement | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const canvasBoxRef = useRef<HTMLDivElement | null>(null);
  const transitionLayerRef = useRef<HTMLDivElement | null>(null);
  const transitionOverlayRef = useRef<HTMLDivElement | null>(null);
  const timecodeRef = useRef<HTMLButtonElement | null>(null);
  const [timeDraft, setTimeDraft] = useState<string | null>(null);

  const [stageSize, setStageSize] = useState({ width: 640, height: 360 });
  const [standaloneTime, setStandaloneTime] = useState(0);
  const [standaloneDuration, setStandaloneDuration] = useState(0);
  const [standalonePlaying, setStandalonePlaying] = useState(false);
  const [monitorVolume, setMonitorVolume] = useState(1);
  const volume = standalonePreview ? monitorVolume : doc.output.masterVolume;
  const volumeLabel = (standalonePreview ? t`Exported video preview` : t`Output`) + ' · ' + t`Volume`;
  useEffect(() => {
    if (standalonePreview && videoRef.current) videoRef.current.volume = monitorVolume;
  }, [standalonePreview, monitorVolume]);
  const [liveOverlayIds, setLiveOverlayIds] = useState<string>(() =>
    computeVisibleOverlayIds(doc.overlays, playheadSec),
  );

  const totalDuration = useMemo(() => getTimelineDisplayDuration(doc), [doc]);
  const activeClipIndex = useMemo(() => findClipIndexAtTime(doc.clips, playheadSec), [doc.clips, playheadSec]);
  const activeClip = activeClipIndex >= 0 ? doc.clips[activeClipIndex] : undefined;
  const isBlackGap = !standalonePreview && !activeClip;

  // Keep visible overlays in sync when paused/scrubbed or when overlays are edited
  const staticOverlayIds = useMemo(
    () => computeVisibleOverlayIds(doc.overlays, playheadSec),
    [doc.overlays, playheadSec],
  );
  const effectiveOverlayIds = isPlaying ? liveOverlayIds : staticOverlayIds;
  const activeOverlays = useMemo(() => {
    if (!effectiveOverlayIds) return [];
    const allowed = new Set(effectiveOverlayIds.split(','));
    return doc.overlays.filter((ov) => allowed.has(ov.id));
  }, [doc.overlays, effectiveOverlayIds]);

  const activeSrc = useMemo(() => {
    if (standalonePreview) return toLocalFileUrl(standalonePreview.path);
    if (activeClip) return toLocalFileUrl(activeClip.filePath);
    const lastClip = doc.clips.at(-1);
    return lastClip ? toLocalFileUrl(lastClip.filePath) : undefined;
  }, [standalonePreview, activeClip, doc.clips]);

  const audioClips = useMemo(() => normalizeDocAudioClips(doc), [doc]);
  const hasStageContent = Boolean(
    standalonePreview || doc.clips.length > 0 || audioClips.length > 0 || doc.overlays.length > 0,
  );
  const rows = useMemo(() => audioRows(audioClips), [audioClips]);

  const effectiveFit =
    !standalonePreview && activeClip
      ? activeClip.contentFit === 'inherit'
        ? doc.output.canvasFit
        : activeClip.contentFit
      : doc.output.canvasFit;

  const needsBlurBg = useMemo(() => {
    if (standalonePreview || effectiveFit !== 'blur' || !activeClip) return false;
    const clipAspect = (activeClip.width || 1920) / Math.max(1, activeClip.height || 1080);
    const canvasAspect = doc.output.width / Math.max(1, doc.output.height);
    return Math.abs(clipAspect - canvasAspect) > 0.05;
  }, [standalonePreview, effectiveFit, activeClip, doc.output.width, doc.output.height]);

  const cssFilter = !standalonePreview && activeClip ? computeClipCssFilter(activeClip) : 'none';

  useEffect(() => {
    const el = stageContainerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 20 && rect.height > 20) {
        setStageSize({ width: rect.width, height: rect.height });
      }
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const fittedBox = useMemo(() => {
    const aspect = Math.max(0.2, doc.output.width / Math.max(1, doc.output.height));
    const maxW = Math.max(1, stageSize.width - 32);
    const maxH = Math.max(1, stageSize.height - 16);
    let w = maxW;
    let h = w / aspect;
    if (h > maxH) {
      h = maxH;
      w = h * aspect;
    }
    return { width: Math.floor(w), height: Math.floor(h) };
  }, [stageSize, doc.output.width, doc.output.height]);

  const activeClipRef = useRef(activeClip);
  const activeClipIndexRef = useRef(activeClipIndex);
  const clipsRef = useRef(doc.clips);
  const transitionsRef = useRef(doc.transitions);
  const overlaysRef = useRef(doc.overlays);
  const totalDurationRef = useRef(totalDuration);
  const isPlayingRef = useRef(isPlaying);
  const lastOverlayKeyRef = useRef(effectiveOverlayIds);
  const lastSeekVersionRef = useRef(seekVersion);
  const lastClipIdRef = useRef<string | undefined>(activeClip?.id);

  useEffect(() => {
    activeClipRef.current = activeClip;
    activeClipIndexRef.current = activeClipIndex;
    clipsRef.current = doc.clips;
    transitionsRef.current = doc.transitions;
    overlaysRef.current = doc.overlays;
    totalDurationRef.current = totalDuration;
    isPlayingRef.current = isPlaying;
    if (!standalonePreview) {
      applyTransitionPreviewDom(
        clock.get(),
        doc.clips,
        doc.transitions,
        transitionLayerRef.current,
        transitionOverlayRef.current,
      );
    }
  }, [
    activeClip,
    activeClipIndex,
    doc.clips,
    doc.transitions,
    doc.overlays,
    totalDuration,
    isPlaying,
    standalonePreview,
    clock,
  ]);

  // Direct DOM timecode & transition preview updates at 60 FPS with zero React re-renders
  useEffect(() => {
    if (standalonePreview) return;
    const syncDom = (sec: number) => {
      if (timecodeRef.current) {
        timecodeRef.current.textContent = preciseTime(sec);
      }
      applyTransitionPreviewDom(
        sec,
        clipsRef.current,
        transitionsRef.current,
        transitionLayerRef.current,
        transitionOverlayRef.current,
      );
    };
    syncDom(clock.get());
    return clock.subscribe(syncDom);
  }, [clock, standalonePreview]);

  // Apply playbackRate / volume / mute without touching video.currentTime
  useEffect(() => {
    if (standalonePreview) return;
    const video = videoRef.current;
    if (!video || !activeClip) return;
    const speed = Math.max(0.25, Math.min(4, activeClip.speed || 1));
    video.playbackRate = speed;
    video.muted = activeClip.muted || doc.output.masterVolume <= 0;
    const peak = clipGain(activeClip, doc.output.masterVolume);
    const duration = getClipMediaDuration(activeClip);
    const updateVolume = (sec: number) => {
      mixer.setVolume(video, fadedGain(activeClip, sec, duration, peak), peak);
    };
    updateVolume(clock.get());
    const bgVideo = bgVideoRef.current;
    if (bgVideo) {
      bgVideo.playbackRate = speed;
    }
    if (isPlaying) return clock.subscribe(updateVolume);
  }, [standalonePreview, activeClip, doc.output.masterVolume, clock, mixer, isPlaying]);

  // Seek ONLY when paused/scrubbed, user explicitly jumped (seekVersion changed), or clip changed.
  // NEVER seek mid-playback during normal forward decoding — let the hardware decoder own video.currentTime!
  useEffect(() => {
    if (standalonePreview) return;
    const video = videoRef.current;
    const bgVideo = bgVideoRef.current;
    if (!activeClip) {
      lastClipIdRef.current = undefined;
      lastSeekVersionRef.current = seekVersion;
      video?.pause();
      bgVideo?.pause();
      return;
    }
    if (!video) return;

    const clipChanged = lastClipIdRef.current !== activeClip.id;
    const explicitSeek = lastSeekVersionRef.current !== seekVersion;
    lastClipIdRef.current = activeClip.id;
    lastSeekVersionRef.current = seekVersion;

    if (isPlaying && !clipChanged && !explicitSeek) {
      return;
    }

    const speed = Math.max(0.25, Math.min(4, activeClip.speed || 1));
    const mediaDur = getClipMediaDuration(activeClip);
    const nowTimeline = clock.get();
    const localTimeline = Math.max(0, nowTimeline - activeClip.timelineStart);
    const inFreezeTail = (activeClip.freezeFrameSec ?? 0) > 0 && localTimeline >= mediaDur - 0.01;
    const clampedMediaOffset = Math.min(mediaDur, localTimeline);
    const targetSourceSec = activeClip.reverse
      ? Math.max(activeClip.trimIn, activeClip.trimOut - clampedMediaOffset * speed)
      : Math.min(activeClip.trimOut - 0.015, activeClip.trimIn + clampedMediaOffset * speed);

    // For seamless playback across a split on the same source file, avoid flushing decoder if already aligned
    const threshold = isPlaying && clipChanged && !explicitSeek ? 0.12 : 0.0005;
    if (Number.isFinite(targetSourceSec) && video.readyState >= 1) {
      if (Math.abs(video.currentTime - targetSourceSec) > threshold) {
        try {
          video.currentTime = targetSourceSec;
        } catch {
          // Ignore seek before metadata ready.
        }
      }
    }

    if (bgVideo && bgVideo.readyState >= 1 && Math.abs(bgVideo.currentTime - targetSourceSec) > threshold) {
      try {
        bgVideo.currentTime = targetSourceSec;
      } catch {
        // Ignore seek error.
      }
    }

    if (inFreezeTail) {
      video.pause();
      bgVideo?.pause();
    } else {
      if (isPlaying && !activeClip.reverse && video.paused) {
        void video.play().catch(() => {});
      }
      if (isPlaying && !activeClip.reverse && bgVideo && bgVideo.paused) {
        void bgVideo.play().catch(() => {});
      }
    }
  }, [standalonePreview, activeClip, playheadSec, seekVersion, isPlaying, clock]);

  // Video-clock-master playback loop: reads real decoded video.currentTime while inside V1 clips,
  // and continues seamlessly on wall-clock time across black tails (trailing A1 music / T1 text)
  // until all media finishes, pausing on the final black frame instead of rewinding to 0.
  useEffect(() => {
    if (standalonePreview) return;
    const video = videoRef.current;
    const bgVideo = bgVideoRef.current;

    if (!isPlaying) {
      video?.pause();
      bgVideo?.pause();
      return;
    }

    if (totalDurationRef.current <= 0.01) {
      return;
    }

    const startClip = activeClipRef.current;
    const initialKey = computeVisibleOverlayIds(overlaysRef.current, clock.get());
    lastOverlayKeyRef.current = initialKey;

    if (startClip) {
      const startMediaDur = getClipMediaDuration(startClip);
      const startInFreeze =
        (startClip.freezeFrameSec ?? 0) > 0 && clock.get() >= startClip.timelineStart + startMediaDur - 0.01;
      if (!startClip.reverse && !startInFreeze) {
        if (video) {
          video.playbackRate = Math.max(0.25, Math.min(4, startClip.speed || 1));
          void video.play().catch(() => {});
        }
        if (bgVideo) {
          bgVideo.playbackRate = Math.max(0.25, Math.min(4, startClip.speed || 1));
          void bgVideo.play().catch(() => {});
        }
      } else {
        video?.pause();
        bgVideo?.pause();
      }
    } else {
      video?.pause();
      bgVideo?.pause();
    }

    let lastTs = performance.now();
    let lastReverseSeekTs = 0;
    let advancingClip = false;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      const totalEnd = totalDurationRef.current;
      const clip = activeClipRef.current;
      const vid = videoRef.current;

      // Case A: Playhead is past V1 video clips (black tail for longer A1 music / T1 text) or audio-only timeline
      if (!clip || !vid) {
        if (vid && !vid.paused) vid.pause();
        if (bgVideoRef.current && !bgVideoRef.current.paused) bgVideoRef.current.pause();
        const timelineSec = Math.min(totalEnd, clock.get() + dt);
        if (timelineSec >= totalEnd - 0.015) {
          clock.set(totalEnd);
          onStopPlayback(totalEnd);
          return false;
        }
        clock.set(timelineSec);
        const nextOverlayKey = computeVisibleOverlayIds(overlaysRef.current, timelineSec);
        if (nextOverlayKey !== lastOverlayKeyRef.current) {
          lastOverlayKeyRef.current = nextOverlayKey;
          setLiveOverlayIds(nextOverlayKey);
        }
        return true;
      }

      // Case B: Playhead is inside a V1 video clip
      const speed = Math.max(0.25, Math.min(4, clip.speed || 1));
      const mediaDur = getClipMediaDuration(clip);
      const freezeSec = Math.max(0, clip.freezeFrameSec ?? 0);
      const mediaEnd = clip.timelineStart + mediaDur;
      const clipEnd = clip.timelineStart + mediaDur + freezeSec;
      let timelineSec = clock.get();

      const alreadyInFreeze = freezeSec > 0 && timelineSec >= mediaEnd - 0.02;
      const reachedMediaEnd =
        freezeSec > 0 &&
        !alreadyInFreeze &&
        (clip.reverse
          ? timelineSec >= mediaEnd - 0.02
          : vid.ended || (vid.readyState >= 2 && !vid.seeking && vid.currentTime >= clip.trimOut - 0.03));

      if (alreadyInFreeze || reachedMediaEnd) {
        // Hold the exact final frame cleanly while advancing playhead & BGM audio through the freeze tail
        if (!vid.paused) vid.pause();
        if (bgVideoRef.current && !bgVideoRef.current.paused) bgVideoRef.current.pause();
        timelineSec = Math.min(clipEnd, Math.max(mediaEnd, timelineSec) + dt);
      } else if (clip.reverse) {
        // HTML5 <video> cannot play negatively; step gently at ~15fps to avoid decoder stalls
        timelineSec += dt;
        if (now - lastReverseSeekTs >= 66 && vid.readyState >= 1) {
          lastReverseSeekTs = now;
          const local = Math.max(0, Math.min(mediaDur, timelineSec - clip.timelineStart));
          const srcSec = Math.max(clip.trimIn, clip.trimOut - local * speed);
          try {
            vid.currentTime = srcSec;
          } catch {
            // Ignore
          }
        }
      } else if (vid.readyState >= 2 && !vid.seeking) {
        const srcSec = vid.currentTime;
        if (srcSec >= clip.trimIn - 0.15) {
          const localTimeline = Math.max(0, (srcSec - clip.trimIn) / speed);
          timelineSec = Math.min(mediaEnd, clip.timelineStart + localTimeline);
        }
      }

      const reachedClipEnd =
        freezeSec > 0
          ? timelineSec >= clipEnd - 0.02
          : clip.reverse
            ? timelineSec >= clipEnd - 0.02
            : vid.ended || (vid.readyState >= 2 && !vid.seeking && vid.currentTime >= clip.trimOut - 0.03);

      if (reachedClipEnd && !advancingClip) {
        const nextIndex = activeClipIndexRef.current + 1;
        const nextClip = clipsRef.current[nextIndex];
        if (nextClip) {
          advancingClip = true;
          clock.set(nextClip.timelineStart);
          onSyncPlayhead(nextClip.timelineStart);
          return true;
        }
        // End of V1 track: pause video immediately; if A1 audio or T1 text extends further, continue over black screen
        if (!vid.paused) vid.pause();
        if (bgVideoRef.current && !bgVideoRef.current.paused) bgVideoRef.current.pause();
        if (totalEnd > clipEnd + 0.02) {
          activeClipRef.current = undefined;
          activeClipIndexRef.current = -1;
          clock.set(clipEnd);
          onSyncPlayhead(clipEnd);
          return true;
        }
        // End of all media: pause and park on final black screen instead of snapping back to 0
        clock.set(totalEnd);
        onStopPlayback(totalEnd);
        return false;
      }

      if (!reachedClipEnd) {
        advancingClip = false;
      }

      clock.set(timelineSec);

      // Only trigger a lightweight React render when text overlays actually enter or exit
      const nextOverlayKey = computeVisibleOverlayIds(overlaysRef.current, timelineSec);
      if (nextOverlayKey !== lastOverlayKeyRef.current) {
        lastOverlayKeyRef.current = nextOverlayKey;
        setLiveOverlayIds(nextOverlayKey);
      }

      return true;
    };

    return schedulePlayback(tick);
  }, [standalonePreview, isPlaying, clock, onSyncPlayhead, onStopPlayback]);

  const startOverlayDrag = (event: React.PointerEvent, overlay: EditorTextOverlay) => {
    event.stopPropagation();
    event.preventDefault();
    onSelect({ kind: 'overlay', id: overlay.id });
    const box = canvasBoxRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;
    const origX = overlay.x;
    const origY = overlay.y;

    const onMove = (moveEvent: PointerEvent) => {
      const dx = (moveEvent.clientX - startX) / Math.max(1, rect.width);
      const dy = (moveEvent.clientY - startY) / Math.max(1, rect.height);
      onUpdateOverlay(overlay.id, {
        x: Math.round(Math.max(0.05, Math.min(0.95, origX + dx)) * 1000) / 1000,
        y: Math.round(Math.max(0.05, Math.min(0.95, origY + dy)) * 1000) / 1000,
      });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const parsedTime = timeDraft === null ? null : parseTimelineTime(timeDraft);

  const fontScale = fittedBox.height / Math.max(1, doc.output.height);

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-12 border border-gray-300/70 bg-gray-50">
      {/* Minimal top info bar */}
      <div className="flex h-40 shrink-0 items-center gap-8 border-b border-gray-300/70 bg-gray-75 px-8">
        <PanelButton side="left" label={t`Media library`} open={mediaOpen} onClick={() => onTogglePanel('media')} />
        <div className="flex min-w-0 flex-1 items-center gap-8">
          <span className="truncate text-body-strong text-gray-900">
            {standalonePreview ? <Trans>Exported video preview</Trans> : <Trans>Canvas preview</Trans>}
          </span>
          {standalonePreview ? (
            <span className="truncate text-caption text-gray-900">{standalonePreview.name}</span>
          ) : (
            <span className="truncate text-caption text-gray-700 tabular-nums">
              {doc.output.width}×{doc.output.height} · {doc.output.fps} FPS
            </span>
          )}
        </div>

        {standalonePreview ? (
          <button
            type="button"
            onClick={onExitStandalonePreview}
            className="cursor-pointer rounded-4 bg-gray-200 px-8 py-2 text-caption font-medium text-gray-900 hover:bg-gray-300"
          >
            <Trans>Back to timeline</Trans>
          </button>
        ) : (
          <EditorTooltip label={<Trans>Canvas aspect ratio & background</Trans>} placement="bottom">
            <button
              type="button"
              onClick={onToggleCanvasPanel}
              className={clsx(
                'flex h-28 shrink-0 cursor-pointer items-center gap-4 rounded-6 px-8 text-caption tabular-nums transition-colors',
                isCanvasPanelOpen
                  ? 'bg-blue-500/15 font-medium text-blue-700 dark:text-blue-400'
                  : 'bg-gray-100 text-gray-800 hover:bg-gray-200',
              )}
            >
              <svg viewBox="0 0 20 20" className="size-16 fill-none" aria-hidden="true">
                <rect x="3.5" y="4.5" width="13" height="11" rx="1.8" stroke="currentColor" strokeWidth="1.4" />
                <path d="M7 8H13M7 12H11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
              <Trans>Canvas</Trans>
              <span className="text-gray-500">·</span>
              <span>{doc.output.canvasId}</span>
            </button>
          </EditorTooltip>
        )}
        <PanelButton
          side="right"
          label={doc.clips.length ? t`Clip properties` : t`Canvas settings`}
          open={inspectorOpen}
          onClick={() => onTogglePanel('inspector')}
        />
      </div>

      {/* Stage area */}
      <div
        ref={stageContainerRef}
        onDragOver={(event) => {
          if (hasStageContent || isImporting || !canDropMedia(event.dataTransfer)) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
          setDragging(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (hasStageContent || isImporting) return;
          dropEditorMedia(event.dataTransfer, 0, onDropPanelMedia, onDropLocalFiles);
        }}
        onClick={() => {
          if (!standalonePreview) onSelect({ kind: 'none' });
        }}
        className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-gray-50 p-8 select-none"
      >
        {hasStageContent ? (
          <div
            key={standalonePreview ? 'export' : 'timeline'}
            ref={canvasBoxRef}
            style={{ width: fittedBox.width, height: fittedBox.height }}
            className="relative overflow-hidden rounded-4 bg-black ring-1 ring-gray-300/40"
          >
            {activeSrc && (
              <div
                ref={transitionLayerRef}
                className={clsx('absolute inset-0 will-change-transform', isBlackGap && 'invisible')}
              >
                {needsBlurBg && (
                  <video
                    ref={bgVideoRef}
                    src={activeSrc}
                    muted={true}
                    playsInline={true}
                    preload="auto"
                    onLoadedMetadata={(event) => {
                      const vid = event.currentTarget;
                      const clip = activeClipRef.current;
                      if (!clip) return;
                      const localTimeline = Math.max(0, clock.get() - clip.timelineStart);
                      const speed = Math.max(0.25, Math.min(4, clip.speed || 1));
                      const target = Math.min(clip.trimOut, clip.trimIn + localTimeline * speed);
                      vid.playbackRate = speed;
                      try {
                        vid.currentTime = target;
                      } catch {
                        // Ignore
                      }
                      if (isPlayingRef.current && !clip.reverse) {
                        void vid.play().catch(() => {});
                      }
                    }}
                    style={{
                      filter: `blur(${Math.max(8, Math.round(doc.output.blurAmount * 0.65))}px) brightness(0.7)`,
                    }}
                    className="pointer-events-none absolute inset-0 size-full scale-110 object-cover"
                  />
                )}

                <video
                  ref={attachVideo}
                  src={activeSrc}
                  playsInline={true}
                  preload="auto"
                  onLoadStart={() => {
                    if (!standalonePreview) return;
                    setStandalonePlaying(false);
                    setStandaloneTime(0);
                    setStandaloneDuration(0);
                  }}
                  onLoadedMetadata={(event) => {
                    const vid = event.currentTarget;
                    if (standalonePreview) {
                      setStandaloneDuration(vid.duration || 0);
                      setStandaloneTime(0);
                    } else if (activeClipRef.current) {
                      const clip = activeClipRef.current;
                      const localTimeline = Math.max(0, clock.get() - clip.timelineStart);
                      const speed = Math.max(0.25, Math.min(4, clip.speed || 1));
                      const mediaDur = getClipMediaDuration(clip);
                      const inFreeze = (clip.freezeFrameSec ?? 0) > 0 && localTimeline >= mediaDur - 0.01;
                      const clampedLocal = Math.min(mediaDur, localTimeline);
                      const target = clip.reverse
                        ? Math.max(clip.trimIn, clip.trimOut - clampedLocal * speed)
                        : Math.min(clip.trimOut, clip.trimIn + clampedLocal * speed);
                      vid.playbackRate = speed;
                      vid.muted = clip.muted || doc.output.masterVolume <= 0;
                      const peak = clipGain(clip, doc.output.masterVolume);
                      mixer.setVolume(vid, fadedGain(clip, clock.get(), mediaDur, peak), peak);
                      if (target > 0.0005) {
                        try {
                          vid.currentTime = target;
                        } catch {
                          // Ignore
                        }
                      }
                      if (isPlayingRef.current && !clip.reverse && !inFreeze) {
                        void vid.play().catch(() => {});
                      }
                    }
                  }}
                  onTimeUpdate={(event) => {
                    if (standalonePreview) {
                      setStandaloneTime(event.currentTarget.currentTime);
                    }
                  }}
                  onPlay={() => {
                    if (standalonePreview) setStandalonePlaying(true);
                  }}
                  onPause={() => {
                    if (standalonePreview) setStandalonePlaying(false);
                  }}
                  style={{ filter: cssFilter }}
                  className={clsx(
                    'relative z-1 size-full',
                    effectiveFit === 'cover' ? 'object-cover' : 'object-contain',
                  )}
                />
              </div>
            )}

            {!standalonePreview && (
              <div ref={transitionOverlayRef} className="pointer-events-none absolute inset-0 z-3 opacity-0" />
            )}

            {!standalonePreview &&
              activeOverlays.map((overlay) => {
                const isSelected = selection.kind === 'overlay' && selection.id === overlay.id;
                const scaledPx = Math.max(12, Math.round(overlay.fontSize * fontScale));
                return (
                  <div
                    key={overlay.id}
                    onClick={(e) => e.stopPropagation()}
                    onPointerDown={(e) => startOverlayDrag(e, overlay)}
                    style={{
                      left: `${overlay.x * 100}%`,
                      top: `${overlay.y * 100}%`,
                      transform: 'translate(-50%, -50%)',
                      fontFamily: overlay.fontFamily,
                      fontSize: `${scaledPx}px`,
                      fontWeight: overlay.fontWeight,
                      color: overlay.fillColor,
                      opacity: overlay.opacity,
                      textAlign: overlay.align,
                      textShadow: '0 2px 6px rgba(0,0,0,0.88), 0 0 2px rgba(0,0,0,0.95)',
                    }}
                    className={clsx(
                      'absolute z-2 max-w-[88%] cursor-move rounded-4 px-8 py-2 leading-[1.2] whitespace-pre-wrap select-none',
                      isSelected ? 'bg-black/20 ring-1 ring-white' : 'hover:ring-1 hover:ring-white/40',
                    )}
                  >
                    {overlay.content}
                  </div>
                );
              })}
          </div>
        ) : (
          <div key="empty" className="relative flex size-full items-center justify-center">
            <div
              style={{ width: fittedBox.width, height: fittedBox.height }}
              className={clsx(
                'absolute rounded-12 border border-dashed',
                dragging
                  ? 'border-blue-500 bg-blue-500/10'
                  : 'border-gray-400 bg-linear-to-b from-gray-100/60 to-gray-75/50',
              )}
            />
            <div className="relative flex max-h-full flex-col items-center gap-12 text-center">
              {fittedBox.height >= 170 && (
                <svg
                  viewBox="0 0 48 48"
                  className="size-48 shrink-0 fill-none text-blue-700 dark:text-blue-400"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <rect x="5" y="8" width="38" height="32" rx="5" fill="currentColor" fillOpacity="0.08" />
                  <path d="M12 8v32M36 8v32M5 16h7M5 24h7M5 32h7M36 16h7M36 24h7M36 32h7" />
                  <path d="M21 18l9 6-9 6z" fill="currentColor" strokeLinejoin="round" />
                </svg>
              )}
              <p className="text-body-strong text-gray-900">
                {dragging ? <Trans>Drop files to import</Trans> : <Trans>Add clips</Trans>}
              </p>
              {fittedBox.height >= 130 && fittedBox.width >= 205 && (
                <p className="text-caption text-gray-700">
                  <Trans>Supports local videos and BGM audio</Trans>
                </p>
              )}
              <button
                type="button"
                disabled={isImporting}
                onClick={onImportLocalMedia}
                className="h-32 shrink-0 cursor-pointer rounded-8 bg-blue-700 px-16 text-caption font-medium text-white hover:opacity-90 disabled:opacity-50 dark:bg-blue-400 dark:text-black"
              >
                {isImporting ? <Trans>Importing...</Trans> : <Trans>+ Import</Trans>}
              </button>
            </div>
          </div>
        )}

        {!standalonePreview &&
          rows.map((row, index) => (
            <AudioPreview
              key={index}
              mixer={mixer}
              row={row}
              clock={clock}
              master={doc.output.masterVolume}
              isPlaying={isPlaying}
              seekVersion={seekVersion}
            />
          ))}
      </div>

      {/* Preview controls */}
      <div className="grid h-48 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-8 border-t border-gray-300/70 bg-gray-75 px-12">
        <div className="flex items-center gap-4 text-caption tabular-nums">
          {standalonePreview ? (
            <span>{formatTimecode(standaloneTime)}</span>
          ) : timeDraft === null ? (
            <button
              type="button"
              ref={timecodeRef}
              title={t({ message: 'Edit', context: 'Button' }) + ' · 00:00.000'}
              onClick={() => {
                const current = clock.get();
                onSeek(current);
                setTimeDraft(preciseTime(current));
              }}
              className="cursor-text rounded-4 px-2 py-4 font-medium text-blue-700 hover:bg-gray-200 dark:text-blue-400"
            >
              {preciseTime(playheadSec)}
            </button>
          ) : (
            <input
              autoFocus={true}
              aria-label={t`Canvas preview`}
              aria-invalid={parsedTime === null}
              value={timeDraft}
              onFocus={(event) => event.target.select()}
              onChange={(event) => setTimeDraft(event.target.value)}
              onBlur={() => setTimeDraft(null)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') setTimeDraft(null);
                if (event.key === 'Enter' && parsedTime !== null) {
                  onSeek(Math.min(totalDuration, parsedTime));
                  setTimeDraft(null);
                }
              }}
              className="w-[96px] rounded-4 bg-gray-100 p-4 text-gray-900 outline-blue-500 aria-invalid:outline-red-500"
            />
          )}
          <span className="text-gray-500">/</span>
          <span className="text-gray-700">
            {formatTimecode(standalonePreview ? standaloneDuration : totalDuration)}
          </span>
        </div>

        <div className="flex items-center gap-8">
          {!standalonePreview && (
            <>
              <EditorTooltip label={<Trans>Jump to start</Trans>}>
                <button
                  type="button"
                  onClick={() => onSeek(0)}
                  className="flex size-28 cursor-pointer items-center justify-center rounded-4 text-gray-700 transition-colors hover:bg-gray-200/60 hover:text-gray-900"
                >
                  <svg viewBox="0 0 20 20" className="size-16 fill-none" aria-hidden="true">
                    <path
                      d="M5 5.5V14.5M14.5 5.5L8 10L14.5 14.5V5.5Z"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              </EditorTooltip>
              <EditorTooltip label={<Trans>Previous frame</Trans>} shortcut="←">
                <button
                  type="button"
                  onClick={() => onStepFrame(-1)}
                  className="flex size-28 cursor-pointer items-center justify-center rounded-4 text-gray-700 transition-colors hover:bg-gray-200/60 hover:text-gray-900"
                >
                  <svg viewBox="0 0 20 20" className="size-16 fill-none" aria-hidden="true">
                    <path
                      d="M12.5 5.5L7.5 10L12.5 14.5"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              </EditorTooltip>
            </>
          )}

          <EditorTooltip
            label={(standalonePreview ? standalonePlaying : isPlaying) ? <Trans>Pause</Trans> : <Trans>Play</Trans>}
            /* oxlint-disable lingui/no-unlocalized-strings */
            shortcut="Space"
            /* oxlint-enable lingui/no-unlocalized-strings */
          >
            <button
              ref={playButtonRef}
              type="button"
              onClick={() => {
                if (standalonePreview) {
                  const vid = videoRef.current;
                  if (!vid) return;
                  if (vid.paused) void vid.play().catch(() => {});
                  else vid.pause();
                } else {
                  onTogglePlay();
                }
              }}
              className="flex size-32 cursor-pointer items-center justify-center rounded-full bg-blue-700 text-white transition-transform hover:scale-105 dark:bg-blue-400 dark:text-black"
            >
              {(standalonePreview ? standalonePlaying : isPlaying) ? (
                <svg viewBox="0 0 20 20" className="size-16" fill="currentColor" aria-hidden="true">
                  <rect x="6" y="5" width="2.8" height="10" rx="0.8" />
                  <rect x="11.2" y="5" width="2.8" height="10" rx="0.8" />
                </svg>
              ) : (
                <svg viewBox="0 0 20 20" className="size-16 translate-x-[0.5px]" fill="currentColor" aria-hidden="true">
                  <path d="M7 5.2L15 10L7 14.8V5.2Z" />
                </svg>
              )}
            </button>
          </EditorTooltip>

          {!standalonePreview && (
            <EditorTooltip label={<Trans>Next frame</Trans>} shortcut="→">
              <button
                type="button"
                onClick={() => onStepFrame(1)}
                className="flex size-28 cursor-pointer items-center justify-center rounded-4 text-gray-700 transition-colors hover:bg-gray-200/60 hover:text-gray-900"
              >
                <svg viewBox="0 0 20 20" className="size-16 fill-none" aria-hidden="true">
                  <path
                    d="M7.5 5.5L12.5 10L7.5 14.5"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </EditorTooltip>
          )}
        </div>

        <div className="flex items-center gap-8 justify-self-end" title={volumeLabel}>
          <svg viewBox="0 0 20 20" className="size-16 fill-none text-gray-700" aria-hidden="true">
            <path
              d="M3.5 8H6.5L11 4.5V15.5L6.5 12H3.5V8Z"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <path
              d="M13.5 7.5C14.8 8.7 14.8 11.3 13.5 12.5"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </svg>
          <ProSlider
            min={0}
            max={standalonePreview ? 1 : 2}
            step={0.05}
            value={volume}
            ariaLabel={volumeLabel}
            defaultValue={1}
            widthClassName="w-48 xl:w-[76px]"
            onChange={standalonePreview ? setMonitorVolume : onChangeMasterVolume}
          />
          <span
            className={clsx(
              'w-40 text-right text-caption tabular-nums',
              volume > 1 ? 'text-orange-700 dark:text-orange-400' : 'text-gray-700',
            )}
          >
            {Math.round(volume * 100)}%
          </span>
        </div>
      </div>
    </section>
  );
}
