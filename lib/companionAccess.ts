/** Who is using the app, decided only from companion_state. Cosmetic routing, not XP. */

export type SessionRole = 'companion' | 'adventurer' | 'signed-out';

export type CompanionBondView = {
  role?: string | null;
  status?: string | null;
} | null;

export function roleFromCompanionState(input: {
  signedIn: boolean;
  bond?: CompanionBondView;
} | null | undefined): SessionRole {
  if (!input?.signedIn) return 'signed-out';
  if (input.bond?.status === 'active' && input.bond.role === 'companion') return 'companion';
  return 'adventurer';
}

/** One primary nav. Play stays off this list. House is her decorating game; History is how she returns to a log. */
export const COMPANION_NAV = [
  { id: 'home', href: '/', label: 'Home' },
  { id: 'quests', href: '/quests', label: 'Quests' },
  { id: 'character', href: '/character', label: 'Character' },
  { id: 'house', href: '/house', label: 'House' },
  { id: 'izzy', href: '/izzy', label: 'Together' },
  { id: 'history', href: '/more/history', label: 'History' },
] as const;

/** Connor's private surfaces. Companion UI redirects these home. RLS is unchanged. */
export const COMPANION_HIDDEN_ROUTES = [
  '/health',
  '/finance',
  '/specialists',
  '/settings/api-keys',
  '/settings/apple-health',
  '/settings/wellness',
] as const;

export const COMPANION_HIDDEN_TRACKS = ['health', 'finance', 'pharmacy'] as const;

export function companionTrackVisible(role: SessionRole, categoryId: string): boolean {
  if (role !== 'companion') return true;
  return !(COMPANION_HIDDEN_TRACKS as readonly string[]).includes(categoryId);
}

export function companionLeaves(pathname: string, role: SessionRole): boolean {
  if (role !== 'companion') return false;
  return COMPANION_HIDDEN_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`));
}

export function visibleMoreHrefs(role: SessionRole, hrefs: readonly string[]): string[] {
  if (role !== 'companion') return [...hrefs];
  return hrefs.filter((href) => !companionLeaves(href, role));
}

export type ActivityReceipt = { xpAwarded: number; already: boolean };

export const COMPANION_LOG_RECEIPT_KEY = 'la.companion-log-receipt';

/** Companion returns home with the award. Every other session keeps the history destination. */
export function postLogPath(role: SessionRole): string {
  return role === 'companion' ? '/' : '/more/history';
}

export function activityReceiptMessage(receipt: ActivityReceipt): string {
  if (receipt.already) return 'Already logged for this game day.';
  const xp = Number.isFinite(receipt.xpAwarded) && receipt.xpAwarded > 0 ? Math.round(receipt.xpAwarded) : 0;
  return `This activity earned ${xp} XP.`;
}

export const IZZY_TUTORIAL_STORAGE_KEY = 'life-ascension-tutorial-izzy';

/** Same once-only flag the relationship page already writes. A database stamp or the stored user id counts as seen. */
export function izzyTutorialAlreadySeen(userId: string, storedUserId: string | null, dbSeenAt: string | null | undefined): boolean {
  return Boolean(dbSeenAt) || storedUserId === userId;
}

const LEGACY_EXACT: Record<string, string> = {
  '/companion/home': '/',
  '/companion/quests': '/quests',
  '/companion/character': '/character',
  '/companion/rewards': '/more/rewards',
  '/companion/history': '/more/history',
  '/companion/log': '/log',
};

/** Old companion and together URLs resolve to the shared homes. Invite codes stay on the relationship page. */
export function legacyDestination(pathname: string, search = ''): string | null {
  if (pathname === '/play/crypt' || pathname.startsWith('/play/crypt/')) return null;
  if (pathname === '/together' || pathname.startsWith('/together/')) return '/izzy';
  if (pathname === '/companion' || pathname === '/more/relationship') {
    const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
    const invite = params.get('invite')?.trim() ?? '';
    return /^[0-9a-f]{8,64}$/i.test(invite)
      ? `/izzy?invite=${encodeURIComponent(invite.toLowerCase())}`
      : '/izzy';
  }
  if (LEGACY_EXACT[pathname]) return LEGACY_EXACT[pathname];
  if (pathname.startsWith('/companion/')) return '/more';
  return null;
}

export function isCompanionOnlyPath(pathname: string): boolean {
  return legacyDestination(pathname) !== null && (pathname === '/companion' || pathname.startsWith('/companion/'));
}

/** Adventurer surfaces companions now share, except Play which is softened in the hub. */
export function isAdventurerPath(pathname: string): boolean {
  if (pathname === '/') return true;
  return ['/quests', '/play', '/character', '/more', '/health', '/finance', '/izzy', '/settings', '/log'].some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function companionRedirect(pathname: string, role: SessionRole, search = ''): string | null {
  if (companionLeaves(pathname, role)) return '/';
  return legacyDestination(pathname, search);
}

export function draftSourceLabel(source: unknown): 'AI organized' | 'Basic draft' | null {
  if (source === 'model') return 'AI organized';
  if (source === 'fallback') return 'Basic draft';
  return null;
}

type RoleCache = { userId: string; mode: Exclude<SessionRole, 'signed-out'> };
let roleCache: RoleCache | null = null;

export function readCompanionRoleCache(): RoleCache | null {
  return roleCache;
}

export function writeCompanionRoleCache(next: RoleCache | null): void {
  roleCache = next;
}

export function clearCompanionRoleCache(): void {
  roleCache = null;
}
