import React from 'react';
import { Trans, useLingui } from '@lingui/react/macro';
import { RoundEndReason } from 'csdm/common/types/counter-strike';
import { Panel } from 'csdm/ui/components/panel';
import { useCurrentRound } from './use-current-round';

function useTranslateRoundEndReason() {
  const { t } = useLingui();

  return (reason: RoundEndReason) => {
    switch (reason) {
      case RoundEndReason.TargetBombed:
        return t`Target Successfully Bombed!`;
      case RoundEndReason.TerroristsEscaped:
        return t`Terrorists escaped!`;
      case RoundEndReason.CounterTerroristsStoppedEscape:
        return t`Counter-Terrorists stopped Terrorists from escape!`;
      case RoundEndReason.TerroristsStopped:
        return t`Escaping terrorists have all been neutralized!`;
      case RoundEndReason.BombDefused:
        return t`The bomb has been defused!`;
      case RoundEndReason.CtWin:
        return t`Counter-Terrorists win!`;
      case RoundEndReason.TerroristWin:
        return t`Terrorists win!`;
      case RoundEndReason.Draw:
        return t`Round draw!`;
      case RoundEndReason.HostagesRescued:
        return t`All Hostages have been rescued!`;
      case RoundEndReason.TargetSaved:
        return t`Target has been saved!`;
      case RoundEndReason.HostagesNotRescued:
        return t`Hostages have not been rescued!`;
      case RoundEndReason.TerroristsNotEscaped:
        return t`Terrorists have not escaped!`;
      case RoundEndReason.GameStart:
        return t`Game Commencing!`;
      case RoundEndReason.TerroristsSurrender:
        return t`Terrorists surrender!`;
      case RoundEndReason.CounterTerroristsSurrender:
        return t`Counter-Terrorists surrender!`;
      case RoundEndReason.TerroristsPlanted:
        return t`Terrorists Planted the bomb!`;
      case RoundEndReason.CounterTerroristsReachedHostage:
        return t`Counter-Terrorists Reached the hostage!`;
      default:
        return t`Unknown`;
    }
  };
}

export function EndReason() {
  const round = useCurrentRound();
  const translateRoundEndReason = useTranslateRoundEndReason();

  return (
    <Panel header={<Trans context="Panel title">Round end reason</Trans>} fitHeight={true}>
      <p>{translateRoundEndReason(round.endReason)}</p>
    </Panel>
  );
}
