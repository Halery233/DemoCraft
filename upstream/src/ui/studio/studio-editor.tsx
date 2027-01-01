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
import { Popover, PopoverContent, PopoverTrigger } from 'csdm/ui/components/popover/popover';
import { RevealButton } from 'csdm/ui/components/buttons/reveal-button';
import { useWebSocketClient } from 'csdm/ui/hooks/use-web-socket-client';
import { RoutePath } from 'csdm/ui/routes-paths';
import { useSettingsOverlay } from 'csdm/ui/settings/use-settings-overlay';
import { SettingsCategory } from 'csdm/ui/settings/settings-category';
import { SETTINGS_ELEMENT_ID } from 'csdm/ui/shared/element-ids';
import { createTimelineSaver, type SaveState } from './editor/timeline-saver';
import {
  clearUnsavedEdits,
  findUnsavedEdits,
  keepUnsavedEdits,
  releaseSavedEdits,
  stampEdit,
} from './editor/unsaved-edits';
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
  formatTimecode,
  getVideoDuration,
  getTimelineDisplayDuration,
  nextEditorId,
  normalizeDocAudioClips,
  renameEditorProject,
  repackClips,
  reorderClipsInDoc,
  splitAudioClipAtTime,
  splitClipAtPlayhead,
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
  type LiteCutCanvasId,
  type LiteCutFilterId,
  type LiteCutTextPresetId,
  type LiteCutTransitionType,
} from './editor/editor-types';
import { playheadAfterEdit, stepTimelineFrame } from './editor/editor-time';
import { EditorCanvas } from './editor/editor-canvas';
import { EditorMediaPanel } from './editor/editor-media-panel';
import { EditorInspector } from './editor/editor-inspector';
import { EditorTimeline } from './editor/editor-timeline';
import { EditorTooltip } from './editor/editor-tooltip';
import { EditorExportDialog } from './editor/editor-export-dialog';
import { EditorRecovery, type EditorRecoveryState } from './editor/editor-recovery';
import { createPlaybackClock } from './editor/playback-clock';

function getPanelLayout() {
  if (window.innerWidth < 768) return 'overlay';
  return window.innerWidth < 1100 ? 'single' : 'both';
}

function subscribeToLayout(onChange: () => void) {
  window.addEventListener('resize', onChange);
  return () => window.removeEventListener('resize', onChange);
}

const videoExtensions = ['mp4', 'mov', 'mkv', 'avi', 'webm', 'm4v'];
const audioExtensions = ['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg'];

let cachedEditorJobs: LibraryJob[] | undefined;

