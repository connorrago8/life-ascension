import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EXTRA_PAYMENT,
  avalancheTarget,
  awardKey,
  buildFinanceQuests,
  cashGateOpens,
  financeScore,
  grantAward,
  homeActions,
  isDiscretionarySpend,
  isGamblingDeposit,
  isQualifyingIssuerPayment,
  noSpendStatus,
  previousGameDay,
  rankFinanceQuests,
  streakMultiplier,
} from '../lib/finance/intelligence.ts';

const user = 'owner-1';
const today = '2026-11-26';
const base = () => ({
  userId: user,
  today,
  txns: [],
  cards: [],
  cash: { liquidCash: null, upcomingObligations: null },
  phase1WeeksCompleted: 0,
  earlyPhase2: false,
  gamblingStreak: 0,
  streakPaused: false,
  safeguardsConfirmed: false,
  reviews: {},
  reviewedWeeks: [],
  seenAwards: new Set(),
});

const card = (over = {}) => ({
  id: 'bofa', issuer: 'BofA', balance: 1000, apr: 26.74, minimum: 44, dueDay: 15, dueVerified: true, ...over,
});

test('re-importing the same event awards zero XP', () => {
  const seen = new Set();
  const key = awardKey(user, 'F1', '2026-11-23', 'txn-1');
  assert.equal(grantAward(seen, key, 10), 10);
  assert.equal(grantAward(seen, key, 10), 0);
  assert.equal(grantAward(seen, key, -5), 0);
});

test('card-side mirrors and generic payments do not qualify, a checking issuer payment does', () => {
  const cards = [card()];
  const mirror = { fingerprint: 'm', date: today, category: 'Credit Card Payment', merchant: 'BofA', account: 'Visa 4755', amount: 44, pending: false };
  const generic = { fingerprint: 'g', date: today, category: 'Payment', merchant: 'Payment', account: 'Checking', amount: -44, pending: false };
  const loan = { fingerprint: 'l', date: today, category: 'Loan Repayment', merchant: 'BofA', account: 'Checking', amount: -200, pending: false };
  const checking = { fingerprint: 'c', date: today, category: 'Credit Card Payment', merchant: 'BofA', account: 'Chase Checking', amount: -44, pending: false };
  assert.equal(isQualifyingIssuerPayment(mirror, cards), false);
  assert.equal(isQualifyingIssuerPayment(generic, cards), false);
  assert.equal(isQualifyingIssuerPayment(loan, cards), false);
  assert.equal(isQualifyingIssuerPayment(checking, cards), true);
  assert.equal(isQualifyingIssuerPayment({ ...checking, amount: -10 }, cards), false);
});

test('rent and transfers are not discretionary spending, gambling deposits are', () => {
  assert.equal(isDiscretionarySpend({ fingerprint: 'r', date: today, category: 'Rent', merchant: 'Landlord', account: 'Checking', amount: -1000 }), false);
  assert.equal(isDiscretionarySpend({ fingerprint: 't', date: today, category: 'Transfer', merchant: 'Ally', account: 'Checking', amount: -50 }), false);
  assert.equal(isDiscretionarySpend({ fingerprint: 's', date: today, category: 'Student Loans', merchant: 'Aidvantage', account: 'Checking', amount: -80 }), false);
  const bet = { fingerprint: 'b', date: today, category: 'Gambling Deposits', merchant: 'DraftKings', account: 'Checking', amount: -20 };
  assert.equal(isDiscretionarySpend(bet), true);
  assert.equal(isGamblingDeposit(bet), true);
  assert.equal(isGamblingDeposit({ ...bet, amount: 20, category: 'Gambling Withdrawals' }), false);
  assert.equal(isGamblingDeposit({ ...bet, pending: true }), true);
});

test('an empty day is unknown and the previous game day is the no-spend day', () => {
  assert.equal(previousGameDay('2026-11-26'), '2026-11-25');
  assert.equal(noSpendStatus([], '2026-11-25'), 'unknown');
  assert.equal(noSpendStatus([{ fingerprint: '1', date: '2026-11-25', category: 'Rent', merchant: 'Home', account: 'Checking', amount: -1 }], '2026-11-25'), 'completed');
});

test('the cash gate stays closed without verified cash and opens only above the floor', () => {
  assert.equal(cashGateOpens({ liquidCash: null, upcomingObligations: 0 }), false);
  assert.equal(cashGateOpens({ liquidCash: 10_000, upcomingObligations: 0 }), false);
  assert.equal(cashGateOpens({ liquidCash: 10_000 + EXTRA_PAYMENT, upcomingObligations: 200 }), false);
  assert.equal(cashGateOpens({ liquidCash: 10_000 + 200 + EXTRA_PAYMENT, upcomingObligations: 200 }), true);
});

test('avalanche uses the smallest balance when APRs match and skips 0% or unknown APR', () => {
  const target = avalancheTarget([
    card({ id: 'chase', issuer: 'Chase', balance: 2000, apr: 26.74 }),
    card({ id: 'bofa', issuer: 'BofA', balance: 1000, apr: 26.74 }),
    card({ id: 'zero', issuer: 'Promo', balance: 50, apr: 0 }),
    card({ id: 'unk', issuer: 'Discover', balance: 10, apr: null }),
  ]);
  assert.equal(target?.id, 'bofa');
  assert.equal(avalancheTarget([card({ apr: 0, balance: 10 })]), null);
  assert.equal(avalancheTarget([card({ apr: null })]), null);
});

