import { shiftDate } from '../ascension/dates.ts';
import { weekStart } from '../questStreak.ts';

/** Rule constants. Not a person's balance, account number, or imported amount. */
export const EXTRA_PAYMENT = 150;
export const CASH_FLOOR = 10_000;
export const GAMBLING_PHASE1_CAP = 100;
export const PHASE1_WEEKS = 4;
export const VISIBLE_FINANCE_CAP = 3;
export const STREAK_BONUS_CAP = 0.25;
export const SCORE_COVERAGE_MIN = 0.6;
export const BIG_PURCHASE = 250;

export type Txn = {
  fingerprint: string;
  date: string;
  category: string;
  merchant: string;
  account: string;
  amount: number;
  pending?: boolean;
};

export type CardConfig = {
  id: string;
  issuer: string;
  balance: number | null;
  apr: number | null;
  minimum: number | null;
  dueDay: number | null;
  dueVerified: boolean;
};

export type CashSnapshot = {
  liquidCash: number | null;
  upcomingObligations: number | null;
};

export type Priority = 0 | 1 | 2 | 3;
export type QuestState = 'completed' | 'needs_attention' | 'unknown' | 'ready' | 'dormant';

export type FinanceQuest = {
  ruleId: string;
  priority: Priority;
  informational: boolean;
  title: string;
  state: QuestState;
  xp: number;
  forecast: boolean;
};

const SHAME = /failed again|wasted money|don't gamble|broke your streak|more responsible/i;

export function awardKey(userId: string, ruleId: string, period: string, fingerprint: string): string {
  return `${userId}|${ruleId}|${period}|${fingerprint}`;
}

/** Idempotent. Re-import of the same key awards 0. Negative XP is refused. */
export function grantAward(seen: Set<string>, key: string, xp: number): number {
  if (xp <= 0 || seen.has(key)) return 0;
  seen.add(key);
  return xp;
}

export function isCardPayment(txn: Txn): boolean {
  return /credit card payment/i.test(txn.category);
}

export function isLoanOrRent(txn: Txn): boolean {
  return /loan repayment|student loan|^rent$/i.test(txn.category);
}

export function isOwnedTransfer(txn: Txn): boolean {
  return /^transfer$/i.test(txn.category);
}

export function isGamblingDeposit(txn: Txn): boolean {
  if (/gambling withdrawal/i.test(txn.category)) return false;
  if (!/gambling deposit/i.test(txn.category) && !/draftkings|fanduel|casino/i.test(txn.merchant)) return false;
  if (txn.amount > 0) return false;
  return true;
}

export function isDiscretionarySpend(txn: Txn): boolean {
  if (txn.pending) return false;
  if (txn.amount >= 0) return false;
  if (isCardPayment(txn) || isLoanOrRent(txn) || isOwnedTransfer(txn)) return false;
  if (/paycheck|other income|interest/i.test(txn.category)) return false;
  return true;
}

export function isCheckingAccount(account: string): boolean {
  return /checking|capital one 360|ally/i.test(account) && !/visa|mastercard|amex|discover|credit/i.test(account);
}

/** Checking outflow to a named issuer of at least that card's minimum. Mirrors and generic categories do not qualify. */
export function isQualifyingIssuerPayment(txn: Txn, cards: readonly CardConfig[]): boolean {
  if (txn.pending || txn.amount >= 0 || !isCheckingAccount(txn.account)) return false;
  if (isLoanOrRent(txn) || isOwnedTransfer(txn)) return false;
  const issuer = cards.find((card) => card.dueVerified && card.minimum != null && card.minimum > 0
    && new RegExp(card.issuer, 'i').test(`${txn.merchant} ${txn.category}`));
  if (!issuer || issuer.minimum == null) return false;
  return -txn.amount >= issuer.minimum;
}

export function previousGameDay(today: string): string {
  return shiftDate(today, -1);
}

export function noSpendStatus(rows: readonly Txn[], day: string): QuestState {
  const posted = rows.filter((row) => row.date === day && !row.pending);
  if (posted.length === 0) return 'unknown';
  if (posted.some(isDiscretionarySpend)) return 'needs_attention';
  return 'completed';
}

