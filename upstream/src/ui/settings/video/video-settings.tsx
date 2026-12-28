import React, { useCallback, useEffect, useState } from 'react';
import { Trans, useLingui } from '@lingui/react/macro';
import clsx from 'clsx';
import type {
  StudioCalibrateObsResult,
  StudioConfig,
  StudioEnvCheck,
  StudioTestObsResult,
} from 'csdm/server/handlers/renderer-process/video/studio-handler';
import { RendererClientMessageName } from 'csdm/server/messages/renderer-client-message-name';
import { Button, ButtonVariant } from 'csdm/ui/components/buttons/button';
import { useWebSocketClient } from 'csdm/ui/hooks/use-web-socket-client';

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
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [testingObs, setTestingObs] = useState(false);
  const [obsResult, setObsResult] = useState<StudioTestObsResult>();
  const [calibratingObs, setCalibratingObs] = useState(false);
  const [calibrateResult, setCalibrateResult] = useState<StudioCalibrateObsResult>();
  const [installingFfmpeg, setInstallingFfmpeg] = useState(false);
  const [ffmpegNotice, setFfmpegNotice] = useState<{ ok: boolean; message: React.ReactNode }>();
  const [error, setError] = useState<React.ReactNode>();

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
    const timer = setTimeout(() => {
      void loadAll();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadAll]);

  const browseFile = async (title: string, onSelect: (filePath: string) => void) => {
    const result = await window.csdm.showOpenDialog({
      title,
      properties: ['openFile'],
      filters: [{ name: t`Executable`, extensions: ['exe'] }],
    });
    if (!result.canceled && result.filePaths[0]) {
      onSelect(result.filePaths[0]);
      setSavedNotice(false);
    }
  };

  const browseFolder = async (title: string, onSelect: (folderPath: string) => void) => {
    const result = await window.csdm.showOpenDialog({
      title,
      properties: ['openDirectory'],
    });
    if (!result.canceled && result.filePaths[0]) {
      onSelect(result.filePaths[0]);
      setSavedNotice(false);
    }
  };

  const persistConfig = async (nextConfig: StudioConfig) => {
    if (saving) return;
    setSaving(true);
    setError(undefined);
    setSavedNotice(false);
    try {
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
          obsPassword: obsPassword || undefined,
          obsGameScene: nextConfig.obsGameScene,
          obsBlackScene: nextConfig.obsBlackScene,
        },
      });
      setConfig(updated);
      setObsPassword('');
      const check = await client.send({ name: RendererClientMessageName.StudioEnvCheck });
      setEnv(check);
      setSavedNotice(true);
    } catch {
      setError(<Trans>Could not save Studio recording configuration.</Trans>);
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    if (!config) return;
    await persistConfig(config);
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

  const readyCount =
    (env?.cs2Ready ? 1 : 0) +
    (env?.obsConfigured ? 1 : 0) +
    (env?.ffmpegReady ? 1 : 0) +
    (env?.toolsReady && env?.mapfxReady ? 1 : 0);

  if (!config) {
    return (
      <p className="text-caption text-gray-600">
        <Trans>Loading recording configuration…</Trans>
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-16">
      <div className="flex flex-wrap items-center justify-between gap-12 rounded-12 bg-gray-100/80 p-16">
        <div className="flex flex-col gap-4">
          <h3 className="text-subtitle text-gray-900">
            <Trans>Studio recording setup guide</Trans>
          </h3>
          <p className="text-caption text-gray-600 tabular-nums">
            <Trans>Completed {readyCount} of 4 environment checks. Configure CS2, OBS, and FFmpeg below.</Trans>
          </p>
        </div>
        <div className="flex items-center gap-8">
          {savedNotice && (
            <span className="text-caption text-green-700">
              <Trans>Saved</Trans>
            </span>
          )}
          <Button variant={ButtonVariant.Primary} isDisabled={saving} onClick={() => void handleSave()}>
            {saving ? <Trans>Saving…</Trans> : <Trans>Save recording settings</Trans>}
          </Button>
        </div>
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
          <StepStatus ready={Boolean(env?.cs2Ready)} />
        </div>
        <div className="flex flex-col gap-8">
          <label className="flex flex-col gap-4">
            <span className="text-caption text-gray-600">
              <Trans>CS2 executable path (cs2.exe)</Trans>
            </span>
            <div className="flex gap-8">
              <input
                type="text"
                value={config.cs2Path}
                onChange={(e) => {
                  setConfig({ ...config, cs2Path: e.target.value });
                  setSavedNotice(false);
                }}
                placeholder={t`Path to cs2.exe`}
                className="min-w-0 flex-1 rounded-8 bg-gray-75 px-10 py-8 text-caption text-gray-900 outline-hidden"
              />
              <Button
                onClick={() =>
                  void browseFile(t`Select cs2.exe`, (filePath) => setConfig({ ...config, cs2Path: filePath }))
                }
              >
                <Trans>Browse</Trans>
              </Button>
            </div>
          </label>

          <label className="flex flex-col gap-4">
            <span className="text-caption text-gray-600">
              <Trans>Extra CS2 launch options</Trans>
            </span>
            <input
              type="text"
              value={config.cs2ExtraLaunchArgs}
              onChange={(e) => {
                setConfig({ ...config, cs2ExtraLaunchArgs: e.target.value });
                setSavedNotice(false);
              }}
              placeholder="-fullscreen"
              className="rounded-8 bg-gray-75 px-10 py-8 text-caption text-gray-900 outline-hidden"
            />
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
                onChange={(e) => {
                  setConfig({ ...config, obsPath: e.target.value });
                  setSavedNotice(false);
                }}
                placeholder={t`Path to obs64.exe`}
                className="min-w-0 flex-1 rounded-8 bg-gray-75 px-10 py-8 text-caption text-gray-900 outline-hidden"
              />
              <Button
                onClick={() =>
                  void browseFile(t`Select obs64.exe`, (filePath) => setConfig({ ...config, obsPath: filePath }))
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
                onChange={(e) => {
                  setConfig({ ...config, obsHost: e.target.value });
                  setSavedNotice(false);
                }}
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
                onChange={(e) => {
                  setConfig({ ...config, obsPort: Number(e.target.value) || 4455 });
                  setSavedNotice(false);
                }}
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
                  setObsPassword(e.target.value);
                  setSavedNotice(false);
                }}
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
                onChange={(e) => {
                  setConfig({ ...config, obsGameScene: e.target.value });
                  setSavedNotice(false);
                }}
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
                onChange={(e) => {
                  setConfig({ ...config, obsBlackScene: e.target.value });
                  setSavedNotice(false);
                }}
                className="rounded-8 bg-gray-75 px-10 py-8 text-caption text-gray-900 outline-hidden"
              />
            </label>

            <label className="flex flex-col gap-4">
              <span className="text-caption text-gray-600">
                <Trans>Hardware video encoder</Trans>
              </span>
              <select
                value={config.montageEncoder}
                onChange={(e) => {
                  setConfig({ ...config, montageEncoder: e.target.value });
                  setSavedNotice(false);
                }}
                className="rounded-8 bg-gray-75 px-10 py-8 text-caption text-gray-900 outline-hidden"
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
        <label className="flex flex-col gap-4">
          <span className="text-caption text-gray-600">
            <Trans>FFmpeg executable path (ffmpeg.exe)</Trans>
          </span>
          <div className="flex gap-8">
            <input
              type="text"
              value={config.ffmpegPath}
              onChange={(e) => {
                setConfig({ ...config, ffmpegPath: e.target.value });
                setSavedNotice(false);
              }}
              placeholder={t`Path to ffmpeg.exe`}
              className="min-w-0 flex-1 rounded-8 bg-gray-75 px-10 py-8 text-caption text-gray-900 outline-hidden"
            />
            <Button
              onClick={() =>
                void browseFile(t`Select ffmpeg.exe`, (filePath) => setConfig({ ...config, ffmpegPath: filePath }))
              }
            >
              <Trans>Browse</Trans>
            </Button>
            <Button
              variant={ButtonVariant.Primary}
              isDisabled={installingFfmpeg || saving}
              onClick={() => {
                void (async () => {
                  setInstallingFfmpeg(true);
                  setFfmpegNotice(undefined);
                  try {
                    await client.send({ name: RendererClientMessageName.InstallFfmpeg });
                    const installedPath = await window.csdm.getFfmpegExecutablePath();
                    const nextConfig = { ...config, ffmpegPath: installedPath };
                    setConfig(nextConfig);
                    await persistConfig(nextConfig);
                    setFfmpegNotice({
                      ok: true,
                      message: <Trans>FFmpeg installed and configured automatically.</Trans>,
                    });
                  } catch {
                    setFfmpegNotice({
                      ok: false,
                      message: <Trans>FFmpeg download failed. Check your network or select ffmpeg.exe manually.</Trans>,
                    });
                  } finally {
                    setInstallingFfmpeg(false);
                  }
                })();
              }}
            >
              {installingFfmpeg ? <Trans>Installing FFmpeg…</Trans> : <Trans>Download & configure FFmpeg</Trans>}
            </Button>
          </div>
        </label>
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
                onChange={(e) => {
                  setConfig({ ...config, recordingOutputDir: e.target.value });
                  setSavedNotice(false);
                }}
                placeholder={t`Default OBS Videos folder`}
                className="min-w-0 flex-1 rounded-8 bg-gray-75 px-10 py-8 text-caption text-gray-900 outline-hidden"
              />
              <Button
                onClick={() =>
                  void browseFolder(t`Select recorded clips folder`, (folderPath) => {
                    const next = { ...config, recordingOutputDir: folderPath };
                    setConfig(next);
                    void persistConfig(next);
                  })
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
                onChange={(e) => {
                  setConfig({ ...config, montageExportDir: e.target.value });
                  setSavedNotice(false);
                }}
                placeholder={t`Leave empty to save inside each task library folder`}
                className="min-w-0 flex-1 rounded-8 bg-gray-75 px-10 py-8 text-caption text-gray-900 outline-hidden"
              />
              <Button
                onClick={() =>
                  void browseFolder(t`Select montage export folder`, (folderPath) => {
                    const next = { ...config, montageExportDir: folderPath };
                    setConfig(next);
                    void persistConfig(next);
                  })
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
