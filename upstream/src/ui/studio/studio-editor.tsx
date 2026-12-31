import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import clsx from 'clsx';
import { Trans, useLingui } from '@lingui/react/macro';
import type {
  LibraryJob,
  StudioConfig,
  StudioMedia,
  StudioProjectSummary,
} from 'csdm/server/handlers/renderer-process/video/studio-handler';
import { RendererClientMessageName } from 'csdm/server/messages/renderer-client-message-name';
import { Button, ButtonVariant } from 'csdm/ui/components/buttons/button';
import { RevealButton } from 'csdm/ui/components/buttons/reveal-button';
import { Switch } from 'csdm/ui/components/inputs/switch';
import { useWebSocketClient } from 'csdm/ui/hooks/use-web-socket-client';
import { RoutePath } from 'csdm/ui/routes-paths';
import { useSettingsOverlay } from 'csdm/ui/settings/use-settings-overlay';
import { SettingsCategory } from 'csdm/ui/settings/settings-category';
import { SETTINGS_ELEMENT_ID } from 'csdm/ui/shared/element-ids';
import { isStudioPhaseActive } from './studio-shared';
import {
  buildLiteCutProjectBody,
  CANVAS_PRESETS,
  canSplitAudioClipAtTime,
  canSplitClipAtTime,
  createBlankDocument,
  createInitialDocument,
  freezeFrameAtTime,
  generateKillOverlaysForDoc,
  getClipTimelineDuration,
  getDocumentTotalDuration,
  getTimelineDisplayDuration,
  nextEditorId,
  normalizeDocAudioClips,
  repackClips,
  reorderClipsInDoc,
  sanitizeOutputBaseName,
  splitAudioClipAtTime,
  splitClipAtPlayhead,
  stripVideoExtension,
  syncTransitions,
  TEXT_PRESETS,
  type EditorAudioClip,
  type EditorClip,
  type EditorDocument,
  type EditorDragMediaPayload,
  type EditorExternalMedia,
  type EditorOutputConfig,
  type EditorSelection,
  type EditorTextOverlay,
  type EditorTransition,
  type FrameBlendMode,
  type FrameBlendStrength,
  type LiteCutCanvasId,
  type LiteCutEncoder,
  type LiteCutFilterId,
  type LiteCutOutputFormat,
  type LiteCutTextPresetId,
  type LiteCutTransitionType,
} from './editor/editor-types';
import { EditorCanvas } from './editor/editor-canvas';
import { EditorMediaPanel } from './editor/editor-media-panel';
import { EditorInspector } from './editor/editor-inspector';
import { EditorTimeline } from './editor/editor-timeline';
import { EditorTooltip } from './editor/editor-tooltip';
import { ProSlider } from './editor/pro-slider';
import { createPlaybackClock } from './editor/playback-clock';

let cachedEditorJobs: LibraryJob[] | undefined;

