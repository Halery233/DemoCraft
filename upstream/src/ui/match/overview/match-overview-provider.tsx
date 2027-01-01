import React, { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { DemoSource } from 'csdm/common/types/counter-strike';
import type { FaceitPlayerRating } from 'csdm/server/handlers/renderer-process/faceit/fetch-faceit-players-ratings-handler';
import { RendererClientMessageName } from 'csdm/server/messages/renderer-client-message-name';
import { useWebSocketClient } from 'csdm/ui/hooks/use-web-socket-client';
import { TableName } from 'csdm/node/settings/table/table-name';
import { useActivePlayerIdentity } from 'csdm/ui/hooks/use-active-player-identity';
import { useCurrentMatch } from '../use-current-match';
import { useScoreboardColumns } from './scoreboard/use-scoreboard-columns';
import { useNavigateToMatchPlayer } from 'csdm/ui/hooks/navigation/use-navigate-to-match-player';
import type { MatchPlayer } from 'csdm/common/types/match-player';
import { ScoreboardContextMenu } from './scoreboard/context-menu/scoreboard-context-menu';
import { MatchOverviewContext } from './match-overview-context';
import { useContextMenu } from 'csdm/ui/components/context-menu/use-context-menu';
import type { TableInstance } from 'csdm/ui/components/table/table-types';
import { useTable } from 'csdm/ui/components/table/use-table';
import { isDefuseMapFromName } from 'csdm/common/counter-strike/is-defuse-map-from-name';
import { useDialog } from 'csdm/ui/components/dialogs/use-dialog';
import { PlayersTagsDialog } from 'csdm/ui/players/players-tags-dialogs';

function getRowId(player: MatchPlayer) {
  return player.steamId;
}

type ChildrenProps = {
  tableTeamA: TableInstance<MatchPlayer>;
  tableTeamB: TableInstance<MatchPlayer>;
  selectedPlayer: MatchPlayer | undefined;
};

type Props = {
  children: ({ tableTeamA, tableTeamB, selectedPlayer }: ChildrenProps) => ReactNode;
};

export function MatchOverviewProvider({ children }: Props) {
  const match = useCurrentMatch();
  const { steamId: activeSteamId } = useActivePlayerIdentity();
  const playersTeamA = match.players.filter((player) => player.teamName === match.teamA.name);
  const playersTeamB = match.players.filter((player) => player.teamName === match.teamB.name);
  const defaultPlayer = useMemo(() => {
    if (match.players.length === 0) return undefined;
    return (
      match.players.find((player) => player.steamId === activeSteamId) ??
      match.players.toSorted((a, b) => b.hltvRating2 - a.hltvRating2 || b.killCount - a.killCount)[0]
    );
  }, [match.players, activeSteamId]);
  const [selectedSteamId, setSelectedSteamId] = useState<string | undefined>(defaultPlayer?.steamId);
  const selectedPlayer = match.players.find((player) => player.steamId === selectedSteamId) ?? defaultPlayer;

  const client = useWebSocketClient();
  const isFaceitMatch = match.source === DemoSource.FaceIt;
  const [faceitRatings, setFaceitRatings] = useState<Record<string, FaceitPlayerRating | null>>({});

  useEffect(() => {
    if (!isFaceitMatch) {
      return;
    }
    let cancelled = false;
    const steamIds = match.players.map((p) => p.steamId);
    void client
      .send({
        name: RendererClientMessageName.FetchFaceitPlayersRatings,
        payload: steamIds,
      })
      .then((ratings) => {
        if (!cancelled) {
          setFaceitRatings(ratings);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [client, isFaceitMatch, match.checksum, match.players]);

  const isDefuseMap = isDefuseMapFromName(match.mapName);
  const showRankColumn = match.players.some((player) => player.rank > 0);
  const { showContextMenu } = useContextMenu();
  const columns = useScoreboardColumns(isDefuseMap, showRankColumn, isFaceitMatch ? faceitRatings : undefined);
  const navigateToMatchPlayer = useNavigateToMatchPlayer();
  const { showDialog } = useDialog();

  const onContextMenu = (event: MouseEvent, table: TableInstance<MatchPlayer>) => {
    const players = table.getSelectedRows();
    if (players.length !== 1) {
      return;
    }

    const [player] = players;

    showContextMenu(
      event,
      <ScoreboardContextMenu
        steamId={player.steamId}
        name={player.name}
        demoPath={match.demoFilePath}
        tagIds={player.tagIds}
      />,
    );
  };

  const navigateToPlayer = async (player: MatchPlayer) => {
    await navigateToMatchPlayer(match.checksum, player.steamId);
  };

  const onKeyDown = (event: KeyboardEvent, table: TableInstance<MatchPlayer>) => {
    switch (event.key) {
      case 't':
        const players = table.getSelectedRows();
        // It's not possible to select multiple players on the scoreboard
        if (players.length !== 1) {
          return;
        }

        const [player] = players;
        showDialog(<PlayersTagsDialog defaultTagIds={player.tagIds} steamIds={[player.steamId]} />);
        break;
    }
  };

  const tableTeamA: TableInstance<MatchPlayer> = useTable({
    columns,
    data: playersTeamA,
    selectedRowIds: defaultPlayer?.teamName === match.teamA.name ? [defaultPlayer.steamId] : [],
    rowSelection: 'single',
    persistStateKey: TableName.MatchScoreboard,
    getRowId,
    onContextMenu,
    onRowDoubleClick: navigateToPlayer,
    onKeyDown,
    onSelectWithKeyboard: navigateToPlayer,
    onSelectionChanged: (table) => {
      const selected = table.getSelectedRows()[0];
      if (selected) {
        tableTeamB.deselectAll();
        setSelectedSteamId(selected.steamId);
      }
    },
    sortedColumn: { id: 'damage-health', direction: 'desc' },
  });

  const tableTeamB: TableInstance<MatchPlayer> = useTable({
    columns,
    data: playersTeamB,
    selectedRowIds: defaultPlayer?.teamName === match.teamB.name ? [defaultPlayer.steamId] : [],
    rowSelection: 'single',
    persistStateKey: TableName.MatchScoreboard,
    getRowId,
    onContextMenu,
    onRowDoubleClick: navigateToPlayer,
    onKeyDown,
    onSelectWithKeyboard: navigateToPlayer,
    onSelectionChanged: (table) => {
      const selected = table.getSelectedRows()[0];
      if (selected) {
        tableTeamA.deselectAll();
        setSelectedSteamId(selected.steamId);
      }
    },
    sortedColumn: { id: 'damage-health', direction: 'desc' },
  });

  return (
    <MatchOverviewContext.Provider value={{ tableTeamA, tableTeamB }}>
      {children({ tableTeamA, tableTeamB, selectedPlayer })}
    </MatchOverviewContext.Provider>
  );
}