export function cashGateOpens(cash: CashSnapshot): boolean {
  if (cash.liquidCash == null || cash.upcomingObligations == null) return false;
  return cash.liquidCash - cash.upcomingObligations - CASH_FLOOR >= EXTRA_PAYMENT;
}

/** Equal APR: smallest balance first. 0% and unknown APR are never targets. */
export function avalancheTarget(cards: readonly CardConfig[]): CardConfig | null {
  const eligible = cards.filter((card) => card.dueVerified && card.apr != null && card.apr > 0 && card.balance != null && card.balance > 0);
  eligible.sort((a, b) => (b.apr! - a.apr!) || (a.balance! - b.balance!));
  return eligible[0] ?? null;
}

export function weekday(date: string): number {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  return day === 0 ? 7 : day;
}

export function isMonday(date: string): boolean {
  return weekday(date) === 1;
}

export function gamblingDepositTotal(rows: readonly Txn[], week: string): { total: number; pending: number; covered: boolean } {
  const end = shiftDate(week, 6);
  const inWeek = rows.filter((row) => row.date >= week && row.date <= end && isGamblingDeposit(row));
  const days = new Set(rows.filter((row) => row.date >= week && row.date <= end).map((row) => row.date));
  return {
    total: inWeek.reduce((sum, row) => sum + -row.amount, 0),
    pending: inWeek.filter((row) => row.pending).length,
    covered: days.size >= 5,
  };
}

export function streakMultiplier(weeks: number): number {
  if (weeks <= 1) return 0;
  return Math.min(STREAK_BONUS_CAP, (weeks - 1) * 0.1);
}

export type IntelInput = {
  userId: string;
  today: string;
  txns: readonly Txn[];
  cards: readonly CardConfig[];
  cash: CashSnapshot;
  phase1WeeksCompleted: number;
  earlyPhase2: boolean;
  gamblingStreak: number;
  streakPaused: boolean;
  safeguardsConfirmed: boolean;
  reviews: Readonly<Record<string, 'keep' | 'cancel' | 'verified' | 'reopen'>>;
  reviewedWeeks: readonly string[];
  seenAwards: Set<string>;
};

function weekOf(today: string): string {
  return weekStart(today);
}

function supportive(title: string): string {
  if (SHAME.test(title)) throw new Error('Shame copy is not allowed');
  return title;
}

