import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('companion avatars are small cosmetic portraits with pixelated rendering and alt text', () => {
  for (const name of ['izzy', 'connor']) {
    for (const ext of ['png', 'webp']) {
      const file = statSync(new URL(`../public/avatars/${name}.${ext}`, import.meta.url));
      assert.ok(file.size > 1000 && file.size < 80_000, `${name}.${ext} is ${file.size} bytes`);
    }
  }
  const css = read('app/style.css');
  const avatar = read('components/PixelAvatar.tsx');
  const home = read('app/(app)/companion/CompanionHome.tsx');
  const page = read('app/(app)/companion/page.tsx');
  const story = read('components/companion/IzzyStoryTutorial.tsx');
  const board = read('components/quests/PersonalQuestBoard.tsx');
  assert.match(css, /image-rendering:\s*pixelated/);
  assert.match(avatar, /alt=\{alt\}/);
  // Round 5: Izzy's identity section shows her own sprite (CompanionPortrait), not the chibi avatar.
  assert.match(page, /<CompanionPortrait \/>/);
  assert.doesNotMatch(page, /tiara/);
  assert.doesNotMatch(read('components/companion/CompanionLook.tsx'), /tiara/);
  assert.doesNotMatch(home, /tiara/);
  assert.match(story, /alt="Connor's hero, a pixel knight in silver armor"/);
  assert.match(page, /IzzyStoryTutorial/);
  assert.match(home, /who="connor"/);
  assert.match(home, /Sunday recap/);
  assert.match(read('lib/questWorkspace.ts'), /From Izzy/);
  assert.doesNotMatch(board, /PixelAvatar/);
  assert.doesNotMatch(read('components/crypt/DelveRun.tsx'), /\/avatars\/connor/);
});
