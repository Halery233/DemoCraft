import { describe, expect, it } from 'vite-plus/test';
import { mapConcurrent } from './map-concurrent';

describe('bounded library reads', () => {
  it('keeps input order even when jobs finish out of order and limits concurrency', async () => {
    const first = Promise.withResolvers<void>();
    let active = 0;
    let peak = 0;
    const jobs = Array.from({ length: 500 }, (_, i) => i);
    const result = await mapConcurrent(jobs, 4, async (index) => {
      peak = Math.max(peak, ++active);
      if (index === 0) await first.promise;
      if (index === 499) first.resolve();
      await Promise.resolve();
      active--;
      return index;
    });
    expect(peak).toBe(4);
    expect(result).toEqual(jobs);
  });

  it('handles an empty directory', async () => {
    expect(await mapConcurrent([], 4, () => Promise.resolve(0))).toEqual([]);
  });
});
