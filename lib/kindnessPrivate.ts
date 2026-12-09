import type { KindAct } from './kindness';
export const PRIVATE_TRIGGERS = [
  { key: 'late_nights', title: 'Three confirmed late Lights Out nights in a game week', defaultAct: 'groceries', description: 'A late sleep receipt counts only after the correction window; no import is not a miss.' },
  { key: 'chore', title: 'A confirmed missed chore or laundry quest', defaultAct: 'massage', description: 'You must explicitly confirm a past unfinished home quest. An overdue quest alone does not count.' },
  { key: 'clean_slip', title: 'A confirmed Clean day slip', defaultAct: 'dinner', description: 'Only an explicit slip record counts. No data or an urge does not count.' },
] as const;
export type KindnessTrigger = typeof PRIVATE_TRIGGERS[number]['key'];
export type PrivateKindnessState = { rules: { trigger: KindnessTrigger; act: KindAct; active: boolean }[]; chores: { id: string; title: string; day: string }[] };
