import React, { useEffect } from 'react';
import { Trans, useLingui } from '@lingui/react/macro';
import { Game } from 'csdm/common/types/counter-strike';
import { Button } from 'csdm/ui/components/buttons/button';
import { useGetMapThumbnailSrc } from 'csdm/ui/maps/use-get-map-thumbnail-src';
import {
  clearSelections,
  getSelectionKey,
  removeSelectedRound,
  reorderSelections,
  type SelectedMatchState,
  type StudioMode,
} from './studio-selection-draft';
import { DurationLabel } from './studio-shared';

type Props = {
  selections: SelectedMatchState[];
  dateByChecksum: Map<string, { iso: string; label: string }>;
  onClose: () => void;
  onOpen: (selection: SelectedMatchState) => void;
};

function ModeLabel({ mode }: { mode: StudioMode }) {
  switch (mode) {
    case 'highlight':
      return <Trans>Highlight rounds</Trans>;
    case 'death_compilation':
      return <Trans>Deaths compilation</Trans>;
    default:
      return <Trans>All kills compilation</Trans>;
  }
}

function MoveButton({
  label,
  direction,
  isDisabled,
  onClick,
}: {
  label: string;
  direction: 'up' | 'down';
  isDisabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={isDisabled}
      onClick={onClick}
      className="flex size-28 cursor-pointer items-center justify-center rounded-8 text-gray-700 transition-colors duration-85 hover:bg-gray-200 hover:text-gray-900 focus-visible:outline-blue-500 disabled:cursor-default disabled:opacity-35"
    >
      <svg
        className="size-12"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        aria-hidden="true"
      >
        <path
          d={direction === 'up' ? 'M3.5 10L8 5.5L12.5 10' : 'M3.5 6L8 10.5L12.5 6'}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

export function StudioSelectionDrawer({ selections, dateByChecksum, onClose, onOpen }: Props) {
  const { t } = useLingui();
  const getMapThumbnailSrc = useGetMapThumbnailSrc();
  const roundCount = selections.reduce((sum, item) => sum + item.rounds.length, 0);
  const matchCount = new Set(selections.map((item) => item.checksum)).size;
  const totalSeconds = selections.reduce((sum, item) => sum + item.estimatedSeconds, 0);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  function move(index: number, offset: 1 | -1) {
    const next = [...selections];
    [next[index], next[index + offset]] = [next[index + offset], next[index]];
    reorderSelections(next);
  }

  function sortByDate(direction: 1 | -1) {
    const getDate = (item: SelectedMatchState) => dateByChecksum.get(item.checksum)?.iso ?? '';
    reorderSelections(selections.toSorted((a, b) => direction * getDate(a).localeCompare(getDate(b))));
  }

  return (
    <div className="fixed inset-0 z-20 flex justify-end bg-black/50" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="studio-selection-title"
        className="flex size-full max-w-[440px] flex-col gap-12 border-l border-l-gray-300 bg-gray-75 p-16"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-12">
          <div className="flex min-w-0 flex-col gap-4">
            <h2 id="studio-selection-title" className="text-subtitle text-gray-900">
              <Trans>Selected clips</Trans>
            </h2>
            <p className="text-caption text-gray-700 tabular-nums">
              <Trans>
                Selected {roundCount} rounds across {matchCount} matches · Est.
              </Trans>{' '}
              <DurationLabel seconds={totalSeconds} />
            </p>
          </div>
          <button
            type="button"
            autoFocus={true}
            onClick={onClose}
            className="min-h-28 shrink-0 cursor-pointer rounded-8 px-8 text-caption text-gray-700 hover:bg-gray-200 hover:text-gray-900 focus-visible:outline-blue-500"
          >
            <Trans>Close</Trans>
          </button>
        </div>

        {selections.length > 1 && (
          <div className="flex flex-wrap items-center gap-8">
            <span className="mr-auto text-caption text-gray-700">
              <Trans>Clips are recorded in this order.</Trans>
            </span>
            <Button onClick={() => sortByDate(1)}>
              <Trans>Oldest first</Trans>
            </Button>
            <Button onClick={() => sortByDate(-1)}>
              <Trans>Newest first</Trans>
            </Button>
          </div>
        )}

        <ol className="flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto pr-4">
          {selections.map((item, index) => {
            const name = `${item.mapName} · ${item.playerName}`;
            return (
              <li
                key={getSelectionKey(item.checksum, item.steamId, item.mode)}
                className="flex shrink-0 flex-col gap-8 rounded-12 border border-gray-300/50 bg-gray-100/50 p-10"
              >
                <div className="flex items-center gap-10">
                  <button
                    type="button"
                    title={t`Open this match`}
                    onClick={() => onOpen(item)}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-10 rounded-8 text-left focus-visible:outline-blue-500"
                  >
                    <img
                      src={getMapThumbnailSrc(item.mapName, Game.CS2)}
                      alt=""
                      className="size-40 shrink-0 rounded-8 object-cover"
                    />
                    <span className="flex min-w-0 flex-col gap-2">
                      <span className="truncate text-body-strong text-gray-900" title={name}>
                        {name}
                      </span>
                      <span className="truncate text-caption text-gray-700 tabular-nums">
                        <ModeLabel mode={item.mode} /> · <DurationLabel seconds={item.estimatedSeconds} />
                      </span>
                      <span className="truncate text-caption text-gray-700 tabular-nums">
                        {dateByChecksum.get(item.checksum)?.label}
                      </span>
                    </span>
                  </button>
                  <div className="flex shrink-0 items-center">
                    <MoveButton
                      label={t`Move up`}
                      direction="up"
                      isDisabled={index === 0}
                      onClick={() => move(index, -1)}
                    />
                    <MoveButton
                      label={t`Move down`}
                      direction="down"
                      isDisabled={index === selections.length - 1}
                      onClick={() => move(index, 1)}
                    />
                    <button
                      type="button"
                      onClick={() => clearSelections([item])}
                      className="min-h-28 cursor-pointer rounded-8 px-8 text-caption text-gray-700 transition-colors duration-85 hover:bg-red-500/15 hover:text-red-700 focus-visible:outline-blue-500 dark:hover:text-red-400"
                    >
                      <Trans>Remove</Trans>
                    </button>
                  </div>
                </div>

                <ul className="flex flex-wrap gap-4">
                  {item.rounds.map((roundNumber) => {
                    const detail = item.roundDetails?.find((round) => round.roundNumber === roundNumber);
                    const kills = detail?.kills ?? 0;
                    return (
                      <li
                        key={roundNumber}
                        className="flex items-center gap-4 rounded-6 bg-gray-200 pl-8 text-caption text-gray-800 tabular-nums"
                      >
                        <span className="py-4">
                          <Trans>Round {roundNumber}</Trans>
                          {item.mode !== 'death_compilation' && kills > 1 && <> · {kills}K</>}
                        </span>
                        <button
                          type="button"
                          aria-label={t`Remove round ${roundNumber}`}
                          title={t`Remove round ${roundNumber}`}
                          disabled={!detail}
                          onClick={() => removeSelectedRound(item, roundNumber)}
                          className="flex size-24 cursor-pointer items-center justify-center rounded-6 text-gray-700 hover:bg-red-500/15 hover:text-red-700 focus-visible:outline-blue-500 disabled:cursor-default disabled:opacity-35 dark:hover:text-red-400"
                        >
                          <svg
                            className="size-10"
                            viewBox="0 0 16 16"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            aria-hidden="true"
                          >
                            <path d="M4 4L12 12M12 4L4 12" strokeLinecap="round" />
                          </svg>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
