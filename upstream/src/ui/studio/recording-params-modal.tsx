import React, { useState } from 'react';
import { Trans } from '@lingui/react/macro';
import clsx from 'clsx';
import type {
  LibraryJob,
  StudioRequest,
  StudioVisualOverrides,
} from 'csdm/server/handlers/renderer-process/video/studio-handler';
import { Button, ButtonVariant } from 'csdm/ui/components/buttons/button';
import { Checkbox } from 'csdm/ui/components/inputs/checkbox';
import { DurationLabel, PresetLabel } from './studio-shared';

const PRESET_DEFAULTS: Record<StudioRequest['preset'], StudioVisualOverrides> = {
  clean: {
    skybox: 'default',
    material: 'default',
    weather: 'default',
    hud: 'clean',
    keys: false,
    stats: false,
    radar: false,
    xray: false,
    trajectory: false,
    flash: 1,
  },
  aurora: {
    skybox: 'cartoon1',
    material: 'default',
    weather: 'default',
    hud: 'clean',
    keys: false,
    stats: false,
    radar: false,
    xray: false,
    trajectory: false,
    flash: 0.35,
  },
  pov: {
    skybox: 'default',
    material: 'default',
    weather: 'default',
    hud: 'pov',
    keys: true,
    stats: true,
    radar: true,
    xray: false,
    trajectory: false,
    flash: 1,
  },
  tactical: {
    skybox: 'default',
    material: 'default',
    weather: 'default',
    hud: 'spectator',
    keys: false,
    stats: false,
    radar: true,
    xray: true,
    trajectory: true,
    flash: 1,
  },
  reflection: {
    skybox: 'default',
    material: 'waxed_reflection',
    weather: 'default',
    hud: 'clean',
    keys: false,
    stats: false,
    radar: false,
    xray: false,
    trajectory: false,
    flash: 1,
  },
  rain: {
    skybox: 'default',
    material: 'default',
    weather: 'rain',
    hud: 'clean',
    keys: false,
    stats: false,
    radar: false,
    xray: false,
    trajectory: false,
    flash: 1,
  },
  winter: {
    skybox: 'default',
    material: 'default',
    weather: 'snow',
    hud: 'clean',
    keys: false,
    stats: false,
    radar: false,
    xray: false,
    trajectory: false,
    flash: 1,
  },
  storm: {
    skybox: 'default',
    material: 'default',
    weather: 'night_storm',
    hud: 'clean',
    keys: false,
    stats: false,
    radar: false,
    xray: false,
    trajectory: false,
    flash: 1,
  },
};

const PRESET_LIST: StudioRequest['preset'][] = [
  'clean',
  'aurora',
  'pov',
  'tactical',
  'reflection',
  'rain',
  'winter',
  'storm',
];

type Props = {
  job: LibraryJob;
  startAction: 'start' | 'resume';
  busy: boolean;
  onClose: () => void;
  onSaveOnly: (preset: StudioRequest['preset'], overrides: StudioVisualOverrides) => Promise<void>;
  onConfirmAndStart: (preset: StudioRequest['preset'], overrides: StudioVisualOverrides) => Promise<void>;
};

