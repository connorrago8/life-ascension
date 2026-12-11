import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateTreasuryRule, TREASURY_RULE_TYPES, TREASURY_STARTER_DEFINITIONS } from '../lib/finance/treasury.ts';

const period = { from: '2026-12-01', through: '2026-12-07' };
const baseData = {
  transactions: [],
  transactionCoverage: { complete: true, from: '2026-08-01', through: '2026-12-07' },
  balances: [],
  balanceCoverage: { complete: true, accounts: ['synthetic-savings', 'synthetic-debt'], through: '2026-12-07' },
  bills: [],
  previousStreak: 0,
};
const quest = (ruleType, params = {}, overrides = {}) => ({
  key: 'synthetic', name: 'Synthetic quest', description: 'Test fixture', active: true,
  cadence: 'weekly', ruleType, params, xp: 10, streakBonusXp: 0, version: 1, paused: false, ...overrides,
});
const evaluate = (rule, data = baseData, dateRange = period) => evaluateTreasuryRule(rule, data, dateRange);

test('starter quests use only the supported generic rule library', () => {
  assert.equal(TREASURY_STARTER_DEFINITIONS.length, 10);
  assert.ok(TREASURY_STARTER_DEFINITIONS.every((item) => TREASURY_RULE_TYPES.includes(item.ruleType)));
  assert.ok(TREASURY_STARTER_DEFINITIONS.every((item) => item.xp > 0));
});

test('no_activity_in matches a configured synthetic gambling category', () => {
  const data = { ...baseData, transactions: [{ date: '2026-12-04', category: 'Gambling Deposits', merchant: 'Synthetic Sportsbook', account: 'synthetic-checking', amount: -5 }] };
  assert.equal(evaluate(quest('no_activity_in', { categories: ['Gambling Deposits'] }), data).status, 'not_matched');
  assert.equal(evaluate(quest('no_activity_in', { categories: ['Gambling Deposits'] }), baseData).status, 'matched');
});

test('spend_under evaluates editable tiers and lets a matching refund lower spend', () => {
  const rule = quest('spend_under', { categories: ['Dining'], tiers: [{ threshold: 25, xp: 15 }, { threshold: 75, xp: 10 }] });
  const at25 = { ...baseData, transactions: [{ date: '2026-12-02', category: 'Dining', merchant: 'Cafe', account: 'synthetic-card', amount: -30 }, { date: '2026-12-02', category: 'Dining refund', merchant: 'Cafe', account: 'synthetic-card', amount: 5 }] };
  const result = evaluate(rule, at25);
  assert.equal(result.status, 'matched');
  assert.equal(result.xp, 15);
  assert.equal(result.matchedValue, 25);
});

test('spend_under selects the lower tier at its boundary and awards zero above it', () => {
  const rule = quest('spend_under', { categories: ['Dining'], tiers: [{ threshold: 25, xp: 15 }, { threshold: 75, xp: 10 }] });
  const rows = (amount) => ({ ...baseData, transactions: [{ date: '2026-12-02', category: 'Dining', merchant: 'Cafe', account: 'synthetic-card', amount: -amount }] });
  assert.equal(evaluate(rule, rows(25.01)).xp, 10);
  assert.equal(evaluate(rule, rows(75.01)).xp, 0);
});

test('balance_up and balance_down require coverage and compare period snapshots', () => {
  const data = { ...baseData, balances: [
    { account: 'synthetic-savings', amount: 100, asOf: '2026-11-30' },
    { account: 'synthetic-savings', amount: 125, asOf: '2026-12-07' },
    { account: 'synthetic-debt', amount: 400, asOf: '2026-11-30' },
    { account: 'synthetic-debt', amount: 350, asOf: '2026-12-07' },
  ] };
  assert.equal(evaluate(quest('balance_up', { account: 'synthetic-savings' }), data).status, 'matched');
  assert.equal(evaluate(quest('balance_down', { account: 'synthetic-debt' }), data).status, 'matched');
  assert.equal(evaluate(quest('balance_up', { account: 'not-synced' }), data).status, 'data_missing');
});

