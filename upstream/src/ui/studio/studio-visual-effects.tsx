import React, { useState } from 'react';
import clsx from 'clsx';
import { CheckIcon } from 'csdm/ui/icons/check-icon';
import { Trans, useLingui } from '@lingui/react/macro';
import type {
  StudioMapMaterialId,
  StudioSkyboxId,
  StudioVisualOverrides,
} from 'csdm/server/handlers/renderer-process/video/studio-handler';

export type SceneLight = 'day' | 'rain' | 'snow' | 'night_storm';
export type SceneGround = 'dry' | 'wet' | 'snow';
export type SceneLevel = '0' | '1' | '2';

export type LayeredScene = {
  light: SceneLight;
  ground: SceneGround;
  rain: SceneLevel;
  snow: SceneLevel;
  bolt: SceneLevel;
};

const LEGACY_SCENE_MAP: Record<string, string> = {
  default: 'day.dry.000',
  rain: 'rain.wet.100',
  snow: 'snow.snow.010',
  night_storm: 'night_storm.wet.101',
  downpour: 'rain.wet.200',
  thunderstorm: 'night_storm.wet.202',
  sleet: 'rain.wet.110',
  blizzard: 'snow.snow.020',
  thundersnow: 'night_storm.wet.222',
};

const LAYERED_SCENE_RE = /^fx2\.(day|rain|snow|night_storm)\.(dry|wet|snow)\.([012])([012])([012])$/;

export function readLayeredScene(weather: string | undefined): LayeredScene {
  const raw = (weather ?? 'default').trim().toLowerCase();
  const token = LAYERED_SCENE_RE.test(raw) ? raw : `fx2.${LEGACY_SCENE_MAP[raw] ?? LEGACY_SCENE_MAP.default}`;
  const match = LAYERED_SCENE_RE.exec(token);
  if (!match) {
    return { light: 'day', ground: 'dry', rain: '0', snow: '0', bolt: '0' };
  }
  return {
    light: match[1] as SceneLight,
    ground: match[2] as SceneGround,
    rain: match[3] as SceneLevel,
    snow: match[4] as SceneLevel,
    bolt: match[5] as SceneLevel,
  };
}

export function writeLayeredScene(scene: LayeredScene): string {
  const token = `${scene.light}.${scene.ground}.${scene.rain}${scene.snow}${scene.bolt}`;
  if (token === LEGACY_SCENE_MAP.default) {
    return 'default';
  }
  return `fx2.${token}`;
}

export const STANDARD_SKYBOXES: readonly { id: StudioSkyboxId; index: number }[] = [
  { id: 'cartoon', index: 0 },
  { id: 'cartoon1', index: 1 },
  { id: 'cartoon2', index: 2 },
  { id: 'cartoon3', index: 3 },
  { id: 'cartoon4', index: 4 },
  { id: 'cartoon5', index: 5 },
  { id: 'cartoon6', index: 6 },
  { id: 'cartoon7', index: 7 },
  { id: 'cartoon8', index: 8 },
  { id: 'cartoon9', index: 9 },
  { id: 'cartoon10', index: 10 },
];

export const CHROMA_SKYBOXES: readonly { id: 'chroma_green' | 'chroma_blue'; swatch: string }[] = [
  { id: 'chroma_green', swatch: '#00c832' },
  { id: 'chroma_blue', swatch: '#0055ff' },
];

export function getSkyboxPreviewSrc(id: StudioSkyboxId): string | null {
  if (id === 'default') {
    return null;
  }
  return `file://${window.csdm.IMAGES_FOLDER_PATH}/skyboxes/${id}.webp`;
}

function useSkyboxDisplayName() {
  const { t } = useLingui();
  return (id: StudioSkyboxId | undefined): string => {
    if (!id || id === 'default') {
      return t`Default`;
    }
    if (id === 'chroma_green') {
      return t`Green screen sky`;
    }
    if (id === 'chroma_blue') {
      return t`Blue screen sky`;
    }
    if (id === 'cartoon1') {
      return t`Aurora sky 1`;
    }
    const std = STANDARD_SKYBOXES.find((item) => item.id === id);
    if (std) {
      const { index } = std;
      return t`Stylized sky ${index}`;
    }
    return id;
  };
}

