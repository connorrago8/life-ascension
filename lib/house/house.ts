/** Izzy's House: shapes and pure helpers. The database RPCs (house_state, house_buy, house_place,
 * house_set_finish, house_heart) decide tokens, prices, unlocks and who may edit; nothing here awards anything. */

export const ROOMS = [
  { id: 'bedroom', name: 'Bedroom' },
  { id: 'bathroom', name: 'Bathroom' },
  { id: 'living', name: 'Living room' },
  { id: 'kitchen', name: 'Kitchen' },
  { id: 'laundry', name: 'Laundry' },
  { id: 'entry', name: 'Entry' },
] as const;
export type RoomId = (typeof ROOMS)[number]['id'];
export type Kind = 'furniture' | 'decor' | 'wallpaper' | 'floor' | 'light';
export type Layer = 'floor' | 'rug' | 'wall';
export type Rot = 0 | 90 | 180 | 270;

export type CatalogItem = {
  key: string; name: string; set: string; setName: string; kind: Kind; room: RoomId | null; layer: Layer;
  w: number; h: number; price: number; unlockLevel: number; baseLevel: number;
};
export type PlacedItem = { id: string; key: string; room: RoomId | null; x: number | null; y: number | null; rot: Rot };
export type RoomFinish = { room: RoomId; wallpaper: string | null; floor: string | null; light: string | null };
export type Heart = { room: RoomId; day: string; mine: boolean };
export type HouseState = {
  viewer: 'owner' | 'visitor';
  level: number;
  grid: { cols: number; rows: number };
  tokens: number | null;
  earn: { chore: number; roomClear: number; boardClear: number; choresPerRoomDiscount: number; maxRoomDiscount: number };
  roomChores: Partial<Record<RoomId, number>>;
  rooms: RoomFinish[];
  items: PlacedItem[];
  finishes: string[];
  hearts: Heart[];
  today: string;
  catalog: CatalogItem[];
  recent: { amount: number; reason: string; label: string; at: string }[];
};

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const str = (v: unknown, d = '') => (typeof v === 'string' ? v : d);
const ROOM_IDS = ROOMS.map((r) => r.id) as readonly string[];
export const isRoom = (v: unknown): v is RoomId => typeof v === 'string' && ROOM_IDS.includes(v);
const rot = (v: unknown): Rot => (v === 90 || v === 180 || v === 270 ? v : 0);
const arr = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((e) => e && typeof e === 'object') as Record<string, unknown>[] : []);
const KINDS: Kind[] = ['furniture', 'decor', 'wallpaper', 'floor', 'light'];
const LAYERS: Layer[] = ['floor', 'rug', 'wall'];

export function parseHouse(raw: unknown): HouseState | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.viewer !== 'owner' && r.viewer !== 'visitor') return null;
  const g = (r.grid ?? {}) as Record<string, unknown>;
  const e = (r.earn ?? {}) as Record<string, unknown>;
  const rc = (r.room_chores ?? {}) as Record<string, unknown>;
  const roomChores: Partial<Record<RoomId, number>> = {};
  for (const id of ROOM_IDS) if (typeof rc[id] === 'number') roomChores[id as RoomId] = rc[id] as number;
  return {
    viewer: r.viewer,
    level: Math.max(1, num(r.level, 1)),
    grid: { cols: num(g.cols, 6), rows: num(g.rows, 6) },
    tokens: typeof r.tokens === 'number' ? Math.max(0, r.tokens) : null,
    earn: { chore: num(e.chore), roomClear: num(e.room_clear), boardClear: num(e.board_clear),
      choresPerRoomDiscount: Math.max(1, num(e.chores_per_room_discount, 3)), maxRoomDiscount: num(e.max_room_discount) },
    roomChores,
    rooms: arr(r.rooms).filter((x) => isRoom(x.room)).map((x) => ({ room: x.room as RoomId,
      wallpaper: typeof x.wallpaper === 'string' ? x.wallpaper : null, floor: typeof x.floor === 'string' ? x.floor : null,
      light: typeof x.light === 'string' ? x.light : null })),
    items: arr(r.items).filter((x) => typeof x.id === 'string').map((x) => ({ id: x.id as string, key: str(x.key),
      room: isRoom(x.room) ? x.room : null, x: typeof x.x === 'number' ? x.x : null, y: typeof x.y === 'number' ? x.y : null, rot: rot(x.rot) })),
    finishes: Array.isArray(r.finishes) ? r.finishes.filter((k): k is string => typeof k === 'string') : [],
    hearts: arr(r.hearts).filter((x) => isRoom(x.room)).map((x) => ({ room: x.room as RoomId, day: str(x.day), mine: x.mine === true })),
    today: str(r.today),
    catalog: arr(r.catalog).map((x) => ({ key: str(x.key), name: str(x.name), set: str(x.set), setName: str(x.set_name),
      kind: KINDS.includes(x.kind as Kind) ? x.kind as Kind : 'decor', room: isRoom(x.room) ? x.room : null,
      layer: LAYERS.includes(x.layer as Layer) ? x.layer as Layer : 'floor', w: num(x.w, 1), h: num(x.h, 1),
      price: num(x.price), unlockLevel: num(x.unlock_level, 1), baseLevel: num(x.base_level, num(x.unlock_level, 1)) })),
    recent: arr(r.recent).map((x) => ({ amount: num(x.amount), reason: str(x.reason), label: str(x.label), at: str(x.at) })),
  };
}

