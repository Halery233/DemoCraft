import React from 'react';
import clsx from 'clsx';
import type { MatchPlayer } from 'csdm/common/types/match-player';
import type { FaceitPlayerRating } from 'csdm/server/handlers/renderer-process/faceit/fetch-faceit-players-ratings-handler';

type Props = {
  rating?: FaceitPlayerRating | null;
};

export function FaceitRankBadge({ rating }: Props) {
  if (!rating) {
    return <span className="text-caption text-gray-500 tabular-nums">—</span>;
  }

  return (
    <div className="flex items-center gap-4 tabular-nums">
      <span
        className={clsx(
          'inline-flex h-20 min-w-20 items-center justify-center rounded-full border px-4 text-caption font-semibold',
          rating.level >= 10 && 'border-red-600/40 bg-red-600/20 text-red-500',
          rating.level >= 8 && rating.level < 10 && 'border-orange-600/40 bg-orange-600/20 text-orange-500',
          rating.level >= 4 && rating.level < 8 && 'border-orange-400/40 bg-orange-400/15 text-orange-400',
          rating.level >= 2 && rating.level < 4 && 'border-green-600/40 bg-green-600/20 text-green-500',
          rating.level < 2 && 'border-gray-300 bg-gray-200 text-gray-600',
        )}
      >
        {rating.level}
      </span>
      <span className="text-caption text-gray-800">{rating.elo}</span>
    </div>
  );
}

export function createFaceitRankCell(ratings: Record<string, FaceitPlayerRating | null>) {
  return function FaceitRankCell({ data }: { data: MatchPlayer }) {
    return <FaceitRankBadge rating={ratings[data.steamId]} />;
  };
}

export function createFaceitDownloadRankCell(ratings: Record<string, FaceitPlayerRating | null>) {
  return function FaceitDownloadRankCell({ data }: { data: { id: string } }) {
    return <FaceitRankBadge rating={ratings[data.id]} />;
  };
}
