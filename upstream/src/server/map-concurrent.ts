// Keep filesystem work bounded while preserving input order, including media clip order.
export async function mapConcurrent<T, R>(items: T[], limit: number, task: (item: T) => Promise<R>) {
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError('Invalid concurrency limit');
  const results: R[] = [];
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