export function StudioEditor() {
  const client = useWebSocketClient();
  const navigate = useNavigate();
  const { t } = useLingui();
  const { openSettings } = useSettingsOverlay();
  const [params, setParams] = useSearchParams();
  const [jobs, setJobs] = useState<LibraryJob[]>(cachedEditorJobs ?? []);
  const [projects, setProjects] = useState<StudioProjectSummary[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [studioConfig, setStudioConfig] = useState<StudioConfig>();
  const [doc, setDoc] = useState<EditorDocument | null>(null);
  const [past, setPast] = useState<EditorDocument[]>([]);
  const [future, setFuture] = useState<EditorDocument[]>([]);
  const [selection, setSelection] = useState<EditorSelection>({ kind: 'none' });
  const [showCanvasPanel, setShowCanvasPanel] = useState(false);
  const [clock] = useState(() => createPlaybackClock(0));
  const [playheadSec, setPlayheadSec] = useState(0);
  const [seekVersion, setSeekVersion] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [razorMode, setRazorMode] = useState(false);
  const [standalonePreview, setStandalonePreview] = useState<{ path: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [isRenamingProject, setIsRenamingProject] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  const [error, setError] = useState<React.ReactNode>();
  const [exportSuccessPath, setExportSuccessPath] = useState<string>();
  const [exportSuccessElapsedSec, setExportSuccessElapsedSec] = useState<number>();
  const [liveExportElapsedSec, setLiveExportElapsedSec] = useState<number>(0);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const loadedProjectIdRef = useRef<string | null>(null);
  const wasExportingRef = useRef(false);
  const exportStartedAtRef = useRef<number | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const initializedRef = useRef(false);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0],
    [projects, activeProjectId],
  );
  const isExporting = Boolean(activeProject && isStudioPhaseActive(activeProject.phase));
  const exportProgress = activeProject?.progress ?? 0;
  const exportStage = activeProject?.stageMessage ?? '';
  const displayedExportElapsedSec = Math.max(activeProject?.elapsedSeconds ?? 0, liveExportElapsedSec);

  const formatElapsedLabel = useCallback(
    (sec: number) => {
      const rounded = Math.max(0, Math.round(sec));
      const mins = Math.floor(rounded / 60);
      const rem = rounded % 60;
      if (mins > 0) {
        return t`${mins}m ${rem}s`;
      }
      return t`${rem}s`;
    },
    [t],
  );
  const elapsedLabel = formatElapsedLabel(displayedExportElapsedSec);
  const successElapsedLabel =
    exportSuccessElapsedSec !== undefined ? formatElapsedLabel(exportSuccessElapsedSec) : undefined;

  const refreshProjects = useCallback(async () => {
    try {
      const list = await client.send({ name: RendererClientMessageName.StudioListProjects });
      setProjects(list);
      const current = list.find((p) => p.id === activeProjectId) ?? list[0];
      const nowExporting = Boolean(current && isStudioPhaseActive(current.phase));
      const was = wasExportingRef.current;
      wasExportingRef.current = nowExporting;
      if (was && !nowExporting && current) {
        if (current.phase === 'failed') {
          setError(current.error || <Trans>Export failed. Check FFmpeg settings and try again.</Trans>);
        } else if (current.phase === 'completed') {
          setError(undefined);
          if (current.lastExportPath) {
            setExportSuccessPath(current.lastExportPath);
          }
          const fallbackElapsed =
            exportStartedAtRef.current !== null ? (Date.now() - exportStartedAtRef.current) / 1000 : undefined;
          setExportSuccessElapsedSec(current.elapsedSeconds ?? fallbackElapsed);
        }
        exportStartedAtRef.current = null;
      }
      return list;
    } catch (err) {
      setError(String(err));
      return [];
    }
  }, [client, activeProjectId]);

  const refreshConfig = useCallback(async () => {
    try {
      const cfg = await client.send({ name: RendererClientMessageName.StudioGetConfig });
      setStudioConfig(cfg);
    } catch {
      // Ignore config check error
    }
  }, [client]);

  // Initial load: projects + all recording queues + studio config (FrameMeld capability)
  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    let cancelled = false;
    void (async () => {
      try {
        const [projectList, libraryList, cfg] = await Promise.all([
          client.send({ name: RendererClientMessageName.StudioListProjects }),
          client.send({ name: RendererClientMessageName.StudioLibrary }),
          client.send({ name: RendererClientMessageName.StudioGetConfig }).catch(() => undefined),
        ]);
        if (cancelled) return;
        cachedEditorJobs = libraryList;
        setJobs(libraryList);
        if (cfg) setStudioConfig(cfg);

        const jobParam = params.get('job');
        const projectParam = params.get('project');

        // If opened from a specific recording queue (?job=...), create a new project seeded with its clips
        if (jobParam) {
          const sourceJob = libraryList.find((j) => j.id === jobParam);
          if (sourceJob) {
            const seeded = createInitialDocument(sourceJob);
            const created = await client.send({
              name: RendererClientMessageName.StudioCreateProject,
              payload: {
                name: seeded.name,
                document: seeded as unknown as Record<string, unknown>,
              },
            });
            if (cancelled) return;
            const nextList = [created.summary, ...projectList];
            setProjects(nextList);
            setActiveProjectId(created.id);
            setParams({ project: created.id }, { replace: true });
            return;
          }
        }

        if (projectParam && projectList.some((p) => p.id === projectParam)) {
          setProjects(projectList);
          setActiveProjectId(projectParam);
          return;
        }

        if (projectList.length > 0) {
          setProjects(projectList);
          setActiveProjectId(projectList[0].id);
          return;
        }

        // First launch with no independent projects yet: seed from latest recorded job if available, else blank project
        const latestRecorded = libraryList.find((j) => j.media.some((m) => m.kind === 'clip'));
        const initialDoc = latestRecorded
          ? createInitialDocument(latestRecorded)
          : createBlankDocument('', t`Untitled project 1`);
        const created = await client.send({
          name: RendererClientMessageName.StudioCreateProject,
          payload: {
            name: initialDoc.name,
            document: initialDoc as unknown as Record<string, unknown>,
          },
        });
        if (cancelled) return;
        setProjects([created.summary]);
        setActiveProjectId(created.id);
        setParams({ project: created.id }, { replace: true });
      } catch (err) {
        if (!cancelled) setError(String(err));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [client, params, setParams, t]);

  // Poll project export progress and tick live elapsed timer while exporting
  useEffect(() => {
    if (!isExporting) return;
    wasExportingRef.current = true;
    if (exportStartedAtRef.current === null) {
      const initialElapsed = activeProject?.elapsedSeconds ?? 0;
      exportStartedAtRef.current = Date.now() - initialElapsed * 1000;
    }
    const pollTimer = window.setInterval(() => {
      void refreshProjects();
    }, 600);
    const clockTimer = window.setInterval(() => {
      if (exportStartedAtRef.current !== null) {
        setLiveExportElapsedSec((Date.now() - exportStartedAtRef.current) / 1000);
      }
    }, 500);
    return () => {
      window.clearInterval(pollTimer);
      window.clearInterval(clockTimer);
    };
  }, [isExporting, refreshProjects, activeProject?.elapsedSeconds]);

  // Load active project document whenever activeProjectId changes
  useEffect(() => {
    if (!activeProjectId) return;
    if (loadedProjectIdRef.current === activeProjectId && doc?.jobId === activeProjectId) {
      return;
    }
    loadedProjectIdRef.current = activeProjectId;
    let cancelled = false;
    void (async () => {
      try {
        const saved = await client.send({
          name: RendererClientMessageName.StudioLoadTimeline,
          payload: activeProjectId,
        });
        if (cancelled) return;
        // Build lookup map of kill markers across ALL recording queues
        const markersByPath = new Map<string, StudioMedia['killMarkers']>();
        for (const job of jobs) {
          for (const m of job.media) {
            if (m.kind === 'clip' && m.killMarkers?.length) {
              markersByPath.set(m.path, m.killMarkers);
            }
          }
        }
        if (saved && saved.version === 1 && Array.isArray(saved.clips)) {
          const parsed = saved as unknown as EditorDocument;
          const hydrated: EditorDocument = {
            ...parsed,
            jobId: activeProjectId,
            clips: repackClips(
              parsed.clips.map((c) => ({
                ...c,
                killMarkers: c.killMarkers?.length ? c.killMarkers : (markersByPath.get(c.filePath) ?? []),
              })),
            ),
          };
          setDoc(hydrated);
        } else {
          const summary = projects.find((p) => p.id === activeProjectId);
          setDoc(createBlankDocument(activeProjectId, summary?.name || t`Untitled project`));
        }
        setPast([]);
        setFuture([]);
        setSelection({ kind: 'none' });
        setShowCanvasPanel(false);
        clock.set(0);
        setPlayheadSec(0);
        setSeekVersion((v) => v + 1);
        setIsPlaying(false);
        setStandalonePreview(null);
      } catch {
        if (!cancelled) {
          setDoc(createBlankDocument(activeProjectId, t`Untitled project`));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeProjectId, client, clock, doc?.jobId, jobs, projects, t]);

  const scheduleAutosave = useCallback(
    (nextDoc: EditorDocument) => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
      setSaveState('saving');
      saveTimerRef.current = setTimeout(() => {
        void client
          .send({
            name: RendererClientMessageName.StudioSaveTimeline,
            payload: { jobId: nextDoc.jobId, document: nextDoc as unknown as Record<string, unknown> },
          })
          .then(() => {
            setSaveState('saved');
            setProjects((prev) =>
              prev.map((p) =>
                p.id === nextDoc.jobId
                  ? {
                      ...p,
                      name: nextDoc.name || p.name,
                      clipCount: nextDoc.clips.length,
                      durationSec: getDocumentTotalDuration(nextDoc),
                    }
                  : p,
              ),
            );
          })
          .catch(() => setSaveState('idle'));
      }, 500);
    },
    [client],
  );

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const commitDoc = useCallback(
    (updater: (current: EditorDocument) => EditorDocument, recordHistory = true) => {
      setDoc((current) => {
        if (!current) return current;
        const next = updater(current);
        if (next === current) return current;
        if (recordHistory) {
          setPast((prev) => [...prev.slice(-39), current]);
          setFuture([]);
        }
        scheduleAutosave(next);
        return next;
      });
    },
    [scheduleAutosave],
  );

  const handleCreateProject = useCallback(async () => {
    const nextNum = projects.length + 1;
    const defaultName = t`Untitled project ${nextNum}`;
    const blank = createBlankDocument('', defaultName);
    try {
      const created = await client.send({
        name: RendererClientMessageName.StudioCreateProject,
        payload: {
          name: defaultName,
          document: blank as unknown as Record<string, unknown>,
        },
      });
      setProjects((prev) => [created.summary, ...prev]);
      loadedProjectIdRef.current = null;
      setActiveProjectId(created.id);
      setParams({ project: created.id }, { replace: true });
      setExportSuccessPath(undefined);
      setError(undefined);
    } catch (err) {
      setError(String(err));
    }
  }, [client, projects.length, setParams, t]);

  const handleDeleteCurrentProject = useCallback(async () => {
    if (!activeProjectId || isExporting) return;
    try {
      const res = await client.send({
        name: RendererClientMessageName.StudioDeleteProject,
        payload: activeProjectId,
      });
      if (!res.ok) return;
      const remaining = projects.filter((p) => p.id !== activeProjectId);
      if (remaining.length > 0) {
        setProjects(remaining);
        loadedProjectIdRef.current = null;
        setActiveProjectId(remaining[0].id);
        setParams({ project: remaining[0].id }, { replace: true });
      } else {
        const defaultName = t`Untitled project 1`;
        const blank = createBlankDocument('', defaultName);
        const created = await client.send({
          name: RendererClientMessageName.StudioCreateProject,
          payload: { name: defaultName, document: blank as unknown as Record<string, unknown> },
        });
        setProjects([created.summary]);
        loadedProjectIdRef.current = null;
        setActiveProjectId(created.id);
        setParams({ project: created.id }, { replace: true });
      }
      setExportSuccessPath(undefined);
      setError(undefined);
    } catch (err) {
      setError(String(err));
    }
  }, [activeProjectId, isExporting, client, projects, setParams, t]);

  const commitRenameProject = useCallback(() => {
    const trimmed = renameDraft.trim();
    setIsRenamingProject(false);
    if (!trimmed || !doc) return;
    commitDoc((current) => ({ ...current, name: trimmed }), false);
  }, [renameDraft, doc, commitDoc]);

  const undo = useCallback(() => {
    setPast((prev) => {
      const previous = prev.at(-1);
      if (!previous || !doc) return prev;
      setFuture((f) => [doc, ...f.slice(0, 39)]);
      setDoc(previous);
      scheduleAutosave(previous);
      return prev.slice(0, -1);
    });
  }, [doc, scheduleAutosave]);

  const redo = useCallback(() => {
    setFuture((prev) => {
      const next = prev[0];
      if (!next || !doc) return prev;
      setPast((p) => [...p.slice(-39), doc]);
      setDoc(next);
      scheduleAutosave(next);
      return prev.slice(1);
    });
  }, [doc, scheduleAutosave]);

  const onUpdateClip = useCallback(
    (id: string, patch: Partial<EditorClip>) => {
      commitDoc((current) => {
        const clips = repackClips(current.clips.map((c) => (c.id === id ? { ...c, ...patch } : c)));
        return { ...current, clips };
      });
    },
    [commitDoc],
  );

  const onUpdateAllClips = useCallback(
    (patch: Partial<EditorClip>) => {
      commitDoc((current) => {
        const clips = repackClips(current.clips.map((c) => ({ ...c, ...patch })));
        return { ...current, clips };
      });
    },
    [commitDoc],
  );

  const onTrimClip = useCallback(
    (id: string, trimIn: number, trimOut: number) => {
      commitDoc((current) => {
        const clips = repackClips(current.clips.map((c) => (c.id === id ? { ...c, trimIn, trimOut } : c)));
        return { ...current, clips };
      }, false);
    },
    [commitDoc],
  );

  const onDeleteClip = useCallback(
    (id: string) => {
      commitDoc((current) => {
        const clips = repackClips(current.clips.filter((c) => c.id !== id));
        return {
          ...current,
          clips,
          transitions: syncTransitions(clips, current.transitions),
        };
      });
      setSelection({ kind: 'none' });
    },
    [commitDoc],
  );

  const onReorderClips = useCallback(
    (fromIndex: number, toIndex: number) => {
      commitDoc((current) => reorderClipsInDoc(current, fromIndex, toIndex));
    },
    [commitDoc],
  );

  const handleSeek = useCallback(
    (sec: number) => {
      clock.set(sec);
      setPlayheadSec(sec);
      setSeekVersion((v) => v + 1);
    },
    [clock],
  );

  const handleSyncPlayhead = useCallback(
    (sec: number) => {
      clock.set(sec);
      setPlayheadSec(sec);
    },
    [clock],
  );

  const handleTogglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      if (prev) {
        // Pausing: sync React state to exact live video position
        setPlayheadSec(Math.round(clock.get() * 1000) / 1000);
        return false;
      }
      // Starting: auto-rewind to 0 only if already parked at the end of all timeline tracks
      const total = doc ? getTimelineDisplayDuration(doc) : 0;
      if (total <= 0) {
        return false;
      }
      if (clock.get() >= total - 0.05) {
        clock.set(0);
        setPlayheadSec(0);
        setSeekVersion((v) => v + 1);
      }
      return true;
    });
  }, [clock, doc]);

  const handleStopPlayback = useCallback(
    (finalSec: number) => {
      clock.set(finalSec);
      setPlayheadSec(finalSec);
      setSeekVersion((v) => v + 1);
      setIsPlaying(false);
    },
    [clock],
  );

  const onSplitAtTime = useCallback(
    (targetSec: number, preferredTrack?: 'video' | 'audio') => {
      if (!doc) return;
      const safeSec = Math.round(targetSec * 100) / 100;
      const selectedAudioId = selection.kind === 'bgm' ? selection.id : undefined;

      const shouldTryAudioFirst =
        preferredTrack === 'audio' ||
        (preferredTrack !== 'video' &&
          selection.kind === 'bgm' &&
          canSplitAudioClipAtTime(doc, safeSec, selectedAudioId)) ||
        (preferredTrack !== 'video' && !canSplitClipAtTime(doc, safeSec) && canSplitAudioClipAtTime(doc, safeSec));

      if (shouldTryAudioFirst) {
        const { doc: next, newAudioClipId } = splitAudioClipAtTime(
          doc,
          safeSec,
          preferredTrack === 'audio' ? undefined : selectedAudioId,
        );
        if (newAudioClipId) {
          setIsPlaying(false);
          setError(undefined);
          commitDoc(() => next);
          setSelection({ kind: 'bgm', id: newAudioClipId });
          clock.set(safeSec);
          setPlayheadSec(safeSec);
          setSeekVersion((v) => v + 1);
          return;
        }
      }

      if (preferredTrack !== 'audio') {
        const { doc: next, newClipId } = splitClipAtPlayhead(doc, safeSec);
        if (newClipId) {
          setIsPlaying(false);
          setError(undefined);
          commitDoc(() => next);
          setSelection({ kind: 'clip', id: newClipId });
          clock.set(safeSec);
          setPlayheadSec(safeSec);
          setSeekVersion((v) => v + 1);
          return;
        }
      }

      setError(
        <Trans>Move the playhead inside a video or audio clip to split, or use the Razor tool (B) directly.</Trans>,
      );
    },
    [doc, selection, clock, commitDoc],
  );

  const onFreezeAtTime = useCallback(
    (targetSec: number) => {
      if (!doc || doc.clips.length === 0) return;
      const safeSec = Math.round(targetSec * 100) / 100;
      const { doc: next, frozenClipId } = freezeFrameAtTime(doc, safeSec, 2);
      if (frozenClipId) {
        setIsPlaying(false);
        setError(undefined);
        commitDoc(() => next);
        setSelection({ kind: 'clip', id: frozenClipId });
        clock.set(safeSec);
        setPlayheadSec(safeSec);
        setSeekVersion((v) => v + 1);
      }
    },
    [doc, clock, commitDoc],
  );

  const onAddTextPreset = useCallback(
    (presetId: LiteCutTextPresetId) => {
      const meta = TEXT_PRESETS.find((p) => p.id === presetId) ?? TEXT_PRESETS[0];
      const newId = nextEditorId('txt');
      const liveSec = Math.round(clock.get() * 100) / 100;
      commitDoc((current) => ({
        ...current,
        overlays: [
          ...current.overlays,
          {
            id: newId,
            content: meta.sample,
            presetId: meta.id,
            fontFamily: '微软雅黑',
            fontSize: meta.fontSize,
            fontWeight: meta.fontWeight,
            fillColor: meta.fillColor,
            align: 'center',
            timelineStart: liveSec,
            duration: 2.5,
            x: 0.5,
            y: 0.72,
            opacity: 1,
          },
        ],
      }));
      setSelection({ kind: 'overlay', id: newId });
    },
    [commitDoc, clock],
  );

  const onUpdateOverlay = useCallback(
    (id: string, patch: Partial<EditorTextOverlay>) => {
      commitDoc((current) => ({
        ...current,
        overlays: current.overlays.map((o) => (o.id === id ? { ...o, ...patch } : o)),
      }));
    },
    [commitDoc],
  );

  const onMoveOverlay = useCallback(
    (id: string, timelineStart: number, duration: number) => {
      commitDoc(
        (current) => ({
          ...current,
          overlays: current.overlays.map((o) => (o.id === id ? { ...o, timelineStart, duration } : o)),
        }),
        false,
      );
    },
    [commitDoc],
  );

  const onDeleteOverlay = useCallback(
    (id: string) => {
      commitDoc((current) => ({
        ...current,
        overlays: current.overlays.filter((o) => o.id !== id),
      }));
      setSelection({ kind: 'none' });
    },
    [commitDoc],
  );

  const onGenerateKillCaptions = useCallback(() => {
    commitDoc((current) => generateKillOverlaysForDoc(current));
  }, [commitDoc]);

  const onUpdateTransition = useCallback(
    (fromClipId: string, toClipId: string, patch: Partial<EditorTransition>) => {
      commitDoc((current) => ({
        ...current,
        transitions: current.transitions.map((t) =>
          t.fromClipId === fromClipId && t.toClipId === toClipId ? { ...t, ...patch } : t,
        ),
      }));
    },
    [commitDoc],
  );

  const onApplyTransitionAll = useCallback(
    (type: LiteCutTransitionType, durationSec: number) => {
      commitDoc((current) => ({
        ...current,
        transitions: current.transitions.map((t) => ({ ...t, type, durationSec })),
      }));
    },
    [commitDoc],
  );

  const onApplyTransitionFromPanel = useCallback(
    (type: LiteCutTransitionType, applyAll: boolean) => {
      if (applyAll || selection.kind !== 'transition') {
        commitDoc((current) => ({
          ...current,
          transitions: current.transitions.map((t) => ({ ...t, type })),
        }));
      } else {
        onUpdateTransition(selection.fromClipId, selection.toClipId, { type });
      }
    },
    [selection, commitDoc, onUpdateTransition],
  );

  const onApplyFilterFromPanel = useCallback(
    (filterId: LiteCutFilterId, applyAll: boolean) => {
      if (applyAll || selection.kind !== 'clip') {
        commitDoc((current) => ({
          ...current,
          clips: current.clips.map((c) => ({ ...c, filterPreset: filterId })),
        }));
      } else {
        onUpdateClip(selection.id, { filterPreset: filterId });
      }
    },
    [selection, commitDoc, onUpdateClip],
  );

  const onUpdateAudioClip = useCallback(
    (id: string, patch: Partial<EditorAudioClip>, recordHistory = true) => {
      commitDoc((current) => {
        const list = normalizeDocAudioClips(current);
        return {
          ...current,
          bgm: null,
          audioClips: list.map((clip) => (clip.id === id ? { ...clip, ...patch } : clip)),
        };
      }, recordHistory);
    },
    [commitDoc],
  );

  const onDeleteAudioClip = useCallback(
    (id: string) => {
      commitDoc((current) => {
        const nextList = normalizeDocAudioClips(current).filter((clip) => clip.id !== id);
        return {
          ...current,
          bgm: null,
          audioClips: nextList,
        };
      });
      setSelection((prev) => (prev.kind === 'bgm' && (!prev.id || prev.id === id) ? { kind: 'none' } : prev));
    },
    [commitDoc],
  );

  const onFitAudioClipToVideoEnd = useCallback(
    (id: string) => {
      commitDoc((current) => {
        const videoEnd = getDocumentTotalDuration(current);
        if (videoEnd <= 0.2) return current;
        const list = normalizeDocAudioClips(current);
        return {
          ...current,
          bgm: null,
          audioClips: list.map((clip) => {
            if (clip.id !== id) return clip;
            const maxTrimOut = Math.min(
              clip.sourceDuration,
              Math.max(clip.trimIn + 0.2, clip.trimIn + (videoEnd - clip.timelineStart)),
            );
            return { ...clip, trimOut: Math.round(maxTrimOut * 100) / 100 };
          }),
        };
      });
    },
    [commitDoc],
  );

  const onChangeCanvas = useCallback(
    (canvasId: LiteCutCanvasId) => {
      const preset = CANVAS_PRESETS.find((p) => p.id === canvasId);
      if (!preset) return;
      commitDoc((current) => ({
        ...current,
        output: {
          ...current.output,
          canvasId: preset.id,
          width: preset.width,
          height: preset.height,
          canvasFit: preset.id === '9:16' && current.output.canvasFit === 'contain' ? 'blur' : current.output.canvasFit,
        },
      }));
    },
    [commitDoc],
  );

  const onUpdateOutput = useCallback(
    (patch: Partial<EditorOutputConfig>) => {
      commitDoc((current) => ({
        ...current,
        output: { ...current.output, ...patch },
      }));
    },
    [commitDoc],
  );

  const onAddRecordedClip = useCallback(
    (media: StudioMedia, insertIndex?: number) => {
      const newId = nextEditorId('clip');
      commitDoc((current) => {
        const added: EditorClip = {
          id: newId,
          name: media.name,
          filePath: media.path,
          requestId: media.requestId,
          sourceDuration: Math.max(0.2, media.seconds),
          width: media.width || 1920,
          height: media.height || 1080,
          timelineStart: 0,
          trimIn: 0,
          trimOut: Math.max(0.2, media.seconds),
          speed: 1,
          reverse: false,
          volume: 1,
          muted: false,
          fadeInSec: 0,
          fadeOutSec: 0,
          filterPreset: 'none',
          brightness: 0,
          contrast: 0,
          saturation: 0,
          contentFit: 'inherit',
          kills: media.kills,
          killMarkers: media.killMarkers ?? [],
        };
        const rawClips = [...current.clips];
        const idx = insertIndex !== undefined ? Math.max(0, Math.min(rawClips.length, insertIndex)) : rawClips.length;
        rawClips.splice(idx, 0, added);
        const clips = repackClips(rawClips);
        return { ...current, clips, transitions: syncTransitions(clips, current.transitions) };
      });
      setSelection({ kind: 'clip', id: newId });
    },
    [commitDoc],
  );

  const onAddExternalVideo = useCallback(
    (media: EditorExternalMedia, insertIndex?: number) => {
      const newId = nextEditorId('extclip');
      commitDoc((current) => {
        const added: EditorClip = {
          id: newId,
          name: media.name,
          filePath: media.path,
          sourceDuration: Math.max(0.2, media.durationSec),
          width: media.width || 1920,
          height: media.height || 1080,
          timelineStart: 0,
          trimIn: 0,
          trimOut: Math.max(0.2, media.durationSec),
          speed: 1,
          reverse: false,
          volume: 1,
          muted: false,
          fadeInSec: 0,
          fadeOutSec: 0,
          filterPreset: 'none',
          brightness: 0,
          contrast: 0,
          saturation: 0,
          contentFit: 'inherit',
          kills: 0,
          killMarkers: [],
        };
        const rawClips = [...current.clips];
        const idx = insertIndex !== undefined ? Math.max(0, Math.min(rawClips.length, insertIndex)) : rawClips.length;
        rawClips.splice(idx, 0, added);
        const clips = repackClips(rawClips);
        return { ...current, clips, transitions: syncTransitions(clips, current.transitions) };
      });
      setSelection({ kind: 'clip', id: newId });
    },
    [commitDoc],
  );

  const onDropPanelMedia = useCallback(
    (payload: EditorDragMediaPayload, insertIndex: number) => {
      if (payload.kind === 'recorded') {
        for (const job of jobs) {
          const found = job.media.find((m) => m.kind === 'clip' && m.path === payload.path);
          if (found) {
            onAddRecordedClip(found, insertIndex);
            return;
          }
        }
      } else if (doc) {
        const found = doc.externalMedia.find((m) => m.kind === 'video' && m.path === payload.path);
        if (found) {
          onAddExternalVideo(found, insertIndex);
        }
      }
    },
    [jobs, doc, onAddRecordedClip, onAddExternalVideo],
  );

  const onImportLocalFiles = useCallback(
    async (filePaths: string[], insertIndex?: number) => {
      /* oxlint-disable lingui/no-unlocalized-strings */
      const videoExts = new Set(['.mp4', '.mov', '.mkv', '.avi', '.webm', '.m4v']);
      const audioExts = new Set(['.mp3', '.wav', '.m4a', '.aac', '.flac', '.ogg']);
      /* oxlint-enable lingui/no-unlocalized-strings */
      const supported = filePaths.filter((p) => {
        const dot = p.lastIndexOf('.');
        if (dot === -1) return false;
        const ext = p.slice(dot).toLowerCase();
        return videoExts.has(ext) || audioExts.has(ext);
      });
      if (supported.length === 0) {
        setError(<Trans>Unsupported file type. Drop MP4/MOV/MKV videos or MP3/WAV audio files.</Trans>);
        return;
      }

      setIsImporting(true);
      setError(undefined);
      try {
        const probedVideos: EditorExternalMedia[] = [];
        const probedAudios: EditorAudioClip[] = [];
        for (const filePath of supported) {
          const dot = filePath.lastIndexOf('.');
          const ext = filePath.slice(dot).toLowerCase();
          const info = await client.send({
            name: RendererClientMessageName.StudioProbeMedia,
            payload: filePath,
          });
          if (!info.ok || !info.path || !info.durationSec) continue;
          if (audioExts.has(ext) || info.kind === 'audio') {
            probedAudios.push({
              id: nextEditorId('aud'),
              path: info.path,
              name: info.name ?? filePath,
              sourceDuration: Math.max(0.2, info.durationSec),
              timelineStart: 0,
              trimIn: 0,
              trimOut: Math.max(0.2, info.durationSec),
              volume: 0.45,
              muted: false,
              fadeInSec: 0.5,
              fadeOutSec: 1.5,
            });
          } else {
            probedVideos.push({
              path: info.path,
              name: info.name ?? filePath,
              kind: 'video',
              durationSec: info.durationSec,
              width: info.width ?? 1920,
              height: info.height ?? 1080,
              bytes: info.bytes ?? 0,
            });
          }
        }

        if (probedVideos.length === 0 && probedAudios.length === 0) {
          setError(<Trans>Failed to inspect imported media file.</Trans>);
          return;
        }

        let lastClipId: string | undefined;
        let lastAudioId: string | undefined;
        commitDoc((current) => {
          let externalMedia = current.externalMedia;
          const addedClips: EditorClip[] = [];
          for (const extItem of probedVideos) {
            if (!externalMedia.some((m) => m.path === extItem.path)) {
              externalMedia = [extItem, ...externalMedia];
            }
            const id = nextEditorId('extclip');
            lastClipId = id;
            addedClips.push({
              id,
              name: extItem.name,
              filePath: extItem.path,
              sourceDuration: extItem.durationSec,
              width: extItem.width,
              height: extItem.height,
              timelineStart: 0,
              trimIn: 0,
              trimOut: extItem.durationSec,
              speed: 1,
              reverse: false,
              volume: 1,
              muted: false,
              fadeInSec: 0,
              fadeOutSec: 0,
              filterPreset: 'none',
              brightness: 0,
              contrast: 0,
              saturation: 0,
              contentFit: 'inherit',
              kills: 0,
              killMarkers: [],
            });
          }

          let nextClips = current.clips;
          let nextTransitions = current.transitions;
          if (addedClips.length > 0) {
            const raw = [...current.clips];
            const idx = insertIndex !== undefined ? Math.max(0, Math.min(raw.length, insertIndex)) : raw.length;
            raw.splice(idx, 0, ...addedClips);
            nextClips = repackClips(raw);
            nextTransitions = syncTransitions(nextClips, current.transitions);
          }

          let nextAudioClips = normalizeDocAudioClips(current);
          if (probedAudios.length > 0) {
            lastAudioId = probedAudios.at(-1)?.id;
            nextAudioClips = [...nextAudioClips, ...probedAudios];
          }

          return {
            ...current,
            externalMedia,
            clips: nextClips,
            transitions: nextTransitions,
            bgm: null,
            audioClips: nextAudioClips,
          };
        });
        if (lastClipId) {
          setSelection({ kind: 'clip', id: lastClipId });
        } else if (lastAudioId) {
          setSelection({ kind: 'bgm', id: lastAudioId });
        }
      } catch (err) {
        setError(String(err));
      } finally {
        setIsImporting(false);
      }
    },
    [client, commitDoc],
  );

  const onImportLocalVideo = useCallback(async () => {
    const result = await window.csdm.showOpenDialog({
      properties: ['openFile', 'multiSelections'],
      /* oxlint-disable lingui/no-unlocalized-strings */
      filters: [{ name: 'Videos', extensions: ['mp4', 'mov', 'mkv', 'avi', 'webm', 'm4v'] }],
      /* oxlint-enable lingui/no-unlocalized-strings */
    });
    if (result.canceled || result.filePaths.length === 0) return;
    await onImportLocalFiles(result.filePaths);
  }, [onImportLocalFiles]);

  const onImportLocalBgm = useCallback(async () => {
    const result = await window.csdm.showOpenDialog({
      properties: ['openFile'],
      /* oxlint-disable lingui/no-unlocalized-strings */
      filters: [{ name: 'Audio', extensions: ['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg'] }],
      /* oxlint-enable lingui/no-unlocalized-strings */
    });
    const filePath = result.filePaths[0];
    if (result.canceled || !filePath) return;
    await onImportLocalFiles([filePath]);
  }, [onImportLocalFiles]);

  const onDeleteSelected = useCallback(() => {
    if (selection.kind === 'clip') {
      onDeleteClip(selection.id);
    } else if (selection.kind === 'overlay') {
      onDeleteOverlay(selection.id);
    } else if (selection.kind === 'bgm' && doc) {
      const targetId = selection.id ?? normalizeDocAudioClips(doc)[0]?.id;
      if (targetId) {
        onDeleteAudioClip(targetId);
      }
    }
  }, [selection, doc, onDeleteClip, onDeleteOverlay, onDeleteAudioClip]);

  const onExportMontage = useCallback(async () => {
    if (!activeProjectId || !doc || doc.clips.length === 0 || busy || isExporting) return;
    setBusy(true);
    setError(undefined);
    setExportSuccessPath(undefined);
    setExportSuccessElapsedSec(undefined);
    setLiveExportElapsedSec(0);
    setIsPlaying(false);
    try {
      const cleanBaseName = sanitizeOutputBaseName(doc.output.filename, doc.name || 'democraft_montage');
      const syncedDoc: EditorDocument = {
        ...doc,
        name: cleanBaseName,
        output: {
          ...doc.output,
          filename: cleanBaseName,
          format: doc.output.format ?? 'mp4',
        },
      };
      setDoc(syncedDoc);
      setProjects((prev) => prev.map((p) => (p.id === activeProjectId ? { ...p, name: cleanBaseName } : p)));
      await client.send({
        name: RendererClientMessageName.StudioSaveTimeline,
        payload: { jobId: activeProjectId, document: syncedDoc as unknown as Record<string, unknown> },
      });
      const projectBody = buildLiteCutProjectBody(syncedDoc);
      exportStartedAtRef.current = Date.now();
      const reply = await client.send({
        name: RendererClientMessageName.StudioControl,
        payload: {
          id: activeProjectId,
          action: 'litecut-render',
          options: { projectBody },
        },
      });
      if (!reply.accepted) {
        exportStartedAtRef.current = null;
        setError(
          reply.reason === 'busy' ? (
            <Trans>Another recording or export task is currently running.</Trans>
          ) : (
            <Trans>Unable to start export right now.</Trans>
          ),
        );
        return;
      }
      await refreshProjects();
    } catch (err) {
      exportStartedAtRef.current = null;
      setError(String(err));
    } finally {
      setBusy(false);
    }
  }, [activeProjectId, doc, busy, isExporting, client, refreshProjects]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (document.getElementById(SETTINGS_ELEMENT_ID)) return;
      const target = event.target as HTMLElement | null;
      const isTyping =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (isTyping) return;

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        redo();
        return;
      }
      if (event.code === 'Space') {
        event.preventDefault();
        handleTogglePlay();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'b') {
        event.preventDefault();
        onSplitAtTime(clock.get());
        return;
      }
      if (event.key.toLowerCase() === 'b') {
        event.preventDefault();
        setRazorMode((prev) => !prev);
        return;
      }
      if (event.key === 'Escape' || event.key.toLowerCase() === 'v') {
        setRazorMode(false);
        return;
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        onDeleteSelected();
        return;
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        const step = event.shiftKey ? 1 : 0.1;
        const delta = event.key === 'ArrowLeft' ? -step : step;
        const total = doc ? getTimelineDisplayDuration(doc) : 0;
        const next = Math.round(Math.max(0, Math.min(total, clock.get() + delta)) * 100) / 100;
        handleSeek(next);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo, onSplitAtTime, onDeleteSelected, handleTogglePlay, handleSeek, clock, doc]);

  if (!doc || !activeProjectId) {
    return (
      <div className="flex h-full items-center justify-center bg-gray-50 text-caption text-gray-500">
        <Trans>Loading edit workstation...</Trans>
      </div>
    );
  }

  const totalClipsDuration = doc.clips.reduce((acc, c) => acc + getClipTimelineDuration(c), 0);
  const blendMode: FrameBlendMode = doc.output.frameBlendMode ?? 'off';
  const blendStrength: FrameBlendStrength = doc.output.frameBlendStrength ?? 'medium';
  const framemeldReady = Boolean(studioConfig?.framemeldAvailable);
  const framemeldSharpenReady = Boolean(studioConfig?.framemeldSharpenAvailable);
  const exportBlockedByFrameMeld = (blendMode === 'framemeld' || blendMode === 'ffmpeg_blend') && !framemeldReady;

  return (
    <div className="isolate flex size-full flex-col overflow-hidden bg-gray-50">
      {/* Top workstation header: Back | Project selector | + New project | Rename / Delete | Export */}
      <header className="flex h-[42px] shrink-0 items-center justify-between gap-12 border-b border-b-gray-300/70 bg-gray-75 px-16">
        <div className="flex min-w-0 items-center gap-8">
          <button
            type="button"
            onClick={() => void navigate(RoutePath.Studio)}
            className="flex h-28 shrink-0 cursor-pointer items-center gap-4 rounded-4 px-8 text-caption text-gray-700 transition-colors hover:bg-gray-200/70 hover:text-gray-900"
          >
            <svg viewBox="0 0 20 20" className="size-16" fill="none" aria-hidden="true">
              <path
                d="M12.5 5.5L8 10L12.5 14.5"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <Trans>Back</Trans>
          </button>

          <div className="h-16 w-px shrink-0 bg-gray-300/80" />

          {isRenamingProject ? (
            <input
              type="text"
              autoFocus={true}
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
              onBlur={commitRenameProject}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitRenameProject();
                if (e.key === 'Escape') setIsRenamingProject(false);
              }}
              className="h-28 w-[220px] rounded-4 bg-gray-100 px-8 text-[11px] text-gray-900 ring-1 ring-blue-500 focus:outline-hidden"
            />
          ) : (
            <select
              value={activeProjectId}
              onChange={(e) => {
                const nextId = e.target.value;
                loadedProjectIdRef.current = null;
                setActiveProjectId(nextId);
                setParams({ project: nextId }, { replace: true });
                setExportSuccessPath(undefined);
                setError(undefined);
              }}
              className="h-28 max-w-[240px] appearance-none rounded-4 bg-gray-100 px-8 pr-24 text-[11px] font-medium text-gray-900 ring-1 ring-gray-300/70"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}

          <EditorTooltip label={<Trans>New blank project</Trans>} placement="bottom">
            <button
              type="button"
              onClick={() => void handleCreateProject()}
              className="flex h-28 shrink-0 cursor-pointer items-center gap-4 rounded-4 bg-gray-200/70 px-8 text-[11px] text-gray-800 transition-colors hover:bg-gray-200 hover:text-gray-900"
            >
              <svg viewBox="0 0 16 16" className="size-12" fill="none" aria-hidden="true">
                <path d="M8 3.5V12.5M3.5 8H12.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
              <Trans>New project</Trans>
            </button>
          </EditorTooltip>

          <EditorTooltip label={<Trans>Rename project</Trans>} placement="bottom">
            <button
              type="button"
              onClick={() => {
                setRenameDraft(doc.name || activeProject?.name || '');
                setIsRenamingProject(true);
              }}
              className="flex size-28 shrink-0 cursor-pointer items-center justify-center rounded-4 text-gray-600 transition-colors hover:bg-gray-200/70 hover:text-gray-900"
            >
              <svg viewBox="0 0 20 20" className="size-16" fill="none" aria-hidden="true">
                <path
                  d="M13.5 4.5L15.5 6.5L7 15H5V13L13.5 4.5Z"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </EditorTooltip>

          <EditorTooltip label={<Trans>Delete project</Trans>} placement="bottom">
            <button
              type="button"
              disabled={isExporting}
              onClick={() => void handleDeleteCurrentProject()}
              className="flex size-28 shrink-0 cursor-pointer items-center justify-center rounded-4 text-gray-600 transition-colors hover:bg-red-600/15 hover:text-red-400 disabled:opacity-35"
            >
              <svg viewBox="0 0 20 20" className="size-16" fill="none" aria-hidden="true">
                <path
                  d="M5.5 6.5H14.5M8 6.5V5H12V6.5M6.5 6.5L7.2 15H12.8L13.5 6.5"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </EditorTooltip>

          <span className="hidden pl-4 text-[11px] text-gray-500 tabular-nums lg:inline">
            {doc.clips.length} <Trans>clips</Trans> · {totalClipsDuration.toFixed(1)}s
          </span>
          {saveState === 'saving' && (
            <span className="text-[11px] text-gray-500">
              <Trans>Saving...</Trans>
            </span>
          )}
          {saveState === 'saved' && (
            <span className="text-[11px] text-gray-500">
              <Trans>Saved</Trans>
            </span>
          )}
        </div>

        <div className="flex items-center gap-8">
          <button
            type="button"
            disabled={doc.clips.length === 0 && doc.overlays.length === 0 && normalizeDocAudioClips(doc).length === 0}
            onClick={() => {
              commitDoc((current) => ({
                ...current,
                clips: [],
                transitions: [],
                overlays: [],
                bgm: null,
                audioClips: [],
              }));
              setSelection({ kind: 'none' });
              handleSeek(0);
            }}
            className="h-30 cursor-pointer rounded-full px-12 text-caption text-gray-700 transition-colors hover:bg-gray-200/70 hover:text-gray-900 disabled:opacity-35"
          >
            <Trans>Clear timeline</Trans>
          </button>

          <button
            type="button"
            onClick={() => openSettings(SettingsCategory.Video)}
            className="h-30 cursor-pointer rounded-full px-12 text-caption text-gray-700 transition-colors hover:bg-gray-200/70 hover:text-gray-900"
          >
            <Trans>Output folder</Trans>
          </button>

          <Button
            variant={ButtonVariant.Primary}
            isDisabled={busy || isExporting || doc.clips.length === 0}
            onClick={() => {
              setIsPlaying(false);
              const stripped = stripVideoExtension(doc.output.filename);
              if (stripped !== doc.output.filename) {
                onUpdateOutput({ filename: stripped });
              }
              void refreshConfig();
              setShowExportModal(true);
            }}
          >
            {isExporting ? <Trans>Exporting {exportProgress}%...</Trans> : <Trans>Export video</Trans>}
          </Button>
        </div>
      </header>

      {/* Progress / notification strip */}
      {isExporting && (
        <div className="flex shrink-0 items-center gap-12 border-b border-b-blue-500/25 bg-blue-500/10 px-16 py-4">
          <span className="shrink-0 text-caption font-medium text-blue-400 tabular-nums">
            {exportStage === 'framemeld' ? (
              <Trans>FrameMeld AI frame blending: {exportProgress}%</Trans>
            ) : exportStage === 'blending' ? (
              <Trans>Applying motion blur frame blend: {exportProgress}%</Trans>
            ) : exportStage === 'remuxing' ? (
              <Trans>Packaging output format: {exportProgress}%</Trans>
            ) : (
              <Trans>Rendering montage with LiteCut: {exportProgress}%</Trans>
            )}
          </span>
          <div className="h-4 flex-1 overflow-hidden rounded-full bg-gray-200">
            <div
              className="h-full rounded-full bg-blue-500 transition-all duration-150"
              style={{ width: `${Math.max(4, exportProgress)}%` }}
            />
          </div>
          <span className="shrink-0 text-[11px] text-blue-400 tabular-nums">
            <Trans>Elapsed {elapsedLabel}</Trans>
          </span>
        </div>
      )}

      {error && (
        <div className="flex shrink-0 items-center justify-between gap-8 border-b border-b-red-500/30 bg-red-600/10 px-12 py-4 text-caption text-red-400">
          <span className="truncate">{error}</span>
          <button
            type="button"
            onClick={() => setError(undefined)}
            className="cursor-pointer rounded-4 px-8 py-2 hover:bg-red-600/20"
          >
            <Trans>Dismiss</Trans>
          </button>
        </div>
      )}

      {exportSuccessPath && !isExporting && (
        <div className="flex shrink-0 items-center justify-between gap-8 border-b border-b-green-500/30 bg-green-600/10 px-12 py-4 text-caption text-green-400">
          <div className="flex min-w-0 items-center gap-8">
            <span className="truncate">
              <Trans>Export complete:</Trans> {exportSuccessPath}
            </span>
            {successElapsedLabel && (
              <span className="shrink-0 rounded-4 bg-green-500/15 px-8 py-2 text-[11px] text-green-400 tabular-nums">
                <Trans>Duration {successElapsedLabel}</Trans>
              </span>
            )}
          </div>
          <div className="flex items-center gap-8">
            <button
              type="button"
              onClick={() =>
                setStandalonePreview({
                  path: exportSuccessPath,
                  name: exportSuccessPath.split(/[/\\]/).pop() || 'export.mp4',
                })
              }
              className="cursor-pointer rounded-4 bg-green-600 px-8 py-2 text-caption text-white hover:bg-green-700"
            >
              <Trans>Play exported</Trans>
            </button>
            <RevealButton onClick={() => window.csdm.browseToFile(exportSuccessPath)} />
            <button
              type="button"
              onClick={() => {
                setExportSuccessPath(undefined);
                setExportSuccessElapsedSec(undefined);
              }}
              className="cursor-pointer rounded-4 px-8 py-2 text-gray-600 hover:text-gray-900"
            >
              <Trans>Close</Trans>
            </button>
          </div>
        </div>
      )}

      {/* Upper workspace (Media | Canvas | optional Inspector) */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <EditorMediaPanel
          jobs={jobs}
          doc={doc}
          selection={selection}
          isImporting={isImporting}
          onAddRecordedClip={onAddRecordedClip}
          onAddExternalVideo={onAddExternalVideo}
          onImportLocalVideo={() => void onImportLocalVideo()}
          onImportLocalBgm={() => void onImportLocalBgm()}
          onDropLocalFiles={(paths) => void onImportLocalFiles(paths)}
          onDeleteAudioClip={onDeleteAudioClip}
          onSelectAudioClip={(id) => setSelection({ kind: 'bgm', id })}
          onAddTextPreset={onAddTextPreset}
          onGenerateKillCaptions={onGenerateKillCaptions}
          onApplyTransition={onApplyTransitionFromPanel}
          onApplyFilter={onApplyFilterFromPanel}
        />

        <EditorCanvas
          doc={doc}
          clock={clock}
          playheadSec={playheadSec}
          seekVersion={seekVersion}
          isPlaying={isPlaying}
          selection={selection}
          standalonePreview={standalonePreview}
          isCanvasPanelOpen={showCanvasPanel && selection.kind === 'none'}
          onToggleCanvasPanel={() => {
            if (showCanvasPanel && selection.kind === 'none') {
              setShowCanvasPanel(false);
            } else {
              setSelection({ kind: 'none' });
              setShowCanvasPanel(true);
            }
          }}
          onExitStandalonePreview={() => setStandalonePreview(null)}
          onSeek={handleSeek}
          onSyncPlayhead={handleSyncPlayhead}
          onTogglePlay={handleTogglePlay}
          onStopPlayback={handleStopPlayback}
          onSelect={(next) => {
            setSelection(next);
            if (next.kind === 'none') {
              setShowCanvasPanel(false);
            }
          }}
          onUpdateOverlay={onUpdateOverlay}
          onChangeMasterVolume={(vol) => onUpdateOutput({ masterVolume: vol })}
        />

        <EditorInspector
          doc={doc}
          selection={selection}
          showCanvasPanel={showCanvasPanel}
          onClose={() => {
            setSelection({ kind: 'none' });
            setShowCanvasPanel(false);
          }}
          onUpdateClip={onUpdateClip}
          onUpdateAllClips={onUpdateAllClips}
          onDeleteClip={onDeleteClip}
          onUpdateOverlay={onUpdateOverlay}
          onDeleteOverlay={onDeleteOverlay}
          onUpdateTransition={onUpdateTransition}
          onApplyTransitionAll={onApplyTransitionAll}
          onUpdateAudioClip={onUpdateAudioClip}
          onDeleteAudioClip={onDeleteAudioClip}
          onFitAudioClipToVideoEnd={onFitAudioClipToVideoEnd}
          onUpdateOutput={onUpdateOutput}
          onChangeCanvas={onChangeCanvas}
        />
      </div>

      {/* Bottom full-width multi-track timeline */}
      <EditorTimeline
        doc={doc}
        clock={clock}
        playheadSec={playheadSec}
        selection={selection}
        canUndo={past.length > 0}
        canRedo={future.length > 0}
        razorMode={razorMode}
        onToggleRazorMode={() => setRazorMode((prev) => !prev)}
        onPlayheadChange={(sec) => {
          setStandalonePreview(null);
          handleSeek(sec);
        }}
        onSelect={setSelection}
        onUndo={undo}
        onRedo={redo}
        onSplitAtTime={onSplitAtTime}
        onFreezeAtTime={onFreezeAtTime}
        onDeleteSelected={onDeleteSelected}
        onDeleteClip={onDeleteClip}
        onDeleteAudioClip={onDeleteAudioClip}
        onFitAudioClipToVideoEnd={onFitAudioClipToVideoEnd}
        onAddQuickText={() => onAddTextPreset('plain')}
        onGenerateKillCaptions={onGenerateKillCaptions}
        onImportBgm={() => void onImportLocalBgm()}
        onTrimClip={onTrimClip}
        onReorderClips={onReorderClips}
        onDropPanelMedia={onDropPanelMedia}
        onDropLocalFiles={(paths, insertIndex) => void onImportLocalFiles(paths, insertIndex)}
        onMoveOverlay={onMoveOverlay}
        onUpdateAudioClip={onUpdateAudioClip}
      />

      {/* CapCut-style export confirmation modal with FrameMeld / Frame Blending */}
      {showExportModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-16"
          onClick={() => setShowExportModal(false)}
        >
          <div
            className="flex w-full max-w-[480px] flex-col gap-16 rounded-12 bg-gray-75 p-20 shadow-lg ring-1 ring-gray-300"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-b-gray-300/70 pb-12">
              <div className="flex flex-col gap-2">
                <h3 className="text-subtitle text-gray-900">
                  <Trans>Export video</Trans>
                </h3>
                {/* oxlint-disable lingui/no-unlocalized-strings */}
                <p className="text-[11px] text-gray-500 tabular-nums">
                  {doc.output.width}×{doc.output.height} ({doc.output.canvasId}) ·{' '}
                  {blendMode !== 'off' ? 60 : doc.output.fps} FPS · {totalClipsDuration.toFixed(1)}s
                </p>
                {/* oxlint-enable lingui/no-unlocalized-strings */}
              </div>
              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                className="flex size-28 cursor-pointer items-center justify-center rounded-4 text-gray-600 hover:bg-gray-200/70 hover:text-gray-900"
              >
                <svg viewBox="0 0 20 20" className="size-16" fill="none" aria-hidden="true">
                  <path
                    d="M5.5 5.5L14.5 14.5M14.5 5.5L5.5 14.5"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>

            <div className="flex flex-col gap-12">
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] text-gray-600">
                    <Trans>Project & output name</Trans>
                  </label>
                  <span className="text-[10px] text-gray-500">
                    <Trans>Syncs project name on export</Trans>
                  </span>
                </div>
                <div className="flex items-center gap-8">
                  <input
                    type="text"
                    value={stripVideoExtension(doc.output.filename)}
                    onChange={(e) => onUpdateOutput({ filename: stripVideoExtension(e.target.value) })}
                    placeholder={doc.name || ''}
                    className="h-32 min-w-0 flex-1 rounded-8 bg-gray-100 px-10 text-caption text-gray-900 ring-1 ring-gray-300/70 focus:ring-gray-600 focus:outline-hidden"
                  />
                  <select
                    aria-label={t`Output format`}
                    value={doc.output.format ?? 'mp4'}
                    onChange={(e) => onUpdateOutput({ format: e.target.value as LiteCutOutputFormat })}
                    className="h-32 w-[96px] shrink-0 appearance-none rounded-8 bg-gray-100 px-10 pr-24 text-caption font-medium text-gray-900 ring-1 ring-gray-300/70"
                  >
                    {/* oxlint-disable lingui/no-unlocalized-strings */}
                    <option value="mp4">.mp4</option>
                    <option value="mov">.mov</option>
                    <option value="mkv">.mkv</option>
                    {/* oxlint-enable lingui/no-unlocalized-strings */}
                  </select>
                </div>
                <p className="text-[10px] text-gray-500">
                  <Trans>MP4 is recommended for sharing; MOV and MKV are losslessly remuxed in under a second.</Trans>
                </p>
              </div>

              <div className="grid grid-cols-2 gap-12">
                <div className="flex flex-col gap-4">
                  <label className="text-[11px] text-gray-600">
                    <Trans>Frame rate</Trans>
                  </label>
                  <select
                    disabled={blendMode !== 'off'}
                    value={blendMode !== 'off' ? 60 : doc.output.fps}
                    onChange={(e) => onUpdateOutput({ fps: Number(e.target.value) })}
                    className="h-32 appearance-none rounded-8 bg-gray-100 px-10 pr-24 text-caption text-gray-900 tabular-nums ring-1 ring-gray-300/70 disabled:opacity-60"
                  >
                    {/* oxlint-disable lingui/no-unlocalized-strings */}
                    <option value={30}>30 FPS</option>
                    <option value={60}>60 FPS</option>
                    {/* oxlint-enable lingui/no-unlocalized-strings */}
                  </select>
                </div>

                <div className="flex flex-col gap-4">
                  <label className="text-[11px] text-gray-600">
                    <Trans>Quality</Trans>
                  </label>
                  <select
                    value={doc.output.encoderTier}
                    onChange={(e) => onUpdateOutput({ encoderTier: e.target.value as 'quality' | 'fast' })}
                    className="h-32 appearance-none rounded-8 bg-gray-100 px-10 pr-24 text-caption text-gray-900 ring-1 ring-gray-300/70"
                  >
                    <option value="quality">
                      <Trans>High quality</Trans>
                    </option>
                    <option value="fast">
                      <Trans>Fast export</Trans>
                    </option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-4">
                <label className="text-[11px] text-gray-600">
                  <Trans>Encoder</Trans>
                </label>
                <select
                  value={doc.output.encoder}
                  onChange={(e) => onUpdateOutput({ encoder: e.target.value as LiteCutEncoder })}
                  className="h-32 appearance-none rounded-8 bg-gray-100 px-10 pr-24 text-caption text-gray-900 ring-1 ring-gray-300/70"
                >
                  <option value="auto">
                    <Trans>Auto (GPU hardware first)</Trans>
                  </option>
                  {/* oxlint-disable lingui/no-unlocalized-strings */}
                  <option value="h264_nvenc">NVIDIA NVENC</option>
                  <option value="h264_amf">AMD AMF</option>
                  <option value="h264_qsv">Intel QSV</option>
                  <option value="libx264">CPU (libx264)</option>
                  {/* oxlint-enable lingui/no-unlocalized-strings */}
                </select>
              </div>

              {/* Frame Blending / Motion Blur (FrameMeld + FFmpeg fallback) */}
              <div className="flex flex-col gap-8 rounded-8 bg-gray-100/80 p-12 ring-1 ring-gray-300/60">
                <div className="flex items-center justify-between gap-8">
                  <span className="text-caption font-medium text-gray-900">
                    <Trans>Frame blending & motion blur</Trans>
                  </span>
                  {framemeldReady && (
                    <span className="rounded-full bg-green-400/15 px-8 py-2 text-[10px] text-green-700">
                      <Trans>FrameMeld ready</Trans>
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-4 rounded-8 bg-gray-75 p-4">
                  {(
                    [
                      { id: 'off', label: <Trans>Off</Trans> },
                      { id: 'ffmpeg_blend', label: <Trans>Fast optical flow</Trans> },
                      { id: 'framemeld', label: <Trans>FrameMeld AI</Trans> },
                    ] as { id: FrameBlendMode; label: React.ReactNode }[]
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (item.id !== 'off' && blendMode === 'off' && framemeldSharpenReady) {
                          onUpdateOutput({
                            frameBlendMode: item.id,
                            sharpenEnabled: true,
                            sharpenAmount: doc.output.sharpenAmount ?? 0.18,
                          });
                        } else {
                          onUpdateOutput({ frameBlendMode: item.id });
                        }
                      }}
                      className={clsx(
                        'cursor-pointer rounded-4 py-4 text-[11px] transition-colors',
                        blendMode === item.id
                          ? 'bg-gray-900 font-medium text-gray-50'
                          : 'text-gray-600 hover:text-gray-900',
                      )}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                {blendMode === 'ffmpeg_blend' && (
                  <div className="flex flex-col gap-8 pt-4">
                    {framemeldReady ? (
                      <>
                        <div className="flex items-center justify-between gap-8">
                          <span className="text-[11px] text-gray-600">
                            <Trans>Blur strength</Trans>
                          </span>
                          <div className="flex items-center gap-4">
                            {(
                              [
                                { id: 'light', label: <Trans>Light</Trans> },
                                { id: 'medium', label: <Trans>Standard</Trans> },
                                { id: 'strong', label: <Trans>Cinematic</Trans> },
                              ] as { id: FrameBlendStrength; label: React.ReactNode }[]
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => onUpdateOutput({ frameBlendStrength: opt.id })}
                                className={clsx(
                                  'cursor-pointer rounded-4 px-8 py-2 text-[11px] transition-colors',
                                  blendStrength === opt.id
                                    ? 'bg-gray-200 font-medium text-gray-900'
                                    : 'text-gray-600 hover:text-gray-800',
                                )}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <p className="text-[11px] leading-relaxed text-gray-600">
                          <Trans>
                            Uses FrameMeld SVP GPU optical flow (60→240 FPS) for smooth, ghost-free motion blur. Much
                            faster than AI mode (about 15–30s per minute of 1080p video).
                          </Trans>
                        </p>
                        {framemeldSharpenReady && (
                          <div className="flex flex-col gap-8 border-t border-t-gray-300/60 pt-8">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] text-gray-700">
                                <Trans>Final sharpening</Trans>
                              </span>
                              <Switch
                                isChecked={Boolean(doc.output.sharpenEnabled)}
                                onChange={(checked) => onUpdateOutput({ sharpenEnabled: checked })}
                              />
                            </div>
                            {doc.output.sharpenEnabled && (
                              <div className="flex flex-col gap-4">
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="text-gray-600">
                                    <Trans>Sharpen amount</Trans>
                                  </span>
                                  <span className="text-gray-900 tabular-nums">
                                    {(doc.output.sharpenAmount ?? 0.18).toFixed(2)}
                                  </span>
                                </div>
                                <ProSlider
                                  min={0.1}
                                  max={0.3}
                                  step={0.01}
                                  value={doc.output.sharpenAmount ?? 0.18}
                                  defaultValue={0.18}
                                  onChange={(v) => onUpdateOutput({ sharpenAmount: v })}
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="flex flex-col gap-8 rounded-8 bg-orange-400/10 p-10 ring-1 ring-orange-400/30">
                        <p className="text-[11px] leading-relaxed text-orange-400">
                          <Trans>
                            Fast optical-flow motion blur requires FrameMeld FFmpeg. Install it with one click in Video
                            Settings (or switch to Off for crisp original export).
                          </Trans>
                        </p>
                        <div>
                          <button
                            type="button"
                            onClick={() => {
                              setShowExportModal(false);
                              openSettings(SettingsCategory.Video);
                            }}
                            className="cursor-pointer rounded-4 bg-gray-200 px-10 py-4 text-[11px] font-medium text-gray-900 hover:bg-gray-300"
                          >
                            <Trans>Open Video Settings</Trans>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {blendMode === 'framemeld' && (
                  <div className="flex flex-col gap-8 pt-4">
                    {framemeldReady ? (
                      <>
                        <p className="text-[11px] leading-relaxed text-gray-600">
                          <Trans>
                            Uses FrameMeld RIFE AI frame interpolation + motion blur and delivers smooth 60 FPS video.
                          </Trans>
                        </p>
                        <div className="rounded-8 bg-orange-400/10 px-10 py-8 ring-1 ring-orange-400/30">
                          <p className="text-[11px] leading-relaxed text-orange-400">
                            <Trans>
                              Note: AI frame blending runs GPU neural interpolation per frame and usually takes 3–8× the
                              video duration (about 4–8 min for a 1-min 1080p clip). Use Fast optical flow or Off for
                              faster exports.
                            </Trans>
                          </p>
                        </div>
                        {framemeldSharpenReady && (
                          <div className="flex flex-col gap-8 border-t border-t-gray-300/60 pt-8">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] text-gray-700">
                                <Trans>Final sharpening</Trans>
                              </span>
                              <Switch
                                isChecked={Boolean(doc.output.sharpenEnabled)}
                                onChange={(checked) => onUpdateOutput({ sharpenEnabled: checked })}
                              />
                            </div>
                            {doc.output.sharpenEnabled && (
                              <div className="flex flex-col gap-4">
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="text-gray-600">
                                    <Trans>Sharpen amount</Trans>
                                  </span>
                                  <span className="text-gray-900 tabular-nums">
                                    {(doc.output.sharpenAmount ?? 0.18).toFixed(2)}
                                  </span>
                                </div>
                                <ProSlider
                                  min={0.1}
                                  max={0.3}
                                  step={0.01}
                                  value={doc.output.sharpenAmount ?? 0.18}
                                  defaultValue={0.18}
                                  onChange={(v) => onUpdateOutput({ sharpenAmount: v })}
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="flex flex-col gap-8 rounded-8 bg-orange-400/10 p-10 ring-1 ring-orange-400/30">
                        <p className="text-[11px] leading-relaxed text-orange-400">
                          <Trans>
                            Current FFmpeg does not include FrameMeld. Install FrameMeld in Video Settings (or switch to
                            Off for crisp original export).
                          </Trans>
                        </p>
                        <div>
                          <button
                            type="button"
                            onClick={() => {
                              setShowExportModal(false);
                              openSettings(SettingsCategory.Video);
                            }}
                            className="cursor-pointer rounded-4 bg-gray-200 px-10 py-4 text-[11px] font-medium text-gray-900 hover:bg-gray-300"
                          >
                            <Trans>Open Video Settings</Trans>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowExportModal(false);
                  openSettings(SettingsCategory.Video);
                }}
                className="cursor-pointer rounded-8 bg-gray-100 px-12 py-8 text-left text-caption text-gray-700 ring-1 ring-gray-300/60 hover:bg-gray-200 hover:text-gray-900"
              >
                <Trans>Change export folder in Settings</Trans>
              </button>
            </div>

            <div className="flex items-center justify-end gap-8 border-t border-t-gray-300/70 pt-12">
              <Button onClick={() => setShowExportModal(false)}>
                <Trans>Cancel</Trans>
              </Button>
              <Button
                variant={ButtonVariant.Primary}
                isDisabled={busy || isExporting || doc.clips.length === 0 || exportBlockedByFrameMeld}
                onClick={() => {
                  setShowExportModal(false);
                  void onExportMontage();
                }}
              >
                <Trans>Start export</Trans>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
