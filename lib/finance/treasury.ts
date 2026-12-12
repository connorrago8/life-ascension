export const TREASURY_RULE_TYPES = [
  'no_activity_in', 'spend_under', 'balance_up', 'balance_down', 'paid_by_due',
  'milestone', 'new_recurring_charge', 'balance_below',
] as const;

export type TreasuryRuleType = (typeof TREASURY_RULE_TYPES)[number];
export type TreasuryCadence = 'daily' | 'weekly' | 'monthly' | 'event';
export type TreasuryQuestDefinition = {
  key: string;
  name: string;
  description: string;
  active: boolean;
  cadence: TreasuryCadence;
  ruleType: TreasuryRuleType;
  params: Record<string, unknown>;
  xp: number;
  streakBonusXp: number;
  version: number;
  paused: boolean;
};

export type TreasuryTxn = {
  date: string;
  category: string;
  merchant: string;
  account: string;
  amount: number;
  pending?: boolean;
};

export type TreasuryBalance = { account: string; amount: number; asOf: string };
export type TreasuryBill = { key: string; keyword: string; dueOn: string; minimum: number | null };
export type TreasuryData = {
  transactions: readonly TreasuryTxn[];
  transactionCoverage: { complete: boolean; from: string; through: string } | null;
  balances: readonly TreasuryBalance[];
  balanceCoverage: { complete: boolean; accounts: readonly string[]; through: string } | null;
  bills: readonly TreasuryBill[];
  previousStreak: number;
  previousPeriodMissed?: boolean;
};

export type TreasuryEvaluation = {
  status: 'data_missing' | 'pending_verification' | 'matched' | 'not_matched';
  xp: number;
  reason: 'coverage' | 'pending' | 'rule_match' | 'rule_miss';
  matchedValue?: number;
};

