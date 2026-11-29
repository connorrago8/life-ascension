import { PAYDAY_TITLE, FINANCE_FOLLOW_UPS, type FinanceDecision } from '../ascension/config.ts';
import { shiftDate } from '../ascension/dates.ts';
import { paydayDates } from '../ascension/payday.ts';
import { assignmentKey } from './keys.ts';
import type { Assignment, Evaluation, MemoryEntry, ProgressionStage, ReminderLevel, SpecialistRun } from './types.ts';

/**
 * Finance specialist, first slice: the payday money check on the playbook
 * schedule. It reads the calendar and saved decision codes only. It never sees
 * or stores amounts, balances, accounts or issuers. Every decision pays the
 * same quest credit, and a missed payday never costs anything.
 */

/** Completed checks needed to reach each stage. All-time count, so a stage never regresses. */
export const FINANCE_STAGE_COUNTS: readonly (readonly [ProgressionStage, number])[] = [
  ['maintenance', 12], ['mastery', 10], ['independence', 7], ['consistency', 4], ['building', 2], ['foundation', 1],
];
/** A follow-up is suggested only within this many game days after the check was saved. */
export const FINANCE_FOLLOW_UP_WINDOW_DAYS = 3;

export type PaydayCheck = { payday: string; decision: FinanceDecision };

export type FinanceContext = {
  gameDay: string;
  /** Saved checks: payday date and decision code only. */
  checks: readonly PaydayCheck[];
  /** Follow-up kinds already accepted. */
  acceptedFollowUps?: readonly string[];
};

export function financeStage(completed: number): ProgressionStage {
  for (const [stage, needed] of FINANCE_STAGE_COUNTS) if (completed >= needed) return stage;
  return 'awareness';
}

function reminderFor(stage: ProgressionStage): ReminderLevel {
  if (stage === 'awareness' || stage === 'foundation' || stage === 'building' || stage === 'consistency') return 'full';
  if (stage === 'independence') return 'light';
  return 'none';
}

/** Paydays on or before the game day that have no saved check. Oldest first. */
export function openPaydays(gameDay: string, checks: readonly PaydayCheck[]): string[] {
  const done = new Set(checks.map((check) => check.payday));
  return paydayDates().filter((day) => day <= gameDay && !done.has(day));
}

export function followUpFor(decision: FinanceDecision): (typeof FINANCE_FOLLOW_UPS)[number] {
  // The playbook: an extra payment is safe -> Pay Down a Card; otherwise Check the Cash Buffer.
  const kind = decision === 'extra_payment' ? 'pay_down_card' : 'cash_buffer';
  return FINANCE_FOLLOW_UPS.find((item) => item.kind === kind)!;
}

export function evaluateFinance(ctx: FinanceContext): Evaluation {
  const completed = new Set(ctx.checks.map((check) => check.payday)).size;
  const stage = financeStage(completed);
  const reminder = reminderFor(stage);
  const open = openPaydays(ctx.gameDay, ctx.checks);
  const missed = open.filter((day) => day < ctx.gameDay);
  // An unsubmitted payday is an open check, not an auto-sync failure. It does not shrink the next step.
  const action = missed.length > 0 ? 'catch_up' : reminder !== 'full' ? 'reduce_reminders' : 'keep';
  return { stage, reminder, presence: 'on_due_day', suggestedSize: 'normal', action };
}

export function financeSpecialist(ctx: FinanceContext): SpecialistRun {
  const evaluation = evaluateFinance(ctx);
  const assignments: Assignment[] = [];
  const open = openPaydays(ctx.gameDay, ctx.checks);

  if (open.includes(ctx.gameDay)) {
    assignments.push({
      key: assignmentKey('finance', 'finance.payday_check.v1', ctx.gameDay),
      specialist: 'finance', ruleId: 'finance.payday_check.v1', gameDay: ctx.gameDay,
      title: PAYDAY_TITLE, domain: 'finance', tier: 'required', source: 'calendar', autoAssigned: true,
      purpose: { assignedByCode: 'finance_director', supportsCode: 'payday_review', whyCode: 'payday_today', stage: evaluation.stage, completionMethods: ['self_reported', 'manual'] },
    });
  }

  // Replace rather than pile up: only the most recent missed payday is offered; older ones stay in history.
  const missed = open.filter((day) => day < ctx.gameDay);
  const latestMissed = missed.at(-1);
  if (latestMissed) {
    assignments.push({
      key: assignmentKey('finance', 'finance.payday_catch_up.v1', latestMissed),
      specialist: 'finance', ruleId: 'finance.payday_catch_up.v1', gameDay: latestMissed,
      title: PAYDAY_TITLE, domain: 'finance', tier: 'routine', source: 'recovery', autoAssigned: true,
      purpose: { assignedByCode: 'finance_director', supportsCode: 'payday_review', whyCode: 'catch_up', stage: evaluation.stage, completionMethods: ['self_reported', 'manual'] },
    });
  }

  const latest = [...ctx.checks].sort((a, b) => a.payday.localeCompare(b.payday)).at(-1);
  if (latest && ctx.gameDay >= latest.payday && ctx.gameDay <= shiftDate(latest.payday, FINANCE_FOLLOW_UP_WINDOW_DAYS)) {
    const follow = followUpFor(latest.decision);
    if (!(ctx.acceptedFollowUps ?? []).includes(follow.kind)) {
      const ruleId = follow.kind === 'pay_down_card' ? 'finance.followup_pay_down_card.v1' : 'finance.followup_cash_buffer.v1';
      assignments.push({
        key: assignmentKey('finance', ruleId, latest.payday),
        specialist: 'finance', ruleId, gameDay: latest.payday,
        title: follow.title, domain: 'finance', tier: 'suggestion', source: 'data', autoAssigned: false,
        purpose: { assignedByCode: 'finance_director', supportsCode: 'payday_review', whyCode: 'follow_up', stage: evaluation.stage, completionMethods: ['self_reported', 'manual'] },
      });
    }
  }

  const memoryProposals: MemoryEntry[] = [];
  const total = paydayDates().filter((day) => day <= ctx.gameDay).length;
  const done = new Set(ctx.checks.map((check) => check.payday)).size;
  if (total > 0) {
    memoryProposals.push({
      key: 'payday_follow_through', specialist: 'finance', kind: 'habit', epistemic: 'verified', confidence: 'high',
      body: `Completed ${done} of ${total} paydays so far.`,
    });
  }
  const lastThree = [...ctx.checks].sort((a, b) => a.payday.localeCompare(b.payday)).slice(-3);
  if (lastThree.length === 3 && lastThree.every((check) => check.decision === 'review_needed')) {
    memoryProposals.push({
      key: 'prep_hint', specialist: 'finance', kind: 'strategy', epistemic: 'interpretation', confidence: 'low',
      body: 'The last few checks said review needed. Looking things over the day before may help. This is a guess, not a fact.',
    });
  }
  return { specialist: 'finance', gameDay: ctx.gameDay, assignments, evaluation, memoryProposals };
}
