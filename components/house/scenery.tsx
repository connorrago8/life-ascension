/** Scenery for Izzy's House: the dollhouse exterior, windows with curtains, placement sparkle and the Chicago sky. */
import type { ReactNode } from 'react';

export type Tod = 'dawn' | 'day' | 'dusk' | 'night';

/** Sky phase by Chicago clock hour. The house is a game surface, so this is cosmetic only. */
export function todForHour(hour: number): Tod {
  if (hour >= 5 && hour < 8) return 'dawn';
  if (hour >= 8 && hour < 17) return 'day';
  if (hour >= 17 && hour < 20) return 'dusk';
  return 'night';
}
export function chicagoHour(now: Date = new Date()): number {
  return Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hourCycle: 'h23' }).format(now)) % 24;
}

const L = '#5b3b4d';

export function SkyDecor({ tod }: { tod: Tod }) {
  return (
    <div className="ih-skydecor" aria-hidden="true" data-tod={tod}>
      <span className="ih-orb" />
      <span className="ih-cloud ih-cloud-a" /><span className="ih-cloud ih-cloud-b" /><span className="ih-cloud ih-cloud-c" />
      <span className="ih-twinkle t1" /><span className="ih-twinkle t2" /><span className="ih-twinkle t3" /><span className="ih-twinkle t4" /><span className="ih-twinkle t5" />
    </div>
  );
}

/** Shingled roof with a chimney, curling smoke and a glowing round attic window. */
export function Roof() {
  const rows: ReactNode[] = [];
  for (let r = 0; r < 5; r += 1) for (let c = 0; c < 18; c += 1) {
    const y = 26 + r * 11, x = 10 + c * 19 + (r % 2 ? 9 : 0);
    if (x + 10 < 180 - (84 - y) * 1.9 || x - 10 > 180 + (84 - y) * 1.9) continue;
    rows.push(<path key={r + '-' + c} d={'M' + (x - 9) + ' ' + y + 'q9 14 18 0'} fill={r % 2 ? '#ff9ccb' : '#ffa8d1'} stroke="#b9487f" strokeWidth={0.9} />);
  }
  return (
    <div className="ih-roof" aria-hidden="true">
      <svg viewBox="0 0 360 96" preserveAspectRatio="none">
        <rect x={252} y={8} width={26} height={44} rx={3} fill="#c8688f" stroke={L} strokeWidth={1.4} />
        <rect x={248} y={4} width={34} height={9} rx={3} fill="#e07aa4" stroke={L} strokeWidth={1.4} />
        <path d="M180 8L350 88H10Z" fill="#ffb3d6" stroke={L} strokeWidth={1.6} strokeLinejoin="round" />
        <clipPath id="ih-roof-clip"><path d="M180 8L350 88H10Z" /></clipPath>
        <g clipPath="url(#ih-roof-clip)">{rows}</g>
        <path d="M180 8L350 88H10Z" fill="none" stroke={L} strokeWidth={1.6} strokeLinejoin="round" />
        <path d="M4 90H356" stroke={L} strokeWidth={5} strokeLinecap="round" /><path d="M4 90H356" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" />
        <path d="M120 60l10 -8M210 40l8 -7" stroke="#fff" strokeWidth={2} opacity={0.5} strokeLinecap="round" />
      </svg>
      <span className="ih-attic" />
      <span className="ih-smoke s1" /><span className="ih-smoke s2" /><span className="ih-smoke s3" />
    </div>
  );
}

/** Ground-floor face of the house: front door with a wreath, shuttered windows and flower boxes. */
export function Facade() {
  return (
    <div className="ih-facade" aria-hidden="true">
      <svg viewBox="0 0 360 76" preserveAspectRatio="none">
        <rect x={0} y={0} width={360} height={76} fill="#ffdbe9" />
        <rect x={0} y={0} width={360} height={6} fill="#fff6fb" /><path d="M0 6H360" stroke={L} strokeWidth={1.4} />
        {Array.from({ length: 18 }, (_, i) => <path key={i} d={'M' + (i * 20 + 10) + ' 8V76'} stroke="#f7bfd6" strokeWidth={1} />)}
        {[24, 262].map((x) => <g key={x}>
          <rect x={x - 6} y={14} width={8} height={32} rx={2} fill="#bfeedd" stroke={L} strokeWidth={1.2} /><rect x={x + 62} y={14} width={8} height={32} rx={2} fill="#bfeedd" stroke={L} strokeWidth={1.2} />
          <rect x={x + 2} y={14} width={60} height={32} rx={4} fill="#bfe3ff" stroke={L} strokeWidth={1.4} />
          <path d={'M' + (x + 32) + ' 14V46M' + (x + 2) + ' 30H' + (x + 62)} stroke="#fff" strokeWidth={2.4} />
          <path d={'M' + (x + 8) + ' 20l10 -3' } stroke="#fff" strokeWidth={2} strokeLinecap="round" opacity={0.8} />
          <rect x={x - 2} y={46} width={68} height={8} rx={2} fill="#c98a5a" stroke={L} strokeWidth={1.2} />
          {[0, 1, 2, 3, 4, 5].map((i) => <circle key={i} cx={x + 6 + i * 11} cy={45} r={4} fill={['#ff8fc0', '#ffe58a', '#ffffff', '#c9a8ff', '#ff8fc0', '#ffe58a'][i]} stroke={L} strokeWidth={0.8} />)}
        </g>)}
        <path d="M150 76V34q0 -24 30 -24t30 24V76Z" fill="#ff8fc0" stroke={L} strokeWidth={1.6} />
        <path d="M158 76V36q0 -18 22 -18t22 18V76Z" fill="#ff9fcb" stroke="#b9487f" strokeWidth={1} />
        <path d="M180 18V76M158 48H202" stroke="#b9487f" strokeWidth={1} />
        <circle cx={194} cy={52} r={2.8} fill="#f2c14e" stroke={L} strokeWidth={1} />
        <circle cx={180} cy={30} r={9} fill="none" stroke="#5fb27e" strokeWidth={4} /><circle cx={176} cy={23} r={2.2} fill="#ff6f9d" /><circle cx={185} cy={36} r={2.2} fill="#ffe58a" />
        <rect x={140} y={70} width={80} height={6} rx={2} fill="#e8c9a8" stroke={L} strokeWidth={1.2} />
        {[132, 228].map((x) => <g key={x}><rect x={x - 4} y={24} width={8} height={14} rx={3} fill="#ffe9a8" stroke={L} strokeWidth={1.2} /><rect x={x - 6} y={22} width={12} height={3} rx={1} fill="#c98a5a" /></g>)}
      </svg>
    </div>
  );
}

