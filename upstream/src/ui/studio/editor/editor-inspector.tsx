import React, { useState } from 'react';
import clsx from 'clsx';
import { Trans, useLingui } from '@lingui/react/macro';
import { preciseTime } from './editor-time';
import { Switch } from 'csdm/ui/components/inputs/switch';
import {
  CANVAS_PRESETS,
  FONT_FAMILIES,
  formatTimecode,
  getAudioClipDuration,
  getClipTimelineDuration,
  getVideoDuration,
  normalizeDocAudioClips,
  TEXT_PRESETS,
  type EditorAudioClip,
  type EditorClip,
  type EditorDocument,
  type EditorOutputConfig,
  type EditorSelection,
  type EditorTextOverlay,
  type EditorTransition,
  type LiteCutCanvasFit,
  type LiteCutCanvasId,
  type LiteCutFilterId,
  type LiteCutTransitionType,
} from './editor-types';
import { FilterGallery } from './filter-gallery';
import { ProSlider } from './pro-slider';
import { formatCleanClipTitle } from './video-thumbnails';

type ClipInspectorTab = 'visual' | 'speed' | 'audio';

type Props = {
  doc: EditorDocument;
  selection: EditorSelection;
  showCanvasPanel: boolean;
  onClose: () => void;
  onUpdateClip: (id: string, patch: Partial<EditorClip>) => void;
  onUpdateAllClips: (patch: Partial<EditorClip>) => void;
  onDeleteClip: (id: string) => void;
  onUpdateOverlay: (id: string, patch: Partial<EditorTextOverlay>) => void;
  onDeleteOverlay: (id: string) => void;
  onUpdateTransition: (fromClipId: string, toClipId: string, patch: Partial<EditorTransition>) => void;
  onApplyTransitionAll: (type: LiteCutTransitionType, durationSec: number) => void;
  onUpdateAudioClip: (id: string, patch: Partial<EditorAudioClip>) => void;
  onDeleteAudioClip: (id: string) => void;
  onFitAudioClipToVideoEnd: (id: string) => void;
  onUpdateOutput: (patch: Partial<EditorOutputConfig>) => void;
  onChangeCanvas: (canvasId: LiteCutCanvasId) => void;
};

const QUICK_SPEED_PRESETS = [0.5, 0.75, 1, 1.5, 2] as const;
const COLOR_SWATCHES = ['#ffffff', '#fde047', '#fbbf24', '#67e8f9', '#f87171', '#4ade80', '#f0abfc'] as const;

const TRANSITION_CHOICES: { id: LiteCutTransitionType; label: React.ReactNode }[] = [
  { id: 'cut', label: <Trans>Hard cut</Trans> },
  { id: 'fade', label: <Trans>Cross fade</Trans> },
  { id: 'flash', label: <Trans>White flash</Trans> },
  { id: 'dip', label: <Trans>Dip to black</Trans> },
  { id: 'zoom', label: <Trans>Zoom punch</Trans> },
  { id: 'wipe_l', label: <Trans>Wipe left</Trans> },
  { id: 'wipe_r', label: <Trans>Wipe right</Trans> },
  { id: 'slide_up', label: <Trans>Slide up</Trans> },
  { id: 'slide_down', label: <Trans>Slide down</Trans> },
];

function SliderField({
  label,
  valueDisplay,
  min,
  max,
  step,
  value,
  defaultValue,
  centerOrigin,
  onChange,
}: {
  label: React.ReactNode;
  valueDisplay: string;
  min: number;
  max: number;
  step: number;
  value: number;
  defaultValue?: number;
  centerOrigin?: boolean;
  onChange: (v: number) => void;
}) {
  const labelId = React.useId();
  return (
    <div
      className={clsx(
        'grid items-center text-caption',
        centerOrigin ? 'grid-cols-[auto_1fr_auto] gap-12' : 'grid-cols-[1fr_auto] gap-4',
      )}
    >
      <span id={labelId} className="col-start-1 row-start-1 min-w-48 text-gray-700">
        {label}
      </span>
      <span className="-col-start-2 row-start-1 min-w-40 rounded-4 bg-gray-100 px-8 py-2 text-center font-medium text-gray-900 tabular-nums">
        {valueDisplay}
      </span>
      <ProSlider
        ariaLabelledBy={labelId}
        widthClassName={centerOrigin ? 'col-start-2 row-start-1 w-full' : 'col-span-full w-full'}
        min={min}
        max={max}
        step={step}
        value={value}
        defaultValue={defaultValue}
        centerOrigin={centerOrigin}
        onChange={onChange}
      />
    </div>
  );
}