export function buildFinanceQuests(input: IntelInput): FinanceQuest[] {
  const week = weekOf(input.today);
  const quests: FinanceQuest[] = [];
  const prior = previousGameDay(input.today);
  const target = avalancheTarget(input.cards);
  const verified = input.cards.some((card) => card.dueVerified && card.dueDay != null);

  if (!verified) {
    quests.push({
      ruleId: 'F0',
      priority: 1,
      informational: false,
      title: supportive('Confirm the payment due dates for your credit cards'),
      state: 'ready',
      xp: grantAward(input.seenAwards, awardKey(input.userId, 'F0', 'once', 'setup'), 0),
      forecast: false,
    });
  }

  const dueSoon = input.cards.filter((card) => card.dueVerified && card.dueDay != null && card.minimum != null);
  if (dueSoon.length === 0) {
    quests.push({ ruleId: 'F1', priority: 0, informational: false, title: 'Payment protection', state: 'dormant', xp: 0, forecast: true });
  } else {
    const paid = input.txns.some((txn) => isQualifyingIssuerPayment(txn, dueSoon));
    quests.push({
      ruleId: 'F1',
      priority: 0,
      informational: false,
      title: supportive('Confirm your minimum payment is covered'),
      state: paid ? 'completed' : 'ready',
      xp: paid ? grantAward(input.seenAwards, awardKey(input.userId, 'F1', week, dueSoon.map((card) => card.id).join(',')), 10) : 0,
      forecast: false,
    });
  }

  const paycheck = input.txns.some((txn) => txn.date >= week && txn.date <= shiftDate(week, 6) && /paycheck/i.test(txn.category) && !txn.pending);
  const gate = cashGateOpens(input.cash);
  if (paycheck && target) {
    quests.push({
      ruleId: 'F2',
      priority: 1,
      informational: false,
      title: supportive('Your bills and emergency reserve are protected. Make your $150 extra debt payment.'),
      state: input.cash.liquidCash == null ? 'unknown' : gate ? 'ready' : 'unknown',
      xp: 0,
      forecast: false,
    });
  }
  if (paycheck) {
    quests.push({
      ruleId: 'F3',
      priority: 1,
      informational: true,
      title: supportive('Your paycheck is here. Protect cash flow before extra payments.'),
      state: 'ready',
      xp: 0,
      forecast: false,
    });
  }

  const gambling = gamblingDepositTotal(input.txns, week);
  const phase2 = input.earlyPhase2 || input.phase1WeeksCompleted >= PHASE1_WEEKS;
  const cap = phase2 ? 0 : GAMBLING_PHASE1_CAP;
  const paydays = input.txns.filter((txn) => /paycheck/i.test(txn.category) && txn.date >= week && txn.date <= shiftDate(week, 6)).map((txn) => txn.date);
  const protectedDay = input.txns.some((txn) => isGamblingDeposit(txn) && txn.date >= week && txn.date <= shiftDate(week, 6)
    && (isMonday(txn.date) || paydays.includes(txn.date) || paydays.some((day) => shiftDate(day, 1) === txn.date)));
  let f4: QuestState = 'ready';
  if (!gambling.covered && gambling.total === 0) f4 = 'unknown';
  else if (gambling.total > cap || protectedDay) f4 = 'needs_attention';
  else if (gambling.covered) f4 = 'completed';
  quests.push({
    ruleId: 'F4',
    priority: 1,
    informational: false,
    title: phase2
      ? supportive('Go the entire week without making a gambling deposit.')
      : supportive('Protect your money this week. Keep gambling deposits under $100, and avoid deposits on Monday and payday.'),
    state: f4,
    xp: f4 === 'completed' ? grantAward(input.seenAwards, awardKey(input.userId, 'F4', week, 'week'), 10) : 0,
    forecast: false,
  });

  quests.push({
    ruleId: 'F13',
    priority: 1,
    informational: false,
    title: supportive('Protect your progress. Set deposit restrictions or activate self-exclusion in your gambling accounts.'),
    state: input.safeguardsConfirmed ? 'completed' : 'ready',
    xp: input.safeguardsConfirmed ? grantAward(input.seenAwards, awardKey(input.userId, 'F13', 'once', 'safeguards'), 10) : 0,
    forecast: false,
  });

  const zeroWeek = gambling.covered && gambling.total === 0 && !protectedDay;
  quests.push({
    ruleId: 'F14',
    priority: 1,
    informational: !phase2,
    title: supportive('Complete a gambling-free week. Keep your money working toward your goals.'),
    state: !gambling.covered ? 'unknown' : zeroWeek ? 'completed' : 'needs_attention',
    xp: phase2 && zeroWeek
      ? grantAward(input.seenAwards, awardKey(input.userId, 'F14', week, 'week'), Math.round(10 * (1 + streakMultiplier(input.streakPaused ? input.gamblingStreak : input.gamblingStreak + 1))))
      : 0,
    forecast: false,
  });

  const weekRows = input.txns.filter((txn) => txn.date >= week && txn.date <= shiftDate(week, 6));
  const delivery = weekRows.filter((txn) => /grubhub|uber eats|doordash/i.test(txn.merchant) && txn.amount < 0 && !txn.pending);
  const deliveryState: QuestState = weekRows.length === 0 ? 'unknown' : delivery.length <= 1 ? 'completed' : 'needs_attention';
  quests.push({
    ruleId: 'F5',
    priority: 3,
    informational: false,
    title: supportive('Keep delivery to one order or fewer this week.'),
    state: deliveryState,
    xp: deliveryState === 'completed' ? grantAward(input.seenAwards, awardKey(input.userId, 'F5', week, 'week'), 10) : 0,
    forecast: false,
  });

  const restaurants = weekRows.filter((txn) => /restaurant/i.test(txn.category) && txn.amount < 0 && !txn.pending && !isCardPayment(txn));
  const restaurantState: QuestState = weekRows.length === 0 ? 'unknown' : restaurants.length <= 3 ? 'completed' : 'needs_attention';
  quests.push({
    ruleId: 'F6',
    priority: 3,
    informational: false,
    title: supportive('Keep restaurant visits to three or fewer this week.'),
    state: restaurantState,
    xp: restaurantState === 'completed' ? grantAward(input.seenAwards, awardKey(input.userId, 'F6', week, 'week'), 10) : 0,
    forecast: false,
  });

  const noSpend = noSpendStatus(input.txns, prior);
  quests.push({
    ruleId: 'F7',
    priority: 2,
    informational: false,
    title: supportive('Give your wallet a break. Have one no-spend day this week.'),
    state: noSpend,
    xp: noSpend === 'completed' ? grantAward(input.seenAwards, awardKey(input.userId, 'F7', week, prior), 10) : 0,
    forecast: false,
  });

  const catalog = [
    { id: 'five_iron', pattern: /five iron/i, priority: 1 as Priority, title: 'Review your Five Iron membership and decide whether it earns its place.' },
    { id: 'goldboys', pattern: /goldboys/i, priority: 1 as Priority, title: 'Review your Goldboys subscription and decide whether to cancel it.' },
    { id: 'whoop', pattern: /whoop|anytime fitness/i, priority: 2 as Priority, title: 'Review whether WHOOP provides enough value alongside Anytime Fitness.' },
    { id: 'xai', pattern: /xai|grok/i, priority: 2 as Priority, title: 'Review your recent xAI charges and confirm which subscription or billing plan they belong to.' },
    { id: 'openai', pattern: /openai|chatgpt/i, priority: 3 as Priority, title: 'Confirm whether your ChatGPT subscription is still active.' },
  ];
  for (const item of catalog) {
    const hit = input.txns.some((txn) => item.pattern.test(`${txn.merchant} ${txn.category}`));
    if (!hit) continue;
    const review = input.reviews[item.id];
    const laterCharge = review === 'verified' && input.txns.some((txn) => item.pattern.test(txn.merchant) && txn.date > prior && txn.amount < 0);
    const state: QuestState = laterCharge || review === 'reopen' ? 'ready' : review === 'keep' || review === 'verified' ? 'completed' : review === 'cancel' ? 'needs_attention' : 'ready';
    quests.push({
      ruleId: `F8.${item.id}`,
      priority: item.priority,
      informational: false,
      title: supportive(item.title),
      state,
      xp: review === 'keep' || review === 'verified'
        ? grantAward(input.seenAwards, awardKey(input.userId, `F8.${item.id}`, 'decision', item.id), 10)
        : 0,
      forecast: /forecast/i.test(item.title),
    });
  }

  const fee = input.txns.find((txn) => /financial fee/i.test(txn.category) && txn.amount < 0 && !txn.pending);
  if (fee) {
    quests.push({
      ruleId: 'F9',
      priority: 2,
      informational: false,
      title: supportive('Contact the issuer and ask whether this fee can be reversed.'),
      state: 'ready',
      xp: 0,
      forecast: false,
    });
  }

  quests.push({
    ruleId: 'F10',
    priority: 3,
    informational: true,
    title: supportive('Keep your automatic savings habit going.'),
    state: 'ready',
    xp: 0,
    forecast: false,
  });

  const big = input.txns.find((txn) => isDiscretionarySpend(txn) && -txn.amount > BIG_PURCHASE && !/medical|rent|loan|student/i.test(txn.category));
  if (big) {
    quests.push({
      ruleId: 'F11',
      priority: 2,
      informational: false,
      title: supportive('Review this larger purchase. Was it planned and worth it?'),
      state: 'ready',
      xp: 0,
      forecast: false,
    });
  }

  const reviewed = input.reviewedWeeks.includes(week);
  quests.push({
    ruleId: 'F12',
    priority: 3,
    informational: false,
    title: supportive('Review last week’s spending and check your financial progress.'),
    state: reviewed ? 'completed' : 'ready',
    xp: reviewed ? grantAward(input.seenAwards, awardKey(input.userId, 'F12', week, 'reviewed'), 10) : 0,
    forecast: false,
  });

  return quests;
}