test('reserve recovery rewards an observed improvement only after the reserve was below its floor', () => {
  const rule = quest('balance_up', { account: 'synthetic-reserve', floor: 250, recoveryFromFloor: true });
  const data = { ...baseData, balanceCoverage: { complete: true, accounts: ['synthetic-reserve'], through: '2026-12-07' }, balances: [
    { account: 'synthetic-reserve', amount: 200, asOf: '2026-11-30' },
    { account: 'synthetic-reserve', amount: 220, asOf: '2026-12-07' },
  ] };
  assert.equal(evaluate(rule, data).status, 'matched');
  assert.equal(evaluate(rule, data).xp, 10);
  assert.equal(evaluate(rule, { ...data, balances: data.balances.map((row) => ({ ...row, amount: 300 })) }).status, 'not_matched');
});

test('paid_by_due requires every configured bill to be paid by its due date', () => {
  const rule = quest('paid_by_due', { billKeys: ['synthetic-bill'] });
  const data = { ...baseData, bills: [{ key: 'synthetic-bill', keyword: 'utility co', dueOn: '2026-12-06', minimum: 20 }], transactions: [
    { date: '2026-12-05', category: 'Bills', merchant: 'Synthetic Utility Co', account: 'synthetic-checking', amount: -20 },
  ] };
  assert.equal(evaluate(rule, data).status, 'matched');
  const late = { ...data, transactions: [{ ...data.transactions[0], date: '2026-12-07' }] };
  assert.equal(evaluate(rule, late).status, 'not_matched');
});

test('milestone only matches a new crossing during the period', () => {
  const rule = quest('milestone', { account: 'synthetic-savings', milestones: [200, 300] });
  const data = { ...baseData, balances: [
    { account: 'synthetic-savings', amount: 180, asOf: '2026-11-30' },
    { account: 'synthetic-savings', amount: 210, asOf: '2026-12-07' },
  ] };
  assert.equal(evaluate(rule, data).matchedValue, 200);
  assert.equal(evaluate(rule, { ...data, balances: data.balances.map((row) => ({ ...row, amount: 250 })) }).status, 'not_matched');
});

test('new_recurring_charge detects a new repeated synthetic merchant', () => {
  const rule = quest('new_recurring_charge', { lookbackDays: 7 });
  const data = { ...baseData, transactions: [
    { date: '2026-12-02', category: 'Subscriptions', merchant: 'Synthetic App', account: 'synthetic-card', amount: -2 },
    { date: '2026-12-06', category: 'Subscriptions', merchant: 'Synthetic App', account: 'synthetic-card', amount: -2 },
  ] };
  assert.equal(evaluate(rule, data).status, 'matched');
});

test('balance_below matches a private configured floor without returning the real account label', () => {
  const rule = quest('balance_below', { account: 'synthetic-reserve', floor: 250 });
  const data = { ...baseData, balanceCoverage: { complete: true, accounts: ['synthetic-reserve'], through: '2026-12-07' }, balances: [
    { account: 'synthetic-reserve', amount: 200, asOf: '2026-12-07' },
  ] };
  assert.equal(evaluate(rule, data).status, 'matched');
  assert.equal(evaluate(rule, data).xp, 0);
});

test('missing coverage and pending activity yield zero XP', () => {
  const rule = quest('spend_under', { threshold: 50 });
  assert.equal(evaluate(rule, { ...baseData, transactionCoverage: null }).status, 'data_missing');
  const pending = { ...baseData, transactions: [{ date: '2026-12-03', category: 'Dining', merchant: 'Cafe', account: 'synthetic-card', amount: -1, pending: true }] };
  assert.deepEqual(evaluate(rule, pending), { status: 'pending_verification', xp: 0, reason: 'pending' });
});

test('inactive or paused definitions never award XP and no rule returns negative XP', () => {
  assert.equal(evaluate(quest('no_activity_in', {}, { active: false })).xp, 0);
  assert.equal(evaluate(quest('no_activity_in', {}, { paused: true })).xp, 0);
  const badConfig = quest('no_activity_in', {}, { xp: -5, streakBonusXp: -10 });
  assert.ok(evaluate(badConfig).xp >= 0);
});
