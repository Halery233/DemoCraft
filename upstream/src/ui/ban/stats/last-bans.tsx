import React from 'react';
import { Link } from 'react-router';
import { Trans } from '@lingui/react/macro';
import type { BannedSteamAccount } from 'csdm/common/types/banned-steam-account';
import { Panel, PanelTitle } from 'csdm/ui/components/panel';
import { Avatar } from 'csdm/ui/components/avatar';
import { buildMatchPath, buildPlayerPath } from 'csdm/ui/routes-paths';
import { useFormatDate } from 'csdm/ui/hooks/use-format-date';
import { NoBanMessage } from './no-ban-message';

type Props = {
  bannedAccounts: BannedSteamAccount[];
};

export function LastBans({ bannedAccounts }: Props) {
  const formatDate = useFormatDate();

  return (
    <Panel
      header={
        <PanelTitle>
          <Trans>Last bans</Trans>
        </PanelTitle>
      }
    >
      <div className="flex flex-wrap gap-8">
        {bannedAccounts.length === 0 ? (
          <NoBanMessage />
        ) : (
          bannedAccounts.slice(0, 8).map((account) => {
            return (
              <div
                key={account.steamId}
                className="flex flex-none items-center gap-12 rounded-16 border border-gray-300/40 bg-gray-100/60 p-10 transition-colors duration-85 hover:bg-gray-100"
              >
                <Link
                  className="flex items-center gap-10 rounded-8 no-underline hover:opacity-90"
                  to={buildPlayerPath(account.steamId)}
                >
                  <Avatar avatarUrl={account.avatar} playerName={account.name} size={44} />
                  <div className="flex flex-col justify-center gap-4">
                    <div className="flex items-center gap-8">
                      <p className="text-body-strong text-gray-900">{account.name}</p>
                      {account.vacBanCount > 0 && (
                        <span className="rounded-full bg-red-500/15 px-8 py-2 text-caption font-medium text-red-400">
                          <Trans>VAC ban</Trans>
                        </span>
                      )}
                      {account.gameBanCount > 0 && (
                        <span className="rounded-full bg-orange-500/15 px-8 py-2 text-caption font-medium text-orange-400">
                          <Trans>Game ban</Trans>
                        </span>
                      )}
                    </div>
                    <p className="text-caption text-gray-600 tabular-nums">
                      {formatDate(account.lastBanDate, {
                        hour: undefined,
                        minute: undefined,
                        second: undefined,
                      })}
                      {account.lastMatchMapName ? ` · ${account.lastMatchMapName}` : ''}
                    </p>
                  </div>
                </Link>
                {account.lastMatchChecksum && (
                  <Link
                    to={buildMatchPath(account.lastMatchChecksum)}
                    className="rounded-full bg-blue-500/15 px-12 py-4 text-caption font-medium text-blue-400 no-underline transition-colors duration-85 hover:bg-blue-500/25"
                  >
                    <Trans>See match</Trans>
                  </Link>
                )}
              </div>
            );
          })
        )}
      </div>
    </Panel>
  );
}
