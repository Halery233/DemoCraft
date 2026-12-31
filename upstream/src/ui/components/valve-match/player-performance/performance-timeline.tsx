import React from 'react';
import { Trans } from '@lingui/react/macro';
import { PerformanceTimeLineBar } from 'csdm/ui/components/valve-match/player-performance/performance-timeline-bar';
import type { ValvePlayer } from 'csdm/common/types/valve-match';
import type { Game } from 'csdm/common/types/counter-strike';

type Props = {
  player: ValvePlayer;
  demoPath: string | undefined;
  game: Game;
};

export function PerformanceTimeline({ player, demoPath, game }: Props) {
  const playerName = player.name;
  const totalKills = player.rounds.reduce((sum, r) => sum + r.killCount, 0);
  const totalHs = player.rounds.reduce((sum, r) => sum + r.headshotCount, 0);
  const totalDeaths = player.rounds.reduce((sum, r) => sum + (r.deathCount > 0 ? 1 : 0), 0);
  const multiKillRounds = player.rounds.filter((r) => r.killCount >= 2).length;
  const roundCount = player.rounds.length;
  const halftimeIndex = roundCount > 12 ? 12 : -1;

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-wrap items-center justify-between gap-12">
        <div className="flex min-w-0 flex-wrap items-center gap-10">
          <p className="text-caption text-gray-600">
            <Trans>
              <span className="text-body-strong text-gray-900">{playerName}</span> Round performance
            </Trans>
          </p>
          <div className="flex flex-wrap items-center gap-8 text-caption text-gray-600 tabular-nums">
            <span className="rounded-full bg-gray-100 px-10 py-2 text-gray-800">
              <Trans>{totalKills}K</Trans>
              {totalHs > 0 && (
                <span className="ml-4 text-blue-400">
                  <Trans>({totalHs} HS)</Trans>
                </span>
              )}
            </span>
            {multiKillRounds > 0 && (
              <span className="rounded-full bg-blue-500/15 px-10 py-2 font-medium text-blue-400">
                <Trans>{multiKillRounds} multi-kills</Trans>
              </span>
            )}
            <span className="text-gray-600">
              <Trans>{totalDeaths} deaths</Trans>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-12 text-caption text-gray-600">
          <span className="inline-flex items-center gap-4">
            <span className="h-4 w-12 rounded-full bg-ct" aria-hidden="true" />
            CT
          </span>
          <span className="inline-flex items-center gap-4">
            <span className="h-4 w-12 rounded-full bg-terro" aria-hidden="true" />T
          </span>
          <span className="inline-flex items-center gap-4">
            <span className="size-8 rounded-full bg-red-500/80" aria-hidden="true" />
            <Trans>Died</Trans>
          </span>
        </div>
      </div>

      <div className="overflow-x-auto pb-2">
        <div
          className="grid min-w-max items-stretch gap-4"
          style={{
            gridTemplateColumns:
              halftimeIndex > 0
                ? `repeat(${halftimeIndex}, minmax(30px, 1fr)) 10px repeat(${roundCount - halftimeIndex}, minmax(30px, 1fr))`
                : `repeat(${Math.max(1, roundCount)}, minmax(30px, 1fr))`,
          }}
        >
          {player.rounds.map((round, index) => (
            <React.Fragment key={`round-${round.number}`}>
              {index === halftimeIndex && (
                <div className="flex items-center justify-center" aria-hidden="true">
                  <span className="h-32 w-px rounded-full bg-gray-300/70" />
                </div>
              )}
              <PerformanceTimeLineBar round={round} demoPath={demoPath} game={game} />
            </React.Fragment>
          ))}
        </div>
      </div>
    </div>
  );
}