const SCENE_PRESET_DEFS: readonly {
  id: 'default' | 'rain' | 'downpour' | 'snow' | 'blizzard' | 'storm' | 'thunderstorm' | 'sleet' | 'thundersnow';
  weather: string;
  material?: StudioMapMaterialId;
}[] = [
  { id: 'default', weather: 'default', material: 'default' },
  { id: 'rain', weather: 'fx2.rain.wet.100' },
  { id: 'downpour', weather: 'fx2.rain.wet.200' },
  { id: 'snow', weather: 'fx2.snow.snow.010' },
  { id: 'blizzard', weather: 'fx2.snow.snow.020' },
  { id: 'storm', weather: 'fx2.night_storm.wet.101' },
  { id: 'thunderstorm', weather: 'fx2.night_storm.wet.202' },
  { id: 'sleet', weather: 'fx2.rain.wet.110' },
  { id: 'thundersnow', weather: 'fx2.night_storm.wet.222' },
];

function SegmentedRow<T extends string>({
  label,
  value,
  disabled,
  options,
  onChange,
}: {
  label: string;
  value: T;
  disabled: boolean;
  options: readonly { value: T; label: string }[];
  onChange: (next: T) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4" role="group" aria-label={label}>
      <span className="text-caption text-gray-700">{label}</span>
      <div className="flex flex-wrap gap-4">
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={opt.value}
              aria-pressed={active}
              type="button"
              disabled={disabled}
              onClick={() => onChange(opt.value)}
              className={clsx(
                'min-h-28 cursor-pointer rounded-8 px-10 py-4 text-caption font-medium transition-colors duration-85 focus-visible:outline-2 focus-visible:outline-blue-500 disabled:opacity-50',
                active
                  ? 'bg-blue-500/15 text-blue-700 dark:text-blue-400'
                  : 'bg-gray-75 text-gray-700 hover:bg-gray-200 hover:text-gray-900',
              )}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

type Props = {
  skybox: StudioSkyboxId;
  material: StudioMapMaterialId;
  weather: string;
  disabled: boolean;
  compact?: boolean;
  onPatch: (partial: Partial<StudioVisualOverrides>) => void;
};

export function VisualEffectsSection({ skybox, material, weather, disabled, compact = false, onPatch }: Props) {
  const { t } = useLingui();
  const getSkyboxDisplayName = useSkyboxDisplayName();
  const [skyboxGalleryOpen, setSkyboxGalleryOpen] = useState(false);
  const scene = readLayeredScene(weather);
  const normalizedWeather = writeLayeredScene(scene);

  const presetLabels: Record<(typeof SCENE_PRESET_DEFS)[number]['id'], string> = {
    default: t`Default`,
    rain: t`Light rain`,
    downpour: t`Downpour`,
    snow: t`Winter snow`,
    blizzard: t`Blizzard`,
    storm: t`Night storm`,
    thunderstorm: t`Thunderstorm`,
    sleet: t`Sleet`,
    thundersnow: t`Thundersnow`,
  };

  const updateScene = (partial: Partial<LayeredScene>) => {
    const next: LayeredScene = { ...scene, ...partial };
    onPatch({ weather: writeLayeredScene(next) });
  };

  const hasAnyVisualEffect = skybox !== 'default' || material !== 'default' || normalizedWeather !== 'default';
  const hasFrost = scene.rain === '0' && (scene.light === 'snow' || scene.snow !== '0' || scene.ground === 'snow');
  const hasRainAndSnow = scene.rain !== '0' && scene.snow !== '0';

  const gallery: StudioSkyboxId[] = skyboxGalleryOpen
    ? ['default', ...STANDARD_SKYBOXES.map((item) => item.id), ...CHROMA_SKYBOXES.map((item) => item.id)]
    : [
        'default',
        skybox !== 'default' && !skybox.startsWith('chroma_') ? skybox : 'cartoon1',
        'chroma_green',
        'chroma_blue',
      ];

  return (
    <section className="flex flex-col gap-12 rounded-16 bg-gray-100/70 p-12">
      <div className="flex items-start justify-between gap-8">
        <div className="flex flex-col gap-2">
          <h3 className="text-body-strong text-gray-900">
            <Trans>Visual effects</Trans>
          </h3>
          <p className="text-caption text-gray-700">
            <Trans>Freely combine 13 skyboxes, lighting, terrain, reflections, rain, snow, and lightning.</Trans>
          </p>
        </div>
        {hasAnyVisualEffect && !disabled && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onPatch({ skybox: 'default', material: 'default', weather: 'default' })}
            className="min-h-28 shrink-0 cursor-pointer rounded-6 bg-gray-200 px-8 py-4 text-caption text-gray-800 transition-colors duration-85 hover:bg-gray-300 disabled:opacity-50"
          >
            <Trans>Reset</Trans>
          </button>
        )}
      </div>

      <div className="flex flex-col gap-8 rounded-12 bg-gray-75 p-10">
        <div className="flex flex-wrap items-center justify-between gap-8">
          <div className="flex flex-wrap items-center gap-8">
            <span className="text-caption font-semibold text-gray-900">
              <Trans>Skybox</Trans>
            </span>
            <span className="text-caption text-blue-700 dark:text-blue-400">{getSkyboxDisplayName(skybox)}</span>
          </div>
          <button
            type="button"
            aria-expanded={skyboxGalleryOpen}
            onClick={() => setSkyboxGalleryOpen((prev) => !prev)}
            className="min-h-28 cursor-pointer rounded-8 bg-gray-100 px-8 text-caption text-gray-800 hover:bg-gray-200 focus-visible:outline-blue-500"
          >
            {skyboxGalleryOpen ? t`Collapse` : t`All 13 skyboxes`}
          </button>
        </div>
        <div className={clsx('grid gap-4', skyboxGalleryOpen && !compact ? 'grid-cols-3' : 'grid-cols-4')}>
          {gallery.map((id) => {
            const active = id === skybox;
            const src = getSkyboxPreviewSrc(id);
            const label = getSkyboxDisplayName(id);
            const chroma = CHROMA_SKYBOXES.find((item) => item.id === id);
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                aria-label={label}
                title={label}
                disabled={disabled}
                onClick={() => onPatch({ skybox: id })}
                className={clsx(
                  'flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-8 border text-left transition-colors duration-85 focus-visible:outline-blue-500 disabled:cursor-default',
                  active
                    ? 'border-blue-500 bg-blue-500/15 text-blue-700 dark:text-blue-400'
                    : 'border-gray-300/60 bg-gray-100 text-gray-800 enabled:hover:border-blue-500/60',
                )}
              >
                <span className="relative flex aspect-video w-full items-center justify-center bg-gray-200 text-center text-caption">
                  {chroma ? (
                    <span className="size-full" style={{ backgroundColor: chroma.swatch }} />
                  ) : src ? (
                    <img src={src} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
                  ) : (
                    <span className="px-4 text-gray-700">
                      <Trans>Map default</Trans>
                    </span>
                  )}
                  {active && (
                    <span className="absolute top-2 right-2 flex size-16 items-center justify-center rounded-full bg-blue-700 text-white dark:bg-blue-400 dark:text-black">
                      <CheckIcon className="size-10" aria-hidden="true" />
                    </span>
                  )}
                </span>
                <span className="w-full truncate px-2 py-4 text-center text-caption font-medium">
                  {id === 'chroma_green' ? t`Green screen` : id === 'chroma_blue' ? t`Blue screen` : label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick Scene Mood Presets */}
      <div className="flex flex-col gap-4">
        <span className="text-caption text-gray-700">
          <Trans>Quick atmosphere</Trans>
        </span>
        <div className="grid grid-cols-3 gap-4">
          {SCENE_PRESET_DEFS.map((preset) => {
            const active =
              preset.weather === 'default'
                ? normalizedWeather === 'default' && material === 'default'
                : normalizedWeather === preset.weather;
            return (
              <button
                key={preset.id}
                aria-pressed={active}
                type="button"
                disabled={disabled}
                onClick={() =>
                  onPatch({
                    weather: preset.weather,
                    ...(preset.material !== undefined ? { material: preset.material } : {}),
                  })
                }
                className={clsx(
                  'min-h-28 cursor-pointer rounded-8 px-10 py-4 text-caption font-medium transition-colors duration-85 focus-visible:outline-2 focus-visible:outline-blue-500 disabled:opacity-50',
                  active
                    ? 'bg-blue-500/15 text-blue-700 dark:text-blue-400'
                    : 'bg-gray-75 text-gray-700 hover:bg-gray-200 hover:text-gray-900',
                )}
              >
                {presetLabels[preset.id]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Layered Scene Controls (Independent Lighting / Ground / Reflections / Rain / Snow / Lightning) */}
      <div className={clsx('grid gap-10', compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1')}>
        <SegmentedRow
          label={t`Ambient lighting`}
          value={scene.light}
          disabled={disabled}
          onChange={(light) => updateScene({ light })}
          options={[
            { value: 'day', label: t`Daylight` },
            { value: 'rain', label: t`Overcast` },
            { value: 'snow', label: t`Winter` },
            { value: 'night_storm', label: t`Night storm` },
          ]}
        />

        <SegmentedRow
          label={t`Ground surface`}
          value={scene.ground}
          disabled={disabled}
          onChange={(ground) => updateScene({ ground })}
          options={[
            { value: 'dry', label: t`Default` },
            { value: 'wet', label: t`Wet rain` },
            { value: 'snow', label: t`Snow cover` },
          ]}
        />

        <SegmentedRow
          label={t`Ground reflection`}
          value={material === 'snow_ground' ? 'default' : material}
          disabled={disabled}
          onChange={(nextMaterial) => onPatch({ material: nextMaterial })}
          options={[
            { value: 'default', label: t`Off` },
            { value: 'waxed_reflection', label: t`Waxed` },
            { value: 'waxed_reflection_strong', label: t`Strong reflection` },
          ]}
        />

        <div className="grid gap-8">
          <SegmentedRow
            label={t`Rain`}
            value={scene.rain}
            disabled={disabled}
            onChange={(rain) => updateScene({ rain })}
            options={[
              { value: '0', label: t`Off` },
              { value: '1', label: t`Light` },
              { value: '2', label: t`Heavy` },
            ]}
          />

          <SegmentedRow
            label={t`Snow`}
            value={scene.snow}
            disabled={disabled}
            onChange={(snow) => updateScene({ snow })}
            options={[
              { value: '0', label: t`Off` },
              { value: '1', label: t`Light` },
              { value: '2', label: t`Blizzard` },
            ]}
          />

          <SegmentedRow
            label={t`Lightning`}
            value={scene.bolt}
            disabled={disabled}
            onChange={(bolt) => updateScene({ bolt })}
            options={[
              { value: '0', label: t`Off` },
              { value: '1', label: t`Normal` },
              { value: '2', label: t`Intense` },
            ]}
          />
        </div>
      </div>

      {(hasFrost || hasRainAndSnow || skybox === 'chroma_green' || skybox === 'chroma_blue') && (
        <div className="rounded-6 bg-gray-75 px-10 py-4 text-caption text-gray-700">
          {hasRainAndSnow ? (
            <Trans>Rain + snow active: weapon &amp; gloves prioritize rain droplets.</Trans>
          ) : hasFrost ? (
            <Trans>Winter/snow active: weapon &amp; gloves automatically get frost effects.</Trans>
          ) : null}
          {(skybox === 'chroma_green' || skybox === 'chroma_blue') && (
            <span>
              {hasFrost || hasRainAndSnow ? ' · ' : ''}
              <Trans>Chroma key skybox uses MapFX chroma map pack for clean keying.</Trans>
            </span>
          )}
        </div>
      )}
    </section>
  );
}
