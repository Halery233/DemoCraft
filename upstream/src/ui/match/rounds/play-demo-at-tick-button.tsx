import React, { useState, type ReactNode } from 'react';
import { isCounterStrikeStartable, useCounterStrike } from 'csdm/ui/hooks/use-counter-strike';
import { CounterStrikeRunningDialog } from 'csdm/ui/components/dialogs/counter-strike-running-dialog';
import { Tooltip } from 'csdm/ui/components/tooltip';
import { useDialog } from 'csdm/ui/components/dialogs/use-dialog';
import type { Game } from 'csdm/common/types/counter-strike';

type Props = {
  demoPath: string;
  game: Game;
  tick: number;
  tooltip: ReactNode;
  focusSteamId?: string;
  size?: number;
};

export function PlayDemoAtTickButton({ tick, focusSteamId, demoPath, game, tooltip, size = 30 }: Props) {
  const { watchDemo, isKillCsRequired } = useCounterStrike();
  const [isCheckingCsStatus, setIsCheckingForCsStatus] = useState(false);
  const { showDialog } = useDialog();

  const startWatchDemo = async () => {
    await watchDemo({
      demoPath,
      startTick: tick,
      focusSteamId,
    });
  };

  const onClick = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (isCheckingCsStatus) {
      return;
    }

    setIsCheckingForCsStatus(true);
    const shouldKillCs = await isKillCsRequired();
    if (shouldKillCs) {
      showDialog(<CounterStrikeRunningDialog onConfirmClick={startWatchDemo} />);
    } else {
      await startWatchDemo();
    }
    setIsCheckingForCsStatus(false);
  };

  if (!isCounterStrikeStartable(game)) {
    return null;
  }

  return (
    <Tooltip content={tooltip} placement="left" renderInPortal={true}>
      <button
        type="button"
        style={{ width: size, height: size }}
        className="relative flex cursor-pointer items-center justify-center rounded-full bg-gray-100 text-gray-700 transition-all duration-85 hover:bg-gray-900 hover:text-gray-50 active:scale-[0.98]"
        onClick={onClick}
      >
        <svg viewBox="0 0 16 16" className="size-12 translate-x-px" fill="currentColor" aria-hidden="true">
          <path d="M4.2 3L13 8L4.2 13V3Z" />
        </svg>
        <span className="sr-only">{tooltip}</span>
      </button>
    </Tooltip>
  );
}
