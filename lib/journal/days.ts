import type { DiaryDay } from './types';

/** Merges diary pages by game day. The newer copy of a day replaces the older one. Newest day first. */
export function mergeDays(current: DiaryDay[], next: DiaryDay[]): DiaryDay[] {
  const byDay = new Map(current.map(d => [d.day, d]));
  for (const d of next) byDay.set(d.day, d);
  return [...byDay.values()].sort((a, b) => (a.day < b.day ? 1 : -1));
}