export const EditorInspector = React.memo(function EditorInspector({
  doc,
  selection,
  showCanvasPanel,
  onClose,
  onUpdateClip,
  onUpdateAllClips,
  onDeleteClip,
  onUpdateOverlay,
  onDeleteOverlay,
  onUpdateTransition,
  onApplyTransitionAll,
  onUpdateAudioClip,
  onDeleteAudioClip,
  onFitAudioClipToVideoEnd,
  onUpdateOutput,
  onChangeCanvas,
}: Props) {
  const { t } = useLingui();
  const [clipTab, setClipTab] = useState<ClipInspectorTab>('visual');

  const audioClips = normalizeDocAudioClips(doc);
  const selectedClip = selection.kind === 'clip' ? doc.clips.find((c) => c.id === selection.id) : undefined;
  const selectedOverlay = selection.kind === 'overlay' ? doc.overlays.find((o) => o.id === selection.id) : undefined;
  const selectedTransition =
    selection.kind === 'transition'
      ? doc.transitions.find((t) => t.fromClipId === selection.fromClipId && t.toClipId === selection.toClipId)
      : undefined;
  const selectedAudioClip =
    selection.kind === 'bgm' ? (audioClips.find((c) => c.id === selection.id) ?? audioClips[0]) : undefined;
  const isBgmSelected = Boolean(selectedAudioClip);
  const isCanvasView = showCanvasPanel && selection.kind === 'none';
  const isGlobalClipsView = !selectedClip && !selectedOverlay && !selectedTransition && !isBgmSelected && !isCanvasView;
  const videoDuration = getVideoDuration(doc);
  const videoEndLabel = formatTimecode(videoDuration);

  const isClipLikeView = Boolean(selectedClip) || isGlobalClipsView;
  const refClip = selectedClip ?? doc.clips[0];
  const hasClips = doc.clips.length > 0;

  const applyClipPatch = (patch: Partial<EditorClip>) => {
    if (selectedClip) {
      onUpdateClip(selectedClip.id, patch);
    } else if (hasClips) {
      onUpdateAllClips(patch);
    }
  };

  const activeFilter: LiteCutFilterId = refClip?.filterPreset ?? 'none';
  const activeBrightness = refClip?.brightness ?? 0;
  const activeContrast = refClip?.contrast ?? 0;
  const activeSaturation = refClip?.saturation ?? 0;
  const activeSpeed = refClip?.speed ?? 1;
  const activeReverse = refClip?.reverse ?? false;
  const activeMuted = refClip?.muted ?? false;
  const activeVolume = refClip?.volume ?? 1;
  const activeFadeIn = refClip?.fadeInSec ?? 0;
  const activeFadeOut = refClip?.fadeOutSec ?? 0;

  const colorDirty = selectedClip
    ? activeFilter !== 'none' || activeBrightness !== 0 || activeContrast !== 0 || activeSaturation !== 0
    : doc.clips.some((c) => c.filterPreset !== 'none' || c.brightness !== 0 || c.contrast !== 0 || c.saturation !== 0);

  const showCloseButton = !isGlobalClipsView && (!isCanvasView || hasClips);

  return (
    <aside className="flex h-full w-editor-inspector shrink-0 flex-col overflow-hidden rounded-12 border border-gray-300/70 bg-gray-75">
      {/* Header */}
      <div className="flex h-40 shrink-0 items-center justify-between border-b border-b-gray-300/70 px-16">
        <div className="flex min-w-0 items-center gap-8">
          <span className="truncate text-body-strong text-gray-900">
            {selectedClip ? (
              <Trans>Clip properties</Trans>
            ) : selectedOverlay ? (
              <Trans>Text properties</Trans>
            ) : selectedTransition ? (
              <Trans>Transition properties</Trans>
            ) : isBgmSelected ? (
              <Trans>BGM properties</Trans>
            ) : isCanvasView ? (
              <Trans>Canvas settings</Trans>
            ) : (
              <Trans>All clips properties</Trans>
            )}
          </span>
          {selectedClip && (
            <span className="shrink-0 text-caption text-gray-700 tabular-nums">
              {getClipTimelineDuration(selectedClip).toFixed(1)}s
            </span>
          )}
          {isGlobalClipsView && hasClips && (
            <span className="shrink-0 rounded-4 bg-blue-500/10 px-8 py-2 text-caption text-blue-700 tabular-nums dark:text-blue-400">
              {doc.clips.length} <Trans>clips</Trans>
            </span>
          )}
        </div>
        {showCloseButton && (
          <button
            type="button"
            aria-label={t`Close`}
            onClick={onClose}
            className="flex size-24 shrink-0 cursor-pointer items-center justify-center rounded-4 text-gray-700 transition-colors hover:bg-gray-200/70 hover:text-gray-900"
          >
            <svg viewBox="0 0 20 20" className="size-16 fill-none" aria-hidden="true">
              <path d="M6 6L14 14M14 6L6 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </div>

      {/* Sub-tabs for single clip or all clips (CapCut style: Visual | Speed | Audio) */}
      {isClipLikeView && (
        <div className="mx-12 mt-12 grid shrink-0 grid-cols-3 gap-2 rounded-8 bg-gray-100 p-4">
          {(
            [
              { key: 'visual', label: <Trans>Color & filter</Trans> },
              { key: 'speed', label: selectedClip ? <Trans>Trim & speed</Trans> : <Trans>Speed</Trans> },
              { key: 'audio', label: <Trans>Clip audio</Trans> },
            ] as { key: ClipInspectorTab; label: React.ReactNode }[]
          ).map((item) => {
            const active = clipTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={active}
                onClick={() => setClipTab(item.key)}
                className={clsx(
                  'min-h-28 cursor-pointer rounded-6 text-center text-caption transition-colors',
                  active
                    ? 'bg-gray-75 font-medium text-blue-700 shadow-xs dark:bg-gray-300 dark:text-blue-400'
                    : 'text-gray-700 hover:text-gray-900',
                )}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col gap-16 overflow-y-auto p-16">
        {isClipLikeView && (
          <>
            {/* Summary strip */}
            {selectedClip ? (
              <div className="flex items-center justify-between gap-8 rounded-8 bg-gray-100/80 px-12 py-8">
                <span className="truncate text-caption font-medium text-gray-900">
                  {formatCleanClipTitle(selectedClip.name, selectedClip.kills)}
                </span>
                <span className="shrink-0 text-caption text-gray-700 tabular-nums">
                  {formatTimecode(selectedClip.trimIn)} – {formatTimecode(selectedClip.trimOut)}
                </span>
              </div>
            ) : hasClips ? null : (
              <p className="rounded-8 bg-gray-100/70 p-12 text-caption leading-relaxed text-gray-700">
                <Trans>Add clips to the timeline to adjust color, speed and audio for all clips.</Trans>
              </p>
            )}

            {hasClips && clipTab === 'visual' && (
              <>
                <div className="flex flex-col gap-8">
                  <span className="text-caption font-semibold text-gray-900">
                    <Trans>Filters</Trans>
                  </span>
                  <FilterGallery
                    clips={doc.clips}
                    selectedClip={selectedClip}
                    compact={true}
                    onApply={(filterPreset) => applyClipPatch({ filterPreset })}
                  />
                </div>

                <div className="flex flex-col gap-12 border-t border-t-gray-300/60 pt-12">
                  <div className="flex items-center justify-between">
                    <span className="text-caption font-semibold text-gray-900">
                      <Trans>Color adjustments</Trans>
                    </span>
                    <button
                      type="button"
                      disabled={!colorDirty}
                      onClick={() =>
                        applyClipPatch({
                          filterPreset: 'none',
                          brightness: 0,
                          contrast: 0,
                          saturation: 0,
                        })
                      }
                      className="cursor-pointer rounded-4 bg-gray-100 px-8 py-2 text-caption text-gray-700 transition-colors hover:bg-gray-200 hover:text-gray-900 disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      <Trans>Reset</Trans>
                    </button>
                  </div>

                  <SliderField
                    label={<Trans>Brightness</Trans>}
                    valueDisplay={`${activeBrightness}`}
                    min={-50}
                    max={50}
                    step={1}
                    value={activeBrightness}
                    defaultValue={0}
                    centerOrigin={true}
                    onChange={(v) => applyClipPatch({ brightness: v })}
                  />
                  <SliderField
                    label={<Trans>Contrast</Trans>}
                    valueDisplay={`${activeContrast}`}
                    min={-50}
                    max={50}
                    step={1}
                    value={activeContrast}
                    defaultValue={0}
                    centerOrigin={true}
                    onChange={(v) => applyClipPatch({ contrast: v })}
                  />
                  <SliderField
                    label={<Trans>Saturation</Trans>}
                    valueDisplay={`${activeSaturation}`}
                    min={-100}
                    max={100}
                    step={1}
                    value={activeSaturation}
                    defaultValue={0}
                    centerOrigin={true}
                    onChange={(v) => applyClipPatch({ saturation: v })}
                  />
                </div>
              </>
            )}

            {hasClips && clipTab === 'speed' && (
              <>
                <div className="flex flex-col gap-10">
                  <SliderField
                    label={<Trans>Playback speed</Trans>}
                    valueDisplay={`${activeSpeed.toFixed(2)}x`}
                    min={0.25}
                    max={4}
                    step={0.05}
                    value={activeSpeed}
                    defaultValue={1}
                    onChange={(v) => applyClipPatch({ speed: Math.round(v * 100) / 100 })}
                  />
                  <div className="grid grid-cols-5 gap-4">
                    {QUICK_SPEED_PRESETS.map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => applyClipPatch({ speed: rate })}
                        className={clsx(
                          'cursor-pointer rounded-4 py-4 text-caption tabular-nums transition-colors',
                          Math.abs(activeSpeed - rate) < 0.01
                            ? 'bg-gray-900 font-medium text-gray-50'
                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200',
                        )}
                      >
                        {rate}x
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center justify-between pt-4">
                    <span className="text-caption text-gray-700">
                      <Trans>Reverse clip</Trans>
                    </span>
                    <Switch isChecked={activeReverse} onChange={(checked) => applyClipPatch({ reverse: checked })} />
                  </div>
                </div>

                {selectedClip && (
                  <div className="flex flex-col gap-12 border-t border-t-gray-300/60 pt-12">
                    <div className="flex flex-col gap-8">
                      <SliderField
                        label={<Trans>Freeze last frame</Trans>}
                        valueDisplay={`${(selectedClip.freezeFrameSec ?? 0).toFixed(1)}s`}
                        min={0}
                        max={15}
                        step={0.1}
                        value={selectedClip.freezeFrameSec ?? 0}
                        defaultValue={0}
                        onChange={(v) => onUpdateClip(selectedClip.id, { freezeFrameSec: Math.round(v * 10) / 10 })}
                      />
                      <div className="grid grid-cols-5 gap-4">
                        {[0, 1, 2, 3, 5].map((sec) => {
                          const currentFreeze = selectedClip.freezeFrameSec ?? 0;
                          const isActive = Math.abs(currentFreeze - sec) < 0.05;
                          return (
                            <button
                              key={sec}
                              type="button"
                              onClick={() => onUpdateClip(selectedClip.id, { freezeFrameSec: sec })}
                              className={clsx(
                                'cursor-pointer rounded-4 py-4 text-caption tabular-nums transition-colors',
                                isActive
                                  ? 'bg-gray-900 font-medium text-gray-50'
                                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200',
                              )}
                            >
                              {sec === 0 ? <Trans>Off</Trans> : `${sec}s`}
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-caption leading-relaxed text-gray-700">
                        <Trans>Holds the clip&apos;s final frame while BGM continues playing and fading out.</Trans>
                      </p>
                    </div>

                    <div className="flex flex-col gap-12 border-t border-t-gray-300/60 pt-12">
                      <SliderField
                        label={<Trans>Trim in</Trans>}
                        valueDisplay={preciseTime(selectedClip.trimIn)}
                        min={0}
                        max={Math.max(0, selectedClip.trimOut - 0.2)}
                        step={0.05}
                        value={selectedClip.trimIn}
                        defaultValue={0}
                        onChange={(v) => onUpdateClip(selectedClip.id, { trimIn: Math.round(v * 100) / 100 })}
                      />
                      <SliderField
                        label={<Trans>Trim out</Trans>}
                        valueDisplay={preciseTime(selectedClip.trimOut)}
                        min={Math.min(selectedClip.sourceDuration, selectedClip.trimIn + 0.2)}
                        max={selectedClip.sourceDuration}
                        step={0.05}
                        value={selectedClip.trimOut}
                        defaultValue={selectedClip.sourceDuration}
                        onChange={(v) => onUpdateClip(selectedClip.id, { trimOut: Math.round(v * 100) / 100 })}
                      />
                    </div>
                  </div>
                )}
              </>
            )}

            {hasClips && clipTab === 'audio' && (
              <div className="flex flex-col gap-12">
                <div className="flex items-center justify-between">
                  <span className="text-caption text-gray-700">
                    <Trans>Mute</Trans>
                  </span>
                  <Switch isChecked={activeMuted} onChange={(checked) => applyClipPatch({ muted: checked })} />
                </div>
                <SliderField
                  label={<Trans>Volume</Trans>}
                  valueDisplay={`${Math.round(activeVolume * 100)}%`}
                  min={0}
                  max={2}
                  step={0.05}
                  value={activeVolume}
                  defaultValue={1}
                  onChange={(v) => applyClipPatch({ volume: v })}
                />
                <SliderField
                  label={<Trans>Fade in</Trans>}
                  valueDisplay={`${activeFadeIn.toFixed(1)}s`}
                  min={0}
                  max={3}
                  step={0.1}
                  value={activeFadeIn}
                  defaultValue={0}
                  onChange={(v) => applyClipPatch({ fadeInSec: v })}
                />
                <SliderField
                  label={<Trans>Fade out</Trans>}
                  valueDisplay={`${activeFadeOut.toFixed(1)}s`}
                  min={0}
                  max={3}
                  step={0.1}
                  value={activeFadeOut}
                  defaultValue={0}
                  onChange={(v) => applyClipPatch({ fadeOutSec: v })}
                />
              </div>
            )}

            {selectedClip && (
              <button
                type="button"
                onClick={() => onDeleteClip(selectedClip.id)}
                className="mt-auto cursor-pointer rounded-8 bg-gray-100 px-12 py-8 text-caption text-red-400 transition-colors hover:bg-red-600/15"
              >
                <Trans>Remove clip from timeline</Trans>
              </button>
            )}
          </>
        )}

        {selectedOverlay && (
          <>
            <div className="flex flex-col gap-8">
              <label className="text-caption font-medium text-gray-700">
                <Trans>Text content</Trans>
              </label>
              <textarea
                rows={2}
                value={selectedOverlay.content}
                onChange={(e) => onUpdateOverlay(selectedOverlay.id, { content: e.target.value })}
                className="rounded-8 bg-gray-100 p-8 text-caption text-gray-900 ring-1 ring-gray-300/70 focus:ring-gray-600 focus:outline-hidden"
              />
            </div>

            <div className="flex flex-col gap-12">
              <div className="flex flex-col gap-4">
                <label className="text-caption text-gray-700">
                  <Trans>Font</Trans>
                </label>
                <select
                  value={selectedOverlay.fontFamily}
                  onChange={(e) => onUpdateOverlay(selectedOverlay.id, { fontFamily: e.target.value })}
                  className="h-32 appearance-none rounded-8 bg-gray-100 px-8 pr-24 text-caption text-gray-900 ring-1 ring-gray-300/70"
                >
                  {FONT_FAMILIES.map((font) => (
                    <option key={font} value={font}>
                      {font}
                    </option>
                  ))}
                </select>
              </div>

              <SliderField
                label={<Trans>Font size</Trans>}
                valueDisplay={`${selectedOverlay.fontSize} px`}
                min={18}
                max={160}
                step={2}
                value={selectedOverlay.fontSize}
                defaultValue={56}
                onChange={(v) => onUpdateOverlay(selectedOverlay.id, { fontSize: v })}
              />

              <div className="flex items-center justify-between gap-8">
                <span className="text-caption text-gray-700">
                  <Trans>Color</Trans>
                </span>
                <div className="flex items-center gap-4">
                  {COLOR_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => onUpdateOverlay(selectedOverlay.id, { fillColor: hex })}
                      style={{ backgroundColor: hex }}
                      className={clsx(
                        'size-16 cursor-pointer rounded-full',
                        selectedOverlay.fillColor.toLowerCase() === hex
                          ? 'ring-2 ring-gray-900 ring-offset-1 ring-offset-gray-75'
                          : 'ring-1 ring-black/30',
                      )}
                    />
                  ))}
                  <input
                    type="color"
                    value={selectedOverlay.fillColor}
                    onChange={(e) => onUpdateOverlay(selectedOverlay.id, { fillColor: e.target.value })}
                    className="size-16 cursor-pointer border-0 bg-transparent p-0"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-12 border-t border-t-gray-300/60 pt-12">
              <SliderField
                label={<Trans>Duration</Trans>}
                valueDisplay={`${selectedOverlay.duration.toFixed(1)}s`}
                min={0.2}
                max={20}
                step={0.1}
                value={selectedOverlay.duration}
                defaultValue={2.5}
                onChange={(v) => onUpdateOverlay(selectedOverlay.id, { duration: Math.round(v * 100) / 100 })}
              />
              <SliderField
                label={<Trans>Horizontal (X)</Trans>}
                valueDisplay={`${Math.round(selectedOverlay.x * 100)}%`}
                min={0.05}
                max={0.95}
                step={0.01}
                value={selectedOverlay.x}
                defaultValue={0.5}
                onChange={(v) => onUpdateOverlay(selectedOverlay.id, { x: v })}
              />
              <SliderField
                label={<Trans>Vertical (Y)</Trans>}
                valueDisplay={`${Math.round(selectedOverlay.y * 100)}%`}
                min={0.05}
                max={0.95}
                step={0.01}
                value={selectedOverlay.y}
                defaultValue={0.72}
                onChange={(v) => onUpdateOverlay(selectedOverlay.id, { y: v })}
              />
              <SliderField
                label={<Trans>Opacity</Trans>}
                valueDisplay={`${Math.round(selectedOverlay.opacity * 100)}%`}
                min={0.1}
                max={1}
                step={0.05}
                value={selectedOverlay.opacity}
                defaultValue={1}
                onChange={(v) => onUpdateOverlay(selectedOverlay.id, { opacity: v })}
              />
            </div>

            <div className="flex flex-wrap gap-4 border-t border-t-gray-300/60 pt-12">
              {TEXT_PRESETS.slice(0, 4).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    onUpdateOverlay(selectedOverlay.id, {
                      presetId: preset.id,
                      fillColor: preset.fillColor,
                      fontSize: preset.fontSize,
                      fontWeight: preset.fontWeight,
                    })
                  }
                  className="cursor-pointer rounded-4 bg-gray-100 px-8 py-4 text-caption text-gray-700 hover:bg-gray-200 hover:text-gray-900"
                >
                  {preset.sample}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onDeleteOverlay(selectedOverlay.id)}
              className="mt-auto cursor-pointer rounded-8 bg-gray-100 px-12 py-8 text-caption text-red-400 hover:bg-red-600/15"
            >
              <Trans>Delete text layer</Trans>
            </button>
          </>
        )}

        {selectedTransition && (
          <>
            <div className="grid grid-cols-2 gap-8">
              {TRANSITION_CHOICES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    onUpdateTransition(selectedTransition.fromClipId, selectedTransition.toClipId, { type: item.id })
                  }
                  className={clsx(
                    'cursor-pointer rounded-8 p-8 text-left text-caption transition-all',
                    selectedTransition.type === item.id
                      ? 'bg-gray-200 font-medium text-gray-900 ring-1 ring-gray-600'
                      : 'bg-gray-100 text-gray-700 ring-1 ring-gray-300/60 hover:bg-gray-200/60',
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {selectedTransition.type !== 'cut' && (
              <SliderField
                label={<Trans>Transition duration</Trans>}
                valueDisplay={`${selectedTransition.durationSec.toFixed(2)}s`}
                min={0.1}
                max={2.0}
                step={0.05}
                value={selectedTransition.durationSec}
                defaultValue={0.35}
                onChange={(v) =>
                  onUpdateTransition(selectedTransition.fromClipId, selectedTransition.toClipId, { durationSec: v })
                }
              />
            )}

            <button
              type="button"
              onClick={() => onApplyTransitionAll(selectedTransition.type, selectedTransition.durationSec)}
              className="cursor-pointer rounded-8 bg-gray-100 px-12 py-8 text-caption text-gray-800 ring-1 ring-gray-300/70 hover:bg-gray-200"
            >
              <Trans>Apply to all cut points</Trans>
            </button>
          </>
        )}

        {selectedAudioClip && (
          <>
            <div className="rounded-8 bg-gray-100/80 px-12 py-8">
              <p className="truncate text-caption font-medium text-gray-900">{selectedAudioClip.name}</p>
              <p className="mt-2 text-caption text-gray-700 tabular-nums">
                {formatTimecode(selectedAudioClip.trimIn)} – {formatTimecode(selectedAudioClip.trimOut)} ·{' '}
                {getAudioClipDuration(selectedAudioClip).toFixed(1)}s
              </p>
            </div>
            {videoDuration > 0 &&
              selectedAudioClip.timelineStart + getAudioClipDuration(selectedAudioClip) > videoDuration + 0.05 && (
                <button
                  type="button"
                  onClick={() => onFitAudioClipToVideoEnd(selectedAudioClip.id)}
                  className="cursor-pointer rounded-8 bg-blue-600/15 px-12 py-8 text-caption font-medium text-blue-500 transition-colors hover:bg-blue-600/25"
                >
                  <Trans>Trim to match video end ({videoEndLabel})</Trans>
                </button>
              )}
            <SliderField
              label={<Trans>BGM volume</Trans>}
              valueDisplay={`${Math.round(selectedAudioClip.volume * 100)}%`}
              min={0}
              max={2}
              step={0.05}
              value={selectedAudioClip.volume}
              defaultValue={0.45}
              onChange={(v) => onUpdateAudioClip(selectedAudioClip.id, { volume: v })}
            />
            <div className="flex items-center justify-between pt-2">
              <span className="text-caption text-gray-700">
                <Trans>Mute audio clip</Trans>
              </span>
              <Switch
                isChecked={selectedAudioClip.muted}
                onChange={(checked) => onUpdateAudioClip(selectedAudioClip.id, { muted: checked })}
              />
            </div>
            <SliderField
              label={<Trans>Start offset</Trans>}
              valueDisplay={preciseTime(selectedAudioClip.timelineStart)}
              min={0}
              max={Math.max(60, Math.ceil(videoDuration))}
              step={0.1}
              value={selectedAudioClip.timelineStart}
              defaultValue={0}
              onChange={(v) => onUpdateAudioClip(selectedAudioClip.id, { timelineStart: Math.round(v * 100) / 100 })}
            />
            <SliderField
              label={<Trans>Trim in</Trans>}
              valueDisplay={preciseTime(selectedAudioClip.trimIn)}
              min={0}
              max={Math.max(0.2, selectedAudioClip.trimOut - 0.2)}
              step={0.1}
              value={selectedAudioClip.trimIn}
              defaultValue={0}
              onChange={(v) => onUpdateAudioClip(selectedAudioClip.id, { trimIn: Math.round(v * 100) / 100 })}
            />
            <SliderField
              label={<Trans>Trim out</Trans>}
              valueDisplay={preciseTime(selectedAudioClip.trimOut)}
              min={Math.min(selectedAudioClip.sourceDuration, selectedAudioClip.trimIn + 0.2)}
              max={Math.max(0.2, selectedAudioClip.sourceDuration)}
              step={0.1}
              value={selectedAudioClip.trimOut}
              defaultValue={selectedAudioClip.sourceDuration}
              onChange={(v) => onUpdateAudioClip(selectedAudioClip.id, { trimOut: Math.round(v * 100) / 100 })}
            />
            <SliderField
              label={<Trans>Fade in</Trans>}
              valueDisplay={`${selectedAudioClip.fadeInSec.toFixed(1)}s`}
              min={0}
              max={5}
              step={0.1}
              value={selectedAudioClip.fadeInSec}
              defaultValue={0.5}
              onChange={(v) => onUpdateAudioClip(selectedAudioClip.id, { fadeInSec: v })}
            />
            <SliderField
              label={<Trans>Fade out</Trans>}
              valueDisplay={`${selectedAudioClip.fadeOutSec.toFixed(1)}s`}
              min={0}
              max={5}
              step={0.1}
              value={selectedAudioClip.fadeOutSec}
              defaultValue={1.5}
              onChange={(v) => onUpdateAudioClip(selectedAudioClip.id, { fadeOutSec: v })}
            />
            <button
              type="button"
              onClick={() => onDeleteAudioClip(selectedAudioClip.id)}
              className="mt-auto cursor-pointer rounded-8 bg-gray-100 px-12 py-8 text-caption text-red-400 hover:bg-red-600/15"
            >
              <Trans>Delete audio clip</Trans>
            </button>
          </>
        )}

        {isCanvasView && (
          <>
            <div className="flex flex-col gap-8">
              <p className="text-caption font-medium text-gray-700">
                <Trans>Canvas aspect ratio</Trans>
              </p>
              <div className="grid grid-cols-2 gap-8">
                {CANVAS_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={doc.output.canvasId === preset.id}
                    onClick={() => onChangeCanvas(preset.id)}
                    className={clsx(
                      'flex cursor-pointer flex-col items-center gap-2 rounded-8 px-8 py-10 transition-colors',
                      doc.output.canvasId === preset.id
                        ? 'bg-blue-500/10 text-blue-700 ring-1 ring-blue-500 dark:text-blue-400'
                        : 'bg-gray-100 text-gray-700 ring-1 ring-gray-300/60 hover:bg-gray-200/60',
                    )}
                  >
                    <div className="mb-4 flex size-32 items-center justify-center" aria-hidden="true">
                      <span
                        className="max-h-full max-w-full rounded-4 border-2 border-current"
                        style={{
                          aspectRatio: preset.width / preset.height,
                          width: preset.width >= preset.height ? '100%' : undefined,
                          height: preset.height > preset.width ? '100%' : undefined,
                        }}
                      />
                    </div>
                    <p className="text-caption font-medium tabular-nums">{preset.tag}</p>
                    <p className="text-caption text-gray-700 tabular-nums">
                      {preset.width}×{preset.height}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-8 border-t border-t-gray-300/60 pt-12">
              <p className="text-caption font-medium text-gray-700">
                <Trans>Canvas fit mode</Trans>
              </p>
              <div className="grid grid-cols-3 gap-4 rounded-8 bg-gray-100 p-4">
                {(
                  [
                    { id: 'contain', label: <Trans>Fit</Trans> },
                    { id: 'cover', label: <Trans>Fill</Trans> },
                    { id: 'blur', label: <Trans>Blur BG</Trans> },
                  ] as { id: LiteCutCanvasFit; label: React.ReactNode }[]
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onUpdateOutput({ canvasFit: item.id })}
                    className={clsx(
                      'cursor-pointer rounded-4 py-4 text-caption transition-colors',
                      doc.output.canvasFit === item.id
                        ? 'bg-gray-900 font-medium text-gray-50'
                        : 'text-gray-700 hover:text-gray-900',
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              {doc.output.canvasFit === 'blur' && (
                <SliderField
                  label={<Trans>Background blur</Trans>}
                  valueDisplay={`${doc.output.blurAmount}`}
                  min={8}
                  max={64}
                  step={2}
                  value={doc.output.blurAmount}
                  defaultValue={24}
                  onChange={(v) => onUpdateOutput({ blurAmount: v })}
                />
              )}
            </div>
          </>
        )}
      </div>
    </aside>
  );
});
