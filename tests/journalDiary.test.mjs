import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { suggestJournalAssignments, splitSentences, inferDomain } from '../lib/journal/assign.ts';
import { dayRecap, recapLine, dayLabel, addGameDays } from '../lib/journal/recap.ts';
import { mergeDays } from '../lib/journal/days.ts';
import { matchJournalActivities } from '../lib/specialists/journalClaim.ts';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const bonded = { partnerName: 'Izzy', bonded: true };
const pick = (text, opts = bonded) => suggestJournalAssignments(text, opts).map(s => [s.kind, s.title, s.dayOffset]);

test('intentions become suggested quests for you, with tomorrow detected', () => {
  assert.deepEqual(pick('Tomorrow I need to call the bank.'), [['self', 'Call the bank', 1]]);
  assert.deepEqual(pick('I need to call the bank tomorrow'), [['self', 'Call the bank', 1]]);
  assert.deepEqual(pick("I'm going to clean the garage"), [['self', 'Clean the garage', 0]]);
  assert.deepEqual(pick("I folded laundry. I'll email my boss tomorrow"), [['self', 'Email my boss', 1]]);
  assert.equal(inferDomain('Call the bank'), 'finance');
  assert.equal(inferDomain('Clean the garage'), 'home');
  assert.equal(inferDomain('Wonder about things'), 'personal_growth');
});

test('Izzy-style sentences become partner suggestions only when bonded', () => {
  assert.deepEqual(pick('Izzy should book dinner.'), [['partner', 'Book dinner', 0]]);
  assert.deepEqual(pick('Remind Izzy to book dinner tonight'), [['partner', 'Book dinner', 0]]);
  assert.deepEqual(pick('Izzy should book dinner.', { partnerName: 'Izzy', bonded: false }), []);
  assert.deepEqual(pick('Izzy should book dinner.', { partnerName: null, bonded: false }), []);
  assert.deepEqual(pick('Connor needs to pick up milk', { partnerName: 'Connor', bonded: true }), [['partner', 'Pick up milk', 0]]);
  assert.deepEqual(pick('I need to call the bank and Izzy should book dinner'), [['self', 'Call the bank', 0], ['partner', 'Book dinner', 0]]);
});

test('questions, negations, hedges, past tense, wishes and other people never become suggestions', () => {
  for (const text of ['Should I call the bank?', "I didn't need to call the bank", 'Maybe I should call mom', 'I should have called the bank',
    'I want to be happier', 'Mom should call me', 'Izzy should be proud of me', 'I folded the laundry yesterday', 'I need to', 'I need to relax']) {
    assert.deepEqual(pick(text), [], text);
  }
});

test('suggestions are deduped and sentences split on and/then before a new subject', () => {
  assert.equal(suggestJournalAssignments('I need to call the bank. I should call the bank.', bonded).length, 1);
  assert.deepEqual(splitSentences('I did it, and I need to pay rent. Next?'), ['I did it', 'I need to pay rent']);
});

test('completion matching still ignores intentions so one entry cannot both complete and assign the same line', () => {
  const options = [{ id: 'a', title: 'Call the bank' }];
  assert.deepEqual(matchJournalActivities('Tomorrow I need to call the bank.', options), []);
  assert.deepEqual(matchJournalActivities('I called the bank.', options).map(x => x.id), ['a']);
});

const day = (over = {}) => ({ day: '2026-12-08', entries: [], completions: [], assignments: [], ...over });

test('recap math counts entries, quests, XP and assignments by kind', () => {
  const d = day({
    entries: [{ id: 'e1' }, { id: 'e2' }],
    completions: [{ entry_id: 'e1', quest_title: 'A', xp_awarded: 10 }, { entry_id: 'e2', quest_title: 'B', xp_awarded: 15 }, { entry_id: null, quest_title: 'C', xp_awarded: 0 }],
    assignments: [{ entry_id: 'e1', kind: 'self', title: 'X' }, { entry_id: 'e2', kind: 'partner', title: 'Y' }, { entry_id: 'e2', kind: 'partner', title: 'Z' }],
  });
  assert.deepEqual(dayRecap(d), { entries: 2, quests: 3, xp: 25, planned: 1, sent: 2, assigned: 3 });
  assert.deepEqual(dayRecap(null), { entries: 0, quests: 0, xp: 0, planned: 0, sent: 0, assigned: 0 });
  // Deleting an entry (entry_id becomes null) keeps the XP and quest counts.
  assert.equal(dayRecap(day({ entries: [], completions: [{ entry_id: null, quest_title: 'A', xp_awarded: 10 }] })).xp, 10);
});

test('recap line is built locally from the numbers', () => {
  assert.equal(recapLine(dayRecap(null)), 'Nothing written yet today.');
  assert.equal(recapLine({ entries: 2, quests: 3, xp: 25, planned: 1, sent: 1, assigned: 2 }, 'Izzy'), '2 entries · 3 quests done · +25 XP · 1 quest planned · 1 sent to Izzy. A solid day.');
  assert.equal(recapLine({ entries: 1, quests: 0, xp: 0, planned: 0, sent: 0, assigned: 0 }), '1 entry · 0 quests done. Words down for the record.');
});

