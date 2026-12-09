export const KIND_ACTS = {
  groceries: { label: 'Cover groceries', receipt: 'will cover groceries for you' },
  massage: { label: 'Massage', receipt: 'owes you a massage' },
  dinner: { label: 'Cook dinner', receipt: 'will cook dinner for you' },
  movie: { label: 'Your movie pick', receipt: 'owes you your movie pick' },
  coffee: { label: 'Make coffee', receipt: 'will make you coffee' },
  walk: { label: 'Plan a walk together', receipt: 'will plan a walk together' },
} as const;
export type KindAct = keyof typeof KIND_ACTS;
export const DEFAULT_KIND_ACTS: KindAct[] = ['groceries', 'massage', 'dinner', 'movie'];
export type KindnessAgreement = { acts: KindAct[]; revision: string; proposedByMe: boolean; accepted: boolean; paused: boolean };
export type KindnessReceipt = { id: string; act: KindAct; redeemed: boolean };
export type KindnessState = { canRedeem: boolean; agreement: KindnessAgreement | null; ious: KindnessReceipt[] };
