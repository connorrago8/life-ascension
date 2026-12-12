import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canPlace, footprint, nextRot, parseHouse, roomBoostHint, shopStatus, heartsFor } from '../lib/house/house.ts';
import { COMPANION_NAV } from '../lib/companionAccess.ts';

const mig = readFileSync(new URL('../supabase/migrations/20261212090000_izzy_house.sql', import.meta.url), 'utf8');
const down = readFileSync(new URL('../supabase/rollbacks/20261212090000_izzy_house_down.sql', import.meta.url), 'utf8');
const ui = ['../components/house/HouseView.tsx', '../components/house/art.tsx', '../components/house/scenery.tsx', '../components/house/HouseEntryCard.tsx', '../components/house/useHouse.ts', '../app/(app)/house/page.tsx', '../lib/house/house.ts']
  .map((p) => readFileSync(new URL(p, import.meta.url), 'utf8')).join('\n');

const defs = new Map([
  ['sofa', { w: 2, h: 1, layer: 'floor' }], ['rug', { w: 2, h: 2, layer: 'rug' }], ['art', { w: 1, h: 1, layer: 'wall' }],
]);
const state = (items) => ({ grid: { cols: 6, rows: 6 }, items });

test('house: footprint swaps on 90/270 and wall pieces stay one row', () => {
  assert.deepEqual(footprint({ w: 2, h: 1, layer: 'floor' }, 90), { w: 1, h: 2 });
  assert.deepEqual(footprint({ w: 2, h: 1, layer: 'floor' }, 180), { w: 2, h: 1 });
  assert.deepEqual(footprint({ w: 2, h: 1, layer: 'wall' }, 90), { w: 1, h: 1 });
  assert.equal(nextRot(270), 0);
});

test('house: placement mirrors the server rules (bounds, wall row, overlap per layer)', () => {
  const s = state([{ id: 'a', key: 'sofa', room: 'living', x: 0, y: 1, rot: 0 }]);
  assert.equal(canPlace(s, defs, 'b', 'sofa', 'living', 1, 1, 0).ok, false);
  assert.equal(canPlace(s, defs, 'b', 'sofa', 'living', 2, 1, 0).ok, true);
  assert.equal(canPlace(s, defs, 'b', 'sofa', 'living', 5, 1, 0).ok, false);
  assert.equal(canPlace(s, defs, 'b', 'sofa', 'living', 0, 0, 0).ok, false);
  assert.equal(canPlace(s, defs, 'r', 'rug', 'living', 0, 1, 0).ok, true, 'rugs sit under furniture');
  assert.equal(canPlace(s, defs, 'w', 'art', 'living', 0, 0, 0).ok, true);
  assert.equal(canPlace(s, defs, 'w', 'art', 'living', 0, 2, 0).ok, false);
  assert.equal(canPlace(s, defs, 'a', 'sofa', 'living', 0, 1, 90).ok, true, 'an item never collides with itself');
  assert.equal(canPlace(s, defs, 'b', 'sofa', 'kitchen', 0, 1, 0).ok, true, 'other rooms do not collide');
});

test('house: parse is defensive, tokens never negative, visitor has no tokens', () => {
  assert.equal(parseHouse(null), null);
  assert.equal(parseHouse({ viewer: 'x' }), null);
  const h = parseHouse({ viewer: 'owner', tokens: -4, level: 0, items: [{ id: '1', key: 'sofa', room: 'garage', x: 1, y: 1, rot: 45 }] });
  assert.equal(h.tokens, 0);
  assert.equal(h.level, 1);
  assert.equal(h.items[0].room, null);
  assert.equal(h.items[0].rot, 0);
  assert.equal(parseHouse({ viewer: 'visitor' }).tokens, null);
});

