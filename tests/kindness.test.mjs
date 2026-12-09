import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { KIND_ACTS, DEFAULT_KIND_ACTS } from '../lib/kindness.ts';
import { PRIVATE_TRIGGERS } from '../lib/kindnessPrivate.ts';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const sql = read('supabase/migrations/202612090120_kindness_ious.sql');
test('kind acts are a bounded neutral catalog with four defaults and no amounts', () => {
  assert.deepEqual(DEFAULT_KIND_ACTS, ['groceries','massage','dinner','movie']);
  assert.deepEqual(PRIVATE_TRIGGERS.map(t => t.defaultAct), ['groceries','massage','dinner']);
  for (const act of Object.values(KIND_ACTS)) assert.doesNotMatch(act.label + act.receipt, /\$|\d|penalty|failure/i);
});
test('shared component never imports private rules or renders reasons, and redemption is recipient-only', () => {
  const card = read('components/couple/KindnessCard.tsx');
  assert.doesNotMatch(card, /kindnessPrivate|PRIVATE_TRIGGERS|kindness_private_state|sleep|clean_slip|occurrence/);
  assert.match(card, /state\?\.canRedeem && <button/);
  assert.match(card, /kindness_respond/);
  assert.match(card, /Pass for now/);
  assert.match(card, /Pause new acts/);
  const privatePage = read('app/(app)/more/kindness/page.tsx');
  assert.match(privatePage, /kindness_private_state/);
  assert.match(privatePage, /Confirm missed/);
});
test('SQL counts only explicit evidence and preserves idempotent receipts', () => {
  assert.match(sql, /having count\(distinct s.game_day\)>=3/);
  assert.match(sql, /s.game_day<today-2/);
  assert.match(sql, /not exists\(select 1 from public.health_lights_out/);
  assert.match(sql, /t.kind='slip'/);
  assert.match(sql, /unique\(bond_id,trigger_key,occurrence\)/);
  assert.match(sql, /coalesce\(redeemed_at,now\(\)\)/);
  assert.match(sql, /b.inviter_id<>auth.uid\(\)/);
  assert.match(sql, /b.companion_id<>auth.uid\(\)/);
  assert.match(sql, /q.companion_one_shot or partner.due_on is not null/);
  assert.doesNotMatch(sql, /(?:insert into|update|delete from) public\.(?:xp_ledger|health_lights_out|life_lever_ticks|quest_instances|relationship_heart_credits)/i);
  const shared = sql.split('create function public.kindness_state()')[1].split('create function public.kindness_private_state()')[0];
  assert.doesNotMatch(shared, /'trigger'|'occurrence'|'reason'|'sleep_start'|'effective_on'/);
});
