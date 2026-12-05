import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CLAIM_MESSAGE, classifyJournalClaim } from '../lib/specialists/journalClaim.ts';
import { completionMethodCopy, memoryTextAllowed, purposeLines, stageLabel } from '../lib/specialists/purpose.ts';

const sql = readFileSync(new URL('../supabase/migrations/202611280100_specialist_loop.sql', import.meta.url), 'utf8');
const down = readFileSync(new URL('../supabase/rollbacks/202611280100_specialist_loop_down.sql', import.meta.url), 'utf8');

test('journal: explicit first-person past completion counts', () => {
  for (const s of ['I did the dishes', 'We cleaned the kitchen together', 'done', 'I finished it after work', 'I called her mom']) {
    assert.equal(classifyJournalClaim(s), 'completed', s);
  }
});

test('journal: intentions, negations, other people and hedges never complete', () => {
  assert.equal(classifyJournalClaim('I need to do the dishes'), 'intention');
  assert.equal(classifyJournalClaim("I'll clean it tomorrow"), 'intention');
  assert.equal(classifyJournalClaim("I didn't get to it"), 'negated');
  assert.equal(classifyJournalClaim('not yet'), 'negated');
  assert.equal(classifyJournalClaim('She cleaned the kitchen'), 'other_person');
  assert.equal(classifyJournalClaim('I think I mostly cleaned it, sort of'), 'uncertain');
  assert.equal(classifyJournalClaim(''), 'none');
  assert.equal(classifyJournalClaim('kitchen'), 'none');
  for (const k of ['completed', 'intention', 'negated', 'other_person', 'uncertain', 'none']) assert.ok(CLAIM_MESSAGE[k]);
});

test('journal: claim codes match the database allow-list', () => {
  assert.match(sql, /p_claim not in \('completed', 'intention', 'negated', 'other_person', 'uncertain', 'none'\)/);
  assert.match(sql, /p_claim = 'completed' then\s+return public\.complete_assigned_quest\(p_instance, 'self_reported', 'journal'/);
});

test('purpose: every generated quest shows all five purpose fields', () => {
  const lines = purposeLines({ assigned_by_code: 'companion', supports_code: 'home_together', why_code: 'partner_request', stage: 'foundation', completion_methods: ['self_reported', 'assigner_confirmed', 'manual'] });
  assert.deepEqual(lines.map(([k]) => k), ['Assigned by', 'Supports', 'Why now', 'Progression stage', 'Completion method']);
  assert.equal(lines[0][1], 'Izzy');
  assert.equal(stageLabel('foundation'), 'Foundation');
  assert.match(completionMethodCopy(['self_reported', 'assigner_confirmed']), /journal.*Izzy confirms/);
  for (const col of ['assigned_by_code', 'supports_code', 'why_code', 'stage', 'completion_methods']) assert.match(sql, new RegExp(`${col}\\s`));
});

test('evidence: only verified, self-reported and assigner-confirmed can complete', () => {
  assert.match(sql, /evidence_status text not null check \(evidence_status in \('verified', 'self_reported', 'assigner_confirmed'\)\)/);
  assert.match(sql, /if p_evidence in \('estimated', 'uncertain'\) then\s+return jsonb_build_object\('ok', false, 'status', 'needs_confirmation'/);
});

test('privacy: memory rejects amounts and long numbers; owner cannot self-mark verified', () => {
  assert.equal(memoryTextAllowed('Prefers short evening quests'), true);
  assert.equal(memoryTextAllowed('Spent $40'), false);
  assert.equal(memoryTextAllowed('Account 12345'), false);
  assert.equal(memoryTextAllowed(''), false);
  assert.match(sql, /p_epistemic not in \('self_reported', 'interpretation', 'unknown'\)/);
});

test('corrections are append-only and counted in lifetime XP', () => {
  assert.match(sql, /Correction entries are append-only/);
  assert.match(sql, /quest_xp_corrections/);
  assert.match(sql.slice(sql.indexOf('function public.get_lifetime_xp'), sql.indexOf('function public.get_lifetime_xp') + 1200), /quest_xp_corrections/);
});

test('inflation guardrail replaces lower priority before refusing', () => {
  assert.match(sql, /'replaced_by_higher_priority'/);
  assert.match(sql, /return 'capacity_full'/);
});

test('all new tables have RLS and the rollback drops them', () => {
  const tables = [...sql.matchAll(/create table public\.([a-z_]+)/g)].map((m) => m[1]);
  assert.ok(tables.length >= 7);
  for (const t of tables) {
    assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`), t);
    assert.match(down, new RegExp(`drop table if exists public\\.${t}`), t);
  }
});

test('selected quest journal requires relevant evidence', async () => {
  const { classifyQuestJournalClaim } = await import('../lib/specialists/journalClaim.ts');
  assert.equal(classifyQuestJournalClaim('I reviewed my payday money check', 'Complete my payday money check'), 'completed');
  assert.equal(classifyQuestJournalClaim('I cleaned the kitchen', 'Complete my payday money check'), 'uncertain');
  assert.equal(classifyQuestJournalClaim('I need to do my payday money check', 'Complete my payday money check'), 'intention');
  assert.equal(classifyQuestJournalClaim('I talked about my payday money check', 'Complete my payday money check'), 'uncertain');
  assert.equal(classifyQuestJournalClaim('done', 'Complete my payday money check'), 'completed');
});

test('unified journal matches independent explicit sentences once', async () => {
  const { matchJournalActivities } = await import('../lib/specialists/journalClaim.ts');
  const candidates = [{ id: 'a', title: 'Clean kitchen' }, { id: 'b', title: 'Payday money check' }];
  assert.deepEqual(matchJournalActivities('I cleaned the kitchen. I reviewed my payday money check. I cleaned the kitchen.', candidates).map(x => x.id), ['a', 'b']);
  assert.deepEqual(matchJournalActivities('Done. I need to clean kitchen. I reviewed my payday money check yesterday.', candidates), []);
  assert.deepEqual(matchJournalActivities('I reviewed my payday money check.', [...candidates, {id:'c', title:'Payday money check'}]), []);
});
