/** Shapes and pure helpers for the weekly chore board. The database RPCs (chore_board, chore_claim,
 * chore_release, chore_complete, chore_undo, chore_thank) are the only place XP is decided; nothing here awards
 * anything, and nothing here is random. */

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
  /** I sent a thank-you heart on my partner's finished chore. */
  thankedByMe: boolean;
  /** My partner sent a thank-you heart on my finished chore. */
  thankedMe: boolean;
  /** I finished it and the undo window (same game day by default) is still open. */
  canUndo: boolean;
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
  roomClearXp: number;
  tagTeamXp: number;
  /** Consecutive cleared weeks. Display only: it never pays anything. */
  streakWeeks: number;
  tagTeam: { meToday: boolean; partnerToday: boolean; paidMe: boolean };
  lastWeek: { total: number; myDone: number; partnerDone: number; cleared: boolean };
};

export type ChoreState = 'open' | 'mine' | 'theirs' | 'done';
export type Person = 'connor' | 'izzy';

const num = (value: unknown, fallback = 0): number => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);
const idOrNull = (value: unknown): string | null => (typeof value === 'string' && value ? value : null);
const obj = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' ? (value as Record<string, unknown>) : {});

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
      thankedByMe: e.thanked_by_me === true,
      thankedMe: e.thanked_me === true,
      canUndo: e.can_undo === true,
    });
  }
  const streak = obj(r.streak);
  const tag = obj(r.tag_team);
  const last = obj(r.last_week);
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
    roomClearXp: num(r.room_clear_xp),
    tagTeamXp: num(r.tag_team_xp),
    streakWeeks: Math.max(0, num(streak.weeks)),
    tagTeam: { meToday: tag.me_today === true, partnerToday: tag.partner_today === true, paidMe: tag.paid_me === true },
    lastWeek: { total: num(last.total), myDone: num(last.my_done), partnerDone: num(last.partner_done), cleared: last.cleared === true },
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

/** "1 of 3" when a chore has several slots this week. */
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

export function myName(role: ChoreBoard['role']): string {
  return role === 'companion' ? 'Izzy' : 'Connor';
}

/** Connor is always the adventurer and Izzy the companion, so each person keeps one color on both phones. */
export function personOf(userId: string | null, board: Pick<ChoreBoard, 'me' | 'role'>): Person | null {
  if (!userId) return null;
  const mine = userId === board.me;
  return mine === (board.role === 'adventurer') ? 'connor' : 'izzy';
}

export function whoLabel(userId: string | null, board: Pick<ChoreBoard, 'me' | 'role'>): string {
  if (!userId) return '';
  return userId === board.me ? 'You' : partnerName(board.role);
}

export type RoomStats = {
  area: string;
  total: number;
  done: number;
  cleared: boolean;
  /** One entry per chore slot, in board order: who finished it, or null while open. */
  pips: (Person | null)[];
  open: number;
  /** Open chores someone has claimed. */
  held: number;
};

export function roomStats(items: readonly ChoreItem[], board: Pick<ChoreBoard, 'me' | 'role'>): RoomStats[] {
  return groupByArea(items).map((group) => {
    const pips = group.items.map((item) => (item.doneAt ? personOf(item.doneBy, board) : null));
    return {
      area: group.area,
      total: group.items.length,
      done: group.done,
      cleared: group.items.length > 0 && group.done === group.items.length,
      pips,
      open: group.items.length - group.done,
      held: group.items.filter((item) => !item.doneAt && item.claimedBy).length,
    };
  });
}

/** The room to show first: the first one that still has chores, else the first room. */
export function defaultRoom(stats: readonly RoomStats[]): string | null {
  return (stats.find((room) => !room.cleared) ?? stats[0])?.area ?? null;
}

export function streakLabel(weeks: number, clearedThisWeek: boolean): string {
  if (weeks <= 0) return 'Clear the board to start a streak';
  const base = weeks === 1 ? '1 week cleared' : `${weeks} weeks in a row`;
  return clearedThisWeek ? base : `${base} · keep it going`;
}

/** Friendly weekly line: both names, both counts, no ranking. Connor is always listed first. */
export function recapLine(board: Pick<ChoreBoard, 'role' | 'myDone' | 'partnerDone' | 'total'>): string {
  const connor = board.role === 'adventurer' ? board.myDone : board.partnerDone;
  const izzy = board.role === 'adventurer' ? board.partnerDone : board.myDone;
  return `Connor did ${connor}, Izzy did ${izzy}`;
}

export function lastWeekLine(board: Pick<ChoreBoard, 'role' | 'lastWeek'>): string | null {
  const { total, myDone, partnerDone, cleared } = board.lastWeek;
  if (total <= 0) return null;
  const connor = board.role === 'adventurer' ? myDone : partnerDone;
  const izzy = board.role === 'adventurer' ? partnerDone : myDone;
  return `Last week: Connor ${connor}, Izzy ${izzy}${cleared ? ', board cleared' : ' · a fresh start this week'}`;
}

export type CompleteResult = {
  xpAwarded: number; bonusXp: number; roomXp: number; tagXp: number; roomCleared: string | null; tagTeam: boolean;
  cleared: boolean; already: boolean;
};

export function parseComplete(raw: unknown): CompleteResult | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.ok !== true) return null;
  return {
    xpAwarded: num(r.xp_awarded), bonusXp: num(r.bonus_xp), roomXp: num(r.room_xp), tagXp: num(r.tag_xp),
    roomCleared: typeof r.room_cleared === 'string' ? r.room_cleared : null,
    tagTeam: r.tag_team === true, cleared: r.cleared === true, already: r.already === true,
  };
}

export function completeMessage(result: CompleteResult): string {
  if (result.already) return 'That one was already finished.';
  const parts = [`+${result.xpAwarded} XP`];
  if (result.roomXp > 0 && result.roomCleared) parts.push(`+${result.roomXp} XP room cleared: ${result.roomCleared}`);
  if (result.tagXp > 0) parts.push(`+${result.tagXp} XP tag team`);
  if (result.bonusXp > 0) parts.push(`+${result.bonusXp} XP for clearing the whole board!`);
  else if (result.cleared) parts.push('the board is cleared!');
  return parts.join(', ');
}

/** What the sparkle should celebrate for a finished chore. */
export type BurstLevel = 'sparkle' | 'room' | 'board';
export function burstLevel(result: CompleteResult): BurstLevel | null {
  if (result.already) return null;
  if (result.cleared) return 'board';
  if (result.roomCleared) return 'room';
  return 'sparkle';
}

export function undoMessage(reversedXp: number): string {
  return reversedXp > 0 ? `Undone. ${reversedXp} XP taken back from that chore.` : 'Undone.';
}