test('day labels and game-day arithmetic never shift by time zone', () => {
  assert.equal(dayLabel('2026-12-08', '2026-12-08'), 'Today');
  assert.equal(dayLabel('2026-12-07', '2026-12-08'), 'Yesterday');
  assert.equal(dayLabel('2026-12-05', '2026-12-08'), 'Sat, Dec 5');
  assert.equal(addGameDays('2026-12-31', 1), '2027-01-01');
  assert.deepEqual(mergeDays([day({ day: '2026-12-06' }), day({ day: '2026-12-05' })], [day({ day: '2026-12-08' }), day({ day: '2026-12-06', entries: [{ id: 'x' }] })]).map(d => [d.day, d.entries.length]),
    [['2026-12-08', 0], ['2026-12-06', 1], ['2026-12-05', 0]]);
});

test('diary migration is owner-only, additive, keeps XP on delete, and has a rollback', () => {
  const sql = read('supabase/migrations/202612090010_journal_diary.sql');
  for (const table of ['journal_entries', 'journal_completions', 'journal_assignments']) {
    assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security`));
    assert.match(sql, new RegExp(`create policy ${table}_owner on public\\.${table} for select to authenticated using \\(owner_id = \\(select auth\\.uid\\(\\)\\)\\)`));
  }
  assert.match(sql, /revoke all on public\.journal_entries, public\.journal_completions, public\.journal_assignments from public, anon, authenticated, service_role/);
  assert.match(sql, /grant select on public\.journal_entries, public\.journal_completions, public\.journal_assignments to authenticated/);
  assert.doesNotMatch(sql, /grant (insert|update|delete|all)[^;]*journal_/i);
  assert.match(sql, /entry_id uuid null references public\.journal_entries\(id\) on delete set null/);
  assert.match(sql, /public\.quest_today\(\)/);
  assert.match(sql, /public\.complete_journal_quest\(p_quest_id, p_due_date\)/);
  assert.match(sql, /public\.create_scheduled_quest\(v_title, p_domain, 'once', p_date, 'scheduled'\)/);
  assert.match(sql, /public\.companion_send_quest_v2\(v_title, null, p_due, 'daily', null, null, null\)/);
  assert.doesNotMatch(sql, /drop (table|function)|alter table public\.(quests|companion_quests)/i);
  const down = read('supabase/rollbacks/202612090010_journal_diary_down.sql');
  for (const name of ['journal_diary', 'journal_entry_assign_partner', 'journal_entry_assign_self', 'journal_entry_complete_quest', 'journal_entry_delete', 'journal_entry_update', 'journal_entry_save']) assert.match(down, new RegExp(`drop function if exists public\\.${name}\\(`));
  for (const table of ['journal_assignments', 'journal_completions', 'journal_entries']) assert.match(down, new RegExp(`drop table if exists public\\.${table};`));
});

test('diary text is never reachable from companion, API-key or MCP code', () => {
  const dirs = ['app/api', 'lib/mcpTools.ts', 'app/(app)/companion', 'components/companion'];
  const hits = [];
  const walk = path => {
    const full = new URL('../' + path, import.meta.url);
    let entries;
    try { entries = readdirSync(full, { withFileTypes: true }); } catch { if (/journal_(entries|diary|entry_|completions|assignments)/.test(read(path))) hits.push(path); return; }
    for (const e of entries) walk(`${path}/${e.name}`);
  };
  dirs.forEach(walk);
  assert.deepEqual(hits, []);
  assert.doesNotMatch(read('supabase/migrations/202612090010_journal_diary.sql'), /companion_state|api_key/i);
});

test('UI saves first, then asks before completing or creating anything', () => {
  const api = read('lib/journal/api.ts');
  assert.match(api, /rpc\(fn, args\)/);
  const review = read('components/journal/JournalReview.tsx');
  assert.match(review, /checked: false/, 'assignments start unchecked');
  assert.match(review, /if \(!q\.checked\)/);
  assert.match(review, /completeQuest\(entryId/);
  assert.match(review, /assign\(entryId/);
  assert.match(review, /quest_completion_confirmed/);
  const composer = read('components/journal/JournalComposer.tsx');
  assert.match(composer, /saveEntry\(text\)/);
  assert.doesNotMatch(composer, /rpc\(|completeQuest|assign\(/);
  const diary = read('components/journal/JournalDiary.tsx');
  assert.match(diary, /XP and quests already earned stay/);
  assert.match(diary, /Tap again to delete/);
  const card = read('components/home/DailyJournal.tsx');
  assert.match(card, /role="tablist"/);
  assert.doesNotMatch(card + review + diary, /fetch\(|openai|anthropic|api\/ai/i);
});

test('partner suggestions need an active bond and fall back to Izzy/Connor like the partner quests page', () => {
  const hook = read('components/journal/useJournalPartner.ts');
  assert.match(hook, /bonded: bond\?\.status === 'active'/);
  assert.match(hook, /bond\?\.partnerName \|\| \(bond\?\.role === 'inviter' \? 'Izzy' : 'Connor'\)/);
  assert.match(read('components/journal/JournalReview.tsx'), /idempotent/);
});

test('SQL smoke covers owner-only reads, forged writes, solo partner refusal and XP-safe delete', () => {
  const smoke = read('tests/sql/journal_diary_smoke.sql');
  assert.match(smoke, /entries hidden/);
  assert.match(smoke, /completions hidden/);
  assert.match(smoke, /assignments hidden/);
  assert.match(smoke, /insufficient_privilege/);
  assert.match(smoke, /Companion connection required/);
  assert.match(smoke, /completion kept with no entry/);
});
