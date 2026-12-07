import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { bossProgressLabel, lifeMapText } from '../lib/lifeMap.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('an empty Life Map stays unset and private', () => {
  assert.equal(lifeMapText(null), 'Not set yet');
  assert.equal(lifeMapText('  '), 'Not set yet');
  assert.equal(lifeMapText('Ship the map'), 'Ship the map');
  assert.equal(bossProgressLabel(1, 4), '1 of 4');
  assert.equal(bossProgressLabel(2, null), '2 completed');
  const page = read('app/(app)/life-map/page.tsx');
  assert.match(page, /Not set yet/);
  assert.match(page, /Your map starts with the direction you choose\\./);
  assert.match(page, /Build my map/);
  assert.match(page, /role="dialog"/);
  assert.match(page, /aria-modal="true"/);
  assert.match(page, />Save</);
  assert.match(page, />Cancel</);
  assert.match(page, /Review map/);
  assert.match(page, /life_map_save/);
  assert.match(page, /Every explicit Save adds a dated snapshot/);
  assert.match(read('app/(app)/more/page.tsx'), /href: '\/life-map'/);
  assert.match(read('app/(app)/character/page.tsx'), /href="\/life-map"/);
  assert.doesNotMatch(read('app/(app)/companion/page.tsx'), /life-map|Life Map/);
  assert.doesNotMatch(read('components/companion/IzzyProfileCard.tsx'), /life-map|Life Map/);
  assert.doesNotMatch(read('supabase/migrations/202612070010_life_map.sql'), /insert into public\\.life_maps values/i);
  for (const path of ['lib/lifeMap.ts', 'app/(app)/life-map/page.tsx', 'components/life/BossFightPicker.tsx']) {
    assert.doesNotMatch(read(path), /lib\\/finance|lib\\/nutrition|appleHealth/);
  }
});

test('daily levers are backed by reusable quest templates, not a second check-off list', () => {
  const migration = read('supabase/migrations/202612070080_daily_quest_templates.sql');
  const rollback = read('supabase/rollbacks/202612070080_daily_quest_templates_down.sql');
  const page = read('app/(app)/life-map/page.tsx');
  for (const key of ['lights_out', 'clean_day', 'money_move', 'izzy_moment', 'move_20']) {
    assert.match(migration, new RegExp(`'\\${key}'`));
  }
  assert.match(migration, /create table public\\.life_quest_templates/);
  assert.match(migration, /add column template_id uuid references public\\.life_quest_templates/);
  assert.match(migration, /insert into public\\.quests/);
  assert.match(migration, /template_kind = 'quest'/);
  assert.match(migration, /life_lever_board/);
  assert.match(migration, /life_lever_record_quest_completion/);
  assert.match(migration, /template_kind in \\('auto_credit', 'finance_verified'\\)/);
  assert.match(rollback, /drop table if exists public\\.life_quest_templates/);
  assert.match(rollback, /drop column if exists quest_id/);
  assert.match(page, /Add to My Quests/);
  assert.match(page, /Open My Quests/);
  assert.match(page, /Auto-tracked by the existing Lights Out receipt/);
  assert.match(page, /Owner-only; no amounts shown/);
  assert.doesNotMatch(migration, /xp_ledger|award_xp|grant_xp/i);
});