/** Garden strip: lawn, round bushes, flowers and a little picket fence. */
export function Garden() {
  const flowers = [[14, 20], [58, 26], [104, 18], [250, 24], [296, 18], [338, 26]];
  return (
    <div className="ih-garden" aria-hidden="true">
      <svg viewBox="0 0 360 46" preserveAspectRatio="none">
        <rect x={0} y={10} width={360} height={36} fill="#8fd3a3" />
        <path d="M0 14q30 -8 60 0t60 0t60 0t60 0t60 0t60 0V46H0Z" fill="#a6e3b5" />
        <path d="M172 14V46H188V14Z" fill="#f1dcc0" stroke={L} strokeWidth={0.8} opacity={0.0} />
        <path d="M150 12h60l8 34H142Z" fill="#f4e2c8" stroke={L} strokeWidth={1.1} strokeLinejoin="round" />
        {[40, 84, 276, 320].map((x, i) => <g key={x}><circle cx={x} cy={14} r={11 + (i % 2) * 2} fill="#6ec48d" stroke={L} strokeWidth={1.2} /><circle cx={x - 4} cy={10} r={3.2} fill="#b6f0c8" opacity={0.8} /></g>)}
        {flowers.map(([x, y], i) => <g key={i}><path d={'M' + x + ' ' + (y + 6) + 'v8'} stroke="#4d9a6a" strokeWidth={1.4} /><circle cx={x} cy={y} r={3.6} fill={['#ff8fc0', '#ffe58a', '#ffffff', '#c9a8ff'][i % 4]} stroke={L} strokeWidth={0.9} /><circle cx={x} cy={y} r={1.2} fill="#f2c14e" /></g>)}
        {Array.from({ length: 6 }, (_, i) => <path key={i} d={'M' + (4 + i * 10) + ' 40V22l4 -4l4 4V40Z'} fill="#fff" stroke={L} strokeWidth={0.8} />)}
        {Array.from({ length: 6 }, (_, i) => <path key={'r' + i} d={'M' + (296 + i * 10) + ' 40V22l4 -4l4 4V40Z'} fill="#fff" stroke={L} strokeWidth={0.8} />)}
        <path d="M2 28H62M296 28H358" stroke={L} strokeWidth={0.9} />
      </svg>
    </div>
  );
}

/** A window with a valance and tied-back curtains, sized to one wall cell. */
export function WindowArt() {
  return (
    <svg viewBox="0 0 40 40" preserveAspectRatio="none" aria-hidden="true">
      <rect x={9} y={8} width={22} height={24} rx={2.5} fill="#cfeaff" stroke={L} strokeWidth={1.3} />
      <path d="M9 22q6 -8 22 -2V8H9Z" fill="#fff" opacity={0.45} />
      <path d="M20 8V32M9 20H31" stroke="#fff" strokeWidth={2} />
      <circle cx={25} cy={14} r={2.6} fill="#fff6c8" opacity={0.95} />
      <rect x={6} y={31} width={28} height={3.4} rx={1.5} fill="#fff6fb" stroke={L} strokeWidth={1.1} />
      <path d="M4 5H36q0 5 -4 5H8Q4 10 4 5Z" fill="#ff9fcb" stroke={L} strokeWidth={1.2} />
      <path d="M5 8Q11 12 12 22T9 36H4Q7 22 5 8Z" fill="#ffc2dc" stroke={L} strokeWidth={1.1} />
      <path d="M35 8Q29 12 28 22T31 36H36Q33 22 35 8Z" fill="#ffc2dc" stroke={L} strokeWidth={1.1} />
      <path d="M5 22Q9 24 12 22M35 22Q31 24 28 22" stroke="#e0609d" strokeWidth={1.6} fill="none" />
    </svg>
  );
}

/** A little burst where something was just placed. Reduced motion shows one still star instead (see house.css). */
export function Sparkle({ cx, cy, stamp }: { cx: number; cy: number; stamp: number }) {
  return (
    <span className="ih-sparkle" key={stamp} style={{ left: cx + '%', top: cy + '%' }} aria-hidden="true">
      <b className="ih-star-still">✦</b>
      {[0, 60, 120, 180, 240, 300].map((a) => <i key={a} style={{ ['--a' as string]: a + 'deg' }} />)}
    </span>
  );
}
