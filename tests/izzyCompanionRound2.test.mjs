import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { IZZY_CREDIT, CREDIT_TEMPLATES } from '../lib/izzyCompanion/config.ts';
import { withPartnerRows, partnerBadge } from '../lib/ascension/partnerRows.ts';
import { buildCategoryRows } from '../lib/ascension/boardRows.ts';
import { PASS_TIERS } from '../lib/companionPass.ts';
import { cosmeticTitle } from '../lib/levelTitles.ts';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const sql = read('supabase/migrations/20261211230000_izzy_credit_and_photo_delete.sql');
const down = read('supabase/rollbacks/20261211230000_izzy_credit_and_photo_delete_down.sql');
const names = read('supabase/migrations/20261211231000_neutral_cosmetic_names.sql');

test('partner quests always land on the main board, once each', () => {
  const ranked = [{ key: 'a', status: 'available' }, { key: 'b', status: 'available' }];
  const all = [...ranked, { key: 'p1', status: 'available', fromPartner: true }, { key: 'p1', status: 'available', fromPartner: true }, { key: 'p2', status: 'completed', fromPartner: true }, { key: 'c', status: 'available' }];
  assert.deepEqual(withPartnerRows(ranked, all).map((r) => r.key), ['a', 'b', 'p1']);
  assert.equal(partnerBadge('adventurer'), 'From Izzy');
  assert.equal(partnerBadge('companion'), 'From Connor');
  const rows = buildCategoryRows({ quests: [{ id: 'q', title: 'Plan a date night', domain: 'relationships', cadence: 'daily', companion_one_shot: true, scheduled_for: '2026-12-11' }], instances: [{ id: 'i', quest_id: 'q', due_date: '2026-12-11', status: 'available' }], today: '2026-12-11' });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].fromPartner, true);
});

test('credit tunables match the server and XP goes only to the companion', () => {
  assert.match(sql, new RegExp("'xpPerCredit', " + IZZY_CREDIT.xpPerCredit + ", 'dailyCap', " + IZZY_CREDIT.dailyCap));
  assert.deepEqual(CREDIT_TEMPLATES, ['Cooked dinner', 'Went to yoga', 'Cleaned', 'Worked out']);
  assert.match(sql, /inviter_id = u and companion_id is not null/);
  assert.match(sql, /values \(b\.id, u, b\.companion_id, p_request/);
  assert.match(sql, /Daily credit limit reached/);
  assert.match(sql, /where id = p_credit and subject_id = u/);
  assert.match(sql, /subject_id = p_owner and voided_at is null/);
  assert.match(sql, /check \(xp_awarded between 1 and 10\)/);
  assert.match(sql, /using \(\(select auth\.uid\(\)\) in \(giver_id, subject_id\)\)/);
  assert.match(down, /drop table if exists public\.companion_credits/);
});

test('reward photo delete is author-only and queues the file for removal', () => {
  assert.match(sql, /where id = p_reward and author_id = auth\.uid\(\) for update/);
  assert.match(sql, /_reward_photo_trash\(r\.photo_path, r\.author_id\)/);
  assert.match(down, /drop function if exists public\.companion_reward_photo_delete\(uuid\)/);
});

test('wardrobe names give nothing away; ids and levels unchanged', () => {
  const headset = PASS_TIERS.find((t) => t.id === 'nightcat-headset');
  assert.equal(headset.label, 'Nightwave Headset');
  assert.equal(headset.unlockLevel, 30);
  const drone = PASS_TIERS.find((t) => t.id === 'rune-drone');
  assert.equal(drone.unlockLevel, 40);
  for (const t of PASS_TIERS) assert.doesNotMatch((t.label + ' ' + (t.description ?? '')).toLowerCase(), /\b(cat|kitten|pet|treat|paw)\b|cat-ear|mechanical companion/);
  assert.equal(cosmeticTitle(30, 'izzy'), 'Nightwave Operative');
  assert.doesNotMatch(names.split('\n').filter((l) => !l.startsWith('--')).join('\n').toLowerCase(), /\bcat\b|cat-ear|companion\./);
});

test('sending a quest keeps the photo opt-in and off by default', () => {
  const send = read('components/izzy/SendConnorQuest.tsx');
  assert.match(send, /useState\(false\);\n  const \[photo/);
  assert.match(send, /p_photo_path: withPhoto/);
  assert.match(send, /sealed && photo \? photo\.path : null/);
});
