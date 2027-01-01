import React from 'react';
import { useLingui } from '@lingui/react/macro';
import { renderToString } from 'react-dom/server';
import { useUiSettings } from 'csdm/ui/settings/ui/use-ui-settings';
import type { ChartOption, ChartTextStyle } from 'csdm/ui/hooks/use-chart';
import { useChart } from 'csdm/ui/hooks/use-chart';
import { CompetitiveRank } from 'csdm/common/types/counter-strike';
import { useChartColors } from 'csdm/ui/hooks/use-charts-colors';
import { usePlayer } from '../use-player';
import { useGetWinCountTranslation } from './use-get-win-count-translation';

export function PlayerCompetitiveRankHistory() {
  const { competitiveRankHistory } = usePlayer();
  const { t } = useLingui();
  const colors = useChartColors();
  const { locale, dateTimezone } = useUiSettings();
  const getWinCountTranslation = useGetWinCountTranslation();
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeZone: dateTimezone });
  const richConfig: { [rank: number]: ChartTextStyle } = {};

  const ranks = Object.values(CompetitiveRank).filter((rank) => rank !== CompetitiveRank.Unknown);
  for (const rankNumber of ranks) {
    richConfig[rankNumber] = {
      height: 22,
      width: 52,
      backgroundColor: {
        image: window.csdm.getRankImageSrc(rankNumber),
      },
    };
  }

  const option: ChartOption = {
    tooltip: {
      confine: true,
      backgroundColor: colors.tooltipBackgroundColor,
      borderColor: colors.tooltipBorderColor,
      textStyle: {
        color: colors.tooltipTextColor,
      },
      formatter: (parameters) => {
        const { data } = parameters as unknown as {
          data: [matchDate: string, rank: CompetitiveRank, previousRank: number, winCount: number];
        };
        const [matchDate, rank, previousRank, winCount] = data;

        const date = dateFormat.format(new Date(matchDate));

        return renderToString(
          <div className="flex flex-col gap-y-4">
            <div className="flex items-center gap-x-4">
              <img src={window.csdm.getRankImageSrc(previousRank)} className="h-32" />
              <span>{'->'}</span>
              <img src={window.csdm.getRankImageSrc(rank)} className="h-32" />
            </div>
            <div className="mt-8 flex flex-col">
              <p>{getWinCountTranslation(winCount)}</p>
              <p>{date}</p>
            </div>
          </div>,
        );
      },
    },
    title: {
      text: t({
        context: 'Chart title',
        message: 'Competitive matchmaking rank history',
      }),
      left: 'center',
      textStyle: {
        color: colors.titleTextColor,
        fontWeight: 500,
      },
    },
    grid: {
      left: 96,
      right: 48,
      top: 56,
      bottom: 40,
    },
    color: ['#38bdf8'],
    xAxis: {
      type: 'time',
      name: t({
        context: 'Chart axis label',
        message: 'Date',
      }),
      axisLine: {
        show: true,
        lineStyle: {
          color: colors.axisColor,
        },
      },
      axisLabel: {
        color: colors.axisColor,
        hideOverlap: true,
        formatter: (timestamp: number) => dateFormat.format(timestamp),
      },
    },
    yAxis: {
      type: 'value',
      min: CompetitiveRank.SilverI,
      max: CompetitiveRank.GlobalElite,
      interval: 1,
      name: t({
        context: 'Chart axis label',
        message: 'Rank',
      }),
      axisLabel: {
        rich: richConfig,
        formatter: (value: number) => {
          return '{' + value + '| }';
        },
      },
      splitLine: {
        show: true,
        lineStyle: {
          color: colors.splitLineColor,
        },
      },
      axisLine: {
        lineStyle: {
          color: colors.axisColor,
        },
      },
    },
    series: [
      {
        type: 'line',
        smooth: 0.25,
        symbolSize: 7,
        lineStyle: { width: 2.5 },
        data: competitiveRankHistory.map((history) => {
          return [history.matchDate, history.rank, history.oldRank, history.winCount];
        }),
      },
    ],
  };

  const { ref } = useChart({
    option,
  });

  return <div className="h-[560px] w-full" ref={ref} />;
}
