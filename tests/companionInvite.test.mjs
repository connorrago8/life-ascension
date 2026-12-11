import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { companionInvitePath, readInviteCode } from '../lib/companionInvite.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('invites are minted on /izzy and old codes still parse', () => {
  assert.equal(companionInvitePath('AbC12345'), '/izzy?invite=abc12345');
  assert.equal(readInviteCode('?invite=abc12345'), 'abc12345');
  const page = read('app/(app)/companion/page.tsx');
  const config = read('next.config.ts');
  assert.match(page, /<h1>Izzy<\/h1>/);
  assert.match(page, /Her activities are 5, 10, or 20 XP\. A couple quest pays her 10\./);
  assert.doesNotMatch(page, /normal 10 XP streak/);
  assert.match(config, /destination: '\/izzy\?invite=:invite'/);
  assert.match(config, /source: '\/companion'/);
});
