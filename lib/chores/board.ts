/** Shapes and pure helpers for the weekly chore board. The database RPCs (chore_board, chore_claim,
 * chore_release, chore_complete) are the only place XP is decided; nothing here awards anything. */

export type ChoreItem = {
  id: string;
  key: string;
  slot: number;
  slots: number;
  name: string;
  area: string;
  xp: number;
  claimedBy: string | null;
  doneBy: string | null;
  doneAt: string | null;
};

export type ChoreBoard = {
  me: string;
  role: 'adventurer' | 'companion';
  weekStart: string;
  resetsAt: Date;
  items: ChoreItem[];
  total: number;
  done: number;
  myDone: number;
  partnerDone: number;
  myXp: number;
  myBonusXp: number;
  cleared: boolean;
  clearBonusXp: number;
};

export type ChoreState = 'open' | 'mine' | 'theirs' | 'done';

const num = (value: unknown, fallback = 0): number => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);
const idOrNull = (value: unknown): string | null => (typeof value === 'string' && value ? value : null);

export function parseBoard(raw: unknown): ChoreBoard | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.me !== 'string' || typeof r.week_start !== 'string' || !Array.isArray(r.items)) return null;
  const resetsAt = new Date(String(r.resets_at));
  if (Number.isNaN(resetsAt.getTime())) return null;
  const items: ChoreItem[] = [];
  for (const entry of r.items) {
    if (!entry || typeof entry !== 'object') continue;
    const e = entry as Record<string, unknown>;
    if (typeof e.id !== 'string' || typeof e.name !== 'string') continue;
    items.push({
      id: e.id,
      key: String(e.key ?? ''),
      slot: num(e.slot, 1),
      slots: num(e.slots, 1),
      name: e.name,
      area: typeof e.area === 'string' ? e.area : 'Home',
      xp: num(e.xp),
      claimedBy: idOrNull(e.claimed_by),
      doneBy: idOrNull(e.done_by),
      doneAt: idOrNull(e.done_at),
    });
  }
  return {
    me: r.me,
    role: r.role === 'companion' ? 'companion' : 'adventurer',
    weekStart: r.week_start,
    resetsAt,
    items,
    total: num(r.total, items.length),
    done: num(r.done),
    myDone: num(r.my_done),
    partnerDone: num(r.partner_done),
    myXp: num(r.my_xp),
    myBonusXp: num(r.my_bonus_xp),
    cleared: r.cleared === true,
    clearBonusXp: num(r.clear_bonus_xp),
  };
}

export function choreState(item: ChoreItem, me: string): ChoreState {
  if (item.doneAt) return 'done';
  if (item.claimedBy === me) return 'mine';
  if (item.claimedBy) return 'theirs';
  return 'open';
}

/** Whole-number percent of the week's chores finished. An empty board is 0, never a divide-by-zero. */
export function progressPercent(done: number, total: number): number {
  if (!Number.isFinite(done) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((done / total) * 100)));
}

export function frequencyLabel(slots: number): string {
  if (slots <= 1) return 'Weekly';
  if (slots >= 7) return 'Daily';
  return `${slots}× a week`;
}

/** "Dishes (2 of 3)" when a chore has several slots this week. */
export function slotLabel(item: ChoreItem): string {
  return item.slots > 1 ? `${item.slot} of ${item.slots}` : '';
}

export type AreaGroup = { area: string; items: ChoreItem[]; done: number };

/** Groups in the order areas first appear (the server sorts the board), keeping each chore's slots together. */
export function groupByArea(items: readonly ChoreItem[]): AreaGroup[] {
  const groups: AreaGroup[] = [];
  for (const item of items) {
    let group = groups.find((g) => g.area === item.area);
    if (!group) { group = { area: item.area, items: [], done: 0 }; groups.push(group); }
    group.items.push(item);
    if (item.doneAt) group.done += 1;
  }
  return groups;
}

export function partnerName(role: ChoreBoard['role']): string {
  return role === 'companion' ? 'Connor' : 'Izzy';
}

export function whoLabel(userId: string | null, board: Pick<ChoreBoard, 'me' | 'role'>): string {
  if (!userId) return '';
  return userId === board.me ? 'You' : partnerName(board.role);
}

export type CompleteResult = { xpAwarded: number; bonusXp: number; cleared: boolean; already: boolean };

export function parseComplete(raw: unknown): CompleteResult | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.ok !== true) return null;
  return { xpAwarded: num(r.xp_awarded), bonusXp: num(r.bonus_xp), cleared: r.cleared === true, already: r.already === true };
}

export function completeMessage(result: CompleteResult): string {
  if (result.already) return 'That one was already finished.';
  const base = `+${result.xpAwarded} XP`;
  if (result.bonusXp > 0) return `${base}, and +${result.bonusXp} XP for clearing the whole board!`;
  if (result.cleared) return `${base}. The board is cleared!`;
  return base;
}
