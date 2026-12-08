export const DAILY_LEVERS = [
  { key: 'lights_out', title: 'Lights Out' },
  { key: 'clean_day', title: 'Clean day' },
  { key: 'money_move', title: 'Money move' },
  { key: 'izzy_moment', title: 'Izzy moment' },
  { key: 'move_20', title: 'Move 20' },
] as const;

export type LeverKey = (typeof DAILY_LEVERS)[number]['key'];

/** A slip restarts the run. An urge counts as a clean day. An empty today does not erase yesterday. */
export function cleanStreak(days: readonly { day: string; kind: 'done' | 'slip' | 'urge' }[], today: string): number {
  const byDay = new Map<string, 'done' | 'slip' | 'urge'>();
  for (const row of days) byDay.set(row.day, row.kind);
  const todayKind = byDay.get(today);
  if (todayKind === 'slip') return 0;
  let cursor = todayKind === 'done' || todayKind === 'urge' ? today : shift(today, -1);
  let count = 0;
  for (let guard = 0; guard < 400; guard += 1) {
    const kind = byDay.get(cursor);
    if (kind === 'slip' || (kind !== 'done' && kind !== 'urge')) break;
    count += 1;
    cursor = shift(cursor, -1);
  }
  return count;
}

function shift(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map((part) => Number(part));
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function milestoneProgress(weights: readonly { weight: number; done: boolean }[]): { done: number; total: number; label: string } | null {
  if (weights.length === 0) return null;
  const total = weights.reduce((sum, row) => sum + row.weight, 0);
  const done = weights.filter((row) => row.done).reduce((sum, row) => sum + row.weight, 0);
  const count = weights.filter((row) => row.done).length;
  return { done, total, label: `${count} of ${weights.length} milestones` };
}
