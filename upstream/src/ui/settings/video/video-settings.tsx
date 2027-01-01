import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Trans, useLingui } from '@lingui/react/macro';
import clsx from 'clsx';
import type {
  FfmpegInstallEdition,
  FfmpegInstallState,
  StudioCalibrateObsResult,
  StudioConfig,
  StudioEnvCheck,
  StudioTestObsResult,
} from 'csdm/server/handlers/renderer-process/video/studio-handler';
import { RendererClientMessageName } from 'csdm/server/messages/renderer-client-message-name';
import { Button, ButtonVariant } from 'csdm/ui/components/buttons/button';
import { useWebSocketClient } from 'csdm/ui/hooks/use-web-socket-client';

function formatMegabytes(bytes: number): string {
  /* oxlint-disable lingui/no-unlocalized-strings */
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  /* oxlint-enable lingui/no-unlocalized-strings */
}

function isInstallPhaseActive(phase: FfmpegInstallState['phase'] | undefined): boolean {
  return phase === 'resolving' || phase === 'downloading' || phase === 'extracting';
}

function StepStatus({ ready }: { ready: boolean }) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-4 rounded-full px-8 py-2 text-caption',
        ready ? 'bg-green-400/15 text-green-700' : 'bg-orange-400/15 text-orange-700',
      )}
    >
      <span className={clsx('size-8 rounded-full', ready ? 'bg-green-500' : 'bg-orange-500')} />
      {ready ? <Trans>Ready</Trans> : <Trans>Needs setup</Trans>}
    </span>
  );
}