export function applyCashGate(quests: readonly FinanceQuest[], cash: CashSnapshot): FinanceQuest[] {
  if (cashGateOpens(cash)) return quests.map((quest) => quest.ruleId === 'F2' && quest.state === 'ready' ? quest : quest);
  return quests.map((quest) => quest.ruleId === 'F2' && quest.state === 'ready'
    ? { ...quest, state: 'unknown' as const, xp: 0 }
    : quest);
}

export type Ranked = FinanceQuest & { visibility: 'visible' | 'deferred_cap' | 'deferred_cash' | 'hidden' };

export function rankFinanceQuests(quests: readonly FinanceQuest[], cash: CashSnapshot): Ranked[] {
  const gated = applyCashGate(quests, cash);
  const ordered = [...gated].sort((a, b) => a.priority - b.priority || a.ruleId.localeCompare(b.ruleId));
  let shown = 0;
  return ordered.map((quest) => {
    if (quest.state === 'dormant' || quest.state === 'completed') return { ...quest, visibility: 'hidden' as const };
    if (quest.ruleId === 'F2' && !cashGateOpens(cash)) return { ...quest, visibility: 'deferred_cash' as const, xp: 0 };
    if (quest.informational) return { ...quest, visibility: 'visible' as const };
    if (shown >= VISIBLE_FINANCE_CAP) return { ...quest, visibility: 'deferred_cap' as const, xp: 0 };
    shown += 1;
    return { ...quest, visibility: 'visible' as const };
  });
}

