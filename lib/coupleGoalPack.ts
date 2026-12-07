export const COUPLE_GOAL_PACK = [
  { key: 'next-getaway', title: 'The Next Getaway', steps: ['Choose destination', 'Agree on budget', 'Set a target date', 'Plan travel details', 'Confirm itinerary'] },
  { key: 'home-like-us', title: 'A Home That Feels Like Us', steps: ['Choose shared space', 'Agree on improvement', 'Gather supplies', 'Complete project', 'Celebrate result'] },
  { key: 'memory-archive', title: 'The Memory Archive', steps: ['Choose photo collection', 'Select 20 favorites', 'Caption five memories', 'Build album', 'Share album together'] },
  { key: 'month-of-connection', title: 'A Month of Connection', steps: ['Choose four dates', 'Complete first', 'Complete second', 'Complete third', 'Complete fourth', 'Share favorite'] },
  { key: 'shared-skill', title: 'Our Shared Skill', steps: ['Choose skill', 'Find lesson', 'Practice together once', 'Practice again', 'Show progress', 'Choose next challenge'] },
] as const;

export function sanitizeGoal(steps: readonly string[], reward: string, target: string | null, today: string): string | null {
  if (steps.length < 3 || steps.length > 6) return 'Invalid goal';
  if (/[<>]/.test(reward) || reward.length > 200) return 'Invalid goal';
  if (target && target < today) return 'Invalid goal';
  return null;
}

export function goalStepState(position: number, done: number[], sameDay: boolean): { state: 'done' | 'next' | 'locked'; lockReason: string | null } {
  if (done.includes(position)) return { state: 'done', lockReason: null };
  const next = done.length + 1;
  if (position > next) return { state: 'locked', lockReason: 'Finish the earlier step first' };
  if (position === next && sameDay && done.length > 0) return { state: 'locked', lockReason: 'Next step opens tomorrow at 5 AM' };
  return { state: 'next', lockReason: null };
}

export function goalProgress(done: number, total: number): string {
  return `${done}/${total}`;
}

const seen = new Set<string>();
export function sealSeenOnce(id: string): boolean {
  if (seen.has(id)) return false;
  seen.add(id);
  return true;
}
