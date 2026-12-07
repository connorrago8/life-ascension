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
  assert.match(read('app/(app)/more/page.tsx'), /href: '\/life-map'/);
  assert.match(read('app/(app)/character/page.tsx'), /href="\/life-map"/);
  assert.doesNotMatch(read('app/(app)/companion/page.tsx'), /life-map|Life Map/);
  assert.doesNotMatch(read('components/companion/IzzyProfileCard.tsx'), /life-map|Life Map/);
  assert.doesNotMatch(read('supabase/migrations/202612070010_life_map.sql'), /insert into public\.life_maps values/i);
  for (const path of ['lib/lifeMap.ts', 'app/(app)/life-map/page.tsx', 'components/life/BossFightPicker.tsx']) {
    assert.doesNotMatch(read(path), /lib\/finance|lib\/nutrition|appleHealth/);
  }
});
