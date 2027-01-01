import React, { useRef, useState, useLayoutEffect } from 'react';
import clsx from 'clsx';
import { Trans, useLingui } from '@lingui/react/macro';
import { Button, ButtonVariant } from 'csdm/ui/components/buttons/button';
import { Switch } from 'csdm/ui/components/inputs/switch';
import type { StudioConfig } from 'csdm/server/handlers/renderer-process/video/studio-handler';
import { useVideoThumbnails } from './video-thumbnails';
import { ProSlider } from './pro-slider';
import {
  formatTimecode,
  getVideoDuration,
  exportFrameRate,
  sanitizeOutputBaseName,
  stripVideoExtension,
  type EditorDocument,
  type EditorOutputConfig,
  type LiteCutEncoder,
  type LiteCutOutputFormat,
  type FrameBlendMode,
  type FrameBlendStrength,
} from './editor-types';

type Props = {
  doc: EditorDocument;
  config?: StudioConfig;
  disabled: boolean;
  onClose: () => void;
  onSettings: () => void;
  onExport: (output: EditorOutputConfig) => void;
};

export function EditorExportDialog({ doc, config, disabled, onClose, onSettings, onExport }: Props) {
  const { t } = useLingui();
  const ref = useRef<HTMLDialogElement>(null);
  const [output, setOutput] = useState(() => ({ ...doc.output, filename: stripVideoExtension(doc.output.filename) }));
  const onUpdateOutput = (patch: Partial<EditorOutputConfig>) => setOutput((prev) => ({ ...prev, ...patch }));
  const blendMode = output.frameBlendMode ?? 'off';
  const blendStrength = output.frameBlendStrength ?? 'medium';
  const framemeldReady = Boolean(config?.framemeldAvailable);
  const framemeldSharpenReady = Boolean(config?.framemeldSharpenAvailable);
  const blocked = blendMode !== 'off' && !framemeldReady;
  const duration = getVideoDuration(doc);
  const fps = exportFrameRate(output);
  const name = sanitizeOutputBaseName(output.filename, sanitizeOutputBaseName(doc.name ?? ''));
  const poster = useVideoThumbnails(doc.clips[0]?.filePath);
  const folder = config?.montageExportDir?.trim();
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={t`Export video`}
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="m-auto w-editor-export max-w-full overflow-hidden rounded-16 bg-gray-75 text-gray-900 shadow-lg ring-1 ring-gray-300 backdrop:bg-black/60"
    >
      <div className="flex max-h-editor-export flex-col">
        <div className="flex shrink-0 items-center justify-between gap-12 border-b border-gray-300 px-20 py-16">
          <h3 className="text-subtitle">
            <Trans>Export video</Trans>
          </h3>
          <div className="flex min-w-0 items-center gap-12 text-caption text-gray-700 tabular-nums">
            {/* oxlint-disable lingui/no-unlocalized-strings */}
            <span className="truncate">
              {output.width}×{output.height} · {fps} FPS · {formatTimecode(duration)}
            </span>
            {/* oxlint-enable lingui/no-unlocalized-strings */}
            <button
              type="button"
              aria-label={t`Close`}
              onClick={onClose}
              className="flex size-28 shrink-0 cursor-pointer items-center justify-center rounded-6 hover:bg-gray-200"
            >
              <svg
                viewBox="0 0 20 20"
                className="size-20 fill-none"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden="true"
              >
                <path d="M5 5l10 10M15 5L5 15" />
              </svg>
            </button>
          </div>
        </div>
        <div className="grid min-h-0 gap-20 overflow-y-auto p-20 md:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-16">
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <label className="text-caption text-gray-700">
                  <Trans>Project & output name</Trans>
                </label>
                <span className="text-caption text-gray-700">
                  <Trans>Syncs project name on export</Trans>
                </span>
              </div>
              <div className="flex items-center gap-8">
                <input
                  type="text"
                  aria-label={t`Project & output name`}
                  value={output.filename}
                  onChange={(e) => onUpdateOutput({ filename: e.target.value })}
                  placeholder={doc.name || ''}
                  className="h-32 min-w-0 flex-1 rounded-8 bg-gray-100 px-10 text-caption text-gray-900 ring-1 ring-gray-300/70 focus:ring-gray-600 focus:outline-hidden"
                />
                <select
                  aria-label={t`Output format`}
                  value={output.format ?? 'mp4'}
                  onChange={(e) => onUpdateOutput({ format: e.target.value as LiteCutOutputFormat })}
                  className="h-32 w-1/4 shrink-0 cursor-pointer rounded-8 bg-gray-100 px-10 text-caption font-medium text-gray-900 ring-1 ring-gray-300/70"
                >
                  {/* oxlint-disable lingui/no-unlocalized-strings */}
                  <option value="mp4">.mp4</option>
                  <option value="mov">.mov</option>
                  <option value="mkv">.mkv</option>
                  {/* oxlint-enable lingui/no-unlocalized-strings */}
                </select>
              </div>
              <p className="text-caption text-gray-700">
                <Trans>MP4 is recommended for sharing; MOV and MKV are losslessly remuxed in under a second.</Trans>
              </p>
            </div>

            <div className="grid grid-cols-2 gap-12">
              <div className="flex flex-col gap-4">
                <label className="text-caption text-gray-700">
                  <Trans>Frame rate</Trans>
                </label>
                <select
                  aria-label={t`Frame rate`}
                  disabled={blendMode !== 'off'}
                  value={fps}
                  onChange={(e) => onUpdateOutput({ fps: Number(e.target.value) })}
                  className="h-32 cursor-pointer rounded-8 bg-gray-100 px-10 text-caption text-gray-900 tabular-nums ring-1 ring-gray-300/70 disabled:opacity-60"
                >
                  {/* oxlint-disable lingui/no-unlocalized-strings */}
                  <option value={30}>30 FPS</option>
                  <option value={60}>60 FPS</option>
                  {/* oxlint-enable lingui/no-unlocalized-strings */}
                </select>
              </div>

              <div className="flex flex-col gap-4">
                <label className="text-caption text-gray-700">
                  <Trans>Quality</Trans>
                </label>
                <select
                  aria-label={t`Quality`}
                  value={output.encoderTier}
                  onChange={(e) => onUpdateOutput({ encoderTier: e.target.value as 'quality' | 'fast' })}
                  className="h-32 cursor-pointer rounded-8 bg-gray-100 px-10 text-caption text-gray-900 ring-1 ring-gray-300/70"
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
              <label className="text-caption text-gray-700">
                <Trans>Encoder</Trans>
              </label>
              <select
                aria-label={t`Encoder`}
                value={output.encoder}
                onChange={(e) => onUpdateOutput({ encoder: e.target.value as LiteCutEncoder })}
                className="h-32 cursor-pointer rounded-8 bg-gray-100 px-10 text-caption text-gray-900 ring-1 ring-gray-300/70"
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

            <button
              type="button"
              onClick={onSettings}
              title={t`Change export folder in Settings`}
              className="flex cursor-pointer flex-col gap-4 rounded-8 bg-gray-100 p-12 text-left text-caption hover:bg-gray-200"
            >
              <span className="flex w-full items-center justify-between gap-8 font-medium">
                <Trans>Output folder</Trans>
                <svg
                  className="size-16 fill-none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  viewBox="0 0 20 20"
                  aria-hidden="true"
                >
                  <path d="M5 15L15 5M6 5h9v9" />
                </svg>
              </span>
              <span className="max-w-full wrap-anywhere text-gray-700">{folder || <Trans>Default</Trans>}</span>
            </button>
          </div>
          <div className="flex min-w-0 flex-col gap-12 self-start rounded-12 bg-gray-100/80 p-12 ring-1 ring-gray-300/60">
            <div className="flex items-center justify-between gap-8">
              <span className="text-caption font-medium text-gray-900">
                <Trans>Frame blending & motion blur</Trans>
              </span>
              {framemeldReady && (
                <span className="rounded-full bg-green-400/15 px-8 py-2 text-caption text-green-700">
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
                  aria-pressed={blendMode === item.id}
                  type="button"
                  onClick={() => {
                    if (item.id !== 'off' && blendMode === 'off' && framemeldSharpenReady) {
                      onUpdateOutput({
                        frameBlendMode: item.id,
                        sharpenEnabled: true,
                        sharpenAmount: output.sharpenAmount ?? 0.18,
                      });
                    } else {
                      onUpdateOutput({ frameBlendMode: item.id });
                    }
                  }}
                  className={clsx(
                    'cursor-pointer rounded-6 py-8 text-caption transition-colors',
                    blendMode === item.id
                      ? 'bg-blue-500/15 font-medium text-blue-700 dark:text-blue-400'
                      : 'text-gray-700 hover:text-gray-900',
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {blocked ? (
              <div className="flex flex-col gap-8 rounded-8 bg-orange-400/10 p-10 ring-1 ring-orange-400/30">
                <p className="text-caption leading-relaxed text-orange-700 dark:text-orange-400">
                  <Trans>
                    Current FFmpeg does not include FrameMeld. Install FrameMeld in Video Settings (or switch to Off for
                    crisp original export).
                  </Trans>
                </p>
                <div>
                  <button
                    type="button"
                    onClick={onSettings}
                    className="cursor-pointer rounded-4 bg-gray-200 px-10 py-4 text-caption font-medium text-gray-900 hover:bg-gray-300"
                  >
                    <Trans>Open Video Settings</Trans>
                  </button>
                </div>
              </div>
            ) : blendMode === 'off' ? (
              poster && (
                <div className="relative hidden aspect-video overflow-hidden rounded-8 bg-black md:block">
                  <img alt="" src={poster.cover} className="size-full object-cover" />
                  <div className="absolute inset-x-0 bottom-0 flex justify-between bg-linear-to-t from-black/80 to-transparent px-12 pt-24 pb-8 text-caption text-white">
                    <span>
                      {doc.clips.length} <Trans>clips</Trans>
                    </span>
                    <span>{formatTimecode(duration)}</span>
                  </div>
                </div>
              )
            ) : (
              <>
                {blendMode === 'ffmpeg_blend' ? (
                  <>
                    <div className="flex items-center justify-between gap-8">
                      <span className="text-caption text-gray-700">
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
                            aria-pressed={blendStrength === opt.id}
                            type="button"
                            onClick={() => onUpdateOutput({ frameBlendStrength: opt.id })}
                            className={clsx(
                              'cursor-pointer rounded-4 px-8 py-2 text-caption transition-colors',
                              blendStrength === opt.id
                                ? 'bg-blue-500/15 font-medium text-blue-700 dark:text-blue-400'
                                : 'text-gray-700 hover:text-gray-800',
                            )}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <p className="text-caption leading-relaxed text-gray-700">
                      <Trans>
                        Uses FrameMeld SVP GPU optical flow (60→240 FPS) for smooth, ghost-free motion blur. Much faster
                        than AI mode (about 15–30s per minute of 1080p video).
                      </Trans>
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-caption leading-relaxed text-gray-700">
                      <Trans>
                        Uses FrameMeld RIFE AI frame interpolation + motion blur and delivers smooth 60 FPS video.
                      </Trans>
                    </p>
                    <div className="rounded-8 bg-orange-400/10 px-10 py-8 ring-1 ring-orange-400/30">
                      <p className="text-caption leading-relaxed text-orange-700 dark:text-orange-400">
                        <Trans>
                          Note: AI frame blending runs GPU neural interpolation per frame and usually takes 3–8× the
                          video duration (about 4–8 min for a 1-min 1080p clip). Use Fast optical flow or Off for faster
                          exports.
                        </Trans>
                      </p>
                    </div>
                  </>
                )}
                {framemeldSharpenReady && (
                  <div className="flex flex-col gap-8 border-t border-t-gray-300/60 pt-8">
                    <div className="flex items-center justify-between">
                      <span className="text-caption text-gray-700">
                        <Trans>Final sharpening</Trans>
                      </span>
                      <Switch
                        isChecked={Boolean(output.sharpenEnabled)}
                        onChange={(checked) => onUpdateOutput({ sharpenEnabled: checked })}
                      />
                    </div>
                    {output.sharpenEnabled && (
                      <div className="flex flex-col gap-4">
                        <div className="flex items-center justify-between text-caption">
                          <span className="text-gray-700">
                            <Trans>Sharpen amount</Trans>
                          </span>
                          <span className="text-gray-900 tabular-nums">
                            {(output.sharpenAmount ?? 0.18).toFixed(2)}
                          </span>
                        </div>
                        <ProSlider
                          min={0.1}
                          max={0.3}
                          step={0.01}
                          value={output.sharpenAmount ?? 0.18}
                          defaultValue={0.18}
                          onChange={(v) => onUpdateOutput({ sharpenAmount: v })}
                        />
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-8 border-t border-gray-300 px-20 py-12">
          <span className="mr-auto min-w-0 truncate text-caption font-medium text-gray-800">
            {name}.{output.format ?? 'mp4'}
          </span>
          <Button onClick={onClose}>
            <Trans>Cancel</Trans>
          </Button>
          <Button
            variant={ButtonVariant.Primary}
            isDisabled={disabled || blocked}
            onClick={() => onExport({ ...output, filename: name })}
          >
            <Trans>Start export</Trans>
          </Button>
        </div>
      </div>
    </dialog>
  );
}
