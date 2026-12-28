import React from 'react';
import { useDispatch } from 'csdm/ui/store/use-dispatch';
import type { Demo } from 'csdm/common/types/demo';
import type { ValveMatch, ValvePlayer } from 'csdm/common/types/valve-match';
import { ValveMatchOverview } from 'csdm/ui/components/valve-match/valve-match-overview';
import { Content } from 'csdm/ui/components/content';
import { DemoHeroHeader } from './demo-hero-header';
import { selectPlayer } from './demo-actions';
import { useSelectedPlayer } from './use-selected-player';

export type DemoWithValveMatchData = Demo & {
  valveMatch: ValveMatch;
};

type Props = {
  demo: DemoWithValveMatchData;
};

export function DemoWithValveMatch({ demo }: Props) {
  const dispatch = useDispatch();
  const selectedPlayer = useSelectedPlayer();

  const onPlayerSelected = (player: ValvePlayer) => {
    dispatch(selectPlayer(player));
  };

  return (
    <Content>
      <DemoHeroHeader demo={demo} valveMatch={demo.valveMatch} />
      <ValveMatchOverview
        match={demo.valveMatch}
        demoPath={demo.filePath}
        selectedPlayer={selectedPlayer}
        onPlayerSelected={onPlayerSelected}
      />
    </Content>
  );
}
