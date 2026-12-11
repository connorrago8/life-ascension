import assert from 'node:assert/strict';
import test from 'node:test';
import { coverageForPeriod, mapTreasuryDefinition, treasuryDataForPeriod, treasuryEvaluationPeriod, treasuryPeriodsToRecheck } from '../lib/finance/treasurySync.ts';

test('automatic quest windows use closed daily, weekly, and monthly periods', () => {
  assert.deepEqual(treasuryEvaluationPeriod('daily', '2026-12-09'), { from: '2026-12-08', through: '2026-12-08' });
  assert.deepEqual(treasuryEvaluationPeriod('weekly', '2026-12-09'), { from: '2026-11-30', through: '2026-12-06' });
  assert.deepEqual(treasuryEvaluationPeriod('monthly', '2026-12-09'), { from: '2026-11-01', through: '2026-11-30' });
  assert.deepEqual(treasuryEvaluationPeriod('event', '2026-12-09'), { from: '2026-12-03', through: '2026-12-09' });
});

test('coverage must span the whole evaluation period', () => {
  const rows = [
    { date_from: '2026-11-01', date_through: '2026-11-29', account_labels: ['Synthetic'] },
    { date_from: '2026-11-01', date_through: '2026-11-30', account_labels: ['Synthetic'] },
  ];
  assert.equal(coverageForPeriod(rows, '2026-11-01', '2026-11-30'), rows[1]);
  assert.equal(coverageForPeriod(rows.slice(0, 1), '2026-11-01', '2026-11-30'), null);
});

test('late and corrected imports recheck every impacted closed game day in the seven-day window', () => {
  assert.deepEqual(treasuryPeriodsToRecheck({ cadence: 'daily', today: '2026-12-09', importedFrom: '2026-12-01', importedThrough: '2026-12-08' }), [
    { from: '2026-12-02', through: '2026-12-02' },
    { from: '2026-12-03', through: '2026-12-03' },
    { from: '2026-12-04', through: '2026-12-04' },
    { from: '2026-12-05', through: '2026-12-05' },
    { from: '2026-12-06', through: '2026-12-06' },
    { from: '2026-12-07', through: '2026-12-07' },
    { from: '2026-12-08', through: '2026-12-08' },
  ]);
  assert.deepEqual(treasuryPeriodsToRecheck({ cadence: 'weekly', today: '2026-12-09', importedFrom: '2026-12-02', importedThrough: '2026-12-04' }), [
    { from: '2026-11-30', through: '2026-12-06' },
  ]);
  assert.deepEqual(treasuryPeriodsToRecheck({ cadence: 'daily', today: '2026-12-09', importedFrom: '2026-11-01', importedThrough: '2026-12-01' }), []);
});

test('definition mapper reads only per-owner stored settings and safe rule fields', () => {
  const mapped = mapTreasuryDefinition({ quest_key: 'quiet_day', name: 'Quiet day', description: 'synthetic', active: true,
    cadence: 'daily', rule_type: 'spend_under', params: { threshold: 25 }, xp: 15, streak_bonus_xp: 1, version: 2, paused: false });
  assert.equal(mapped.key, 'quiet_day');
  assert.equal(mapped.params.threshold, 25);
  assert.equal(mapped.version, 2);
});

test('period data accepts only covered accounts for balance rules', () => {
  const data = treasuryDataForPeriod({
    transactions: [{ posted_on: '2026-11-10', category: 'Dining', merchant: 'Synthetic Cafe', account_label: 'Checking', amount: -5 }],
    balances: [{ account_label: 'Savings ••••1234', observed_on: '2026-11-30', balance: 200 }],
    coverage: [{ date_from: '2026-11-01', date_through: '2026-11-30', account_labels: ['Checking', 'Savings ••••1234'] }],
    bills: [{ id: 'synthetic-bill', issuer: 'Synthetic Utility', due_day: 31, minimum_payment: 20 }],
    period: { from: '2026-11-01', through: '2026-11-30' }, configuredAccount: 'Savings ••••1234',
  });
  assert.equal(data.balanceCoverage?.complete, true);
  assert.equal(data.balances[0].account, 'Savings ••••1234');
  assert.equal(data.bills[0].dueOn, '2026-11-30');
  const missing = treasuryDataForPeriod({
    transactions: [], balances: data.balances, coverage: data.transactionCoverage ? [] : [], bills: [],
    period: { from: '2026-11-01', through: '2026-11-30' }, configuredAccount: 'Savings ••••1234',
  });
  assert.equal(missing.balanceCoverage, null);
});
