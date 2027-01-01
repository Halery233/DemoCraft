import type { PremierRankHistory } from 'csdm/common/types/charts/premier-rank-history';

// Above this, full-size markers would merge into a thick band on a narrow chart.
const maxFullMarkers = 40;

export function getPremierRankPoints(history: PremierRankHistory[]) {
  const last = history.length - 1;
  const isDense = history.length > maxFullMarkers;
  let peak = 0;
  for (let index = 1; index <= last; index++) {
    if (history[index].rank > history[peak].rank) {
      peak = index;
    }
  }

  // A tied peak already visible at the end doesn't need another label.
  return history.map(({ rank }, index) => {
    const show = index === 0 || index === last || (index === peak && rank > history[last].rank);
    const neighbor = index === 0 ? history[1] : history[index - 1];
    const position = neighbor && rank < neighbor.rank ? ('bottom' as const) : ('top' as const);
    const point = { value: rank, label: { show, position } };
    if (index === last && rank < history[peak].rank) {
      // When labels collide ECharts keeps the one with the largest marker: prefer the current score over the peak.
      return { ...point, symbolSize: 8 };
    }
    return isDense && !show ? { ...point, symbolSize: 3 } : point;
  });
}
