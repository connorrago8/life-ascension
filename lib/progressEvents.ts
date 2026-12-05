export const PROGRESS_EVENT = 'la:progress';

/** Dispatch after a server-confirmed XP award. Display only. */
export function announceProgress(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(PROGRESS_EVENT));
}