test('house: shop status and the room boost hint', () => {
  const item = { key: 'k', name: 'K', set: 's', setName: 'S', kind: 'furniture', room: 'kitchen', layer: 'floor', w: 1, h: 1, price: 5, unlockLevel: 5, baseLevel: 5 };
  assert.equal(shopStatus(item, { level: 4, tokens: 10, finishes: [] }), 'locked');
  assert.equal(shopStatus(item, { level: 5, tokens: 4, finishes: [] }), 'short');
  assert.equal(shopStatus(item, { level: 5, tokens: 5, finishes: [] }), 'buy');
  assert.equal(shopStatus({ ...item, kind: 'wallpaper' }, { level: 9, tokens: 50, finishes: ['k'] }), 'owned');
  const earn = { choresPerRoomDiscount: 3, maxRoomDiscount: 4 };
  assert.equal(roomBoostHint(item, { roomChores: { kitchen: 4 }, earn }), 2);
  assert.equal(roomBoostHint({ ...item, room: null }, { roomChores: {}, earn }), null);
  assert.equal(roomBoostHint(item, { roomChores: { kitchen: 12 }, earn }), null);
  assert.deepEqual(heartsFor('kitchen', [{ room: 'kitchen', day: '2026-12-12', mine: true }], '2026-12-12'), { count: 1, today: true, mineToday: true });
});

test('house: her nav has House; the page and Home card exist', () => {
  assert.equal(COMPANION_NAV.find((i) => i.id === 'house')?.href, '/house');
  assert.match(readFileSync(new URL('../app/(app)/companion/home/page.tsx', import.meta.url), 'utf8'), /<HouseEntryCard \/>/);
});

test('house migration: tunable private config, RLS on, writes only via owner-checked RPCs, reversible', () => {
  assert.match(mig, /create table private\.house_config/);
  assert.match(mig, /tokens_per_chore integer not null default 2/);
  for (const t of ['house_token_ledger', 'house_awards', 'house_items', 'house_finishes_owned', 'house_rooms', 'house_room_hearts']) {
    assert.match(mig, new RegExp('alter table public\\.' + t + ' force row level security'));
    assert.match(down, new RegExp('drop table if exists public\\.' + t));
  }
  assert.doesNotMatch(mig, /grant (insert|update|delete)/i);
  assert.doesNotMatch(mig, /create policy [a-z_]+ on public\.house_[a-z_]+ for (insert|update|delete|all)/i);
  assert.match(mig, /house_require_owner\(\)/);
  assert.match(mig, /least\(a\.net_amount, private\.house_balance\(p_owner\)\)/, 'undo takes back only unspent tokens');
  assert.match(mig, /v_give := a\.full_amount - a\.net_amount/, 're-finishing returns only what was taken');
  assert.match(down, /drop trigger if exists chore_items_house_tokens/);
  assert.doesNotMatch(mig, /drop table|drop column|ugcvhmrriazbbymjxvch';/i);
});

test('house: no randomness and nothing that hints at a surprise companion animal', () => {
  const all = (mig + '\n' + ui).toLowerCase();
  assert.doesNotMatch(all.replace(/gen_random_uuid/g, ''), /random\(|math\.random|loot|gacha|mystery box/);
  for (const w of ['pet', 'treat', 'paw', 'cat tree', 'litter', 'scratch', 'kitten', 'kitty', 'meow', 'whisker', 'carrier', 'tiara', 'princess', 'queen', 'galaxy', 'bowl', 'animal']) {
    assert.doesNotMatch(all, new RegExp('\\b' + w + 's?\\b'), w);
  }
});

test('house art: every catalog piece has its own illustration or finish, and motion respects reduced-motion', () => {
  const art = readFileSync(new URL('../components/house/art.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../app/house.css', import.meta.url), 'utf8');
  const rows = [...mig.matchAll(/^\s+\('([a-z0-9_]+)','[^']+','[a-z]+','(furniture|decor|wallpaper|floor|light)'/gm)];
  assert.equal(rows.length, 54, 'all 54 catalog items are found');
  const drawn = art.slice(art.indexOf('const ART: Record'), art.indexOf('export const ART_KEYS'));
  const seen = new Set();
  for (const [, key, kind] of rows) {
    if (kind === 'furniture' || kind === 'decor') {
      assert.match(drawn, new RegExp('\\b' + key + '\\b'), key + ' has art');
      seen.add(key);
    } else {
      const map = kind === 'wallpaper' ? 'WALLPAPER' : kind === 'floor' ? 'FLOOR' : 'LIGHT';
      const body = art.slice(art.indexOf('export const ' + map));
      assert.match(body, new RegExp('\\b' + key + ':'), key + ' has a ' + kind + ' style');
    }
  }
  assert.ok(seen.size >= 38);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /\.ih-star-still \{ display: block; \}/, 'a static star replaces the sparkle burst');
  assert.match(readFileSync(new URL('../components/house/scenery.tsx', import.meta.url), 'utf8'), /America\/Chicago/);
});
