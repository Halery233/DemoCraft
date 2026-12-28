import React, { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Trans } from '@lingui/react/macro';
import { ActionBar } from 'csdm/ui/components/action-bar';
import { PlayerFilterDropdown } from './player-filter-dropdown';
import { PlayerSteamLink } from './player-steam-link';
import { useUnsafePlayer } from './use-unsafe-player';
import { Tags } from 'csdm/ui/components/tags/tags';
import { useDialog } from 'csdm/ui/components/dialogs/use-dialog';
import { PlayersTagsDialog } from 'csdm/ui/players/players-tags-dialogs';
import type { PlayerProfile } from 'csdm/common/types/player-profile';
import { ExportPlayerAsXlsxButton } from './export-player-as-xlsx-button';
import { buildMatchPath } from 'csdm/ui/routes-paths';
import { useFormatDate } from 'csdm/ui/hooks/use-format-date';

type LeftProps = {
  player: PlayerProfile;
};

function SharedMatchesJump({ player }: LeftProps) {
  const [open, setOpen] = useState(false);
  const formatDate = useFormatDate();
  const sortedMatches = useMemo(() => {
    return player.matches.toSorted((a, b) => b.date.localeCompare(a.date));
  }, [player.matches]);

  if (sortedMatches.length === 0) {
    return null;
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex cursor-pointer items-center gap-4 rounded-4 bg-blue-600/15 px-10 py-4 text-caption text-blue-600 transition-colors hover:bg-blue-600/25 focus-visible:outline-2 focus-visible:outline-blue-600"
      >
        <Trans>Shared matches</Trans>
        <span className="tabular-nums">({sortedMatches.length})</span>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute left-0 z-20 mt-4 flex max-h-[320px] w-[320px] flex-col gap-4 overflow-y-auto rounded-8 border border-gray-300 bg-gray-100 p-8 shadow-md">
            <p className="px-4 text-caption text-gray-600">
              <Trans>Click a match to open its scoreboard</Trans>
            </p>
            {sortedMatches.map((match) => (
              <Link
                key={match.checksum}
                to={buildMatchPath(match.checksum)}
                onClick={() => setOpen(false)}
                className="flex items-center justify-between gap-8 rounded-4 bg-gray-75 p-8 text-caption text-gray-900 no-underline hover:bg-gray-200"
              >
                <span className="truncate text-body-strong">{match.mapName}</span>
                <div className="flex shrink-0 items-center gap-8 tabular-nums">
                  <span className="text-gray-800">
                    {match.teamAScore} : {match.teamBScore}
                  </span>
                  <span className="text-gray-500">
                    {formatDate(match.date, {
                      hour: undefined,
                      minute: undefined,
                      second: undefined,
                    })}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Left({ player }: LeftProps) {
  const { showDialog } = useDialog();
  const onEditTagsClick = () => {
    showDialog(<PlayersTagsDialog steamIds={[player.steamId]} defaultTagIds={player.tagIds} />);
  };

  return (
    <div className="flex items-center gap-x-8">
      <PlayerSteamLink player={player} />
      <SharedMatchesJump player={player} />
      <Tags tagIds={player.tagIds} onEditClick={onEditTagsClick} />
    </div>
  );
}

export function PlayerActionBar() {
  const player = useUnsafePlayer();

  return (
    <ActionBar
      start={player && <Left player={player} />}
      end={
        <>
          <ExportPlayerAsXlsxButton />
          <PlayerFilterDropdown />
        </>
      }
    />
  );
}
