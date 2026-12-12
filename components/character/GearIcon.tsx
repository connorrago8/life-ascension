import type { GearSlotKey } from '../../lib/gearSlots';

/** One stroke weight and one 24px grid so the six slots read as a set. Generic shapes only. */
const PATHS: Record<GearSlotKey, React.ReactNode> = {
  headwear: (<><path d="M4.5 19v-6a7.5 7.5 0 0 1 15 0v6z" /><path d="M8.5 19v-4.5a3.5 3.5 0 0 1 7 0V19" /></>),
  armor: (<><path d="M8.5 3.5 3 6.5l2 5 3-1V20.5h8V10.5l3 1 2-5-5.5-3a3.5 3.5 0 0 1-7 0z" /></>),
  weapon: (<><path d="M20.5 3.5 14 4 5.5 12.5l6 6L20 10z" /><path d="M7.5 14.5 3.5 18.5M9 20l-3-3" /></>),
  shield: (<><path d="M12 3 4.5 6v6c0 4.7 3.2 7.6 7.5 9 4.3-1.4 7.5-4.3 7.5-9V6z" /><path d="M12 8v7M9 11.5h6" /></>),
  cloak: (<><path d="M9 4h6l4.5 15.5h-15z" /><path d="M9 4c0 2.2 6 2.2 6 0" /><circle cx="12" cy="8.2" r="1" /></>),
  companion: (<><path d="m12 3 2.3 5.7L20 11l-5.7 2.3L12 19l-2.3-5.7L4 11l5.7-2.3z" /><path d="M18.5 3.5v3M17 5h3" /></>),
};

export function GearIcon({ slot }: { slot: GearSlotKey }) {
  return (
    <svg className="char-gear-icon" viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" focusable="false"
      fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {PATHS[slot]}
    </svg>
  );
}

export function LockBadge() {
  return (
    <svg className="char-gear-lock" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
      <path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <rect x="3" y="7" width="10" height="7" rx="1.5" fill="currentColor" />
    </svg>
  );
}
