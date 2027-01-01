import React from 'react';
import clsx from 'clsx';
import { Trans } from '@lingui/react/macro';
import { FILTER_CSS_MAP, FILTER_SWATCH_MAP, type EditorClip, type LiteCutFilterId } from './editor-types';
import { useVideoThumbnails } from './video-thumbnails';

const FILTER_ITEMS: { id: LiteCutFilterId; label: React.ReactNode }[] = [
  { id: 'none', label: <Trans>Original</Trans> },
  { id: 'esports', label: <Trans>Esports</Trans> },
  { id: 'cold', label: <Trans>Cool</Trans> },
  { id: 'warm', label: <Trans>Warm</Trans> },
  { id: 'vintage', label: <Trans>Vintage</Trans> },
  { id: 'highcon', label: <Trans>High contrast</Trans> },
  { id: 'fade', label: <Trans>Faded</Trans> },
  { id: 'night', label: <Trans>Night ops</Trans> },
];

type Props = {
  clips: EditorClip[];
  selectedClip?: EditorClip;
  compact?: boolean;
  onApply: (id: LiteCutFilterId) => void;
};

export function FilterGallery({ clips, selectedClip, compact, onApply }: Props) {
  const reference = selectedClip ?? clips[0];
  const thumbs = useVideoThumbnails(reference?.filePath);
  const frame = thumbs?.strip[1] ?? thumbs?.cover;
  // A mixed selection has no common preset.
  const current =
    selectedClip || clips.every((clip) => clip.filterPreset === reference?.filterPreset)
      ? reference?.filterPreset
      : undefined;
  return (
    <div className={clsx('grid gap-8', compact ? 'grid-cols-4' : 'grid-cols-2')}>
      {FILTER_ITEMS.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          disabled={!reference}
          aria-pressed={current === id}
          onClick={() => onApply(id)}
          className={clsx(
            'flex min-w-0 cursor-pointer flex-col items-stretch overflow-hidden rounded-6 text-caption transition-colors disabled:cursor-default disabled:opacity-50',
            current === id
              ? 'bg-blue-500/15 font-medium text-blue-700 ring-2 ring-blue-500 dark:text-blue-400'
              : 'bg-gray-100 text-gray-800 ring-1 ring-gray-300/60 enabled:hover:ring-blue-400',
          )}
        >
          <div
            className={clsx('w-full overflow-hidden', compact ? 'h-40' : 'aspect-video')}
            style={frame ? undefined : { background: FILTER_SWATCH_MAP[id] }}
          >
            {frame && (
              <img
                src={frame}
                alt=""
                draggable={false}
                className="size-full object-cover"
                style={{ filter: FILTER_CSS_MAP[id] }}
              />
            )}
          </div>
          <span className="truncate px-2 py-4">{label}</span>
        </button>
      ))}
    </div>
  );
}
