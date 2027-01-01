import { describe, expect, it } from 'vite-plus/test';
import { getPremierRankPoints } from './get-premier-rank-points';

function points(ranks: number[]) {
  return getPremierRankPoints(ranks.map((rank) => ({ matchDate: '2026-12-27T09:00:00Z', rank, winCount: 1 })));
}

describe('getPremierRankPoints', () => {
  it('handles a filter with zero or one match', () => {
    expect(points([])).toEqual([]);
    expect(points([20012])).toEqual([{ value: 20012, label: { show: true, position: 'top' } }]);
  });

  it('keeps every match at the same timestamp but only labels the ends and one peak', () => {
    const scores = [20012, 20697, 21348, 21348, 21000];
    const data = points(scores);
    expect(data.map((point) => point.value)).toEqual(scores);
    expect(data.map((point) => point.label.show)).toEqual([true, false, true, false, true]);
    expect(data[0].label.position).toBe('bottom');
    expect(data[2].label.position).toBe('top');
    expect(data[4].label.position).toBe('bottom');
  });

  it('uses a visible endpoint for a tied high score', () => {
    for (const scores of [
      [10000, 12000, 12000],
      [12000, 12000, 10000],
      [12000, 12000, 12000],
    ]) {
      expect(points(scores).map((point) => point.label.show)).toEqual([true, false, true]);
    }
  });

  it('labels only the ends and the peak of hundreds of matches', () => {
    const scores = Array.from({ length: 300 }, (_, index) => 15000 + (index % 7) * 100);
    scores[211] = 25123;
    const data = points(scores);
    expect(data.map((point) => point.value)).toEqual(scores);
    expect(data.flatMap((point, index) => (point.label.show ? [index] : []))).toEqual([0, 211, 299]);
  });

  it('labels only the ends of hundreds of equal scores', () => {
    const data = points(Array.from<number>({ length: 300 }).fill(12000));
    expect(data.flatMap((point, index) => (point.label.show ? [index] : []))).toEqual([0, 299]);
  });

  it('shrinks the unlabeled markers only when there are too many to tell apart', () => {
    const sparse = points(Array.from({ length: 40 }, (_, index) => 10000 + index));
    expect(sparse.every((point) => !('symbolSize' in point))).toBe(true);

    const dense = points(Array.from({ length: 41 }, (_, index) => 10000 + index));
    expect(dense.every((point) => 'symbolSize' in point !== point.label.show)).toBe(true);
  });

  it('gives the current score a larger marker than the peak so its label wins when they collide', () => {
    const [, peak, current] = points([12000, 12900, 12850]);
    expect(peak).not.toHaveProperty('symbolSize');
    expect(current).toHaveProperty('symbolSize', 8);
  });
});
