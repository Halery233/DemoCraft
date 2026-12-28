import React from 'react';
import { useNavigate } from 'react-router';
import { Trans, useLingui } from '@lingui/react/macro';
import type { MatchPlayer } from 'csdm/common/types/match-player';
import { ShieldIcon } from 'csdm/ui/icons/shield-icon';
import { buildPlayerPath } from 'csdm/ui/routes-paths';
import { Avatar } from 'csdm/ui/components/avatar';
import { Tooltip } from 'csdm/ui/components/tooltip';
import { buildPlayerSteamProfileUrl } from 'csdm/ui/shared/build-player-steam-profile-url';
import { CompetitiveRank } from 'csdm/common/types/counter-strike';
import { PremierRank } from 'csdm/ui/components/premier-rank';
import { useDialog } from 'csdm/ui/components/dialogs/use-dialog';
import { PlayersTagsDialog } from 'csdm/ui/players/players-tags-dialogs';
import { Tags } from 'csdm/ui/components/tags/tags';
import type { Match } from 'csdm/common/types/match';
import { KebabMenu, KebabMenuItem } from 'csdm/ui/components/kebab-menu';
import { useClipboard } from 'csdm/ui/hooks/use-clipboard';
import { PlayerSwitcher } from './player-switcher';

type Props = {
  match: Match;
  player: MatchPlayer;
};

export function PlayerActionBar({ match, player }: Props) {
  const { t } = useLingui();
  const navigate = useNavigate();
  const { copyToClipboard } = useClipboard();
  const { crosshairShareCode } = player;
  const { showDialog } = useDialog();
  const onEditTagsClick = () => {
    showDialog(<PlayersTagsDialog steamIds={[player.steamId]} defaultTagIds={player.tagIds} />);
  };

  return (
    <div className="grid grid-cols-1 items-center gap-12 border-b border-b-gray-300 bg-gray-75 px-16 py-10 xl:grid-cols-[1fr_auto_1fr]">
      <div className="flex min-w-0 items-center gap-12 justify-self-start">
        <Avatar avatarUrl={player.avatar} playerName={player.name} playerColor={player.color} size={44} />
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex items-center gap-8">
            <p className="truncate text-subtitle text-gray-900">{player.name}</p>
            {player.lastBanDate && (
              <Tooltip content={<Trans context="Tooltip">Banned player</Trans>}>
                <ShieldIcon width={20} height={20} className="text-red-600" />
              </Tooltip>
            )}
          </div>
          <div className="flex items-center gap-8">
            {player.rank > 0 && (
              <div className="w-[78px]">
                {player.rank > CompetitiveRank.GlobalElite ? (
                  <PremierRank rank={player.rank} />
                ) : (
                  <img src={window.csdm.getRankImageSrc(player.rank)} className="max-h-24 w-auto object-contain" />
                )}
              </div>
            )}
            <Tags tagIds={player.tagIds} onEditClick={onEditTagsClick} />
          </div>
        </div>
      </div>

      <div className="justify-self-center">
        <PlayerSwitcher match={match} player={player} />
      </div>

      <div className="flex h-32 items-center justify-self-end rounded-8 bg-gray-100 px-4">
        <KebabMenu label={t`Player actions`}>
          <KebabMenuItem
            onClick={async () => {
              await navigate(buildPlayerPath(player.steamId));
            }}
          >
            <Trans context="Button">See global stats</Trans>
          </KebabMenuItem>
          <KebabMenuItem
            onClick={() => {
              window.open(buildPlayerSteamProfileUrl(player.steamId));
            }}
          >
            <Trans context="Button">Open Steam profile</Trans>
          </KebabMenuItem>
          <KebabMenuItem onClick={() => copyToClipboard(player.steamId)}>
            <Trans>Copy SteamID</Trans>
          </KebabMenuItem>
          {crosshairShareCode !== null && (
            <KebabMenuItem onClick={() => copyToClipboard(crosshairShareCode)}>
              <Trans context="Button">Copy crosshair code</Trans>
            </KebabMenuItem>
          )}
        </KebabMenu>
      </div>
    </div>
  );
}
