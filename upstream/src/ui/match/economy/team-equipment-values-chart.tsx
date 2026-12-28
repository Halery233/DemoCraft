import React from 'react';
import { Trans, useLingui } from '@lingui/react/macro';
import type { ChartOption } from 'csdm/ui/hooks/use-chart';
import { useChart } from 'csdm/ui/hooks/use-chart';
import { useCurrentMatch } from '../use-current-match';
import { useChartColors } from 'csdm/ui/hooks/use-charts-colors';

export function TeamEquipmentValuesChart() {
  const match = useCurrentMatch();
  const colors = useChartColors();
  const { t } = useLingui();

  const roundsNumber = match.rounds.map((round) => {
    return round.number;
  });

  const roundsWinnerName = match.rounds.map((round) => {
    return round.winnerTeamName;
  });

  const teamAStartMoneys = match.rounds.map((round) => {
    return round.teamAStartMoney;
  });

  const teamBStartMoneys = match.rounds.map((round) => {
    return round.teamBStartMoney;
  });

  const teamNameA: string = match.teamA.name;
  const teamNameB: string = match.teamB.name;

  const option: ChartOption = {
    color: [colors.teamA, colors.teamB],
    tooltip: {
      trigger: 'axis',
      backgroundColor: colors.tooltipBackgroundColor,
      borderColor: colors.tooltipBorderColor,
      textStyle: {
        color: colors.tooltipTextColor,
      },
      axisPointer: {
        type: 'cross',
        label: {
          color: colors.tooltipTextColor,
          backgroundColor: colors.tooltipBackgroundColor,
          borderColor: colors.tooltipBorderColor,
          borderWidth: 1,
        },
      },
    },
    legend: {
      data: [
        {
          name: teamNameA,
          textStyle: {
            color: colors.legendTextColor,
          },
        },
        {
          name: teamNameB,
          textStyle: {
            color: colors.legendTextColor,
          },
        },
      ],
    },
    xAxis: [
      {
        type: 'category',
        name: t({
          message: 'Round',
          context: 'Chart axis label',
        }),
        axisLine: {
          lineStyle: {
            color: colors.axisColor,
          },
        },
        axisLabel: {
          color: colors.axisColor,
        },
        axisPointer: {
          label: {
            formatter: ({ value: roundNumber }) => {
              if (typeof roundNumber !== 'string') {
                return '';
              }

              return t({
                message: `Round ${roundNumber}`,
                context: 'Chart axis tooltip',
              });
            },
          },
        },
        data: roundsNumber,
      },
      {
        type: 'category',
        name: t({
          message: 'Winner',
          context: 'Chart label',
        }),
        axisLine: {
          onZero: false,
          lineStyle: {
            color: colors.axisColor,
          },
        },
        axisLabel: {
          show: false,
        },
        axisPointer: {
          label: {
            formatter: ({ value: winnerName }) => {
              if (typeof winnerName !== 'string') {
                return '';
              }

              return t({
                message: `Winner: ${winnerName}`,
                context: 'Chart tooltip',
              });
            },
          },
        },
        data: roundsWinnerName,
      },
    ],
    grid: {
      top: 40,
      left: 52,
      right: 24,
      bottom: 32,
    },
    yAxis: [
      {
        type: 'value',
        name: '$',
        splitLine: {
          lineStyle: {
            color: colors.axisColor,
            opacity: 0.15,
            type: 'dashed',
          },
        },
        axisLine: {
          show: false,
        },
        axisLabel: {
          color: colors.axisColor,
        },
      },
    ],
    series: [
      {
        name: teamNameA,
        type: 'line',
        smooth: true,
        showSymbol: false,
        lineStyle: { width: 2 },
        areaStyle: { opacity: 0.1 },
        data: teamAStartMoneys,
      },
      {
        name: teamNameB,
        type: 'line',
        smooth: true,
        showSymbol: false,
        lineStyle: { width: 2 },
        areaStyle: { opacity: 0.1 },
        data: teamBStartMoneys,
      },
    ],
  };

  const { ref } = useChart({
    option,
  });

  return (
    <div className="flex flex-col gap-8">
      <h2 className="text-body-strong text-gray-900">
        <Trans>Equipment value</Trans>
      </h2>
      <div className="min-h-[320px] w-full" ref={ref} />
    </div>
  );
}
