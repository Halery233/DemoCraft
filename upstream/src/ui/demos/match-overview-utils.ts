import type { CrossPlatformMatchItem } from './use-cross-platform-overview';

export function trendMetric(item: Pick<CrossPlatformMatchItem, 'adr' | 'kd'>, mode: 'adr' | 'kd') {
  const value = item[mode];
  return value !== undefined && Number.isFinite(value) && value >= 0 ? value : null;
}

export function matchSearchTerms(query: string) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return (searchText: string) => words.every((word) => searchText.includes(word));
}
