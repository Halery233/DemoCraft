import React, { useEffect, useRef, useState } from 'react';
import { Trans } from '@lingui/react/macro';
import { TeamNumber } from 'csdm/common/types/counter-strike';
import { useCurrentMatch } from 'csdm/ui/match/use-current-match';
import { Tooltip } from 'csdm/ui/components/tooltip';
import { getColorAtPercentage, hexToRgb } from 'csdm/ui/shared/colors';
import { ExportHtmlElementAsImageButton } from 'csdm/ui/components/buttons/export-html-element-as-image-button';
import { useWebSocketClient } from 'csdm/ui/hooks/use-web-socket-client';
import { RendererClientMessageName } from 'csdm/server/messages/renderer-client-message-name';
import { Status } from 'csdm/common/types/status';
import { Spinner } from 'csdm/ui/components/spinner';
import { ErrorMessage } from 'csdm/ui/components/error-message';
import type { DuelMatrixRow } from 'csdm/common/types/duel-matrix-row';
import { Content } from 'csdm/ui/components/content';
import { TeamIndicator } from 'csdm/ui/components/match/team-indicator';
import { Message } from 'csdm/ui/components/message';

type CellTooltipProps = {
  killerName: string;
  victimName: string;
  killCount: number;
};

function CellTooltip({ killerName, victimName, killCount }: CellTooltipProps) {
  return (
    <p>
      <Trans>
        <span className="text-body-strong">{killerName}</span> killed{' '}
        <span className="text-body-strong">{victimName}</span> <span className="text-body-strong">{killCount}</span>{' '}
        times
      </Trans>
    </p>
  );
}

type CellProps = {
  killerName: string;
  victimName: string;
  killCount: number;
  backgroundColor: string;
};

function Cell({ killCount, backgroundColor, killerName, victimName }: CellProps) {
  return (
    <Tooltip
      content={<CellTooltip killerName={killerName} victimName={victimName} killCount={killCount} />}
      delay={0}
      placement="top"
      renderInPortal={true}
    >
      <div
        className="flex size-32 selectable items-center justify-center rounded-full tabular-nums transition-transform duration-100 hover:scale-110"
        style={{ backgroundColor }}
      >
        <span className="text-body-strong text-white">{killCount}</span>
      </div>
    </Tooltip>
  );
}

type PlayerInfo = {
  steamId: string;
  name: string;
  teamNumber: TeamNumber;
  rows: DuelMatrixRow[];
};

export function PlayersDuelsMatrix() {
  const client = useWebSocketClient();
  const match = useCurrentMatch();
  const chart = useRef<HTMLDivElement | null>(null);
  const [rows, setRows] = useState<DuelMatrixRow[]>([]);
  const startColor = hexToRgb('#991b1b');
  const endColor = hexToRgb('#166534');
  const [status, setStatus] = useState<Status>(Status.Loading);

  useEffect(() => {
    const fetchRows = async () => {
      try {
        const result = await client.send({
          name: RendererClientMessageName.FetchMatchDuelsMatrixRows,
          payload: match.checksum,
        });
        setRows(result);
        setStatus(Status.Success);
      } catch (error) {
        setStatus(Status.Error);
      }
    };

    void fetchRows();
  }, [client, match.checksum]);

  const playersTeamCt: PlayerInfo[] = [];
  const playersTeamT: PlayerInfo[] = [];
  for (const row of rows) {
    const players = row.killerTeamSide === TeamNumber.CT ? playersTeamCt : playersTeamT;
    if (players.some((player) => player.steamId === row.killerSteamId)) {
      continue;
    }

    players.push({
      steamId: row.killerSteamId,
      name: row.killerName,
      teamNumber: row.killerTeamSide,
      rows: rows.filter(({ killerSteamId }) => killerSteamId === row.killerSteamId),
    });
  }
  const hasKills = playersTeamCt.length > 0 && playersTeamT.length > 0;

  const renderPanelContent = () => {
    if (status === Status.Success) {
      if (!hasKills) {
        return (
          <div className="pb-8">
            <Message message={<Trans>No kills found between both teams.</Trans>} />
          </div>
        );
      }

      const gridTemplateColumns = `minmax(120px, 1.15fr) repeat(${playersTeamT.length}, minmax(96px, 128px))`;

      return (
        <div className="w-full overflow-x-auto" ref={chart}>
          <div className="grid w-full items-center gap-8" style={{ gridTemplateColumns }}>
            <div />
            {playersTeamT.map((player) => (
              <div key={player.steamId} className="flex min-w-0 flex-col items-center gap-4 px-4 pb-8">
                <p
                  className="w-full selectable truncate text-center text-body-strong text-gray-900"
                  title={player.name}
                >
                  {player.name}
                </p>
                <TeamIndicator teamNumber={player.teamNumber} />
              </div>
            ))}

            {playersTeamCt.map((player) => (
              <React.Fragment key={player.steamId}>
                <div className="flex min-w-0 items-center justify-end gap-8 pr-8">
                  <p className="selectable truncate text-body-strong text-gray-900" title={player.name}>
                    {player.name}
                  </p>
                  <TeamIndicator teamNumber={player.teamNumber} />
                </div>

                {player.rows.map(({ victimSteamId, victimName, killCount, deathCount }) => {
                  const hasData = killCount > 0 || deathCount > 0;
                  const winRatePercent = (killCount / (killCount + deathCount)) * 100;
                  const killerColor = hasData
                    ? getColorAtPercentage(startColor, endColor, winRatePercent)
                    : 'transparent';
                  const victimColor = hasData
                    ? getColorAtPercentage(startColor, endColor, 100 - winRatePercent)
                    : 'transparent';

                  return (
                    <div
                      key={victimSteamId}
                      className="flex flex-col overflow-hidden rounded-8 bg-gray-100"
                      style={{ height: 74 }}
                    >
                      {hasData ? (
                        <div className="relative flex size-full bg-[linear-gradient(45deg,var(--gray-100)_50%,var(--gray-200)_50%)]">
                          <div className="absolute bottom-8 left-10">
                            <Cell
                              killCount={killCount}
                              backgroundColor={killerColor}
                              killerName={player.name}
                              victimName={victimName}
                            />
                          </div>
                          <div className="absolute top-8 right-10">
                            <Cell
                              killCount={deathCount}
                              backgroundColor={victimColor}
                              killerName={victimName}
                              victimName={player.name}
                            />
                          </div>
                        </div>
                      ) : (
                        <span className="flex h-full items-center justify-center text-body text-gray-500">-</span>
                      )}
                    </div>
                  );
                })}
              </React.Fragment>
            ))}
          </div>
        </div>
      );
    }

    return (
      <div className="flex justify-center pb-8">
        {status === Status.Error ? <ErrorMessage message={<Trans>An error occurred</Trans>} /> : <Spinner size={42} />}
      </div>
    );
  };

  return (
    <Content>
      <section className="mx-auto flex w-full max-w-[960px] flex-col gap-16 rounded-12 bg-gray-75 p-20">
        <div className="flex items-center justify-between gap-12">
          <h2 className="text-body-strong text-gray-900">
            <Trans>Players duels matrix</Trans>
          </h2>
          {status === Status.Success && hasKills && (
            <ExportHtmlElementAsImageButton
              getElement={() => chart.current}
              getFileName={() => `duels-matrix-${Date.now()}`}
            />
          )}
        </div>
        {renderPanelContent()}
      </section>
    </Content>
  );
}