function prepareDocument(stored: EditorDocument, projectId: string, jobs: LibraryJob[]): EditorDocument {
  // Kill markers come from the recording queues when the project does not have them.
  const markersByPath = new Map<string, StudioMedia['killMarkers']>();
  for (const job of jobs) {
    for (const m of job.media) {
      if (m.kind === 'clip' && m.killMarkers?.length) {
        markersByPath.set(m.path, m.killMarkers);
      }
    }
  }
  return {
    ...stored,
    jobId: projectId,
    clips: repackClips(
      stored.clips.map((c) => ({
        ...c,
        killMarkers: c.killMarkers?.length ? c.killMarkers : (markersByPath.get(c.filePath) ?? []),
      })),
    ),
  };
}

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
  const layout = React.useSyncExternalStore(subscribeToLayout, getPanelLayout);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [panels, setPanels] = useState({ media: true, inspector: true });
  const [compactPanel, setCompactPanel] = useState<'media' | 'inspector' | null | undefined>();
  const singlePanel = compactPanel === undefined ? (layout === 'single' ? 'media' : null) : compactPanel;
  const mediaOpen = layout === 'both' ? panels.media : singlePanel === 'media';
  const inspectorOpen = layout === 'both' ? panels.inspector : singlePanel === 'inspector';
  const togglePanel = (panel: 'media' | 'inspector') => {
    if (layout === 'both') {
      setPanels((current) => ({ ...current, [panel]: !current[panel] }));
    } else {
      setCompactPanel(singlePanel === panel ? null : panel);
    }
  };
  const playButtonRef = useRef<HTMLButtonElement>(null);
  const deleteDialog = useRef<HTMLDialogElement>(null);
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
  const renameInput = useRef<HTMLInputElement>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [error, setError] = useState<React.ReactNode>();
  const [exportSuccessPath, setExportSuccessPath] = useState<string>();
  const [exportSuccessElapsedSec, setExportSuccessElapsedSec] = useState<number>();
  const [liveExportElapsedSec, setLiveExportElapsedSec] = useState<number>(0);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [recovery, setRecovery] = useState<EditorRecoveryState>();
  const currentDoc = useRef<EditorDocument | null>(null);
  const changingProject = useRef(false);
  const [switching, setSwitching] = useState(false);
  const wasExportingRef = useRef(false);
  const exportStartedAtRef = useRef<number | null>(null);
  const saver = useMemo(
    () =>
      createTimelineSaver<EditorDocument>(async (snapshot) => {
        const reply = await client.send({
          name: RendererClientMessageName.StudioSaveTimeline,
          payload: { jobId: snapshot.jobId, document: snapshot as unknown as Record<string, unknown> },
        });
        if (!reply.ok) throw new Error('Timeline save rejected');
        releaseSavedEdits(snapshot);
        setProjects((prev) =>
          prev.map((p) =>
            p.id === snapshot.jobId
              ? {
                  ...p,
                  name: snapshot.name || p.name,
                  clipCount: snapshot.clips.length,
                  durationSec: getTimelineDisplayDuration(snapshot),
                }
              : p,
          ),
        );
      }, setSaveState),
    [client],
  );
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

  const refreshProjects = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const list = await client.send({ name: RendererClientMessageName.StudioListProjects });
        if (signal?.aborted || currentDoc.current?.jobId !== activeProjectId) return;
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
      } catch (err) {
        if (!signal?.aborted && currentDoc.current?.jobId === activeProjectId) setError(String(err));
      }
    },
    [client, activeProjectId],
  );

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
    const controller = new AbortController();
    const poll = async () => {
      await refreshProjects(controller.signal);
      if (!controller.signal.aborted) pollTimer = window.setTimeout(() => void poll(), 600);
    };
    let pollTimer = window.setTimeout(() => void poll(), 600);
    const clockTimer = window.setInterval(() => {
      if (exportStartedAtRef.current !== null) {
        setLiveExportElapsedSec((Date.now() - exportStartedAtRef.current) / 1000);
      }
    }, 500);
    return () => {
      controller.abort();
      window.clearTimeout(pollTimer);
      window.clearInterval(clockTimer);
    };
  }, [isExporting, refreshProjects, activeProject?.elapsedSeconds]);

  const openDocument = useCallback(
    (next: EditorDocument) => {
      currentDoc.current = next;
      setDoc(next);
      setPast([]);
      setFuture([]);
      setSelection({ kind: 'none' });
      setShowCanvasPanel(false);
      clock.set(0);
      setPlayheadSec(0);
      setSeekVersion((v) => v + 1);
      setIsPlaying(false);
      setStandalonePreview(null);
    },
    [clock],
  );

  // Load active project document whenever activeProjectId changes
  useEffect(() => {
    if (!activeProjectId || recovery) return;
    if (doc?.jobId === activeProjectId) return;
    let cancelled = false;
    void (async () => {
      try {
        const result = await client.send({
          name: RendererClientMessageName.StudioLoadTimeline,
          payload: activeProjectId,
        });
        if (cancelled) return;
        const kept = result.status === 'missing' ? undefined : result;
        const stored = (kept?.status === 'ready' ? kept.document : kept?.backup) as EditorDocument | undefined;
        if (!kept || (stored && stored.version !== 1)) {
          setError(<Trans>An error occurred</Trans>);
          return;
        }
        const edits = findUnsavedEdits(activeProjectId, stored);
        if (kept.status === 'damaged') {
          setRecovery({ kind: 'damaged', version: edits ?? stored, edits });
        } else if (stored && edits) {
          setRecovery({ kind: 'unsaved', saved: stored, edits });
        } else if (stored) {
          openDocument(prepareDocument(stored, activeProjectId, jobs));
        }
      } catch (err) {
        if (!cancelled) setError(String(err));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeProjectId, client, doc?.jobId, jobs, openDocument, recovery]);

  useEffect(
    () => () => {
      void saver.flush();
    },
    [saver],
  );

  const applyEdit = useCallback(
    (next: EditorDocument) => {
      const end = getTimelineDisplayDuration(next);
      const now = clock.get();
      const previousEnd = now === end && currentDoc.current ? getTimelineDisplayDuration(currentDoc.current) : end;
      const position = playheadAfterEdit(now, previousEnd, end, next.output.fps);
      if (position !== now) {
        clock.set(position);
        setPlayheadSec(position);
        setSeekVersion((v) => v + 1);
        setIsPlaying(false);
      }
      const edited = stampEdit(next, currentDoc.current);
      currentDoc.current = edited;
      setDoc(edited);
      keepUnsavedEdits(edited);
      saver.schedule(edited);
    },
    [saver, clock],
  );

  const commitDoc = useCallback(
    (updater: (current: EditorDocument) => EditorDocument, recordHistory = true) => {
      const current = currentDoc.current;
      if (!current || current.jobId !== activeProjectId || changingProject.current) return;
      const next = updater(current);
      if (next === current || next.jobId !== current.jobId) return;
      if (recordHistory) {
        setPast((prev) => [...prev.slice(-39), current]);
        setFuture([]);
      }
      applyEdit(next);
    },
    [activeProjectId, applyEdit],
  );

  useEffect(() => {
    if (!isRenamingProject) return;
    // Wait for the popover to return focus to its trigger before starting inline editing.
    const frame = requestAnimationFrame(() => {
      renameInput.current?.focus();
      renameInput.current?.select();
    });
    return () => cancelAnimationFrame(frame);
  }, [isRenamingProject]);

  const commitRenameProject = useCallback(() => {
    setIsRenamingProject(false);
    commitDoc((current) => renameEditorProject(current, renameDraft.trim()));
  }, [renameDraft, commitDoc]);

  const afterSave = useCallback(
    async (action: () => void | Promise<void>) => {
      if (changingProject.current || busy || isImporting) return;
      if (isRenamingProject) commitRenameProject();
      changingProject.current = true;
      setSwitching(true);
      try {
        if (await saver.flush()) await action();
      } finally {
        changingProject.current = false;
        setSwitching(false);
      }
    },
    [busy, isImporting, saver, isRenamingProject, commitRenameProject],
  );

  const selectProject = useCallback(
    (id: string) => {
      currentDoc.current = null;
      wasExportingRef.current = false;
      exportStartedAtRef.current = null;
      setLiveExportElapsedSec(0);
      setDoc(null);
      setRecovery(undefined);
      setSaveState('idle');
      setActiveProjectId(id);
      setParams({ project: id }, { replace: true });
      setExportSuccessPath(undefined);
      setError(undefined);
    },
    [setParams],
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
      selectProject(created.id);
    } catch (err) {
      setError(String(err));
    }
  }, [client, projects.length, selectProject, t]);

  const handleDeleteCurrentProject = useCallback(async () => {
    if (!activeProjectId || isExporting) return;
    try {
      const res = await client.send({
        name: RendererClientMessageName.StudioDeleteProject,
        payload: activeProjectId,
      });
      if (!res.ok) return;
      clearUnsavedEdits(activeProjectId);
      const remaining = projects.filter((p) => p.id !== activeProjectId);
      if (remaining.length > 0) {
        setProjects(remaining);
        selectProject(remaining[0].id);
      } else {
        const defaultName = t`Untitled project 1`;
        const blank = createBlankDocument('', defaultName);
        const created = await client.send({
          name: RendererClientMessageName.StudioCreateProject,
          payload: { name: defaultName, document: blank as unknown as Record<string, unknown> },
        });
        setProjects([created.summary]);
        selectProject(created.id);
      }
    } catch (err) {
      setError(String(err));
    }
  }, [activeProjectId, isExporting, client, projects, selectProject, t]);

  const recoverProject = async () => {
    if (!activeProjectId || !recovery) return;
    if (recovery.kind === 'unsaved') {
      const saved = prepareDocument(recovery.saved, activeProjectId, jobs);
      openDocument(saved);
      // The saved version stays one undo away.
      setPast([saved]);
      applyEdit(prepareDocument(recovery.edits, activeProjectId, jobs));
      setRecovery(undefined);
      return;
    }
    const reply = await client.send({
      name: RendererClientMessageName.StudioRestoreTimeline,
      payload: { jobId: activeProjectId, document: recovery.edits as unknown as Record<string, unknown> | undefined },
    });
    if (!reply.ok) {
      setError(<Trans>The project could not be restored.</Trans>);
      return;
    }
    setProjects((prev) => prev.map((p) => (p.id === activeProjectId ? { ...p, damaged: false } : p)));
    setError(undefined);
    setRecovery(undefined);
  };

  const discardUnsavedEdits = () => {
    if (!activeProjectId || recovery?.kind !== 'unsaved') return;
    clearUnsavedEdits(activeProjectId);
    openDocument(prepareDocument(recovery.saved, activeProjectId, jobs));
    setRecovery(undefined);
  };

  const openAnotherProject = async () => {
    const other = projects.find((p) => p.id !== activeProjectId && !p.damaged);
    if (other) selectProject(other.id);
    else await handleCreateProject();
  };

  const runRecovery = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  const restoreEdit = useCallback(
    (snapshot: EditorDocument) => {
      applyEdit(snapshot);
      // The selection may refer to content removed by this history step.
      setSelection((selected) => {
        switch (selected.kind) {
          case 'clip':
            if (snapshot.clips.some((clip) => clip.id === selected.id)) return selected;
            break;
          case 'overlay':
            if (snapshot.overlays.some((overlay) => overlay.id === selected.id)) return selected;
            break;
          case 'transition':
            if (
              snapshot.transitions.some(
                (tr) => tr.fromClipId === selected.fromClipId && tr.toClipId === selected.toClipId,
              )
            )
              return selected;
            break;
          case 'bgm':
            if (normalizeDocAudioClips(snapshot).some((clip) => !selected.id || clip.id === selected.id))
              return selected;
            break;
          case 'none':
            return selected;
        }
        return { kind: 'none' };
      });
    },
    [applyEdit],
  );

  const undo = useCallback(() => {
    const previous = past.at(-1);
    if (!previous || !doc || changingProject.current || previous.jobId !== doc.jobId) return;
    setFuture((f) => [doc, ...f.slice(0, 39)]);
    restoreEdit(previous);
    setPast(past.slice(0, -1));
  }, [doc, past, restoreEdit]);

  const redo = useCallback(() => {
    const next = future[0];
    if (!next || !doc || changingProject.current || next.jobId !== doc.jobId) return;
    setPast((p) => [...p.slice(-39), doc]);
    restoreEdit(next);
    setFuture(future.slice(1));
  }, [doc, future, restoreEdit]);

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
    (id: string, trimIn: number, trimOut: number, recordHistory: boolean) => {
      commitDoc((current) => {
        const clips = repackClips(current.clips.map((c) => (c.id === id ? { ...c, trimIn, trimOut } : c)));
        return { ...current, clips };
      }, recordHistory);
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
    (targetSec: number, preferredTrack?: 'video' | 'audio', audioId?: string) => {
      if (!doc) return;
      const safeSec = Math.round(targetSec * 1000) / 1000;
      const selectedAudioId = audioId ?? (selection.kind === 'bgm' ? selection.id : undefined);

      const splitAudio =
        preferredTrack === 'audio' ||
        (!preferredTrack &&
          (selection.kind === 'bgm' || (!canSplitClipAtTime(doc, safeSec) && canSplitAudioClipAtTime(doc, safeSec))));

      if (splitAudio) {
        const { doc: next, newAudioClipId } = splitAudioClipAtTime(doc, safeSec, selectedAudioId);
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

      if (!splitAudio) {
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
      const safeSec = Math.round(targetSec * 1000) / 1000;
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
      const liveSec = Math.round(clock.get() * 1000) / 1000;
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
    (id: string, timelineStart: number, duration: number, recordHistory: boolean) => {
      commitDoc(
        (current) => ({
          ...current,
          overlays: current.overlays.map((o) => (o.id === id ? { ...o, timelineStart, duration } : o)),
        }),
        recordHistory,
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
        const videoEnd = getVideoDuration(current);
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
            return { ...clip, trimOut: Math.round(maxTrimOut * 1000) / 1000 };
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
      /* oxlint-enable lingui/no-unlocalized-strings */
      const supported = filePaths.filter((p) => {
        const dot = p.lastIndexOf('.');
        if (dot === -1) return false;
        const ext = p.slice(dot + 1).toLowerCase();
        return videoExtensions.includes(ext) || audioExtensions.includes(ext);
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
          const ext = filePath.slice(dot + 1).toLowerCase();
          const info = await client.send({
            name: RendererClientMessageName.StudioProbeMedia,
            payload: filePath,
          });
          if (!info.ok || !info.path || !info.durationSec) continue;
          if (audioExtensions.includes(ext) || info.kind === 'audio') {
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

  const onImportLocalMedia = useCallback(async () => {
    const result = await window.csdm.showOpenDialog({
      properties: ['openFile', 'multiSelections'],
      /* oxlint-disable lingui/no-unlocalized-strings */
      filters: [{ name: t`Media`, extensions: [...videoExtensions, ...audioExtensions] }],
      /* oxlint-enable lingui/no-unlocalized-strings */
    });
    if (result.canceled || result.filePaths.length === 0) return;
    await onImportLocalFiles(result.filePaths);
  }, [onImportLocalFiles, t]);

  const onImportLocalBgm = useCallback(async () => {
    const result = await window.csdm.showOpenDialog({
      properties: ['openFile'],
      /* oxlint-disable lingui/no-unlocalized-strings */
      filters: [{ name: 'Audio', extensions: audioExtensions }],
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

  const cancelExport = async () => {
    if (!activeProjectId || !isExporting || busy) return;
    setBusy(true);
    try {
      const result = await client.send({
        name: RendererClientMessageName.StudioControl,
        payload: { id: activeProjectId, action: 'cancel' },
      });
      if (!result.accepted) setError(<Trans>The recording service could not perform this action.</Trans>);
      await refreshProjects();
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  const onExportMontage = useCallback(
    async (output: EditorOutputConfig) => {
      if (
        !activeProjectId ||
        !doc ||
        doc.clips.length === 0 ||
        busy ||
        isExporting ||
        changingProject.current ||
        isImporting
      )
        return;
      setBusy(true);
      setError(undefined);
      setExportSuccessPath(undefined);
      setExportSuccessElapsedSec(undefined);
      setLiveExportElapsedSec(0);
      setIsPlaying(false);
      try {
        const cleanBaseName = output.filename;
        const syncedDoc: EditorDocument = {
          ...doc,
          name: cleanBaseName,
          output: {
            ...output,
            format: output.format ?? 'mp4',
          },
        };
        applyEdit(syncedDoc);
        if (!(await saver.flush())) return;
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
    },
    [activeProjectId, doc, busy, isExporting, client, refreshProjects, applyEdit, saver, isImporting],
  );

  const stepPreview = useCallback(
    (direction: -1 | 1, bySecond = false) => {
      if (!doc || standalonePreview) return;
      const end = getTimelineDisplayDuration(doc);
      const now = clock.get();
      setIsPlaying(false);
      handleSeek(
        bySecond ? Math.max(0, Math.min(end, now + direction)) : stepTimelineFrame(now, direction, doc.output.fps, end),
      );
    },
    [doc, standalonePreview, clock, handleSeek],
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        actionsOpen ||
        document.getElementById(SETTINGS_ELEMENT_ID) ||
        deleteDialog.current?.open ||
        busy ||
        switching
      )
        return;
      if (showExportModal) {
        if (event.key === 'Escape') setShowExportModal(false);
        return;
      }
      const target = event.target as HTMLElement | null;
      const isTyping =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (isTyping || target?.isContentEditable || target?.closest('[role="slider"]')) return;

      if (standalonePreview) {
        if (event.code === 'Space') {
          event.preventDefault();
          if (!event.repeat) playButtonRef.current?.click();
        } else if (event.key === 'Escape') {
          setStandalonePreview(null);
        }
        return;
      }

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
        if (!event.repeat) handleTogglePlay();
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
        stepPreview(event.key === 'ArrowLeft' ? -1 : 1, event.shiftKey);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    undo,
    redo,
    onSplitAtTime,
    onDeleteSelected,
    handleTogglePlay,
    standalonePreview,
    stepPreview,
    clock,
    showExportModal,
    actionsOpen,
    busy,
    switching,
  ]);

  if (recovery && activeProjectId) {
    return (
      <EditorRecovery
        key={activeProjectId}
        name={activeProject?.name ?? ''}
        recovery={recovery}
        isBusy={busy}
        error={error}
        onRecover={() => void runRecovery(recoverProject)}
        onDiscardEdits={discardUnsavedEdits}
        onOpenAnother={() => void runRecovery(openAnotherProject)}
        onDelete={() => void runRecovery(handleDeleteCurrentProject)}
        onBack={() => void navigate(RoutePath.Studio)}
      />
    );
  }

  if (!doc || !activeProjectId || doc.jobId !== activeProjectId) {
    if (error) {
      return (
        <div role="alert" className="flex h-full items-center justify-center gap-12 text-caption text-red-400">
          {error}
          <Button onClick={() => void navigate(RoutePath.Studio)}>
            <Trans>Back</Trans>
          </Button>
        </div>
      );
    }
    return (
      <div className="flex h-full items-center justify-center bg-gray-50 text-caption text-gray-500">
        <Trans>Loading edit workstation...</Trans>
      </div>
    );
  }

  const canvasSettings = (showCanvasPanel || doc.clips.length === 0) && selection.kind === 'none';
  const timelineDuration = getTimelineDisplayDuration(doc);

  return (
    <div inert={switching || busy} className="isolate flex size-full flex-col overflow-auto bg-gray-50">
      <header className="flex h-48 shrink-0 items-center justify-between gap-12 overflow-x-auto border-b border-gray-300 bg-gray-75 px-12 whitespace-nowrap max-md:gap-4 max-md:px-4">
        <div className="flex min-w-0 items-center gap-8 max-md:gap-2">
          <button
            type="button"
            disabled={busy || isImporting}
            onClick={() => void afterSave(() => navigate(RoutePath.Studio))}
            className="flex h-28 shrink-0 cursor-pointer items-center gap-4 rounded-4 px-8 text-caption text-gray-700 transition-colors hover:bg-gray-200/70 hover:text-gray-900"
          >
            <svg viewBox="0 0 20 20" className="size-16 fill-none" aria-hidden="true">
              <path
                d="M12.5 5.5L8 10L12.5 14.5"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="max-md:sr-only">
              <Trans>Back</Trans>
            </span>
          </button>

          <div className="h-16 w-px shrink-0 bg-gray-300/80" />

          {isRenamingProject ? (
            <input
              type="text"
              ref={renameInput}
              aria-label={t`Rename project`}
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
              onBlur={commitRenameProject}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitRenameProject();
                if (e.key === 'Escape') setIsRenamingProject(false);
              }}
              className="h-28 w-[220px] min-w-48 rounded-4 bg-gray-100 px-8 text-caption text-gray-900 ring-1 ring-blue-500 focus:outline-hidden"
            />
          ) : (
            <select
              value={activeProjectId}
              disabled={busy || isImporting}
              onChange={(e) => {
                const nextId = e.target.value;
                void afterSave(() => selectProject(nextId));
              }}
              className="h-32 max-w-[240px] min-w-48 cursor-pointer rounded-6 bg-gray-100 px-8 text-caption font-medium text-gray-900 ring-1 ring-gray-300 hover:ring-gray-400"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.damaged ? `${p.name} (${t`Damaged`})` : p.name}
                </option>
              ))}
            </select>
          )}

          <EditorTooltip label={<Trans>New blank project</Trans>} placement="bottom">
            <button
              type="button"
              disabled={busy || isImporting}
              onClick={() => void afterSave(handleCreateProject)}
              className="flex h-32 shrink-0 cursor-pointer items-center gap-4 rounded-6 bg-gray-100 px-10 text-caption text-gray-800 transition-colors hover:bg-gray-200 hover:text-gray-900"
            >
              <svg viewBox="0 0 16 16" className="size-12 fill-none" aria-hidden="true">
                <path d="M8 3.5V12.5M3.5 8H12.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
              <span className="max-md:sr-only">
                <Trans>New project</Trans>
              </span>
            </button>
          </EditorTooltip>

          <Popover open={actionsOpen} onOpenChange={setActionsOpen} placement="bottom-start">
            <PopoverTrigger asChild={true}>
              <button
                type="button"
                aria-label={t`More actions`}
                title={t`More actions`}
                disabled={busy || isImporting}
                onClick={() => setActionsOpen(!actionsOpen)}
                onKeyDown={(event) => {
                  if (event.code === 'Space') event.stopPropagation();
                }}
                className="flex size-32 shrink-0 cursor-pointer items-center justify-center rounded-6 text-gray-800 hover:bg-gray-200 aria-expanded:bg-gray-200"
              >
                <svg viewBox="0 0 20 20" className="size-20 fill-current" aria-hidden="true">
                  <circle cx="4" cy="10" r="1.5" />
                  <circle cx="10" cy="10" r="1.5" />
                  <circle cx="16" cy="10" r="1.5" />
                </svg>
              </button>
            </PopoverTrigger>
            <PopoverContent
              aria-label={t`More actions`}
              className="z-50 flex flex-col gap-2 rounded-8 border border-gray-300 bg-gray-75 p-4 shadow-lg"
            >
              <button
                type="button"
                className="flex min-h-32 cursor-pointer items-center gap-8 rounded-6 px-12 py-4 text-left text-caption text-gray-800 hover:bg-gray-200 disabled:cursor-default disabled:opacity-40"
                onClick={() => {
                  setActionsOpen(false);
                  setRenameDraft(doc.name || activeProject?.name || '');
                  setIsRenamingProject(true);
                }}
              >
                <svg viewBox="0 0 20 20" className="size-16 fill-none" aria-hidden="true">
                  <path d="m13 3 4 4-10 10H3v-4z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                </svg>
                <Trans>Rename project</Trans>
              </button>
              <button
                type="button"
                title={t`Clear timeline`}
                disabled={
                  doc.clips.length === 0 && doc.overlays.length === 0 && normalizeDocAudioClips(doc).length === 0
                }
                onClick={() => {
                  setActionsOpen(false);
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
                className="flex min-h-32 cursor-pointer items-center gap-8 rounded-6 px-12 py-4 text-left text-caption text-gray-800 hover:bg-gray-200 disabled:cursor-default disabled:opacity-40"
              >
                <svg
                  viewBox="0 0 20 20"
                  className="size-16 fill-none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M3 5h14M3 10h8M3 15h8M14 11l4 4m-4 0 4-4" />
                </svg>
                <span>
                  <Trans>Clear timeline</Trans>
                </span>
              </button>

              <div className="my-2 h-px bg-gray-300" />
              <button
                type="button"
                disabled={isExporting || busy || isImporting}
                onClick={() => {
                  setActionsOpen(false);
                  setIsPlaying(false);
                  deleteDialog.current?.showModal();
                }}
                className="flex min-h-32 cursor-pointer items-center gap-8 rounded-6 px-12 py-4 text-left text-caption text-red-700 hover:bg-red-600/10 disabled:opacity-40 dark:text-red-400"
              >
                <svg viewBox="0 0 20 20" className="size-16 fill-none" aria-hidden="true">
                  <path
                    d="M3 5h14M8 5V3h4v2M5 7l1 10h8l1-10"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <Trans>Delete project</Trans>
              </button>
            </PopoverContent>
          </Popover>

          <span className="hidden border-l border-gray-300 pl-12 text-caption text-gray-700 tabular-nums lg:inline">
            {doc.clips.length} <Trans>clips</Trans> · {formatTimecode(timelineDuration)}
          </span>
          {saveState === 'saving' && (
            <span className="text-caption text-gray-700">
              <Trans>Saving...</Trans>
            </span>
          )}
          {saveState === 'failed' && (
            <span role="alert" className="flex items-center gap-4 text-caption text-red-400">
              <Trans>Unsaved</Trans>
              <button type="button" className="cursor-pointer underline" onClick={() => void saver.flush()}>
                <Trans context="Button">Retry</Trans>
              </button>
            </span>
          )}
          {saveState === 'saved' && (
            <span className="text-caption text-gray-700">
              <Trans>Saved</Trans>
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-8 max-md:gap-2">
          <button
            type="button"
            title={t`Output folder`}
            onClick={() => openSettings(SettingsCategory.Video)}
            className="flex h-32 cursor-pointer items-center gap-8 rounded-6 px-8 text-caption text-gray-700 transition-colors hover:bg-gray-200/70 hover:text-gray-900"
          >
            <svg
              viewBox="0 0 20 20"
              className="size-16 fill-none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M2 5h6l2 2h8v9H2z" />
            </svg>
            <span className="max-md:sr-only">
              <Trans>Output folder</Trans>
            </span>
          </button>

          <button
            type="button"
            className="dark:hover:bg-blue-300 flex h-32 cursor-pointer items-center gap-8 rounded-8 bg-blue-700 px-16 text-caption font-semibold text-white transition-colors hover:bg-blue-600 disabled:cursor-default disabled:opacity-40 max-md:px-8 dark:bg-blue-400 dark:text-black"
            disabled={busy || isImporting || isExporting || doc.clips.length === 0}
            onClick={() => {
              setIsPlaying(false);
              void refreshConfig();
              setShowExportModal(true);
            }}
          >
            <svg
              viewBox="0 0 20 20"
              className="size-16 fill-none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M10 12V2m-4 4 4-4 4 4M3 11v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5" />
            </svg>
            {isExporting ? <Trans>Exporting {exportProgress}%...</Trans> : <Trans>Export video</Trans>}
          </button>
        </div>
      </header>

      <dialog
        ref={deleteDialog}
        aria-label={t`Delete project`}
        className="m-auto rounded-12 bg-gray-75 p-20 text-gray-900 shadow-lg ring-1 ring-gray-300 backdrop:bg-black/60"
      >
        <h3 className="text-body-strong">
          <Trans>Delete project</Trans>
        </h3>
        <p className="my-16 max-w-300 text-caption wrap-anywhere text-gray-800">{doc.name || activeProject?.name}</p>
        <div className="flex justify-end gap-8">
          <Button onClick={() => deleteDialog.current?.close()}>
            <Trans context="Button">Cancel</Trans>
          </Button>
          <Button
            variant={ButtonVariant.Danger}
            isDisabled={isExporting || isImporting}
            onClick={() => {
              deleteDialog.current?.close();
              void afterSave(handleDeleteCurrentProject);
            }}
          >
            <Trans>Confirm delete</Trans>
          </Button>
        </div>
      </dialog>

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
          <button
            type="button"
            disabled={busy || activeProject?.phase === 'cancelling'}
            onClick={() => void cancelExport()}
            className="shrink-0 cursor-pointer rounded-4 px-8 py-2 text-caption text-gray-800 hover:bg-gray-200 disabled:opacity-60"
          >
            {activeProject?.phase === 'cancelling' ? <Trans>Cancelling</Trans> : <Trans context="Button">Cancel</Trans>}
          </button>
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
              onClick={() => {
                setIsPlaying(false);
                setPlayheadSec(clock.get());
                setStandalonePreview({
                  path: exportSuccessPath,
                  name: exportSuccessPath.split(/[/\\]/).pop() || 'export.mp4',
                });
              }}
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
      <div className="relative m-8 flex min-h-editor-stage flex-1 gap-8 overflow-hidden max-md:m-4">
        <div
          className={clsx(
            !mediaOpen && 'hidden',
            layout === 'overlay' && 'absolute top-40 bottom-0 left-0 z-20 shadow-lg',
          )}
        >
          <EditorMediaPanel
            key={activeProjectId}
            jobs={jobs}
            doc={doc}
            selection={selection}
            isImporting={isImporting}
            onAddRecordedClip={onAddRecordedClip}
            onAddExternalVideo={onAddExternalVideo}
            onImportLocalMedia={() => void onImportLocalMedia()}
            onImportLocalBgm={() => void onImportLocalBgm()}
            onDropLocalFiles={(paths) => void onImportLocalFiles(paths)}
            onDeleteAudioClip={onDeleteAudioClip}
            onSelectAudioClip={(id) => setSelection({ kind: 'bgm', id })}
            onAddTextPreset={onAddTextPreset}
            onGenerateKillCaptions={onGenerateKillCaptions}
            onApplyTransition={onApplyTransitionFromPanel}
            onApplyFilter={onApplyFilterFromPanel}
          />
        </div>
        <EditorCanvas
          mediaOpen={mediaOpen}
          inspectorOpen={inspectorOpen}
          onTogglePanel={togglePanel}
          isImporting={isImporting}
          onImportLocalMedia={onImportLocalMedia}
          onDropLocalFiles={onImportLocalFiles}
          onDropPanelMedia={onDropPanelMedia}
          doc={doc}
          clock={clock}
          playheadSec={playheadSec}
          seekVersion={seekVersion}
          isPlaying={isPlaying}
          selection={selection}
          standalonePreview={standalonePreview}
          isCanvasPanelOpen={canvasSettings && inspectorOpen}
          onToggleCanvasPanel={() => {
            if (!inspectorOpen) togglePanel('inspector');
            if (canvasSettings && inspectorOpen && doc.clips.length === 0) {
              togglePanel('inspector');
            } else if (canvasSettings && inspectorOpen) {
              setShowCanvasPanel(false);
            } else {
              setSelection({ kind: 'none' });
              setShowCanvasPanel(true);
            }
          }}
          onExitStandalonePreview={() => setStandalonePreview(null)}
          onStepFrame={stepPreview}
          onSeek={(sec) => {
            setIsPlaying(false);
            handleSeek(sec);
          }}
          onSyncPlayhead={handleSyncPlayhead}
          playButtonRef={playButtonRef}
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

        <div
          className={clsx(
            !inspectorOpen && 'hidden',
            layout === 'overlay' && 'absolute top-40 right-0 bottom-0 z-20 shadow-lg',
          )}
        >
          <EditorInspector
            doc={doc}
            selection={selection}
            showCanvasPanel={canvasSettings}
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
      </div>

      {/* Bottom full-width multi-track timeline */}
      <EditorTimeline
        key={activeProjectId}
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

      {showExportModal && (
        <EditorExportDialog
          doc={doc}
          config={studioConfig}
          disabled={busy || isExporting || isImporting || doc.clips.length === 0}
          onClose={() => setShowExportModal(false)}
          onSettings={() => {
            setShowExportModal(false);
            openSettings(SettingsCategory.Video);
          }}
          onExport={(output) => {
            setShowExportModal(false);
            void onExportMontage(output);
          }}
        />
      )}
    </div>
  );
}
