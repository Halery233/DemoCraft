import React from 'react';
import { Trans } from '@lingui/react/macro';
import type { CellProps } from 'csdm/ui/components/table/table-types';
import type { PlayerTable } from 'csdm/common/types/player-table';

type Props = CellProps<PlayerTable>;

export function BansCell({ data: player }: Props) {
  const hasAnyBan = player.isVacBanned || player.isGameBanned || player.isCommunityBanned;

  if (!hasAnyBan) {
    return <span className="text-caption text-gray-500">—</span>;
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      {player.isVacBanned && (
        <span className="rounded-4 bg-vac-ban/20 px-8 py-2 text-caption text-vac-ban">
          <Trans>VAC ban</Trans>
        </span>
      )}
      {player.isGameBanned && (
        <span className="rounded-4 bg-game-ban/20 px-8 py-2 text-caption text-game-ban">
          <Trans>Game ban</Trans>
        </span>
      )}
      {player.isCommunityBanned && (
        <span className="rounded-4 bg-community-ban/20 px-8 py-2 text-caption text-community-ban">
          <Trans>Community ban</Trans>
        </span>
      )}
    </div>
  );
}
