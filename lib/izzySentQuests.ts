export const SENT_FILTERS = ['Active', 'Completed'] as const;

export function sentStatusLabel(status: string): string {
  if (status === 'completed') return 'Connor finished your quest.';
  return "On Connor's board";
}

export function filterSent<T extends { status: string }>(rows: readonly T[], filter: 'Active' | 'Completed'): T[] {
  return rows.filter((row) => filter === 'Completed' ? row.status === 'completed' : row.status !== 'completed');
}

export function rewardSeen(id: string, seen: readonly string[]): boolean {
  return seen.includes(id);
}

export function connorReward(reward: { status?: string; body?: string } | null | undefined): { status: string; body: string } | null {
  if (!reward || (reward.status !== 'earned' && reward.status !== 'fulfilled')) return null;
  return { status: reward.status, body: reward.body ?? '' };
}