/** Footprint on the grid after rotation. Wall items are always one row tall. */
export function footprint(item: Pick<CatalogItem, 'w' | 'h' | 'layer'>, r: Rot): { w: number; h: number } {
  const turned = r === 90 || r === 270;
  const w = turned ? item.h : item.w;
  const h = item.layer === 'wall' ? 1 : turned ? item.w : item.h;
  return { w, h };
}

export type PlaceCheck = { ok: true } | { ok: false; reason: string };

/** Mirrors house_place: wall items on row 0, everything else on the floor, inside the grid, no overlap on the same layer. */
export function canPlace(
  state: Pick<HouseState, 'grid' | 'items'>, catalog: ReadonlyMap<string, Pick<CatalogItem, 'w' | 'h' | 'layer'>>,
  itemId: string, key: string, room: RoomId, x: number, y: number, r: Rot,
): PlaceCheck {
  const def = catalog.get(key);
  if (!def) return { ok: false, reason: 'Unknown item' };
  const f = footprint(def, r);
  if (def.layer === 'wall' && y !== 0) return { ok: false, reason: 'Wall pieces go on the wall' };
  if (def.layer !== 'wall' && y < 1) return { ok: false, reason: 'That goes on the floor' };
  if (x < 0 || y < 0 || x + f.w > state.grid.cols || y + f.h > state.grid.rows) return { ok: false, reason: 'That spot is outside the room' };
  for (const other of state.items) {
    if (other.id === itemId || other.room !== room || other.x == null || other.y == null) continue;
    const od = catalog.get(other.key);
    if (!od || od.layer !== def.layer) continue;
    const of = footprint(od, other.rot);
    if (x < other.x + of.w && other.x < x + f.w && y < other.y + of.h && other.y < y + f.h) return { ok: false, reason: 'Something is already there' };
  }
  return { ok: true };
}

export const nextRot = (r: Rot): Rot => ((r + 90) % 360) as Rot;

export type ShopStatus = 'owned' | 'locked' | 'short' | 'buy';
export function shopStatus(item: CatalogItem, state: Pick<HouseState, 'level' | 'tokens' | 'finishes'>): ShopStatus {
  const finish = item.kind === 'wallpaper' || item.kind === 'floor' || item.kind === 'light';
  if (finish && state.finishes.includes(item.key)) return 'owned';
  if (item.unlockLevel > state.level) return 'locked';
  if ((state.tokens ?? 0) < item.price) return 'short';
  return 'buy';
}

/** "Kitchen chores unlock it sooner" hint: chores left until the next level off, or null when maxed / not a room item. */
export function roomBoostHint(item: CatalogItem, state: Pick<HouseState, 'roomChores' | 'earn'>): number | null {
  if (!item.room) return null;
  const done = state.roomChores[item.room] ?? 0;
  const per = state.earn.choresPerRoomDiscount;
  const off = Math.floor(done / per);
  if (off >= state.earn.maxRoomDiscount || item.unlockLevel <= 1) return null;
  return per - (done % per);
}

export function roomName(id: RoomId): string {
  return ROOMS.find((r) => r.id === id)?.name ?? id;
}

export function heartsFor(room: RoomId, hearts: readonly Heart[], today: string) {
  const list = hearts.filter((h) => h.room === room);
  return { count: list.length, today: list.some((h) => h.day === today), mineToday: list.some((h) => h.day === today && h.mine) };
}

export function finishOf(state: Pick<HouseState, 'rooms'>, room: RoomId): RoomFinish {
  return state.rooms.find((r) => r.room === room) ?? { room, wallpaper: null, floor: null, light: null };
}
