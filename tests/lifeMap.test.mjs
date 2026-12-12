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
  assert.ok(page.includes('Your map starts with the direction you choose.'));
  assert.ok(page.includes('Build my map'));
  assert.ok(page.includes('role="dialog"'));
  assert.ok(page.includes('aria-modal="true"'));
  assert.ok(page.includes('>Save</button>'));
  assert.ok(page.includes('>Cancel</button>'));
  assert.ok(page.includes('Review map'));
  assert.ok(page.includes("rpc('life_map_save'"));
  assert.ok(page.includes('Every explicit Save adds a dated snapshot.'));
  assert.match(read('app/(app)/more/page.tsx'), /href: '\/life-map'/);
  assert.match(read('components/character/CharacterMenu.tsx'), /href="\/life-map"/);
  assert.doesNotMatch(read('app/(app)/companion/page.tsx'), /life-map|Life Map/);
  assert.doesNotMatch(read('components/companion/IzzyProfileCard.tsx'), /life-map|Life Map/);
  assert.doesNotMatch(read('supabase/migrations/202612070010_life_map.sql'), /insert into public\.life_maps values/i);
  for (const path of ['lib/lifeMap.ts', 'app/(app)/life-map/page.tsx', 'components/life/BossFightPicker.tsx']) {
    assert.doesNotMatch(read(path), /lib\/finance|lib\/nutrition|appleHealth/);
  }
});

test('daily levers are backed by reusable quest templates, not a second check-off list', () => {
  const migration = read('supabase/migrations/202612070080_daily_quest_templates.sql');
  const rollback = read('supabase/rollbacks/202612070080_daily_quest_templates_down.sql');
  const page = read('app/(app)/life-map/page.tsx');
  for (const key of ['lights_out', 'clean_day', 'money_move', 'izzy_moment', 'move_20']) {
    assert.ok(migration.includes(`'${key}'`), `missing template ${key}`);
  }
  assert.ok(migration.includes('create table public.life_quest_templates'));
  assert.ok(migration.includes('add column template_id uuid references public.life_quest_templates'));
  assert.ok(migration.includes('insert into public.quests'));
  assert.ok(migration.includes("template_kind = 'quest'"));
  assert.ok(migration.includes('life_lever_board'));
  assert.ok(migration.includes('life_lever_record_quest_completion'));
  assert.ok(migration.includes("template_kind in ('auto_credit', 'finance_verified')"));
  assert.ok(rollback.includes('drop table if exists public.life_quest_templates'));
  assert.ok(rollback.includes('drop column if exists quest_id'));
  assert.ok(page.includes('Add to My Quests'));
  assert.ok(page.includes('Open My Quests'));
  assert.ok(page.includes('Auto-tracked by the existing Lights Out receipt'));
  assert.ok(page.includes('Owner-only; no amounts shown'));
  assert.doesNotMatch(migration, /xp_ledger|award_xp|grant_xp/i);
});
