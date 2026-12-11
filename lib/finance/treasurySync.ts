import { shiftDate } from '../ascension/dates.ts';
import { gameDayParts, weekStart } from '../questStreak.ts';
import type { TreasuryBill, TreasuryData, TreasuryQuestDefinition, TreasuryTxn } from './treasury.ts';

type CoverageRow = { date_from: string; date_through: string; account_labels: string[] };
type DefinitionRow = Record<string, unknown>;

export type TreasuryPeriod = { from: string; through: string };

function previousMonth(today: string): TreasuryPeriod {
  const current = new Date(`${today}T12:00:00Z`);
  const first = new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() - 1, 1));
  const last = new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth(), 0));
  return { from: first.toISOString().slice(0, 10), through: last.toISOString().slice(0, 10) };
}

export function treasuryEvaluationPeriod(cadence: string, today: string): TreasuryPeriod {
  if (cadence === 'daily') return { from: shiftDate(today, -1), through: shiftDate(today, -1) };
  if (cadence === 'weekly') {
    const end = shiftDate(weekStart(today), -1);
    return { from: shiftDate(end, -6), through: end };
  }
  if (cadence === 'monthly') return previousMonth(today);
  return { from: shiftDate(today, -6), through: today };
}

/** Rebuilds every closed daily result touched by a sync in the rolling correction window. */
export function treasuryPeriodsToRecheck(input: {
  cadence: string;
  today: string;
  importedFrom: string;
  importedThrough: string;
}): TreasuryPeriod[] {
  const earliest = shiftDate(input.today, -7);
  const latestClosed = shiftDate(input.today, -1);
  if (input.cadence === 'daily') {
    const rows: TreasuryPeriod[] = [];
    const start = input.importedFrom > earliest ? input.importedFrom : earliest;
    const end = input.importedThrough < latestClosed ? input.importedThrough : latestClosed;
    for (let day = start; day <= end; day = shiftDate(day, 1)) rows.push({ from: day, through: day });
    return rows;
  }
  if (input.cadence === 'weekly') {
    const period = treasuryEvaluationPeriod('weekly', input.today);
    return period.through >= input.importedFrom && period.from <= input.importedThrough ? [period] : [];
  }
  if (input.cadence === 'monthly') {
    const period = treasuryEvaluationPeriod('monthly', input.today);
    return period.through >= input.importedFrom && period.from <= input.importedThrough ? [period] : [];
  }
  const end = input.importedThrough < input.today ? input.importedThrough : input.today;
  const start = shiftDate(end, -6);
  return end >= input.importedFrom ? [{ from: start, through: end }] : [];
}

export function mapTreasuryDefinition(row: DefinitionRow): TreasuryQuestDefinition {
  return {
    key: String(row.quest_key ?? ''),
    name: String(row.name ?? ''),
    description: String(row.description ?? ''),
    active: row.active === true,
    cadence: row.cadence as TreasuryQuestDefinition['cadence'],
    ruleType: row.rule_type as TreasuryQuestDefinition['ruleType'],
    params: row.params && typeof row.params === 'object' && !Array.isArray(row.params) ? row.params as Record<string, unknown> : {},
    xp: typeof row.xp === 'number' ? row.xp : 0,
    streakBonusXp: typeof row.streak_bonus_xp === 'number' ? row.streak_bonus_xp : 0,
    version: typeof row.version === 'number' ? row.version : 1,
    paused: row.paused === true,
  };
}

export function coverageForPeriod(rows: readonly CoverageRow[], from: string, through: string): CoverageRow | null {
  return rows.find((row) => row.date_from <= from && row.date_through >= through) ?? null;
}

export function treasuryDataForPeriod(input: {
  transactions: readonly Record<string, unknown>[];
  balances: readonly Record<string, unknown>[];
  coverage: readonly CoverageRow[];
  bills: readonly Record<string, unknown>[];
  period: TreasuryPeriod;
  configuredAccount?: string;
  previousStreak?: number;
  previousPeriodMissed?: boolean;
}): TreasuryData {
  const coverage = coverageForPeriod(input.coverage, input.period.from, input.period.through);
  const transactionCoverage = coverage ? { complete: true, from: coverage.date_from, through: coverage.date_through } : null;
  const account = input.configuredAccount ?? '';
  const balanceCoverage = coverage && account && coverage.account_labels.includes(account)
    ? { complete: true, accounts: coverage.account_labels, through: coverage.date_through }
    : null;
  const transactions: TreasuryTxn[] = input.transactions.map((row) => ({
    date: String(row.posted_on ?? ''),
    category: String(row.category ?? ''),
    merchant: String(row.merchant ?? ''),
    account: String(row.account_label ?? ''),
    amount: typeof row.amount === 'number' ? row.amount : Number(row.amount ?? 0),
    pending: row.pending === true,
  }));
  const balances = input.balances.map((row) => ({
    account: String(row.account_label ?? ''),
    amount: typeof row.balance === 'number' ? row.balance : Number(row.balance ?? 0),
    asOf: String(row.observed_on ?? ''),
  }));
  const bills: TreasuryBill[] = input.bills.map((row) => {
    const dueDay = Number(row.due_day ?? 1);
    const from = input.period.from.slice(0, 7);
    const last = new Date(Date.UTC(Number(from.slice(0, 4)), Number(from.slice(5, 7)), 0)).getUTCDate();
    return {
      key: String(row.id ?? ''),
      keyword: String(row.issuer ?? ''),
      dueOn: `${from}-${String(Math.min(Math.max(dueDay, 1), last)).padStart(2, '0')}`,
      minimum: row.minimum_payment == null ? null : Number(row.minimum_payment),
    };
  });
  return { transactions, transactionCoverage, balances, balanceCoverage, bills, previousStreak: input.previousStreak ?? 0, previousPeriodMissed: input.previousPeriodMissed };
}

/** Chicago game-day date, centralized so the importer and UI preview agree. */
export function treasuryToday(now = new Date()): string {
  return gameDayParts(now).date;
}