export function VideoSettings() {
  const client = useWebSocketClient();
  const { t } = useLingui();
  const [config, setConfig] = useState<StudioConfig>();
  const [env, setEnv] = useState<StudioEnvCheck>();
  const [obsPassword, setObsPassword] = useState('');
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [testingObs, setTestingObs] = useState(false);
  const [obsResult, setObsResult] = useState<StudioTestObsResult>();
  const [calibratingObs, setCalibratingObs] = useState(false);
  const [calibrateResult, setCalibrateResult] = useState<StudioCalibrateObsResult>();
  const [installState, setInstallState] = useState<FfmpegInstallState>({
    phase: 'idle',
    percent: 0,
    downloadedBytes: 0,
    totalBytes: 0,
    route: '',
  });
  const [showDownloadMenu, setShowDownloadMenu] = useState(false);
  const [ffmpegNotice, setFfmpegNotice] = useState<{ ok: boolean; message: React.ReactNode }>();
  const [error, setError] = useState<React.ReactNode>();

  const downloadMenuRef = useRef<HTMLDivElement | null>(null);
  const wasInstallingRef = useRef(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const saveSeqRef = useRef(0);
  const latestConfigRef = useRef<StudioConfig | undefined>(undefined);
  const latestPasswordRef = useRef('');
  const pendingSave = useRef<(() => void) | undefined>(undefined);

  useEffect(() => {
    latestConfigRef.current = config;
    latestPasswordRef.current = obsPassword;
  }, [config, obsPassword]);

  // Close FFmpeg submenu on outside click
  useEffect(() => {
    if (!showDownloadMenu) return;
    const onPointerDown = (event: MouseEvent) => {
      if (downloadMenuRef.current && !downloadMenuRef.current.contains(event.target as Node)) {
        setShowDownloadMenu(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [showDownloadMenu]);

  const loadAll = useCallback(async () => {
    try {
      const [cfg, check] = await Promise.all([
        client.send({ name: RendererClientMessageName.StudioGetConfig }),
        client.send({ name: RendererClientMessageName.StudioEnvCheck }),
      ]);
      setConfig(cfg);
      setEnv(check);
    } catch {
      setError(<Trans>Could not load Studio recording configuration.</Trans>);
    }
  }, [client]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [cfg, check, st] = await Promise.all([
          client.send({ name: RendererClientMessageName.StudioGetConfig }),
          client.send({ name: RendererClientMessageName.StudioEnvCheck }),
          client.send({ name: RendererClientMessageName.StudioGetFfmpegInstallState }),
        ]);
        if (active) {
          setConfig(cfg);
          setEnv(check);
          setInstallState(st);
          wasInstallingRef.current = isInstallPhaseActive(st.phase);
        }
      } catch {
        if (active) setError(<Trans>Could not load Studio recording configuration.</Trans>);
      }
    })();
    return () => {
      active = false;
    };
  }, [client]);

  const isInstalling = isInstallPhaseActive(installState.phase);

  // Poll live download progress while active
  useEffect(() => {
    if (!isInstalling) return;
    wasInstallingRef.current = true;
    let active = true;
    const timer = window.setInterval(() => {
      void (async () => {
        try {
          const st = await client.send({ name: RendererClientMessageName.StudioGetFfmpegInstallState });
          if (!active) return;
          setInstallState(st);
          if (wasInstallingRef.current && !isInstallPhaseActive(st.phase)) {
            wasInstallingRef.current = false;
            if (st.phase === 'completed') {
              await loadAll();
              setSaveState('saved');
              const installedVersion = st.version;
              setFfmpegNotice({
                ok: true,
                message:
                  st.edition === 'framemeld' ? (
                    installedVersion ? (
                      <Trans>FrameMeld FFmpeg {installedVersion} installed and configured automatically.</Trans>
                    ) : (
                      <Trans>FrameMeld FFmpeg installed and configured automatically.</Trans>
                    )
                  ) : (
                    <Trans>Standard FFmpeg installed and configured automatically.</Trans>
                  ),
              });
            } else if (st.phase === 'cancelled') {
              setFfmpegNotice({
                ok: false,
                message: <Trans>FFmpeg download cancelled.</Trans>,
              });
            } else if (st.phase === 'error') {
              setFfmpegNotice({
                ok: false,
                message:
                  st.edition === 'framemeld' ? (
                    <Trans>
                      FrameMeld download failed. Check your network, retry, or use the manual download link below.
                    </Trans>
                  ) : (
                    <Trans>FFmpeg download failed. Check your network or select ffmpeg.exe manually.</Trans>
                  ),
              });
            }
          }
        } catch {
          // Ignore transient poll error
        }
      })();
    }, 350);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [isInstalling, client, loadAll]);

  const persistNow = useCallback(
    async (nextConfig: StudioConfig, nextPassword?: string) => {
      pendingSave.current = undefined;
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = undefined;
      }
      const seq = ++saveSeqRef.current;
      setSaveState('saving');
      setError(undefined);
      try {
        const passwordToSave = nextPassword ?? latestPasswordRef.current;
        const updated = await client.send({
          name: RendererClientMessageName.StudioSaveConfig,
          payload: {
            cs2Path: nextConfig.cs2Path,
            cs2ExtraLaunchArgs: nextConfig.cs2ExtraLaunchArgs,
            ffmpegPath: nextConfig.ffmpegPath,
            montageEncoder: nextConfig.montageEncoder,
            recordingOutputDir: nextConfig.recordingOutputDir,
            montageExportDir: nextConfig.montageExportDir,
            obsPath: nextConfig.obsPath,
            obsHost: nextConfig.obsHost,
            obsPort: nextConfig.obsPort,
            obsPassword: passwordToSave || undefined,
            obsGameScene: nextConfig.obsGameScene,
            obsBlackScene: nextConfig.obsBlackScene,
          },
        });
        const check = await client.send({ name: RendererClientMessageName.StudioEnvCheck });
        if (seq !== saveSeqRef.current) return;
        // Preserve any text typed while request was in flight, but always update probed capability flags
        setConfig((current) =>
          current
            ? {
                ...current,
                framemeldAvailable: updated.framemeldAvailable,
                framemeldVersion: updated.framemeldVersion,
                framemeldSharpenAvailable: updated.framemeldSharpenAvailable,
                hasObsPassword: updated.hasObsPassword,
                obsVerified: updated.obsVerified,
              }
            : updated,
        );
        if (passwordToSave && passwordToSave === latestPasswordRef.current) {
          setObsPassword('');
        }
        setEnv(check);
        setSaveState('saved');
      } catch {
        if (seq === saveSeqRef.current) {
          setError(<Trans>Could not save Studio recording configuration.</Trans>);
          setSaveState('idle');
        }
      }
    },
    [client],
  );

  useEffect(() => {
    const flush = () => pendingSave.current?.();
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, []);

  const scheduleAutoSave = useCallback(
    (nextConfig: StudioConfig, nextPassword?: string) => {
      saveSeqRef.current++;
      setSaveState('saving');
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
      pendingSave.current = () => {
        void persistNow(nextConfig, nextPassword);
      };
      saveTimerRef.current = setTimeout(pendingSave.current, 450);
    },
    [persistNow],
  );

  const updateField = (patch: Partial<StudioConfig>, immediate = false) => {
    if (!config) return;
    const next = { ...config, ...patch };
    latestConfigRef.current = next;
    setConfig(next);
    if (immediate) {
      void persistNow(next);
    } else {
      scheduleAutoSave(next);
    }
  };

  const flushOnBlur = () => {
    if (saveTimerRef.current && latestConfigRef.current) {
      void persistNow(latestConfigRef.current, latestPasswordRef.current);
    }
  };

  const browseFile = async (title: string, onSelect: (filePath: string) => void) => {
    const result = await window.csdm.showOpenDialog({
      title,
      properties: ['openFile'],
      filters: [{ name: t`Executable`, extensions: ['exe'] }],
    });
    if (!result.canceled && result.filePaths[0]) {
      onSelect(result.filePaths[0]);
    }
  };

  const browseFolder = async (title: string, onSelect: (folderPath: string) => void) => {
    const result = await window.csdm.showOpenDialog({
      title,
      properties: ['openDirectory'],
    });
    if (!result.canceled && result.filePaths[0]) {
      onSelect(result.filePaths[0]);
    }
  };

  const handleTestObs = async () => {
    if (!config || testingObs) return;
    setTestingObs(true);
    setObsResult(undefined);
    try {
      const result = await client.send({
        name: RendererClientMessageName.StudioTestObs,
        payload: { obsHost: config.obsHost, obsPort: config.obsPort },
      });
      setObsResult(result);
    } catch {
      setObsResult({ ok: false, address: `${config.obsHost}:${config.obsPort}` });
    } finally {
      setTestingObs(false);
    }
  };

  const handleStartInstall = async (edition: FfmpegInstallEdition) => {
    if (isInstalling) return;
    setShowDownloadMenu(false);
    setFfmpegNotice(undefined);
    try {
      const res = await client.send({
        name: RendererClientMessageName.StudioStartFfmpegInstall,
        payload: edition,
      });
      setInstallState(res.state);
      wasInstallingRef.current = isInstallPhaseActive(res.state.phase);
    } catch {
      setFfmpegNotice({
        ok: false,
        message: <Trans>FFmpeg download failed. Check your network or select ffmpeg.exe manually.</Trans>,
      });
    }
  };

  const handleCancelInstall = async () => {
    try {
      const st = await client.send({ name: RendererClientMessageName.StudioCancelFfmpegInstall });
      wasInstallingRef.current = false;
      setInstallState(st);
      setFfmpegNotice({
        ok: false,
        message: <Trans>FFmpeg download cancelled.</Trans>,
      });
    } catch {
      // Ignore
    }
  };

  const readyCount =
    (env?.cs2Ready ? 1 : 0) +
    (env?.obsConfigured ? 1 : 0) +
    (env?.ffmpegReady ? 1 : 0) +
    (env?.toolsReady && env?.mapfxReady ? 1 : 0);
  const framemeldVersion = config?.framemeldVersion;
  const customCs2 = Boolean(config?.cs2Path.trim());
  const pathPending = saveState === 'saving' && config?.cs2Path.trim() !== env?.cs2Override;
  const installRoute = installState.route;

  if (!config) {
    return <p className="text-caption text-gray-600">{error ?? <Trans>Loading recording configuration…</Trans>}</p>;
  }

  return (
    <div className="flex flex-col gap-16">
      <div className="flex flex-wrap items-center justify-between gap-12 rounded-12 bg-gray-100/80 p-16">
        <div className="flex flex-col gap-4">
          <h3 className="text-subtitle text-gray-900">
            <Trans>Studio recording setup guide</Trans>
          </h3>
          <p className="text-caption text-gray-600 tabular-nums">
            <Trans>Completed {readyCount} of 4 environment checks. All changes are saved automatically.</Trans>
          </p>
        </div>
        <span
          className={clsx(
            'rounded-full px-10 py-4 text-caption',
            saveState === 'saving'
              ? 'bg-blue-600/15 text-blue-400'
              : saveState === 'saved'
                ? 'bg-green-400/15 text-green-700'
                : 'bg-gray-200/80 text-gray-600',
          )}
        >
          {saveState === 'saving' ? (
            <Trans>Auto-saving…</Trans>
          ) : saveState === 'saved' ? (
            <Trans>Auto-saved</Trans>
          ) : (
            <Trans>Auto-save enabled</Trans>
          )}
        </span>
      </div>

      {error && (
        <p role="alert" className="text-caption text-red-600">
          {error}
        </p>
      )}

      <section className="flex flex-col gap-12 rounded-12 bg-gray-100/80 p-16">
        <div className="flex items-center justify-between gap-8">
          <h4 className="text-body-strong text-gray-900">
            <Trans>1. Counter-Strike 2 executable</Trans>
          </h4>
          <div className="flex items-center gap-8 text-caption text-gray-700">
            {customCs2 ? <Trans>Custom</Trans> : <Trans>Playback</Trans>}
            {pathPending ? (
              <Trans>Checking…</Trans>
            ) : (
              <StepStatus ready={Boolean(env?.cs2Ready && config.cs2Path.trim() === env.cs2Override)} />
            )}
          </div>
        </div>
        <div className="flex flex-col gap-8">
          <div className="flex flex-col gap-4">
            <label htmlFor="studio-cs2-path" className="text-caption text-gray-600">
              <Trans>CS2 executable path (cs2.exe)</Trans>
            </label>
            <div className="flex gap-8">
              <input
                id="studio-cs2-path"
                type="text"
                value={config.cs2Path}
                onChange={(e) => updateField({ cs2Path: e.target.value })}
                onBlur={flushOnBlur}
                placeholder={pathPending ? t`Checking…` : (!env?.cs2Override && env?.cs2Path) || t`Path to cs2.exe`}
                title={config.cs2Path || env?.cs2Path}
                className="min-w-0 flex-1 rounded-8 bg-gray-75 px-10 py-8 text-caption text-gray-900 outline-hidden placeholder:text-gray-800 focus:ring-1 focus:ring-blue-500"
              />
              {customCs2 && (
                <Button onClick={() => updateField({ cs2Path: '' }, true)}>
                  <Trans context="Button">Reset</Trans> → <Trans>Playback</Trans>
                </Button>
              )}
              <Button
                onClick={() =>
                  void browseFile(t`Select cs2.exe`, (filePath) => updateField({ cs2Path: filePath }, true))
                }
              >
                <Trans>Browse</Trans>
              </Button>
            </div>
            {!pathPending && env && !env.cs2Ready && (
              <span className="text-caption text-orange-700">
                <Trans>File not found</Trans>
              </span>
            )}
          </div>

          <label className="flex flex-col gap-4">
            <span className="text-caption text-gray-600">
              <Trans>Extra CS2 launch options</Trans>
            </span>
            <input
              type="text"
              value={config.cs2ExtraLaunchArgs}
              onChange={(e) => updateField({ cs2ExtraLaunchArgs: e.target.value })}
              onBlur={flushOnBlur}
              placeholder="-fullscreen"
              className="rounded-8 bg-gray-75 px-10 py-8 text-caption text-gray-900 outline-hidden"
            />
            <span className="text-[11px] text-gray-500">
              <Trans>
                Recording automatically includes -console -novid -insecure -worldwide -allow_third_party_software. Any
                parameters above are appended afterward.
              </Trans>
            </span>
          </label>
        </div>
      </section>

      <section className="flex flex-col gap-12 rounded-12 bg-gray-100/80 p-16">
        <div className="flex items-center justify-between gap-8">
          <h4 className="text-body-strong text-gray-900">
            <Trans>2. OBS Studio & WebSocket</Trans>
          </h4>
          <StepStatus ready={Boolean(env?.obsConfigured)} />
        </div>
        <p className="rounded-8 bg-gray-75 p-10 text-caption text-gray-600">
          <Trans>
            First-time setup: open OBS Studio → Tools → WebSocket Server Settings → enable WebSocket server, then enter
            the port and password below.
          </Trans>
        </p>

        <div className="flex flex-col gap-10">
          <label className="flex flex-col gap-4">
            <span className="text-caption text-gray-600">
              <Trans>OBS executable path (obs64.exe)</Trans>
            </span>
            <div className="flex gap-8">
              <input
                type="text"
                value={config.obsPath}
                onChange={(e) => updateField({ obsPath: e.target.value })}
                onBlur={flushOnBlur}
                placeholder={t`Path to obs64.exe`}
                className="min-w-0 flex-1 rounded-8 bg-gray-75 px-10 py-8 text-caption text-gray-900 outline-hidden"
              />
              <Button
                onClick={() =>
                  void browseFile(t`Select obs64.exe`, (filePath) => updateField({ obsPath: filePath }, true))
                }
              >
                <Trans>Browse</Trans>
              </Button>
              {!env?.obsConfigured && (
                <Button onClick={() => window.open('https://obsproject.com/download', '_blank')}>
                  <Trans>Download OBS Studio</Trans>
                </Button>
              )}
            </div>
          </label>

          <div className="grid grid-cols-1 gap-10 sm:grid-cols-3">
            <label className="flex flex-col gap-4">
              <span className="text-caption text-gray-600">
                <Trans>WebSocket host</Trans>
              </span>
              <input
                type="text"
                value={config.obsHost}
                onChange={(e) => updateField({ obsHost: e.target.value })}
                onBlur={flushOnBlur}
                className="rounded-8 bg-gray-75 px-10 py-8 text-caption text-gray-900 outline-hidden"
              />
            </label>

            <label className="flex flex-col gap-4">
              <span className="text-caption text-gray-600">
                <Trans>WebSocket port</Trans>
              </span>
              <input
                type="number"
                value={config.obsPort}
                onChange={(e) => updateField({ obsPort: Number(e.target.value) || 4455 })}
                onBlur={flushOnBlur}
                className="rounded-8 bg-gray-75 px-10 py-8 text-caption text-gray-900 tabular-nums outline-hidden"
              />
            </label>

            <label className="flex flex-col gap-4">
              <span className="text-caption text-gray-600">
                <Trans>WebSocket password</Trans>
              </span>
              <input
                type="password"
                value={obsPassword}
                onChange={(e) => {
                  const nextPwd = e.target.value;
                  setObsPassword(nextPwd);
                  latestPasswordRef.current = nextPwd;
                  scheduleAutoSave(config, nextPwd);
                }}
                onBlur={flushOnBlur}
                placeholder={config.hasObsPassword ? t`Saved (leave blank to keep)` : t`Enter OBS password`}
                className="rounded-8 bg-gray-75 px-10 py-8 text-caption text-gray-900 outline-hidden"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-10 sm:grid-cols-3">
            <label className="flex flex-col gap-4">
              <span className="text-caption text-gray-600">
                <Trans>Game capture scene name</Trans>
              </span>
              <input
                type="text"
                value={config.obsGameScene}
                onChange={(e) => updateField({ obsGameScene: e.target.value })}
                onBlur={flushOnBlur}
                className="rounded-8 bg-gray-75 px-10 py-8 text-caption text-gray-900 outline-hidden"
              />
            </label>

            <label className="flex flex-col gap-4">
              <span className="text-caption text-gray-600">
                <Trans>Black screen scene name</Trans>
              </span>
              <input
                type="text"
                value={config.obsBlackScene}
                onChange={(e) => updateField({ obsBlackScene: e.target.value })}
                onBlur={flushOnBlur}
                className="rounded-8 bg-gray-75 px-10 py-8 text-caption text-gray-900 outline-hidden"
              />
            </label>

            <label className="flex flex-col gap-4">
              <span className="text-caption text-gray-600">
                <Trans>Hardware video encoder</Trans>
              </span>
              <select
                value={config.montageEncoder}
                onChange={(e) => updateField({ montageEncoder: e.target.value }, true)}
                className="appearance-none rounded-8 bg-gray-75 px-10 py-8 pr-24 text-caption text-gray-900 outline-hidden"
              >
                <option value="h264_amf">
                  <Trans>AMD AMF (h264_amf)</Trans>
                </option>
                <option value="h264_nvenc">
                  <Trans>NVIDIA NVENC (h264_nvenc)</Trans>
                </option>
                <option value="h264_qsv">
                  <Trans>Intel QuickSync (h264_qsv)</Trans>
                </option>
                <option value="libx264">
                  <Trans>CPU Software (libx264)</Trans>
                </option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-12">
            <Button isDisabled={testingObs || calibratingObs} onClick={() => void handleTestObs()}>
              {testingObs ? <Trans>Testing OBS…</Trans> : <Trans>Test OBS connection</Trans>}
            </Button>
            <Button
              variant={ButtonVariant.Primary}
              isDisabled={calibratingObs || testingObs}
              onClick={() => {
                void (async () => {
                  setCalibratingObs(true);
                  setCalibrateResult(undefined);
                  try {
                    const res = await client.send({ name: RendererClientMessageName.StudioCalibrateObs });
                    setCalibrateResult(res);
                  } catch {
                    setCalibrateResult({
                      ok: false,
                      changed: [],
                      alreadyOk: [],
                      error: t`OBS WebSocket not responding (start OBS first)`,
                    });
                  } finally {
                    setCalibratingObs(false);
                  }
                })();
              }}
            >
              {calibratingObs ? <Trans>Creating OBS scenes…</Trans> : <Trans>Auto-create OBS scenes</Trans>}
            </Button>
            {obsResult && (
              <span className={clsx('text-caption', obsResult.ok ? 'text-green-700' : 'text-orange-700')}>
                {obsResult.ok ? (
                  <Trans>OBS WebSocket reachable</Trans>
                ) : (
                  <Trans>OBS WebSocket not responding (start OBS first)</Trans>
                )}
              </span>
            )}
          </div>
          {calibrateResult && (
            <div
              className={clsx(
                'rounded-8 p-10 text-caption',
                calibrateResult.ok ? 'bg-green-400/15 text-green-700' : 'bg-red-500/12 text-red-700',
              )}
            >
              {calibrateResult.ok ? (
                calibrateResult.changed.length > 0 ? (
                  <span>
                    <Trans>OBS scenes configured:</Trans> {calibrateResult.changed.join(' · ')}
                  </span>
                ) : (
                  <Trans>OBS scenes and video settings are already configured.</Trans>
                )
              ) : (
                <span>{calibrateResult.error}</span>
              )}
            </div>
          )}
        </div>
      </section>

      <section className="flex flex-col gap-12 rounded-12 bg-gray-100/80 p-16">
        <div className="flex items-center justify-between gap-8">
          <h4 className="text-body-strong text-gray-900">
            <Trans>3. FFmpeg executable</Trans>
          </h4>
          <StepStatus ready={Boolean(env?.ffmpegReady)} />
        </div>
        <div className="flex flex-col gap-4">
          <span className="text-caption text-gray-600">
            <Trans>FFmpeg executable path (ffmpeg.exe)</Trans>
          </span>
          <div className="flex gap-8">
            <input
              type="text"
              value={config.ffmpegPath}
              onChange={(e) => updateField({ ffmpegPath: e.target.value })}
              onBlur={flushOnBlur}
              placeholder={t`Path to ffmpeg.exe`}
              className="min-w-0 flex-1 rounded-8 bg-gray-75 px-10 py-8 text-caption text-gray-900 outline-hidden"
            />
            <Button
              onClick={() =>
                void browseFile(t`Select ffmpeg.exe`, (filePath) => updateField({ ffmpegPath: filePath }, true))
              }
            >
              <Trans>Browse</Trans>
            </Button>

            {/* Foolproof 2-edition 1-click FFmpeg installer submenu */}
            <div ref={downloadMenuRef} className="relative shrink-0">
              <Button
                variant={ButtonVariant.Primary}
                isDisabled={isInstalling}
                onClick={() => setShowDownloadMenu((prev) => !prev)}
              >
                <span className="flex items-center gap-4">
                  {isInstalling ? (
                    installState.edition === 'framemeld' ? (
                      <Trans>Installing FrameMeld…</Trans>
                    ) : (
                      <Trans>Installing FFmpeg…</Trans>
                    )
                  ) : (
                    <Trans>Download & configure FFmpeg</Trans>
                  )}
                  {!isInstalling && (
                    <svg viewBox="0 0 16 16" className="size-12" fill="none" aria-hidden="true">
                      <path
                        d="M4.5 6.5L8 10L11.5 6.5"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}
                </span>
              </Button>

              {showDownloadMenu && !isInstalling && (
                <div className="absolute right-0 z-30 mt-8 w-[340px] rounded-12 bg-gray-75 p-8 shadow-lg ring-1 ring-gray-300">
                  <button
                    type="button"
                    onClick={() => void handleStartInstall('framemeld')}
                    className="flex w-full cursor-pointer flex-col gap-4 rounded-8 p-10 text-left transition-colors hover:bg-gray-200/70"
                  >
                    <div className="flex items-center gap-8">
                      <span className="text-caption font-semibold text-gray-900">
                        <Trans>FrameMeld Edition FFmpeg</Trans>
                      </span>
                      <span className="rounded-full bg-blue-600/15 px-8 py-2 text-[10px] font-medium text-blue-400">
                        <Trans>Recommended</Trans>
                      </span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-gray-600">
                      <Trans>
                        Includes RIFE AI interpolation + motion blur frame blending & all normal editing exports.
                        Downloads via mirror fallback and configures automatically.
                      </Trans>
                    </p>
                  </button>

                  <div className="my-4 h-px bg-gray-300/60" />

                  <button
                    type="button"
                    onClick={() => void handleStartInstall('standard')}
                    className="flex w-full cursor-pointer flex-col gap-4 rounded-8 p-10 text-left transition-colors hover:bg-gray-200/70"
                  >
                    <div className="flex items-center gap-8">
                      <span className="text-caption font-medium text-gray-900">
                        <Trans>Standard FFmpeg</Trans>
                      </span>
                      <span className="rounded-full bg-gray-200 px-8 py-2 text-[10px] text-gray-600">
                        <Trans>Lightweight</Trans>
                      </span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-gray-600">
                      <Trans>
                        Smaller download for standard montage exports and basic FFmpeg blur (without RIFE AI).
                      </Trans>
                    </p>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {isInstalling && (
          <div className="flex flex-col gap-8 rounded-8 bg-blue-600/10 p-12 ring-1 ring-blue-500/25">
            <div className="flex items-center justify-between gap-12">
              <div className="flex min-w-0 flex-col gap-2">
                <span className="text-caption font-medium text-blue-400">
                  {installState.phase === 'resolving' ? (
                    <Trans>Resolving latest release & fastest mirror…</Trans>
                  ) : installState.phase === 'extracting' ? (
                    <Trans>Extracting archive and configuring path…</Trans>
                  ) : installState.edition === 'framemeld' ? (
                    installRoute ? (
                      <Trans>Downloading FrameMeld FFmpeg ({installRoute})…</Trans>
                    ) : (
                      <Trans>Downloading FrameMeld FFmpeg…</Trans>
                    )
                  ) : installRoute ? (
                    <Trans>Downloading Standard FFmpeg ({installRoute})…</Trans>
                  ) : (
                    <Trans>Downloading Standard FFmpeg…</Trans>
                  )}
                </span>
                <span className="text-[11px] text-gray-600 tabular-nums">
                  {installState.totalBytes > 0
                    ? `${formatMegabytes(installState.downloadedBytes)} / ${formatMegabytes(installState.totalBytes)} · ${installState.percent}%`
                    : installState.downloadedBytes > 0
                      ? `${formatMegabytes(installState.downloadedBytes)}`
                      : `${installState.percent}%`}
                </span>
              </div>
              <Button onClick={() => void handleCancelInstall()}>
                <Trans>Cancel download</Trans>
              </Button>
            </div>
            <div className="h-4 w-full overflow-hidden rounded-full bg-gray-200">
              <div
                className="h-full rounded-full bg-blue-600 transition-all duration-150"
                style={{ width: `${Math.max(4, installState.percent)}%` }}
              />
            </div>
          </div>
        )}

        {ffmpegNotice && (
          <div
            className={clsx(
              'rounded-8 p-10 text-caption',
              ffmpegNotice.ok ? 'bg-green-400/15 text-green-700' : 'bg-red-500/12 text-red-700',
            )}
          >
            {ffmpegNotice.message}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-8 rounded-8 bg-gray-75/80 p-12 ring-1 ring-gray-300/60">
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-8">
              <span className="text-caption font-medium text-gray-900">
                <Trans>FrameMeld frame blending engine</Trans>
              </span>
              <span
                className={clsx(
                  'rounded-full px-8 py-2 text-[11px]',
                  config.framemeldAvailable ? 'bg-green-400/15 text-green-700' : 'bg-gray-200 text-gray-600',
                )}
              >
                {config.framemeldAvailable ? (
                  framemeldVersion ? (
                    <Trans>FrameMeld {framemeldVersion} ready</Trans>
                  ) : (
                    <Trans>FrameMeld ready</Trans>
                  )
                ) : (
                  <Trans>Standard FFmpeg (not installed)</Trans>
                )}
              </span>
            </div>
            <p className="text-[11px] leading-relaxed text-gray-600">
              <Trans>
                Use the download button above to one-click install FrameMeld FFmpeg, or browse to an existing FrameMeld
                ffmpeg.exe — detection updates automatically.
              </Trans>
            </p>
          </div>
          <Button
            onClick={() => {
              /* oxlint-disable lingui/no-unlocalized-strings */
              window.open('https://github.com/LiTA8341/FrameMeld/releases', '_blank');
              /* oxlint-enable lingui/no-unlocalized-strings */
            }}
          >
            <Trans>Manual release page</Trans>
          </Button>
        </div>
      </section>

      <section className="flex flex-col gap-12 rounded-12 bg-gray-100/80 p-16">
        <h4 className="text-body-strong text-gray-900">
          <Trans>4. Recording & export folders</Trans>
        </h4>
        <div className="flex flex-col gap-10">
          <label className="flex flex-col gap-4">
            <span className="text-caption text-gray-600">
              <Trans>Recorded clips folder (OBS output)</Trans>
            </span>
            <div className="flex gap-8">
              <input
                type="text"
                value={config.recordingOutputDir}
                onChange={(e) => updateField({ recordingOutputDir: e.target.value })}
                onBlur={flushOnBlur}
                placeholder={t`Default OBS Videos folder`}
                className="min-w-0 flex-1 rounded-8 bg-gray-75 px-10 py-8 text-caption text-gray-900 outline-hidden"
              />
              <Button
                onClick={() =>
                  void browseFolder(t`Select recorded clips folder`, (folderPath) =>
                    updateField({ recordingOutputDir: folderPath }, true),
                  )
                }
              >
                <Trans>Browse</Trans>
              </Button>
            </div>
          </label>

          <label className="flex flex-col gap-4">
            <span className="text-caption text-gray-600">
              <Trans>Exported montage folder</Trans>
            </span>
            <div className="flex gap-8">
              <input
                type="text"
                value={config.montageExportDir}
                onChange={(e) => updateField({ montageExportDir: e.target.value })}
                onBlur={flushOnBlur}
                placeholder={t`Leave empty to save inside each task library folder`}
                className="min-w-0 flex-1 rounded-8 bg-gray-75 px-10 py-8 text-caption text-gray-900 outline-hidden"
              />
              <Button
                onClick={() =>
                  void browseFolder(t`Select montage export folder`, (folderPath) =>
                    updateField({ montageExportDir: folderPath }, true),
                  )
                }
              >
                <Trans>Browse</Trans>
              </Button>
            </div>
          </label>
        </div>
      </section>

      <section className="flex flex-col gap-8 rounded-12 bg-gray-100/80 p-16">
        <div className="flex items-center justify-between gap-8">
          <h4 className="text-body-strong text-gray-900">
            <Trans>5. Recording helper tools & MapFX assets</Trans>
          </h4>
          <StepStatus ready={Boolean(env?.toolsReady && env?.mapfxReady)} />
        </div>
        <div className="flex flex-wrap gap-12 text-caption text-gray-700">
          <span>
            {env?.toolsReady ? (
              <Trans>Helper tools installed</Trans>
            ) : (
              <Trans>Missing helper tools in insight/tools</Trans>
            )}
          </span>
          <span>·</span>
          <span>
            {env?.mapfxReady ? (
              <Trans>MapFX weather & material assets ready</Trans>
            ) : (
              <Trans>MapFX assets not installed (run install_mapfx.py)</Trans>
            )}
          </span>
        </div>
      </section>
    </div>
  );
}