test('a forecast without a verified due date does not become a payment-due quest', () => {
  const quests = buildFinanceQuests(base());
  assert.equal(quests.find((quest) => quest.ruleId === 'F1')?.state, 'dormant');
  assert.equal(quests.some((quest) => quest.ruleId === 'F0'), true);
});

test('F14 does not award XP during phase 1 and missing data does not reset the streak', () => {
  const input = base();
  input.txns = [{ fingerprint: 'p', date: '2026-11-24', category: 'Groceries', merchant: 'Store', account: 'Checking', amount: -5 }];
  const phase1 = buildFinanceQuests(input).find((quest) => quest.ruleId === 'F14');
  assert.equal(phase1?.informational, true);
  assert.equal(phase1?.xp, 0);
  const missing = buildFinanceQuests({ ...base(), earlyPhase2: true, gamblingStreak: 3, streakPaused: true });
  assert.equal(missing.find((quest) => quest.ruleId === 'F14')?.state, 'unknown');
  assert.equal(streakMultiplier(4), 0.25);
  assert.equal(streakMultiplier(9), 0.25);
});

test('an existing automatic transfer does not farm XP and a reviewed week pays once', () => {
  const input = base();
  input.txns = [
    { fingerprint: 'a', date: '2026-11-24', category: 'Transfer', merchant: 'Ally', account: 'Checking', amount: -50 },
    { fingerprint: 'b', date: '2026-11-25', category: 'Groceries', merchant: 'Store', account: 'Checking', amount: -5 },
  ];
  const first = buildFinanceQuests(input);
  assert.equal(first.find((quest) => quest.ruleId === 'F10')?.xp, 0);
  const reviewed = buildFinanceQuests({ ...input, reviewedWeeks: ['2026-11-23'] });
  assert.equal(reviewed.find((quest) => quest.ruleId === 'F12')?.xp, 10);
  const again = buildFinanceQuests({ ...input, reviewedWeeks: ['2026-11-23'], seenAwards: input.seenAwards });
  assert.equal(again.find((quest) => quest.ruleId === 'F12')?.xp, 0);
});

test('the fourth reward-bearing finance quest is deferred by the cap', () => {
  const input = base();
  input.safeguardsConfirmed = false;
  input.txns = [
    { fingerprint: 'g', date: '2026-11-24', category: 'Groceries', merchant: 'Store', account: 'Checking', amount: -5 },
    { fingerprint: 'fee', date: '2026-11-24', category: 'Financial Fees', merchant: 'Issuer', account: 'Checking', amount: -30 },
    { fingerprint: 'big', date: '2026-11-24', category: 'Shopping', merchant: 'Shop', account: 'Checking', amount: -300 },
  ];
  const ranked = rankFinanceQuests(buildFinanceQuests(input), input.cash);
  const rewardVisible = ranked.filter((quest) => quest.visibility === 'visible' && !quest.informational);
  assert.ok(rewardVisible.length <= 3);
  assert.ok(ranked.some((quest) => quest.visibility === 'deferred_cap'));
  assert.ok(homeActions(buildFinanceQuests({ ...input, seenAwards: new Set() }), input.cash).length <= 3);
});

test('the cash gate defers the extra-payment quest without a penalty', () => {
  const input = base();
  input.txns = [{ fingerprint: 'pay', date: '2026-11-26', category: 'Paychecks', merchant: 'Employer', account: 'Checking', amount: 100 }];
  input.cards = [card()];
  const ranked = rankFinanceQuests(buildFinanceQuests(input), input.cash);
  const extra = ranked.find((quest) => quest.ruleId === 'F2');
  assert.equal(extra?.visibility, 'deferred_cash');
  assert.equal(extra?.xp, 0);
  assert.equal(extra?.state, 'unknown');
});

test('finance score is coverage-adjusted and awards no XP', () => {
  const thin = financeScore({
    paymentsKnown: true, paymentsOnTime: 1,
    debtKnown: false, debtImproved: null,
    gamblingKnown: false, gamblingClean: null,
    savingsKnown: false, savingsOnTrack: null,
    spendingKnown: false, spendingOnTrack: null,
  });
  assert.equal(thin.score, null);
  assert.equal(thin.label, 'Insufficient data');
  const full = financeScore({
    paymentsKnown: true, paymentsOnTime: 1,
    debtKnown: true, debtImproved: true,
    gamblingKnown: true, gamblingClean: true,
    savingsKnown: true, savingsOnTrack: true,
    spendingKnown: true, spendingOnTrack: true,
  });
  assert.equal(full.score, 100);
});

test('cancellation is not verified until confirmed, and a later charge reopens review', () => {
  const input = base();
  input.txns = [{ fingerprint: 'x', date: '2026-11-20', category: 'Gaming Subscription', merchant: 'xAI', account: 'Checking', amount: -30 }];
  const open = buildFinanceQuests(input).find((quest) => quest.ruleId === 'F8.xai');
  assert.equal(open?.state, 'ready');
  assert.equal(open?.xp, 0);
  const kept = buildFinanceQuests({ ...input, reviews: { xai: 'keep' }, seenAwards: new Set() });
  assert.equal(kept.find((quest) => quest.ruleId === 'F8.xai')?.state, 'completed');
  const reopened = buildFinanceQuests({
    ...input,
    reviews: { xai: 'reopen' },
    seenAwards: new Set(),
  });
  assert.equal(reopened.find((quest) => quest.ruleId === 'F8.xai')?.state, 'ready');
});
