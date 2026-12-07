import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const migration = readFileSync(new URL('../supabase/migrations/202612060030_couple_goals_date_plans.sql', import.meta.url), 'utf8');
const rollback = readFileSync(new URL('../supabase/rollbacks/202612060030_couple_goals_date_plans_down.sql', import.meta.url), 'utf8');

test('goals and date plans stay additive, select-only, and reversible', () => {
  assert.match(migration, /create table public\.couple_goals/);
  assert.match(migration, /enable row level security/);
  assert.match(migration, /grant select on public\.couple_goals to authenticated/);
  assert.match(migration, /security definer set search_path = ''/);
  assert.match(migration, /goal_step/);
  assert.match(migration, /couple_goals_board/);
  assert.match(migration, /plan_status/);
  assert.doesNotMatch(migration, /grant insert on public\.couple_goals/);
  assert.match(rollback, /drop table if exists public\.couple_goals/);
  assert.match(rollback, /kind in \('shared', 'date_night'\)/);
  assert.match(rollback, /drop function if exists public\.couple_goals_board/);
  assert.match(rollback, /create or replace function public\.couple_board/);
});
