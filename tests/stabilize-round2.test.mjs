import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { datePlanFinished, nextDate } from '../lib/dateNightView.ts';
import { personalSetupFrom, playNote, togetherLabel, visibleLevers } from '../lib/personalSetup.ts';
import { trackTutorial, tutorialOpen } from '../lib/overlayGate.ts';

test('server blocks marking a date night before its game day, with a rollback', () => {
  const sql = readFileSync('supabase/migrations/202612080040_couple_date_mark_on_day.sql', 'utf8');
  assert.match(sql, /quest_game_day\(q\.due_at, v_tz\) > v_day/);
  assert.match(sql, /plan_status is distinct from 'agreed'/);
  assert.ok(existsSync('supabase/rollbacks/202612080040_couple_date_mark_on_day_down.sql'));
});

test('a date both partners marked leaves the Next date card', () => {
  const rows = [
    { id: 'done', title: 'Done', dueAt: '2099-01-01T01:00:00Z', planStatus: 'agreed', awarded: true },
    { id: 'next', title: 'Next', dueAt: '2099-01-02T01:00:00Z', planStatus: 'agreed', awarded: false },
  ];
  assert.equal(datePlanFinished(rows[0]), true);
  assert.equal(datePlanFinished({ myDone: true, partnerDone: false }), false);
  assert.equal(nextDate(rows.filter((r) => !datePlanFinished(r)), '2026-12-07T00:00:00Z')?.id, 'next');
});

test('clean accounts get no personal labels; table errors keep the existing setup', () => {
  assert.equal(personalSetupFrom({ data: null, error: null }), false);
  assert.equal(personalSetupFrom({ data: { personal_setup: true }, error: null }), true);
  assert.equal(personalSetupFrom({ data: null, error: new Error('missing') }), true);
  assert.equal(togetherLabel(false), 'Together');
  assert.equal(togetherLabel(true), 'Izzy');
  assert.equal(playNote(false), 'Your adventure');
  const sql = readFileSync('supabase/migrations/202612080060_account_personal_setup.sql', 'utf8');
  assert.match(sql, /enable row level security/);
  assert.doesNotMatch(sql, /^\s*(delete from|update public\.)/im);
});

test('Money move and Izzy moment stay off companion and clean Life Maps', () => {
  const levers = ['lights_out', 'clean_day', 'money_move', 'izzy_moment', 'move_20'].map((key) => ({ key }));
  const keys = (opts) => visibleLevers(levers, opts).map((l) => l.key);
  assert.deepEqual(keys({ personal: true, companion: true }), ['lights_out', 'clean_day', 'move_20']);
  assert.deepEqual(keys({ personal: false, companion: false }), ['lights_out', 'clean_day', 'move_20']);
  assert.equal(keys({ personal: true, companion: false }).length, 5);
});

test('unconnected accounts get empty couple payloads instead of errors', () => {
  const sql = readFileSync('supabase/migrations/202612080050_couple_unbonded_quiet.sql', 'utf8');
  assert.match(sql, /'bonded', false/g);
  assert.equal((sql.match(/CREATE OR REPLACE FUNCTION/g) ?? []).length, 2);
});

test('the level-up sheet waits while a tutorial is open', () => {
  globalThis.window = { dispatchEvent() {} };
  assert.equal(tutorialOpen(), false);
  trackTutorial(1);
  assert.equal(tutorialOpen(), true);
  trackTutorial(-1);
  assert.equal(tutorialOpen(), false);
  delete globalThis.window;
  assert.match(readFileSync('components/LevelUpReveal.tsx', 'utf8'), /open && !tutorial/);
});
