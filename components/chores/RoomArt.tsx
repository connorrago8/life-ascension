/** Small line illustrations for each room. Decorative only (aria-hidden). */
const STROKE = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export function roomKey(area: string): string {
  const a = area.toLowerCase();
  if (a.includes('kitchen')) return 'kitchen';
  if (a.includes('bath')) return 'bath';
  if (a.includes('bed')) return 'bedroom';
  if (a.includes('living')) return 'living';
  if (a.includes('laundry')) return 'laundry';
  if (a.includes('entry')) return 'entry';
  return 'home';
}

export function RoomArt({ area }: { area: string }) {
  const key = roomKey(area);
  return (
    <svg className="room-art" viewBox="0 0 72 52" aria-hidden="true" focusable="false" {...STROKE}>
      {key === 'kitchen' && <>
        <rect x="14" y="22" width="44" height="24" rx="3" />
        <circle cx="26" cy="30" r="4" /><circle cx="46" cy="30" r="4" />
        <path d="M22 40h28" />
        <path d="M24 22v-5h10v5M29 17v-4" />
        <path d="M44 22l4-8M50 22l2-6" />
      </>}
      {key === 'bath' && <>
        <path d="M8 26h56v6a12 12 0 0 1-12 12H20A12 12 0 0 1 8 32z" />
        <path d="M14 44l-2 4M58 44l2 4" />
        <path d="M16 26V14a6 6 0 0 1 12 0M22 20h0" />
        <path d="M44 10v2M50 8v2M56 12v2" />
      </>}
      {key === 'bedroom' && <>
        <path d="M8 44V12M8 34h56v10M64 34v-8a6 6 0 0 0-6-6H30v14" />
        <rect x="12" y="24" width="14" height="8" rx="3" />
        <path d="M8 44h56" />
        <path d="M50 8l1.5 3L55 12.5 51.5 14 50 17l-1.5-3L45 12.5 48.5 11z" />
      </>}
      {key === 'living' && <>
        <rect x="10" y="24" width="44" height="16" rx="4" />
        <path d="M10 28V20a4 4 0 0 1 4-4h36a4 4 0 0 1 4 4v8M16 40v5M48 40v5" />
        <path d="M62 44V18M56 18h12l-3-7h-6z" />
      </>}
      {key === 'laundry' && <>
        <rect x="16" y="6" width="40" height="40" rx="4" />
        <circle cx="36" cy="28" r="11" /><path d="M29 28a7 7 0 0 1 14 0" />
        <path d="M22 12h6M44 12h2" />
      </>}
      {key === 'entry' && <>
        <rect x="20" y="6" width="32" height="40" rx="3" />
        <circle cx="46" cy="28" r="2" />
        <path d="M12 48h48M26 40h20" />
      </>}
      {key === 'home' && <>
        <path d="M10 26L36 6l26 20M16 22v24h40V22" />
        <path d="M36 24l2.2 4.6L43 29.3l-3.5 3.4.9 4.8L36 35l-4.4 2.5.9-4.8-3.5-3.4 4.8-.7z" />
      </>}
    </svg>
  );
}
