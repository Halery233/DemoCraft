import { describe, expect, it } from 'vite-plus/test';
import { matchSearchTerms, trendMetric } from './match-overview-utils';

describe('Match overview', () => {
  it('keeps a missing metric separate from a measured zero', () => {
    expect(trendMetric({ kd: 2 }, 'adr')).toBeNull();
    expect(trendMetric({ adr: 80 }, 'kd')).toBeNull();
    expect(trendMetric({ kd: 0 }, 'kd')).toBe(0);
    expect(trendMetric({ adr: 0 }, 'adr')).toBe(0);
  });

  it('excludes invalid samples from the chart scale', () => {
    for (const kd of [Number.NaN, Number.POSITIVE_INFINITY, -1]) {
      expect(trendMetric({ kd }, 'kd')).toBeNull();
    }
  });

  it('combines search terms across map, platform, score, date and tags', () => {
    const row = 'de_dust2 valve 2026/12/31 13:2 3k 复盘';
    expect(matchSearchTerms('  VALVE   3K dust2  13:2 复盘 12/31 ')(row)).toBe(true);
    expect(matchSearchTerms('dust2 faceit')(row)).toBe(false);
    expect(matchSearchTerms('   ')(row)).toBe(true);
  });
});
