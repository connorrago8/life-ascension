export const NUTRITION_IDEMPOTENCY_STORAGE_KEY = 'nutrition.idempotency.v1';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type KeyStore = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export function loadIdempotencyMap(store: KeyStore): Record<string, string> {
  try {
    const raw = store.getItem(NUTRITION_IDEMPOTENCY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const saved: Record<string, string> = {};
    for (const [slot, value] of Object.entries(parsed)) {
      if (typeof value === 'string' && UUID.test(value)) saved[slot] = value;
    }
    return saved;
  } catch {
    return {};
  }
}

/** Reuse the stored key for this slot, including after the page is reloaded. */
export function idempotencyKeyFor(store: KeyStore, slot: string, create: () => string): string {
  const saved = loadIdempotencyMap(store);
  const existing = saved[slot];
  if (existing) return existing;
  const created = create();
  saved[slot] = created;
  store.setItem(NUTRITION_IDEMPOTENCY_STORAGE_KEY, JSON.stringify(saved));
  return created;
}

export function forgetIdempotencyKey(store: KeyStore, slot: string): void {
  const saved = loadIdempotencyMap(store);
  delete saved[slot];
  store.setItem(NUTRITION_IDEMPOTENCY_STORAGE_KEY, JSON.stringify(saved));
}

export function sessionIdempotencyStore(): KeyStore | null {
  if (typeof sessionStorage === 'undefined') return null;
  return sessionStorage;
}

/** Drop the confirmed draft and leave every other draft on screen. */
export function draftsAfterConfirm<T>(drafts: readonly T[], savedIndex: number): T[] {
  return drafts.filter((_, index) => index !== savedIndex);
}