export function visibleFinanceQuests(quests: readonly FinanceQuest[], cash: CashSnapshot): Ranked[] {
  return rankFinanceQuests(quests, cash).filter((quest) => quest.visibility === 'visible').slice(0, VISIBLE_FINANCE_CAP + 5);
}

export function homeActions(quests: readonly FinanceQuest[], cash: CashSnapshot): string[] {
  return rankFinanceQuests(quests, cash)
    .filter((quest) => quest.visibility === 'visible' && quest.state !== 'completed')
    .slice(0, VISIBLE_FINANCE_CAP)
    .map((quest) => quest.forecast ? `Forecast: ${quest.title}` : quest.title);
}

export type ScoreInput = {
  paymentsKnown: boolean;
  paymentsOnTime: number | null;
  debtKnown: boolean;
  debtImproved: boolean | null;
  gamblingKnown: boolean;
  gamblingClean: boolean | null;
  savingsKnown: boolean;
  savingsOnTrack: boolean | null;
  spendingKnown: boolean;
  spendingOnTrack: boolean | null;
};

const WEIGHTS = { payments: 30, debt: 25, gambling: 20, savings: 15, spending: 10 } as const;

export function financeScore(input: ScoreInput): { score: number | null; label: string; coverage: number } {
  const parts: { known: boolean; value: number | null; weight: number }[] = [
    { known: input.paymentsKnown, value: input.paymentsOnTime, weight: WEIGHTS.payments },
    { known: input.debtKnown, value: input.debtImproved == null ? null : input.debtImproved ? 1 : 0.5, weight: WEIGHTS.debt },
    { known: input.gamblingKnown, value: input.gamblingClean == null ? null : input.gamblingClean ? 1 : 0.4, weight: WEIGHTS.gambling },
    { known: input.savingsKnown, value: input.savingsOnTrack == null ? null : input.savingsOnTrack ? 1 : 0.5, weight: WEIGHTS.savings },
    { known: input.spendingKnown, value: input.spendingOnTrack == null ? null : input.spendingOnTrack ? 1 : 0.5, weight: WEIGHTS.spending },
  ];
  const observed = parts.filter((part) => part.known && part.value != null);
  const max = parts.reduce((sum, part) => sum + part.weight, 0);
  const observedMax = observed.reduce((sum, part) => sum + part.weight, 0);
  const coverage = observedMax / max;
  if (coverage < SCORE_COVERAGE_MIN) return { score: null, label: 'Insufficient data', coverage };
  const earned = observed.reduce((sum, part) => sum + part.weight * (part.value as number), 0);
  return { score: Math.round((earned / observedMax) * 100), label: 'Finance score', coverage };
}

export function weekStarts(first: string, last: string): string[] {
  const out: string[] = [];
  let cursor = weekStart(first);
  while (cursor <= last) {
    out.push(cursor);
    cursor = shiftDate(cursor, 7);
  }
  return out;
}
