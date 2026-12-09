import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { checkInProblem, CHECK_IN_PROMPTS, emptyResponses, promptLabel, FEELING_PROMPT, HELP_PROMPT, shareLabel } from '../lib/checkIns.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('check-ins support all optional prompts and preserve legacy labels', () => {
  assert.equal(CHECK_IN_PROMPTS.length, 4);
  assert.deepEqual(Object.values(emptyResponses()), ['', '', '', '']);
  assert.equal(promptLabel('feeling', false), FEELING_PROMPT);
  assert.equal(promptLabel('help', false), HELP_PROMPT);
  assert.equal(promptLabel('feeling', true), 'What felt good this week?');
  assert.equal(shareLabel('Izzy', false), 'Share with Izzy');
  assert.equal(shareLabel('Izzy', true), 'Stop sharing');
  assert.match(checkInProblem(' ', ''), /Write at least one note/);
  assert.match(checkInProblem('', '', 'a'.repeat(501)), /500 characters/);
  assert.equal(checkInProblem('', '', '<b>hi</b>'), 'Plain text only.');
  assert.equal(checkInProblem('', '', '', 'Grateful'), null);
});

test('My Space is the only entry point and saving never shares', () => {
  const card = read('components/couple/CheckInCard.tsx');
  assert.match(card, /A private space to think. Nothing is shared unless you choose/);
  assert.match(card, /Save privately/);
  assert.match(card, /Skip for now/);
  assert.match(card, /rpc\('my_checkin_save'/);
  assert.match(card, /rpc\('my_checkin_set_share', \{ p_id: id, p_field: field, p_share: share \}/);
  assert.doesNotMatch(card, /couple_checkin_save|p_share: true/);
  for (const source of [card, read('lib/checkIns.ts')]) {
    assert.doesNotMatch(source, /\bxp\b|score|streak|rating/i);
    assert.doesNotMatch(source, /localStorage|reminder|notification/i);
    assert.doesNotMatch(source, /lib\/finance|lib\/nutrition|appleHealth|relationshipHearts|levelUp|wardrobe|questStreak/);
  }
  assert.doesNotMatch(read('app/(app)/companion/page.tsx'), /CheckInCard/);
  assert.match(read('app/(app)/more/page.tsx'), /My Space[\s\S]*href="\/more\/check-ins"/);
  assert.match(read('app/(app)/more/check-ins/page.tsx'), /CheckInCard key=\{state.userId\}/);
});

test('response sharing is separate from saving and guarded by owner and active bond', () => {
  const sql = read('supabase/migrations/202612090110_private_checkin_responses.sql');
  assert.match(sql, /true, array\[\]::text\[\]/);
  assert.match(sql, /where id=p_id and author_id=u for update/);
  assert.match(sql, /b.status='active' and u in \(b.inviter_id,b.companion_id\)/);
  assert.match(sql, /case when 'heavy'=any\(c.fields\) then c.heavy end/);
  assert.match(sql, /and shared_fields is null/);
  assert.doesNotMatch(sql, /xp_ledger|relationship_heart_credits|health_|finance_/);
});
