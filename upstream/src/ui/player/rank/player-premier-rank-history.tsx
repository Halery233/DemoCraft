import React from 'react';
import { useLingui } from '@lingui/react/macro';
import { renderToString } from 'react-dom/server';
import { useUiSettings } from 'csdm/ui/settings/ui/use-ui-settings';
import type { ChartOption, ChartTextStyle } from 'csdm/ui/hooks/use-chart';
import { useChart } from 'csdm/ui/hooks/use-chart';
import { getPremierRankPoints } from './get-premier-rank-points';
import { useChartColors } from 'csdm/ui/hooks/use-charts-colors';
import { usePlayer } from '../use-player';
import { PremierRank as PremierRankLogo } from 'csdm/ui/components/premier-rank';
import { useGetWinCountTranslation } from './use-get-win-count-translation';

export function PlayerPremierRankHistory() {
  const { premierRankHistory } = usePlayer();
  const { t } = useLingui();
  const colors = useChartColors();
  const { locale, dateTimezone } = useUiSettings();
  const getWinCountTranslation = useGetWinCountTranslation();
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeZone: dateTimezone });
  const timeFormat = new Intl.DateTimeFormat(locale, { timeStyle: 'short', timeZone: dateTimezone });
  const scoreFormat = new Intl.NumberFormat(locale);
  const richConfig: { [tier: number]: ChartTextStyle } = {};

  const ranks = [0, 5000, 10000, 15000, 20000, 25000, 30000];
  for (const rank of ranks) {
    richConfig[rank] = {
      height: 30,
      width: 70,
      backgroundColor: {
        image: window.csdm.getPremierRankImageSrc(rank),
      },
    };
  }

  const option: ChartOption = {
    tooltip: {
      trigger: 'axis',
      confine: true,
      axisPointer: { type: 'line', lineStyle: { color: colors.axisColor, opacity: 0.35 } },
      backgroundColor: colors.tooltipBackgroundColor,
      borderColor: colors.tooltipBorderColor,
      textStyle: {
        color: colors.tooltipTextColor,
      },
      formatter: (parameters) => {
        const point = Array.isArray(parameters) ? parameters[0] : parameters;
        if (!point) {
          return '';
        }
        const { matchDate, rank, winCount } = premierRankHistory[point.dataIndex];
        const date = new Date(matchDate);

        return renderToString(
          <div className="flex flex-col gap-y-4">
            <div className="w-[64px] self-center">
              <PremierRankLogo rank={rank} />
            </div>
            <div className="mt-8 flex flex-col">
              <p>{getWinCountTranslation(winCount)}</p>
              <p>
                {dateFormat.format(date)} {timeFormat.format(date)}
              </p>
            </div>
          </div>,
        );
      },
    },
    title: {
      text: t({
        context: 'Chart title',
        message: 'Premier mode rank history',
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
      bottom: 52,
    },
    color: ['#38bdf8'],
    xAxis: {
      // Separate back-to-back matches even when they share a timestamp.
      type: 'category',
      data: premierRankHistory.map(({ matchDate }) => matchDate),
      boundaryGap: premierRankHistory.length === 1,
      axisTick: { alignWithLabel: true },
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
        lineHeight: 16,
        formatter: (matchDate: string) => {
          const date = new Date(matchDate);
          return dateFormat.format(date) + '\n' + timeFormat.format(date);
        },
      },
    },
    yAxis: {
      type: 'value',
      scale: true,
      minInterval: 1000,
      boundaryGap: ['10%', '10%'],
      name: t({
        context: 'Chart axis label',
        message: 'Rank',
      }),
      axisLabel: {
        color: colors.axisColor,
        rich: richConfig,
        formatter: (value: number) => {
          if (ranks.includes(value)) {
            return '{' + value + '| }';
          }

          return scoreFormat.format(value);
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
        areaStyle: {
          color: {
            type: 'linear',
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(56, 189, 248, 0.18)' },
              { offset: 1, color: 'rgba(56, 189, 248, 0.01)' },
            ],
          },
        },
        data: getPremierRankPoints(premierRankHistory),
        // By default a crowded axis drops the points without a tick, and the score labels with them.
        showAllSymbol: true,
        label: {
          formatter: ({ dataIndex }) => scoreFormat.format(premierRankHistory[dataIndex].rank),
          distance: 8,
          color: colors.labelTextColor,
        },
        labelLayout: {
          hideOverlap: true,
        },
      },
    ],
  };

  const { ref } = useChart({
    option,
  });

  return <div className="h-[460px] w-full" ref={ref} />;
}