export function RecordingParamsModal({ job, startAction, busy, onClose, onSaveOnly, onConfirmAndStart }: Props) {
  const initialPreset: StudioRequest['preset'] = job.preset === 'imported' ? 'clean' : job.preset;
  const presetBase = PRESET_DEFAULTS[initialPreset];
  const saved = job.settings ?? {};

  const [preset, setPreset] = useState<StudioRequest['preset']>(initialPreset);
  const [skybox, setSkybox] = useState<NonNullable<StudioVisualOverrides['skybox']>>(
    saved.skybox ?? presetBase.skybox ?? 'default',
  );
  const [material, setMaterial] = useState<NonNullable<StudioVisualOverrides['material']>>(
    saved.material ?? presetBase.material ?? 'default',
  );
  const [weather, setWeather] = useState<NonNullable<StudioVisualOverrides['weather']>>(
    saved.weather ?? presetBase.weather ?? 'default',
  );
  const [hud, setHud] = useState<NonNullable<StudioVisualOverrides['hud']>>(saved.hud ?? presetBase.hud ?? 'clean');
  const [keys, setKeys] = useState<boolean>(saved.keys ?? presetBase.keys ?? false);
  const [stats, setStats] = useState<boolean>(saved.stats ?? presetBase.stats ?? false);
  const [radar, setRadar] = useState<boolean>(saved.radar ?? presetBase.radar ?? false);
  const [xray, setXray] = useState<boolean>(saved.xray ?? presetBase.xray ?? false);
  const [trajectory, setTrajectory] = useState<boolean>(saved.trajectory ?? presetBase.trajectory ?? false);
  const [hideClanTags, setHideClanTags] = useState<boolean>(saved.hide_clan_tags ?? true);
  const [tvNoChat, setTvNoChat] = useState<boolean>(saved.tv_nochat ?? true);
  const [persistentKillfeed, setPersistentKillfeed] = useState<boolean>(saved.persistent_killfeed ?? false);

  const [resolution, setResolution] = useState<NonNullable<StudioVisualOverrides['resolution']>>(
    saved.resolution ?? 'native',
  );
  const [voice, setVoice] = useState<NonNullable<StudioVisualOverrides['voice']>>(saved.voice ?? 'mute');
  const [flash, setFlash] = useState<number>(saved.flash ?? presetBase.flash ?? 1);
  const [fov, setFov] = useState<number>(saved.fov ?? 0);
  const [viewmodelFov68, setViewmodelFov68] = useState<boolean>(saved.viewmodel_fov_68 ?? false);
  const [thirdPerson, setThirdPerson] = useState<boolean>(saved.third_person ?? false);
  const [before, setBefore] = useState<number>(saved.before ?? 3);
  const [after, setAfter] = useState<number>(saved.after ?? 2);

  const applyPreset = (nextPreset: StudioRequest['preset']) => {
    const def = PRESET_DEFAULTS[nextPreset];
    setPreset(nextPreset);
    setSkybox(def.skybox ?? 'default');
    setMaterial(def.material ?? 'default');
    setWeather(def.weather ?? 'default');
    setHud(def.hud ?? 'clean');
    setKeys(def.keys ?? false);
    setStats(def.stats ?? false);
    setRadar(def.radar ?? false);
    setXray(def.xray ?? false);
    setTrajectory(def.trajectory ?? false);
    setFlash(def.flash ?? 1);
  };

  const buildOverrides = (): StudioVisualOverrides => {
    const effectiveFlash = hud === 'pov' ? 1 : flash;
    const effectiveStats = stats && (hud === 'pov' || keys || voice !== 'mute');
    return {
      skybox,
      material,
      weather,
      hud,
      keys,
      stats: effectiveStats,
      radar,
      xray,
      trajectory,
      hide_clan_tags: hideClanTags,
      tv_nochat: tvNoChat,
      persistent_killfeed: persistentKillfeed,
      resolution,
      voice,
      flash: effectiveFlash,
      fov,
      viewmodel_fov_68: viewmodelFov68,
      third_person: thirdPerson,
      before,
      after,
    };
  };

  const title = job.maps?.join(' · ') || job.id.slice(0, 8);
  const flashPercent = Math.round((hud === 'pov' ? 1 : flash) * 100);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-16"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[90vh] w-full max-w-[820px] flex-col overflow-hidden rounded-16 bg-gray-75 shadow-lg">
        <header className="flex items-center justify-between gap-12 border-b border-b-gray-300 px-20 py-16">
          <div className="min-w-0">
            <h2 className="text-subtitle text-gray-900">
              <Trans>Confirm recording parameters</Trans>
            </h2>
            <p className="truncate text-caption text-gray-600 tabular-nums">
              {title} · {job.player ?? job.steamId} · <DurationLabel seconds={job.seconds} />
            </p>
          </div>
          <Button isDisabled={busy} onClick={onClose}>
            <Trans>Cancel</Trans>
          </Button>
        </header>

        <div className="flex flex-1 flex-col gap-16 overflow-y-auto p-20">
          <section className="flex flex-col gap-10 rounded-12 bg-gray-100/80 p-16">
            <h3 className="text-body-strong text-gray-900">
              <Trans>Visual preset & environment</Trans>
            </h3>
            <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
              {PRESET_LIST.map((item) => (
                <button
                  key={item}
                  type="button"
                  disabled={busy}
                  onClick={() => applyPreset(item)}
                  className={clsx(
                    'cursor-pointer rounded-8 px-10 py-8 text-caption transition-colors duration-85',
                    preset === item ? 'bg-blue-600 text-white' : 'bg-gray-75 text-gray-800 hover:bg-gray-200',
                  )}
                >
                  <PresetLabel preset={item} />
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 gap-12 sm:grid-cols-3">
              <label className="flex flex-col gap-4">
                <span className="text-caption text-gray-600">
                  <Trans>Skybox</Trans>
                </span>
                <select
                  value={skybox}
                  onChange={(e) => setSkybox(e.target.value as NonNullable<StudioVisualOverrides['skybox']>)}
                  className="rounded-8 bg-gray-75 px-10 py-8 text-caption text-gray-900 outline-hidden"
                >
                  <option value="default">
                    <Trans>Default</Trans>
                  </option>
                  <option value="cartoon1">
                    <Trans>Aurora skybox</Trans>
                  </option>
                </select>
              </label>

              <label className="flex flex-col gap-4">
                <span className="text-caption text-gray-600">
                  <Trans>Map material</Trans>
                </span>
                <select
                  value={material}
                  onChange={(e) => setMaterial(e.target.value as NonNullable<StudioVisualOverrides['material']>)}
                  className="rounded-8 bg-gray-75 px-10 py-8 text-caption text-gray-900 outline-hidden"
                >
                  <option value="default">
                    <Trans>Default</Trans>
                  </option>
                  <option value="waxed_reflection">
                    <Trans>Reflections</Trans>
                  </option>
                  <option value="snow_ground">
                    <Trans>Snow ground</Trans>
                  </option>
                </select>
              </label>

              <label className="flex flex-col gap-4">
                <span className="text-caption text-gray-600">
                  <Trans>Weather effect</Trans>
                </span>
                <select
                  value={weather}
                  onChange={(e) => setWeather(e.target.value as NonNullable<StudioVisualOverrides['weather']>)}
                  className="rounded-8 bg-gray-75 px-10 py-8 text-caption text-gray-900 outline-hidden"
                >
                  <option value="default">
                    <Trans>Default</Trans>
                  </option>
                  <option value="rain">
                    <Trans>Rain</Trans>
                  </option>
                  <option value="snow">
                    <Trans>Snow</Trans>
                  </option>
                  <option value="night_storm">
                    <Trans>Night storm</Trans>
                  </option>
                </select>
              </label>
            </div>
          </section>

          <section className="flex flex-col gap-12 rounded-12 bg-gray-100/80 p-16">
            <h3 className="text-body-strong text-gray-900">
              <Trans>HUD & overlays</Trans>
            </h3>
            <div className="flex flex-wrap gap-8">
              {(
                [
                  { value: 'clean', label: <Trans>Deathnotices only</Trans> },
                  { value: 'spectator', label: <Trans>Spectator HUD</Trans> },
                  { value: 'pov', label: <Trans>First-person HUD</Trans> },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setHud(option.value);
                    if (option.value === 'pov') {
                      setFlash(1);
                    }
                  }}
                  className={clsx(
                    'cursor-pointer rounded-8 px-12 py-8 text-caption transition-colors duration-85',
                    hud === option.value ? 'bg-blue-600 text-white' : 'bg-gray-75 text-gray-800 hover:bg-gray-200',
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-10 sm:grid-cols-4">
              <Checkbox
                label={<Trans>Keystrokes HUD</Trans>}
                isChecked={keys}
                onChange={(e) => setKeys(e.target.checked)}
              />
              <Checkbox
                label={<Trans>Combat stats HUD</Trans>}
                isChecked={stats}
                isDisabled={hud !== 'pov' && !keys && voice === 'mute'}
                onChange={(e) => setStats(e.target.checked)}
              />
              <Checkbox label={<Trans>Radar</Trans>} isChecked={radar} onChange={(e) => setRadar(e.target.checked)} />
              <Checkbox label={<Trans>X-Ray</Trans>} isChecked={xray} onChange={(e) => setXray(e.target.checked)} />
              <Checkbox
                label={<Trans>Grenade trajectory</Trans>}
                isChecked={trajectory}
                onChange={(e) => setTrajectory(e.target.checked)}
              />
              <Checkbox
                label={<Trans>Hide clan tags</Trans>}
                isChecked={hideClanTags}
                onChange={(e) => setHideClanTags(e.target.checked)}
              />
              <Checkbox
                label={<Trans>Hide in-game chat</Trans>}
                isChecked={tvNoChat}
                onChange={(e) => setTvNoChat(e.target.checked)}
              />
              <Checkbox
                label={<Trans>Persistent killfeed</Trans>}
                isChecked={persistentKillfeed}
                onChange={(e) => setPersistentKillfeed(e.target.checked)}
              />
            </div>
          </section>

          <section className="flex flex-col gap-12 rounded-12 bg-gray-100/80 p-16">
            <h3 className="text-body-strong text-gray-900">
              <Trans>Video, camera & audio</Trans>
            </h3>
            <div className="grid grid-cols-1 gap-12 sm:grid-cols-2 lg:grid-cols-4">
              <label className="flex flex-col gap-4">
                <span className="text-caption text-gray-600">
                  <Trans>Resolution</Trans>
                </span>
                <select
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value as NonNullable<StudioVisualOverrides['resolution']>)}
                  className="rounded-8 bg-gray-75 px-10 py-8 text-caption text-gray-900 outline-hidden"
                >
                  <option value="native">
                    <Trans>Native</Trans>
                  </option>
                  <option value="1920x1080">1920 × 1080 (16:9)</option>
                  <option value="1280x960">1280 × 960 (4:3)</option>
                  <option value="1680x1050">1680 × 1050 (16:10)</option>
                </select>
              </label>

              <label className="flex flex-col gap-4">
                <span className="text-caption text-gray-600">
                  <Trans>Voice audio</Trans>
                </span>
                <select
                  value={voice}
                  onChange={(e) => setVoice(e.target.value as NonNullable<StudioVisualOverrides['voice']>)}
                  className="rounded-8 bg-gray-75 px-10 py-8 text-caption text-gray-900 outline-hidden"
                >
                  <option value="mute">
                    <Trans>Muted</Trans>
                  </option>
                  <option value="team">
                    <Trans>Team only</Trans>
                  </option>
                  <option value="enemy">
                    <Trans>Enemy only</Trans>
                  </option>
                  <option value="all">
                    <Trans>All players</Trans>
                  </option>
                </select>
              </label>

              <label className="flex flex-col gap-4">
                <span className="text-caption text-gray-600">
                  <Trans>Camera FOV</Trans>
                </span>
                <select
                  value={fov}
                  onChange={(e) => setFov(Number(e.target.value))}
                  className="rounded-8 bg-gray-75 px-10 py-8 text-caption text-gray-900 tabular-nums outline-hidden"
                >
                  <option value={0}>
                    <Trans>Game default</Trans>
                  </option>
                  <option value={90}>90°</option>
                  <option value={100}>100°</option>
                  <option value={110}>110°</option>
                </select>
              </label>

              <label className="flex flex-col gap-4">
                <span className="text-caption text-gray-600 tabular-nums">
                  <Trans>Flash opacity ({flashPercent}%)</Trans>
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  disabled={hud === 'pov'}
                  value={hud === 'pov' ? 1 : flash}
                  onChange={(e) => setFlash(Number(e.target.value))}
                  className="mt-8 accent-blue-600"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-12 sm:grid-cols-2 lg:grid-cols-4">
              <label className="flex flex-col gap-4">
                <span className="text-caption text-gray-600">
                  <Trans>Pre-kill padding (s)</Trans>
                </span>
                <input
                  type="number"
                  min={0}
                  max={5}
                  step={0.5}
                  value={before}
                  onChange={(e) => setBefore(Math.min(5, Math.max(0, Number(e.target.value) || 0)))}
                  className="rounded-8 bg-gray-75 px-10 py-8 text-caption text-gray-900 tabular-nums outline-hidden"
                />
              </label>

              <label className="flex flex-col gap-4">
                <span className="text-caption text-gray-600">
                  <Trans>Post-kill padding (s)</Trans>
                </span>
                <input
                  type="number"
                  min={0.5}
                  max={10}
                  step={0.5}
                  value={after}
                  onChange={(e) => setAfter(Math.min(10, Math.max(0.5, Number(e.target.value) || 0.5)))}
                  className="rounded-8 bg-gray-75 px-10 py-8 text-caption text-gray-900 tabular-nums outline-hidden"
                />
              </label>

              <div className="flex items-end pb-8">
                <Checkbox
                  label={<Trans>Viewmodel FOV 68</Trans>}
                  isChecked={viewmodelFov68}
                  onChange={(e) => setViewmodelFov68(e.target.checked)}
                />
              </div>

              <div className="flex items-end pb-8">
                <Checkbox
                  label={<Trans>Third-person camera</Trans>}
                  isChecked={thirdPerson}
                  onChange={(e) => setThirdPerson(e.target.checked)}
                />
              </div>
            </div>
          </section>
        </div>

        <footer className="flex items-center justify-end gap-8 border-t border-t-gray-300 px-20 py-12">
          <Button isDisabled={busy} onClick={() => void onSaveOnly(preset, buildOverrides())}>
            <Trans>Save parameters</Trans>
          </Button>
          <Button
            variant={ButtonVariant.Primary}
            isDisabled={busy}
            onClick={() => void onConfirmAndStart(preset, buildOverrides())}
          >
            {startAction === 'resume' ? (
              <Trans>Confirm & resume recording</Trans>
            ) : (
              <Trans>Confirm & start recording</Trans>
            )}
          </Button>
        </footer>
      </div>
    </div>
  );
}
