import React from 'react';
import clsx from 'clsx';
import { useLingui } from '@lingui/react/macro';
import type { ValvePlayerRound } from 'csdm/common/types/valve-match';
import { hexToRgba } from 'csdm/ui/shared/colors';
import { getTeamColor } from 'csdm/ui/styles/get-team-color';
import { useContextMenu } from 'csdm/ui/components/context-menu/use-context-menu';
import { RoundContextMenu } from './round-context-menu';
import { Game, TeamNumber } from 'csdm/common/types/counter-strike';

type Props = {
  round: ValvePlayerRound;
  demoPath: string | undefined;
  game: Game;
};

export function PerformanceTimeLineBar({ round, demoPath, game }: Props) {
  const { t } = useLingui();
  const color = getTeamColor(round.teamNumber);
  const { showContextMenu } = useContextMenu();
  // TODO CS2 Allow it when the playdemo command in CS2 supports the startround argument
  const canOpenContextMenu = demoPath !== undefined && game === Game.CSGO;

  const showRoundContextMenu = (event: React.MouseEvent) => {
    if (!canOpenContextMenu) {
      return;
    }
    event.stopPropagation();
    showContextMenu(event.nativeEvent, <RoundContextMenu round={round} demoPath={demoPath} />);
  };

  const hasKills = round.killCount > 0;
  const isMultiKill = round.killCount >= 2;
  const isHighlight = round.killCount >= 3;
  const died = round.deathCount > 0;
  const sideLabel = round.teamNumber === TeamNumber.CT ? 'CT' : 'T';
  const roundNum = round.number;
  const killCount = round.killCount;
  const hsCount = round.headshotCount;
  const resultLabel = round.hasWon ? t`Won` : t`Lost`;
  const deathLabel = died ? t`Died` : t`Survived`;
  const tooltipText = t`R${roundNum} · ${sideLabel} ${resultLabel} · ${killCount}K (${hsCount} HS) · ${deathLabel}`;

  return (
    <div
      title={tooltipText}
      onContextMenu={showRoundContextMenu}
      onClick={showRoundContextMenu}
      className={clsx(
        'flex flex-col items-center gap-4 rounded-8 px-2 py-4 transition-colors duration-85',
        canOpenContextMenu ? 'cursor-pointer hover:bg-gray-200' : 'hover:bg-gray-100',
      )}
      style={{
        backgroundColor: isHighlight
          ? hexToRgba(color, 0.16)
          : hasKills
            ? hexToRgba(color, 0.08)
            : 'rgba(255, 255, 255, 0.02)',
      }}
    >
      {/* Top win/side bar */}
      <span
        className="block h-4 w-full rounded-full"
        style={{
          backgroundColor: round.hasWon ? color : hexToRgba(color, 0.18),
        }}
        aria-hidden="true"
      />

      {/* Compact horizontal kill & MVP readout */}
      <div className="flex h-24 items-center justify-center gap-2 tabular-nums">
        {hasKills ? (
          <span
            className={clsx(
              'leading-none',
              isMultiKill ? 'text-body-strong font-semibold' : 'text-caption font-medium',
            )}
            style={{ color: isHighlight ? color : undefined }}
          >
            {round.killCount}K
          </span>
        ) : (
          <span className="text-caption leading-none text-gray-500">·</span>
        )}
        {round.mvpCount > 0 && (
          <span className="text-[10px] leading-none" style={{ color }} aria-hidden="true">
            ★
          </span>
        )}
      </div>

      {/* Round number + death indicator dot */}
      <div className="flex items-center gap-2">
        <span className="text-[11px] leading-none text-gray-600 tabular-nums">{round.number}</span>
        {died && <span className="size-4 rounded-full bg-red-500/80" aria-hidden="true" />}
      </div>
    </div>
  );
}