function numberParam(params: Record<string, unknown>, key: string): number | null {
  const value = params[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function stringList(params: Record<string, unknown>, key: string): string[] {
  const value = params[key];
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string').map((item) => item.trim()).filter(Boolean) : [];
}

function matchesAny(value: string, patterns: readonly string[]): boolean {
  const lower = value.toLocaleLowerCase();
  return patterns.some((pattern) => pattern.length > 0 && lower.includes(pattern.toLocaleLowerCase()));
}

function covers(data: TreasuryData, from: string, through: string): boolean {
  return !!data.transactionCoverage?.complete
    && data.transactionCoverage.from <= from
    && data.transactionCoverage.through >= through;
}

function result(matched: boolean, xp: number, matchedValue?: number): TreasuryEvaluation {
  return { status: matched ? 'matched' : 'not_matched', xp: matched ? Math.max(0, xp) : 0, reason: matched ? 'rule_match' : 'rule_miss', matchedValue };
}

/** Pure rule evaluator. It receives only private, already-synced data and never accepts a client XP claim. */
export function evaluateTreasuryRule(
  quest: TreasuryQuestDefinition,
  data: TreasuryData,
  period: { from: string; through: string },
): TreasuryEvaluation {
  if (!quest.active || quest.paused) return result(false, 0);
  const { ruleType, params } = quest;

  if (ruleType === 'balance_up' || ruleType === 'balance_down' || ruleType === 'milestone' || ruleType === 'balance_below') {
    const account = typeof params.account === 'string' ? params.account : '';
    const snapshots = data.balances.filter((item) => item.account === account).sort((a, b) => a.asOf.localeCompare(b.asOf));
    if (!account || !data.balanceCoverage?.complete || !data.balanceCoverage.accounts.includes(account) || data.balanceCoverage.through < period.through) {
      return { status: 'data_missing', xp: 0, reason: 'coverage' };
    }
    const prior = snapshots.filter((item) => item.asOf <= period.from).at(-1);
    const current = snapshots.filter((item) => item.asOf <= period.through).at(-1);
    if (!current || (ruleType !== 'balance_below' && !prior)) return { status: 'data_missing', xp: 0, reason: 'coverage' };
    if (ruleType === 'balance_up') {
      const floor = numberParam(params, 'floor');
      const recoveryReady = params.recoveryFromFloor !== true || (floor !== null && prior!.amount < floor);
      return result(recoveryReady && current.amount > prior!.amount, quest.xp + quest.streakBonusXp * data.previousStreak, current.amount - prior!.amount);
    }
    if (ruleType === 'balance_down') return result(current.amount < prior!.amount, quest.xp + quest.streakBonusXp * data.previousStreak, prior!.amount - current.amount);
    if (ruleType === 'balance_below') {
      const floor = numberParam(params, 'floor');
      if (floor == null) return { status: 'data_missing', xp: 0, reason: 'coverage' };
      // A low reserve can surface a recovery prompt, but the condition itself earns no XP.
      return result(current.amount < floor, 0, current.amount);
    }
    const milestones = Array.isArray(params.milestones) ? params.milestones.filter((item): item is number => typeof item === 'number' && Number.isFinite(item)).sort((a, b) => a - b) : [];
    const crossed = milestones.find((target) => current.amount >= target && prior!.amount < target);
    return result(crossed !== undefined, quest.xp + quest.streakBonusXp * data.previousStreak, crossed);
  }

  if (!covers(data, period.from, period.through)) return { status: 'data_missing', xp: 0, reason: 'coverage' };
  const rows = data.transactions.filter((item) => item.date >= period.from && item.date <= period.through);
  if (rows.some((item) => item.pending || (item.amount < 0 && (!item.category.trim() || /^(unknown|uncategorized)$/i.test(item.category))))) {
    return { status: 'pending_verification', xp: 0, reason: 'pending' };
  }

  if (ruleType === 'no_activity_in') {
    const categories = stringList(params, 'categories');
    const keywords = stringList(params, 'keywords');
    const found = rows.some((item) => item.amount < 0 && (matchesAny(item.category, categories) || matchesAny(`${item.category} ${item.merchant}`, keywords)));
    return result(!found, quest.xp + quest.streakBonusXp * data.previousStreak);
  }

  if (ruleType === 'spend_under') {
    if (params.requiresPreviousMiss === true && !data.previousPeriodMissed) return result(false, 0);
    const categories = stringList(params, 'categories');
    const excluded = stringList(params, 'excludeCategories');
    const spend = rows.reduce((sum, item) => {
      if (excluded.length && matchesAny(item.category, excluded)) return sum;
      if (categories.length && !matchesAny(item.category, categories)) return sum;
      if (item.amount < 0) return sum + -item.amount;
      // Positive credits in an eligible category are treated as refunds and reduce the period's spend.
      if (item.amount > 0 && (matchesAny(item.category, categories) || /refund|return/i.test(item.category))) return sum - item.amount;
      return sum;
    }, 0);
    const tiers = Array.isArray(params.tiers) ? params.tiers
      .filter((item): item is { threshold: number; xp: number } => !!item && typeof item === 'object'
        && typeof (item as { threshold?: unknown }).threshold === 'number'
        && typeof (item as { xp?: unknown }).xp === 'number')
      .sort((a, b) => a.threshold - b.threshold) : [];
    const tier = tiers.find((item) => spend <= item.threshold);
    const threshold = numberParam(params, 'threshold');
    const matched = tier !== undefined ? tier.xp > 0 : threshold !== null && spend <= threshold;
    const xp = tier?.xp ?? quest.xp;
    return result(matched, xp + quest.streakBonusXp * data.previousStreak, Math.max(0, spend));
  }

  if (ruleType === 'paid_by_due') {
    const billKeys = stringList(params, 'billKeys');
    if (billKeys.length === 0) return { status: 'data_missing', xp: 0, reason: 'coverage' };
    const expected = billKeys.map((key) => data.bills.find((bill) => bill.key === key));
    if (expected.some((bill) => !bill)) return { status: 'data_missing', xp: 0, reason: 'coverage' };
    const paid = expected.every((bill) => rows.some((item) => item.amount < 0 && item.date <= bill!.dueOn
      && (!bill!.minimum || -item.amount >= bill!.minimum)
      && `${item.merchant} ${item.category}`.toLocaleLowerCase().includes(bill!.keyword.toLocaleLowerCase())));
    return result(paid, quest.xp + quest.streakBonusXp * data.previousStreak);
  }

  if (ruleType === 'new_recurring_charge') {
    const lookbackDays = numberParam(params, 'lookbackDays') ?? 30;
    const recentStart = new Date(`${period.through}T00:00:00Z`);
    recentStart.setUTCDate(recentStart.getUTCDate() - lookbackDays + 1);
    const recentDate = recentStart.toISOString().slice(0, 10);
    const priorDate = new Date(`${recentDate}T00:00:00Z`);
    priorDate.setUTCDate(priorDate.getUTCDate() - 90);
    const priorStart = priorDate.toISOString().slice(0, 10);
    if (!covers(data, priorStart, period.through)) return { status: 'data_missing', xp: 0, reason: 'coverage' };
    const current = rows.filter((item) => item.amount < 0 && item.date >= recentDate);
    const prior = data.transactions.filter((item) => item.amount < 0 && item.date >= priorStart && item.date < recentDate);
    const recurring = current.some((item) => current.filter((other) => other.merchant === item.merchant && other.category === item.category).length >= 2
      && !prior.some((other) => other.merchant === item.merchant && other.category === item.category));
    return result(recurring, quest.xp);
  }

  return { status: 'data_missing', xp: 0, reason: 'coverage' };
}

export const TREASURY_STARTER_DEFINITIONS: readonly Omit<TreasuryQuestDefinition, 'version' | 'paused'>[] = [
  { key: 'gambling_free_day', name: 'Gambling-free day', description: 'A day without a posted gambling outflow.', active: true, cadence: 'daily', ruleType: 'no_activity_in', params: { categories: ['Gambling Deposits', 'Gambling Fees'], keywords: ['sportsbook', 'casino', 'DraftKings', 'FanDuel'] }, xp: 10, streakBonusXp: 1 },
  { key: 'weekly_on_pace', name: 'Weekly on-pace flex spending', description: 'Keep eligible flexible spending under your weekly pace.', active: true, cadence: 'weekly', ruleType: 'spend_under', params: { threshold: 75, categories: ['Restaurants & Bars', 'Shopping', 'Entertainment', 'Travel', 'Cash & ATM', 'Rideshare'], excludeCategories: ['Groceries', 'Rent', 'Utilities', 'Transportation', 'Medical', 'Education', 'Debt Payments', 'Credit Card Payment', 'Transfer'] }, xp: 15, streakBonusXp: 1 },
  { key: 'quiet_day', name: 'Quiet day bonus', description: 'Earn a tier for verified low discretionary spending.', active: true, cadence: 'daily', ruleType: 'spend_under', params: { categories: ['Restaurants & Bars', 'Shopping', 'Entertainment', 'Travel', 'Cash & ATM', 'Rideshare'], excludeCategories: ['Groceries', 'Rent', 'Utilities', 'Transportation', 'Medical', 'Education', 'Debt Payments', 'Credit Card Payment', 'Transfer'], tiers: [{ threshold: 25, xp: 15 }, { threshold: 75, xp: 10 }] }, xp: 10, streakBonusXp: 0 },
  { key: 'comeback_week', name: 'Comeback week', description: 'Return to your chosen weekly spending pace after a missed week.', active: true, cadence: 'weekly', ruleType: 'spend_under', params: { threshold: 75, categories: ['Restaurants & Bars', 'Shopping', 'Entertainment', 'Travel', 'Cash & ATM', 'Rideshare'], requiresPreviousMiss: true }, xp: 15, streakBonusXp: 0 },
  { key: 'never_miss_payment', name: 'Never Miss a Payment', description: 'Have each configured bill paid by its due date.', active: true, cadence: 'monthly', ruleType: 'paid_by_due', params: { billKeys: [] }, xp: 15, streakBonusXp: 0 },
  { key: 'debt_down', name: 'Debt going down', description: 'Reduce the configured debt balance over the period.', active: true, cadence: 'monthly', ruleType: 'balance_down', params: { account: '' }, xp: 15, streakBonusXp: 1 },
  { key: 'savings_up', name: 'Savings going up', description: 'Increase the configured savings balance over the period.', active: true, cadence: 'monthly', ruleType: 'balance_up', params: { account: '' }, xp: 15, streakBonusXp: 1 },
  { key: 'goal_funds', name: 'Goal funds', description: 'Reach the next private savings milestone.', active: true, cadence: 'monthly', ruleType: 'milestone', params: { account: '', milestones: [] }, xp: 20, streakBonusXp: 0 },
  { key: 'subscription_audit', name: 'New subscription: keep or cancel?', description: 'Review a recurring charge detected in synced activity.', active: true, cadence: 'event', ruleType: 'new_recurring_charge', params: { lookbackDays: 30 }, xp: 10, streakBonusXp: 0 },
  { key: 'reserve_recovery', name: 'Reserve recovery', description: 'Rebuild the private reserve after it falls below its floor.', active: true, cadence: 'monthly', ruleType: 'balance_up', params: { account: '', floor: 0, recoveryFromFloor: true }, xp: 10, streakBonusXp: 0 },
];

/** Quests evaluated in SQL by finance_money_quests_evaluate (Monarch direct sync). TS refresh paths skip them. */
export const MONEY_QUEST_KEYS = ['quiet_days', 'payment_guardian', 'subscription_hunter'] as const;
