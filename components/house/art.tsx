/** Original, hand-drawn SVG art for Izzy's House. Soft pastel palette, warm outlines, no outside assets.
 * Every piece is drawn to fill its own footprint: 40 units per grid cell, so a 2x1 sofa is 80x40. */
import type { CSSProperties, ReactNode } from 'react';

const L = '#5b3b4d';      // warm plum outline
const SW = 1.3;
const P = { pink: '#ffb3d1', rose: '#ff8fc0', deep: '#e0609d', cream: '#fff3e3', sand: '#f3dcc0', wood: '#d9a06b', woodD: '#b57a47',
  mint: '#bfeedd', mintD: '#7fcfb4', lav: '#d4c2ff', lavD: '#a98bf0', sky: '#bfe3ff', skyD: '#7fb9ee', butter: '#ffe7a3', gold: '#f2c14e', sage: '#9fd6b0', sageD: '#5fb27e', white: '#ffffff', ink: '#3a2a38' };

type Q = { W: number; H: number };
const Shadow = ({ W, H }: Q) => <ellipse cx={W / 2} cy={H - 2.5} rx={W * 0.44} ry={3} fill="#2a1a28" opacity={0.2} />;
type R = { x: number; y: number; w: number; h: number; r?: number; f: string; o?: boolean; op?: number };
const Rect = ({ x, y, w, h, r = 3, f, o = true, op }: R) => <rect x={x} y={y} width={Math.max(0, w)} height={Math.max(0, h)} rx={r} fill={f} opacity={op} stroke={o ? L : 'none'} strokeWidth={SW} strokeLinejoin="round" />;
const Hi = ({ x, y, w, h, r = 2 }: Omit<R, 'f'>) => <rect x={x} y={y} width={Math.max(0, w)} height={Math.max(0, h)} rx={r} fill="#fff" opacity={0.42} />;
const Sd = ({ x, y, w, h, r = 2 }: Omit<R, 'f'>) => <rect x={x} y={y} width={Math.max(0, w)} height={Math.max(0, h)} rx={r} fill="#5b2a45" opacity={0.14} />;
const Dot = ({ x, y, r, f, o = true }: { x: number; y: number; r: number; f: string; o?: boolean }) => <circle cx={x} cy={y} r={r} fill={f} stroke={o ? L : 'none'} strokeWidth={o ? 1 : 0} />;
const Leaf = ({ x, y, rot, s = 1, f = P.sage, d = P.sageD }: { x: number; y: number; rot: number; s?: number; f?: string; d?: string }) => (
  <g transform={'translate(' + x + ' ' + y + ') rotate(' + rot + ') scale(' + s + ')'}>
    <path d="M0 0C-7 -6 -6 -17 0 -22C6 -17 7 -6 0 0Z" fill={f} stroke={L} strokeWidth={1} strokeLinejoin="round" />
    <path d="M0 -2V-19" stroke={d} strokeWidth={1} />
  </g>
);
const Flame = ({ x, y }: { x: number; y: number }) => <g><path d={'M' + x + ' ' + (y - 7) + 'C' + (x + 3.5) + ' ' + (y - 3) + ' ' + (x + 2.5) + ' ' + y + ' ' + x + ' ' + y + 'C' + (x - 2.5) + ' ' + y + ' ' + (x - 3.5) + ' ' + (y - 3) + ' ' + x + ' ' + (y - 7) + 'Z'} fill="#ffb347" stroke="#e8801f" strokeWidth={0.7} /><circle cx={x} cy={y - 2} r={1.1} fill="#fff3b0" /></g>;
const Heart = ({ x, y, s = 1, f = P.rose }: { x: number; y: number; s?: number; f?: string }) => <path transform={'translate(' + x + ' ' + y + ') scale(' + s + ')'} d="M0 3C-6 -2 -3 -6 0 -2.5C3 -6 6 -2 0 3Z" fill={f} />;

/* ---------- bedroom ---------- */
const bed = (W: number, H: number, canopy: boolean): ReactNode => {
  const blanket = canopy ? '#f7d6ff' : P.lav, stripe = canopy ? P.gold : P.lavD;
  return <>
    <Shadow W={W} H={H} />
    {canopy && <><Rect x={3} y={2} w={5} h={H - 8} r={2} f={P.gold} /><Rect x={W - 8} y={2} w={5} h={H - 8} r={2} f={P.gold} />
      <path d={'M4 4C' + W * 0.3 + ' 16 ' + W * 0.35 + ' 3 ' + W / 2 + ' 10C' + W * 0.65 + ' 3 ' + W * 0.7 + ' 16 ' + (W - 4) + ' 4V' + H * 0.4 + 'C' + W * 0.8 + ' ' + (H * 0.32) + ' ' + W * 0.2 + ' ' + (H * 0.32) + ' 4 ' + H * 0.4 + 'Z'} fill="#fff0f8" stroke={L} strokeWidth={SW} opacity={0.92} />
      <Dot x={4} y={5} r={3} f={P.gold} /><Dot x={W - 4} y={5} r={3} f={P.gold} /></>}
    <Rect x={6} y={H * 0.26} w={W - 12} h={H * 0.22} r={7} f={canopy ? P.deep : P.woodD} />
    <Hi x={10} y={H * 0.27} w={W - 20} h={4} />
    <Rect x={10} y={H * 0.33} w={(W - 28) / 2} h={H * 0.17} r={6} f={P.white} />
    <Rect x={W / 2 + 4} y={H * 0.33} w={(W - 28) / 2} h={H * 0.17} r={6} f={P.cream} />
    <Rect x={4} y={H * 0.46} w={W - 8} h={H * 0.4} r={6} f={blanket} />
    <Rect x={4} y={H * 0.46} w={W - 8} h={H * 0.1} r={5} f={P.white} />
    <Hi x={8} y={H * 0.58} w={W - 16} h={4} />
    <path d={'M8 ' + H * 0.72 + 'H' + (W - 8)} stroke={stripe} strokeWidth={3} strokeLinecap="round" strokeDasharray="1 7" />
    <Heart x={W / 2} y={H * 0.66} s={1.6} f={canopy ? P.gold : P.rose} />
    <Rect x={5} y={H * 0.84} w={6} h={H * 0.1} r={2} f={P.woodD} /><Rect x={W - 11} y={H * 0.84} w={6} h={H * 0.1} r={2} f={P.woodD} />
  </>;
};
const nightstand = (W: number, H: number): ReactNode => <>
  <Shadow W={W} H={H} />
  <Rect x={6} y={H * 0.12} w={W - 12} h={H * 0.2} r={5} f={P.cream} /><path d={'M13 ' + H * 0.12 + 'C13 3 ' + (W - 13) + ' 3 ' + (W - 13) + ' ' + H * 0.12 + 'Z'} fill={P.pink} stroke={L} strokeWidth={1} />
  <Rect x={W / 2 - 1} y={H * 0.2} w={2} h={H * 0.14} r={1} f={P.gold} o={false} />
  <Rect x={7} y={H * 0.34} w={W - 14} h={H * 0.5} r={3} f={P.wood} />
  <Hi x={9} y={H * 0.36} w={W - 18} h={3} />
  <Rect x={10} y={H * 0.42} w={W - 20} h={H * 0.18} r={2} f={P.woodD} op={0.55} o={false} /><Dot x={W / 2} y={H * 0.51} r={1.7} f={P.gold} />
  <Rect x={10} y={H * 0.84} w={4} h={H * 0.1} r={1} f={P.woodD} /><Rect x={W - 14} y={H * 0.84} w={4} h={H * 0.1} r={1} f={P.woodD} />
</>;
const vanity = (W: number, H: number): ReactNode => <>
  <Shadow W={W} H={H} />
  <path d={'M' + W * 0.3 + ' ' + H * 0.4 + 'V' + H * 0.1 + 'C' + W * 0.3 + ' -1 ' + W * 0.7 + ' -1 ' + W * 0.7 + ' ' + H * 0.1 + 'V' + H * 0.4 + 'Z'} fill="#dff1ff" stroke={L} strokeWidth={SW} />
  <path d={'M' + W * 0.36 + ' ' + H * 0.3 + 'L' + W * 0.44 + ' ' + H * 0.14} stroke="#fff" strokeWidth={1.6} strokeLinecap="round" />
  <Rect x={4} y={H * 0.4} w={W - 8} h={7} r={3} f={P.cream} />
  <Rect x={7} y={H * 0.4 + 7} w={W * 0.5} h={H * 0.4} r={3} f={P.pink} /><Rect x={W * 0.6} y={H * 0.4 + 7} w={W * 0.3} h={H * 0.4} r={3} f={P.pink} />
  <Dot x={W * 0.3} y={H * 0.62} r={1.8} f={P.gold} /><Dot x={W * 0.75} y={H * 0.62} r={1.8} f={P.gold} />
  <Dot x={W * 0.14} y={H * 0.36} r={3} f={P.lav} /><Rect x={W * 0.78} y={H * 0.3} w={5} h={H * 0.1} r={2} f={P.rose} />
  <Rect x={9} y={H * 0.88} w={4} h={H * 0.08} r={1} f={P.woodD} /><Rect x={W - 13} y={H * 0.88} w={4} h={H * 0.08} r={1} f={P.woodD} />
</>;

/* ---------- seating ---------- */
const sofa = (W: number, H: number, c: string, d: string, o: { tufts?: boolean; cloud?: boolean; legs?: string }): ReactNode => {
  const arm = Math.min(14, W * 0.16);
  return <>
    <Shadow W={W} H={H} />
    {o.cloud ? <>
      <ellipse cx={W * 0.2} cy={H * 0.5} rx={W * 0.18} ry={H * 0.34} fill={c} stroke={L} strokeWidth={SW} />
      <ellipse cx={W * 0.5} cy={H * 0.38} rx={W * 0.22} ry={H * 0.3} fill={c} stroke={L} strokeWidth={SW} />
      <ellipse cx={W * 0.8} cy={H * 0.5} rx={W * 0.18} ry={H * 0.34} fill={c} stroke={L} strokeWidth={SW} />
      <Rect x={W * 0.1} y={H * 0.5} w={W * 0.8} h={H * 0.34} r={10} f={c} />
      <ellipse cx={W * 0.36} cy={H * 0.3} rx={W * 0.08} ry={3} fill="#fff" opacity={0.8} />
    </> : <>
      <Rect x={3} y={H * 0.18} w={W - 6} h={H * 0.5} r={9} f={d} />
      <Rect x={1} y={H * 0.36} w={arm} h={H * 0.46} r={7} f={c} /><Rect x={W - arm - 1} y={H * 0.36} w={arm} h={H * 0.46} r={7} f={c} />
      <Rect x={arm + 1} y={H * 0.46} w={(W - 2 * arm - 2) / 2 - 0.5} h={H * 0.34} r={6} f={c} />
      <Rect x={W / 2 + 0.5} y={H * 0.46} w={(W - 2 * arm - 2) / 2 - 0.5} h={H * 0.34} r={6} f={c} />
      <Hi x={arm + 4} y={H * 0.49} w={(W - 2 * arm) / 2 - 8} h={3} />
      <Hi x={W / 2 + 4} y={H * 0.49} w={(W - 2 * arm) / 2 - 8} h={3} />
      {o.tufts && [0.28, 0.5, 0.72].map((p) => <g key={p}><Dot x={W * p} y={H * 0.33} r={2} f={P.gold} /></g>)}
    </>}
    <Rect x={W * 0.06} y={H * 0.28} w={Math.min(14, W * 0.2)} h={Math.min(14, W * 0.2)} r={4} f={P.butter} />
    <Heart x={W * 0.06 + Math.min(7, W * 0.1)} y={H * 0.28 + Math.min(7, W * 0.1)} s={0.9} f={P.rose} />
    {!o.cloud && <><Rect x={4} y={H * 0.84} w={4} h={H * 0.12} r={1} f={o.legs ?? P.woodD} /><Rect x={W - 8} y={H * 0.84} w={4} h={H * 0.12} r={1} f={o.legs ?? P.woodD} /></>}
  </>;
};
const armchair = (W: number, H: number): ReactNode => <>
  <Shadow W={W} H={H} />
  <Rect x={7} y={H * 0.1} w={W - 14} h={H * 0.5} r={11} f={P.mintD} />
  <Rect x={2} y={H * 0.4} w={9} h={H * 0.46} r={5} f={P.mint} /><Rect x={W - 11} y={H * 0.4} w={9} h={H * 0.46} r={5} f={P.mint} />
  <Rect x={10} y={H * 0.5} w={W - 20} h={H * 0.3} r={6} f={P.mint} /><Hi x={13} y={H * 0.52} w={W - 26} h={3} />
  <Rect x={W * 0.4} y={H * 0.2} w={11} h={11} r={4} f={P.butter} />
  <Rect x={7} y={H * 0.86} w={4} h={H * 0.1} r={1} f={P.woodD} /><Rect x={W - 11} y={H * 0.86} w={4} h={H * 0.1} r={1} f={P.woodD} />
</>;
const stool = (W: number, H: number): ReactNode => <>
  <Shadow W={W} H={H} />
  <path d={'M' + W * 0.3 + ' ' + H * 0.5 + 'L' + W * 0.22 + ' ' + (H - 4) + 'M' + W * 0.7 + ' ' + H * 0.5 + 'L' + W * 0.78 + ' ' + (H - 4) + 'M' + W / 2 + ' ' + H * 0.55 + 'V' + (H - 4)} stroke={L} strokeWidth={3.2} strokeLinecap="round" />
  <path d={'M' + W * 0.3 + ' ' + H * 0.5 + 'L' + W * 0.22 + ' ' + (H - 4) + 'M' + W * 0.7 + ' ' + H * 0.5 + 'L' + W * 0.78 + ' ' + (H - 4) + 'M' + W / 2 + ' ' + H * 0.55 + 'V' + (H - 4)} stroke={P.wood} strokeWidth={1.8} strokeLinecap="round" />
  <ellipse cx={W / 2} cy={H * 0.42} rx={W * 0.34} ry={H * 0.15} fill={P.butter} stroke={L} strokeWidth={SW} />
  <ellipse cx={W / 2} cy={H * 0.38} rx={W * 0.24} ry={H * 0.07} fill="#fff" opacity={0.5} />
</>;
const bench = (W: number, H: number): ReactNode => <>
  <Shadow W={W} H={H} />
  <Rect x={3} y={H * 0.3} w={W - 6} h={H * 0.28} r={8} f={P.pink} /><Hi x={9} y={H * 0.33} w={W - 18} h={3} />
  <Rect x={5} y={H * 0.58} w={W - 10} h={5} r={2} f={P.wood} />
  <Rect x={9} y={H * 0.62} w={5} h={H * 0.3} r={1} f={P.woodD} /><Rect x={W - 14} y={H * 0.62} w={5} h={H * 0.3} r={1} f={P.woodD} />
  <Rect x={W * 0.32} y={H * 0.66} w={W * 0.36} h={H * 0.26} r={4} f={P.sand} />
  <path d={'M' + W * 0.36 + ' ' + H * 0.72 + 'H' + W * 0.64 + 'M' + W * 0.36 + ' ' + H * 0.8 + 'H' + W * 0.64} stroke={P.woodD} strokeWidth={1} />
  <Rect x={W * 0.1} y={H * 0.14} w={13} h={13} r={4} f={P.lav} />
</>;

/* ---------- tables ---------- */
const table = (W: number, H: number, top: string, leg: string, extra?: ReactNode): ReactNode => <>
  <Shadow W={W} H={H} />
  <Rect x={W * 0.12} y={H * 0.5} w={5} h={H * 0.44} r={1} f={leg} /><Rect x={W - W * 0.12 - 5} y={H * 0.5} w={5} h={H * 0.44} r={1} f={leg} />
  <Rect x={2} y={H * 0.42} w={W - 4} h={H * 0.16} r={5} f={top} /><Hi x={6} y={H * 0.44} w={W - 12} h={3} />
  {extra}
</>;
const coffee = (W: number, H: number) => table(W, H, P.wood, P.woodD, <>
  <Rect x={W * 0.2} y={H * 0.28} w={W * 0.34} h={H * 0.14} r={2} f={P.lav} /><Rect x={W * 0.22} y={H * 0.2} w={W * 0.3} h={H * 0.1} r={2} f={P.pink} />
  <Rect x={W * 0.64} y={H * 0.24} w={W * 0.16} h={H * 0.19} r={3} f={P.white} /><path d={'M' + W * 0.8 + ' ' + H * 0.3 + 'q4 2 0 6'} stroke={L} fill="none" strokeWidth={1} />
</>);
const kTable = (W: number, H: number) => table(W, H, '#fff', P.woodD, <>
  <path d={'M3 ' + H * 0.43 + 'H' + (W - 3) + 'V' + H * 0.72 + 'L' + (W - 8) + ' ' + H * 0.68 + 'L' + W * 0.8 + ' ' + H * 0.74 + 'L' + W * 0.62 + ' ' + H * 0.68 + 'L' + W * 0.45 + ' ' + H * 0.74 + 'L' + W * 0.3 + ' ' + H * 0.68 + 'L' + W * 0.15 + ' ' + H * 0.74 + 'L' + 8 + ' ' + H * 0.68 + 'L3 ' + H * 0.72 + 'Z'} fill="#ffd6e6" stroke={L} strokeWidth={1} />
  <path d={'M5 ' + H * 0.5 + 'H' + (W - 5) + 'M5 ' + H * 0.58 + 'H' + (W - 5)} stroke="#fff" strokeWidth={2} opacity={0.7} />
  <ellipse cx={W * 0.3} cy={H * 0.4} rx={9} ry={2.5} fill={P.white} stroke={L} strokeWidth={1} /><Dot x={W * 0.3} y={H * 0.33} r={4.5} f="#ff7a7a" /><path d={'M' + W * 0.3 + ' ' + H * 0.28 + 'v-3'} stroke={P.sageD} strokeWidth={1.4} />
  <Rect x={W * 0.62} y={H * 0.2} w={8} h={H * 0.22} r={3} f={P.sky} /><Dot x={W * 0.62 + 4} y={H * 0.16} r={4} f={P.pink} /><Dot x={W * 0.62 + 8} y={H * 0.12} r={3} f={P.butter} />
</>);
const foldTable = (W: number, H: number) => table(W, H, P.white, P.lavD, <>
  <Rect x={W * 0.1} y={H * 0.22} w={W * 0.26} h={H * 0.2} r={3} f={P.pink} /><path d={'M' + W * 0.1 + ' ' + H * 0.3 + 'H' + W * 0.36 + 'M' + W * 0.1 + ' ' + H * 0.36 + 'H' + W * 0.36} stroke={L} strokeWidth={0.8} />
  <Rect x={W * 0.12} y={H * 0.1} w={W * 0.22} h={H * 0.13} r={3} f={P.sky} />
  <Rect x={W * 0.52} y={H * 0.16} w={W * 0.3} h={H * 0.26} r={4} f={P.sand} /><path d={'M' + W * 0.52 + ' ' + H * 0.22 + 'H' + W * 0.82} stroke={P.woodD} strokeWidth={1.2} strokeDasharray="2 2" />
</>);
const island = (W: number, H: number): ReactNode => <>
  <Shadow W={W} H={H} />
  <Rect x={3} y={H * 0.3} w={W - 6} h={H * 0.6} r={4} f={P.cream} />
  <Rect x={1} y={H * 0.22} w={W - 2} h={H * 0.14} r={5} f="#f6f4fa" />
  <path d={'M10 ' + H * 0.26 + 'l12 3M' + W * 0.5 + ' ' + H * 0.24 + 'l14 4M' + W * 0.75 + ' ' + H * 0.27 + 'l9 -2'} stroke="#c4bdd8" strokeWidth={1} />
  <Hi x={5} y={H * 0.23} w={W - 10} h={2.5} />
  <Rect x={7} y={H * 0.44} w={W / 2 - 10} h={H * 0.36} r={3} f={P.mint} /><Rect x={W / 2 + 3} y={H * 0.44} w={W / 2 - 10} h={H * 0.36} r={3} f={P.mint} />
  <Dot x={W * 0.25} y={H * 0.62} r={1.8} f={P.gold} /><Dot x={W * 0.75} y={H * 0.62} r={1.8} f={P.gold} />
  <Rect x={W * 0.7} y={H * 0.02} w={9} h={H * 0.2} r={3} f={P.rose} /><Dot x={W * 0.7 + 4.5} y={H * 0.02} r={2.5} f={P.sage} />
</>;

/* ---------- kitchen / laundry / bath ---------- */
const stove = (W: number, H: number): ReactNode => <>
  <Shadow W={W} H={H} />
  <Rect x={4} y={H * 0.28} w={W - 8} h={H * 0.64} r={4} f="#f2f5fb" />
  <Rect x={2} y={H * 0.22} w={W - 4} h={H * 0.1} r={3} f="#3a3f55" />
  <ellipse cx={W * 0.3} cy={H * 0.24} rx={5} ry={1.6} fill="#e8eaf2" /><ellipse cx={W * 0.7} cy={H * 0.24} rx={5} ry={1.6} fill="#e8eaf2" />
  <Rect x={W * 0.2} y={H * 0.06} w={W * 0.34} h={H * 0.17} r={3} f={P.rose} /><Rect x={W * 0.16} y={H * 0.04} w={W * 0.42} h={3} r={1} f={P.deep} />
  <path d={'M' + W * 0.3 + ' ' + 2 + 'q-3 -2 0 -4M' + W * 0.42 + ' ' + 2 + 'q3 -2 0 -4'} stroke="#fff" strokeWidth={1.2} fill="none" opacity={0.8} />
  {[0.25, 0.5, 0.75].map((p) => <Dot key={p} x={W * p} y={H * 0.38} r={2.2} f="#ffb3b3" />)}
  <Rect x={9} y={H * 0.5} w={W - 18} h={H * 0.34} r={3} f="#3a3f55" /><Rect x={12} y={H * 0.54} w={W - 24} h={H * 0.2} r={2} f="#7fa2c9" op={0.8} o={false} /><Hi x={13} y={H * 0.55} w={W * 0.3} h={3} />
  <Rect x={11} y={H * 0.47} w={W - 22} h={2.5} r={1} f="#c9ced9" />
</>;
const fridge = (W: number, H: number): ReactNode => <>
  <Shadow W={W} H={H} />
  <Rect x={W * 0.18} y={2} w={W * 0.64} h={H - 6} r={7} f={P.mint} />
  <path d={'M' + W * 0.18 + ' ' + H * 0.36 + 'H' + W * 0.82} stroke={L} strokeWidth={SW} />
  <Hi x={W * 0.22} y={5} w={4} h={H * 0.28} /><Rect x={W * 0.7} y={H * 0.16} w={3} h={H * 0.14} r={1.5} f="#9ab5ad" /><Rect x={W * 0.7} y={H * 0.44} w={3} h={H * 0.24} r={1.5} f="#9ab5ad" />
  <Rect x={W * 0.28} y={H * 0.46} w={9} h={9} r={2} f={P.butter} /><Heart x={W * 0.28 + 4.5} y={H * 0.46 + 4.5} s={0.8} f={P.rose} />
  <Dot x={W * 0.5} y={H * 0.2} r={2.4} f={P.pink} /><Dot x={W * 0.4} y={H * 0.7} r={2.2} f={P.lav} />
</>;
const washer = (W: number, H: number, c: string, glass: string, dryer: boolean): ReactNode => <>
  <Shadow W={W} H={H} />
  <Rect x={W * 0.1} y={3} w={W * 0.8} h={H - 7} r={6} f={c} />
  <path d={'M' + W * 0.1 + ' ' + H * 0.26 + 'H' + W * 0.9} stroke={L} strokeWidth={SW} />
  <Dot x={W * 0.24} y={H * 0.14} r={2.2} f={P.pink} /><Dot x={W * 0.36} y={H * 0.14} r={2.2} f={P.butter} /><Rect x={W * 0.52} y={H * 0.1} w={W * 0.28} h={H * 0.09} r={2} f="#3a3f55" />
  <circle cx={W / 2} cy={H * 0.6} r={W * 0.27} fill="#e6eaf2" stroke={L} strokeWidth={SW} />
  <circle cx={W / 2} cy={H * 0.6} r={W * 0.2} fill={glass} stroke={L} strokeWidth={1} />
  {dryer ? <path d={'M' + W * 0.38 + ' ' + H * 0.62 + 'q4 -6 8 0t8 0'} stroke="#fff" strokeWidth={1.4} fill="none" /> : <path d={'M' + W * 0.36 + ' ' + H * 0.68 + 'q' + W * 0.14 + ' -8 ' + W * 0.28 + ' 0'} fill="#fff" opacity={0.65} />}
  <path d={'M' + W * 0.38 + ' ' + H * 0.5 + 'q4 -3 8 -2'} stroke="#fff" strokeWidth={1.4} fill="none" strokeLinecap="round" />
</>;
const bathtub = (W: number, H: number, c: string, water: string, feet: string, spa: boolean): ReactNode => <>
  <Shadow W={W} H={H} />
  <Rect x={W * 0.1} y={H * 0.78} w={7} h={H * 0.16} r={3.5} f={feet} /><Rect x={W * 0.9 - 7} y={H * 0.78} w={7} h={H * 0.16} r={3.5} f={feet} />
  <path d={'M2 ' + H * 0.42 + 'H' + (W - 2) + 'C' + (W - 2) + ' ' + H * 0.9 + ' ' + (W * 0.88) + ' ' + H * 0.84 + ' ' + W / 2 + ' ' + H * 0.84 + 'C' + W * 0.12 + ' ' + H * 0.84 + ' 2 ' + H * 0.9 + ' 2 ' + H * 0.42 + 'Z'} fill={c} stroke={L} strokeWidth={SW} strokeLinejoin="round" />
  <Rect x={6} y={H * 0.42} w={W - 12} h={H * 0.1} r={4} f={water} />
  {[0.2, 0.34, 0.5, 0.66, 0.8].map((p, i) => <circle key={p} cx={W * p} cy={H * (0.4 - (i % 2) * 0.06)} r={3 + (i % 3)} fill="#fff" stroke="#bfe3ff" strokeWidth={0.8} />)}
  <Rect x={W * 0.84} y={H * 0.18} w={4} h={H * 0.25} r={2} f="#d9dde8" /><path d={'M' + (W * 0.84 + 2) + ' ' + H * 0.2 + 'q-10 -6 -14 2'} stroke={L} strokeWidth={3} fill="none" strokeLinecap="round" /><path d={'M' + (W * 0.84 + 2) + ' ' + H * 0.2 + 'q-10 -6 -14 2'} stroke="#d9dde8" strokeWidth={1.6} fill="none" strokeLinecap="round" />
  <Hi x={8} y={H * 0.58} w={W * 0.3} h={3} />
  {spa && <><path d={'M' + W * 0.3 + ' ' + H * 0.3 + 'q-4 -8 0 -14t0 -10M' + W * 0.5 + ' ' + H * 0.3 + 'q4 -8 0 -14t0 -10M' + W * 0.7 + ' ' + H * 0.3 + 'q-4 -8 0 -14t0 -10'} stroke="#fff" strokeWidth={2} fill="none" strokeLinecap="round" opacity={0.75} />
    <Dot x={W * 0.12} y={H * 0.36} r={4} f={P.pink} /><Dot x={W * 0.17} y={H * 0.32} r={3} f={P.butter} /></>}
</>;
const sink = (W: number, H: number): ReactNode => <>
  <Shadow W={W} H={H} />
  <Rect x={W * 0.34} y={H * 0.5} w={W * 0.32} h={H * 0.42} r={4} f={P.white} />
  <Rect x={3} y={H * 0.3} w={W - 6} h={H * 0.24} r={8} f={P.white} /><Rect x={W * 0.18} y={H * 0.34} w={W * 0.64} h={H * 0.1} r={4} f={P.sky} />
  <Rect x={W * 0.44} y={H * 0.1} w={4} h={H * 0.2} r={2} f="#d9dde8" /><path d={'M' + W * 0.46 + ' ' + H * 0.12 + 'q8 -4 10 4'} stroke={L} strokeWidth={3.2} fill="none" strokeLinecap="round" /><path d={'M' + W * 0.46 + ' ' + H * 0.12 + 'q8 -4 10 4'} stroke="#d9dde8" strokeWidth={1.7} fill="none" strokeLinecap="round" />
  <Hi x={7} y={H * 0.32} w={W * 0.3} h={2.5} /><Dot x={W * 0.16} y={H * 0.26} r={3.2} f={P.pink} /><Rect x={W * 0.78} y={H * 0.14} w={5} h={H * 0.16} r={2} f={P.lav} />
</>;
const towels = (W: number, H: number): ReactNode => <>
  <Rect x={3} y={H * 0.2} w={W - 6} h={3} r={1.5} f={P.gold} /><Dot x={4} y={H * 0.2 + 1.5} r={2} f={P.gold} /><Dot x={W - 4} y={H * 0.2 + 1.5} r={2} f={P.gold} />
  <path d={'M' + W * 0.12 + ' ' + H * 0.2 + 'h' + W * 0.34 + 'v' + H * 0.62 + 'q-' + W * 0.17 + ' 4 -' + W * 0.34 + ' 0Z'} fill={P.pink} stroke={L} strokeWidth={SW} />
  <path d={'M' + W * 0.54 + ' ' + H * 0.2 + 'h' + W * 0.34 + 'v' + H * 0.5 + 'q-' + W * 0.17 + ' 4 -' + W * 0.34 + ' 0Z'} fill={P.sky} stroke={L} strokeWidth={SW} />
  <path d={'M' + W * 0.12 + ' ' + H * 0.6 + 'h' + W * 0.34 + 'M' + W * 0.54 + ' ' + H * 0.5 + 'h' + W * 0.34} stroke="#fff" strokeWidth={2} opacity={0.8} />
</>;
const shoes = (W: number, H: number): ReactNode => <>
  <Shadow W={W} H={H} />
  <Rect x={4} y={H * 0.16} w={W - 8} h={H * 0.74} r={3} f={P.wood} />
  <Sd x={7} y={H * 0.2} w={W - 14} h={H * 0.3} /><Rect x={6} y={H * 0.44} w={W - 12} h={3} r={1} f={P.woodD} /><Rect x={6} y={H * 0.72} w={W - 12} h={3} r={1} f={P.woodD} />
  <path d={'M9 ' + H * 0.44 + 'v-7q0 -4 5 -4h6q5 0 7 4l3 4v3Z'} fill={P.pink} stroke={L} strokeWidth={1} /><path d={'M' + W * 0.52 + ' ' + H * 0.44 + 'v-6q0 -4 4 -4h5q5 0 7 4l2 3v3Z'} fill={P.sky} stroke={L} strokeWidth={1} />
  <path d={'M10 ' + H * 0.72 + 'v-6q0 -3 4 -3h5q5 0 6 4l3 3v2Z'} fill={P.butter} stroke={L} strokeWidth={1} /><path d={'M' + W * 0.54 + ' ' + H * 0.72 + 'v-5q0 -3 4 -3h5q4 0 6 3l2 3v2Z'} fill={P.mint} stroke={L} strokeWidth={1} />
</>;
const hooks = (W: number, H: number): ReactNode => <>
  <Rect x={2} y={H * 0.2} w={W - 4} h={7} r={3.5} f={P.wood} />
  {[0.22, 0.5, 0.78].map((p) => <Dot key={p} x={W * p} y={H * 0.2 + 3.5} r={2.2} f={P.gold} />)}
  <path d={'M' + W * 0.22 + ' ' + H * 0.3 + 'v4q0 2 3 2'} stroke={L} strokeWidth={1.4} fill="none" />
  <path d={'M' + W * 0.5 + ' ' + H * 0.3 + 'q-10 2 -9 14l2 ' + H * 0.22 + 'h14l2 -' + H * 0.22 + 'q1 -12 -9 -14Z'} fill={P.rose} stroke={L} strokeWidth={SW} />
  <path d={'M' + W * 0.5 + ' ' + H * 0.3 + 'v' + H * 0.4} stroke="#fff" strokeWidth={1} opacity={0.7} />
  <Rect x={W * 0.7} y={H * 0.36} w={W * 0.2} h={H * 0.32} r={4} f={P.lav} /><path d={'M' + W * 0.74 + ' ' + H * 0.36 + 'q' + W * 0.06 + ' -8 ' + W * 0.12 + ' 0'} stroke={L} strokeWidth={1.2} fill="none" />
</>;

/* ---------- decor ---------- */
const rug = (W: number, H: number): ReactNode => <>
  <ellipse cx={W / 2} cy={H / 2} rx={W / 2 - 1.5} ry={H / 2 - 2} fill={P.pink} stroke={L} strokeWidth={SW} />
  <ellipse cx={W / 2} cy={H / 2} rx={W / 2 - 8} ry={H / 2 - 9} fill="#ffe1ee" stroke={P.rose} strokeWidth={1.6} strokeDasharray="3 4" />
  <ellipse cx={W / 2} cy={H / 2} rx={W / 2 - 18} ry={H / 2 - 18} fill={P.lav} opacity={0.75} />
  <Heart x={W / 2} y={H / 2 + 1} s={Math.max(1.6, W / 28)} f={P.rose} />
  {[0.18, 0.82].map((p) => <Dot key={p} x={W * p} y={H / 2} r={2} f="#fff" o={false} />)}
</>;
const lampFloor = (W: number, H: number): ReactNode => <>
  <Shadow W={W} H={H} />
  <ellipse cx={W / 2} cy={H - 6} rx={W * 0.26} ry={3.4} fill={P.woodD} stroke={L} strokeWidth={1} />
  <Rect x={W / 2 - 1.8} y={H * 0.34} w={3.6} h={H * 0.58} r={1.5} f={P.gold} />
  <path d={'M' + W * 0.2 + ' ' + H * 0.38 + 'L' + W * 0.32 + ' ' + H * 0.06 + 'H' + W * 0.68 + 'L' + W * 0.8 + ' ' + H * 0.38 + 'Z'} fill="#ffe9b8" stroke={L} strokeWidth={SW} strokeLinejoin="round" />
  <path d={'M' + W * 0.36 + ' ' + H * 0.1 + 'L' + W * 0.3 + ' ' + H * 0.3} stroke="#fff" strokeWidth={2} opacity={0.7} strokeLinecap="round" />
  <ellipse cx={W / 2} cy={H * 0.4} rx={W * 0.28} ry={2.2} fill="#ffd36b" opacity={0.7} />
</>;
const moonLamp = (W: number, H: number): ReactNode => <>
  <Shadow W={W} H={H} />
  <Rect x={W * 0.3} y={H * 0.82} w={W * 0.4} h={H * 0.12} r={4} f={P.lavD} />
  <Rect x={W / 2 - 1.8} y={H * 0.6} w={3.6} h={H * 0.24} r={1.5} f={P.lav} />
  <circle cx={W / 2} cy={H * 0.36} r={W * 0.34} fill="#fff3c4" stroke={L} strokeWidth={SW} />
  <circle cx={W / 2 + 6} cy={H * 0.3} r={W * 0.3} fill="#d9c9ff" opacity={0.55} />
  <path d={'M' + W * 0.3 + ' ' + H * 0.26 + 'a6 6 0 0 1 6 -6'} stroke="#fff" strokeWidth={2.4} strokeLinecap="round" fill="none" />
  <path d="M10 8l1.2 3 3 1.2-3 1.2L10 16l-1.2-3.4L5.8 11.4l3-1.2z" fill="#fff" transform={'translate(' + (W - 22) + ' 2) scale(.7)'} />
</>;
const candles = (W: number, H: number): ReactNode => <>
  <Shadow W={W} H={H} />
  <ellipse cx={W / 2} cy={H * 0.86} rx={W * 0.4} ry={4} fill={P.cream} stroke={L} strokeWidth={SW} />
  {[[0.3, 0.58, 0.28, P.pink], [0.5, 0.42, 0.44, P.white], [0.7, 0.62, 0.24, P.lav]].map(([x, y, h, c], i) => <g key={i}>
    <Rect x={W * (x as number) - 4} y={H * (y as number)} w={8} h={H * (h as number)} r={2.5} f={c as string} />
    <Flame x={W * (x as number)} y={H * (y as number) - 1.5} /></g>)}
</>;
const monstera = (W: number, H: number): ReactNode => <>
  <Shadow W={W} H={H} />
  <Leaf x={W / 2} y={H * 0.62} rot={-55} s={1.05} /><Leaf x={W / 2} y={H * 0.62} rot={55} s={1.05} /><Leaf x={W / 2} y={H * 0.62} rot={-22} s={1.35} f="#7ed39c" /><Leaf x={W / 2} y={H * 0.62} rot={24} s={1.3} f="#7ed39c" /><Leaf x={W / 2} y={H * 0.62} rot={0} s={1.5} f="#9be0b3" />
  <path d={'M' + W * 0.28 + ' ' + H * 0.6 + 'h' + W * 0.44 + 'l-3 ' + H * 0.3 + 'h-' + (W * 0.44 - 6) + 'Z'} fill="#f0a077" stroke={L} strokeWidth={SW} strokeLinejoin="round" />
  <Rect x={W * 0.26} y={H * 0.58} w={W * 0.48} h={5} r={2} f="#f7b38e" /><Hi x={W * 0.32} y={H * 0.7} w={4} h={H * 0.14} />
</>;
const succ = (W: number, H: number): ReactNode => <>
  <Shadow W={W} H={H} />
  <Rect x={3} y={H * 0.8} w={W - 6} h={H * 0.12} r={3} f={P.wood} />
  {[[0.2, P.pink, 7], [0.5, P.mint, 8], [0.8, P.butter, 7]].map(([p, c, r], i) => <g key={i}>
    <path d={'M' + (W * (p as number) - 6) + ' ' + H * 0.58 + 'h12l-2 ' + H * 0.22 + 'h-8Z'} fill={c as string} stroke={L} strokeWidth={1} strokeLinejoin="round" />
    <ellipse cx={W * (p as number)} cy={H * 0.52} rx={r as number} ry={6} fill={P.sage} stroke={L} strokeWidth={1} />
    <path d={'M' + W * (p as number) + ' ' + H * 0.4 + 'v12M' + (W * (p as number) - 4) + ' ' + H * 0.45 + 'l4 6l4 -6'} stroke={P.sageD} strokeWidth={1} fill="none" /></g>)}
</>;
const hanging = (W: number, H: number): ReactNode => <>
  <path d={'M' + W / 2 + ' 0V' + H * 0.28} stroke={L} strokeWidth={1.2} />
  <path d={'M' + W * 0.28 + ' ' + H * 0.28 + 'h' + W * 0.44 + 'l-3 ' + H * 0.2 + 'h-' + (W * 0.44 - 6) + 'Z'} fill={P.cream} stroke={L} strokeWidth={SW} strokeLinejoin="round" />
  <path d={'M' + W * 0.4 + ' ' + H * 0.28 + 'q-' + W * 0.1 + ' -8 ' + W * 0.02 + ' -12M' + W * 0.6 + ' ' + H * 0.28 + 'q' + W * 0.1 + ' -8 -' + W * 0.02 + ' -12'} stroke={P.sageD} strokeWidth={2} fill="none" />
  {[[0.3, 0.55], [0.22, 0.7], [0.34, 0.86], [0.7, 0.6], [0.78, 0.76], [0.66, 0.9]].map(([x, y], i) => <Leaf key={i} x={W * x} y={H * y + 8} rot={180 + (i % 2 ? -20 : 20)} s={0.55} f={i % 2 ? P.sage : '#7ed39c'} />)}
  <path d={'M' + W * 0.36 + ' ' + H * 0.48 + 'q-6 14 -2 ' + H * 0.4 + 'M' + W * 0.64 + ' ' + H * 0.48 + 'q6 14 2 ' + H * 0.36} stroke={P.sageD} strokeWidth={1.4} fill="none" />
</>;
const herbs = (W: number, H: number): ReactNode => <>
  <Rect x={2} y={H * 0.74} w={W - 4} h={5} r={2} f={P.wood} />
  {[[0.22, '#f0a077'], [0.5, P.lav], [0.78, P.mint]].map(([p, c], i) => <g key={i}>
    <path d={'M' + (W * (p as number) - 6) + ' ' + H * 0.5 + 'h12l-1.5 ' + H * 0.24 + 'h-9Z'} fill={c as string} stroke={L} strokeWidth={1} strokeLinejoin="round" />
    <Leaf x={W * (p as number)} y={H * 0.52} rot={-30} s={0.45} /><Leaf x={W * (p as number)} y={H * 0.52} rot={30} s={0.45} /><Leaf x={W * (p as number)} y={H * 0.52} rot={0} s={0.55} f="#7ed39c" /></g>)}
</>;
const wallArt = (W: number, H: number): ReactNode => <>
  <Rect x={4} y={3} w={W - 8} h={H - 7} r={3} f="#fff" />
  <Rect x={7} y={6} w={W - 14} h={H - 13} r={1.5} f="#ffc58a" o={false} />
  <rect x={7} y={H * 0.5} width={W - 14} height={H * 0.3} fill="#ffa3b8" opacity={0.85} />
  <circle cx={W * 0.6} cy={H * 0.42} r={W * 0.14} fill="#fff2b8" />
  <path d={'M7 ' + H * 0.78 + 'q' + W * 0.2 + ' -' + H * 0.28 + ' ' + W * 0.4 + ' -' + H * 0.1 + 'q' + W * 0.2 + ' -' + H * 0.2 + ' ' + W * 0.37 + ' ' + H * 0.1 + 'V' + (H - 7) + 'H7Z'} fill="#9a7bd8" />
  <Rect x={7} y={6} w={W - 14} h={H - 13} r={1.5} f="none" />
</>;
const mirror = (W: number, H: number): ReactNode => <>
  <ellipse cx={W / 2} cy={H / 2} rx={W * 0.3} ry={H * 0.42} fill={P.gold} stroke={L} strokeWidth={SW} />
  <ellipse cx={W / 2} cy={H / 2} rx={W * 0.23} ry={H * 0.35} fill="#dff1ff" stroke="#c9a227" strokeWidth={1} />
  <path d={'M' + W * 0.38 + ' ' + H * 0.55 + 'L' + W * 0.52 + ' ' + H * 0.25} stroke="#fff" strokeWidth={2} strokeLinecap="round" opacity={0.85} />
  <path d="M0 -4L1 -1 4 0 1 1 0 4-1 1-4 0-1-1Z" fill="#fff" transform={'translate(' + W * 0.62 + ' ' + H * 0.3 + ')'} />
</>;
const bookshelf = (W: number, H: number): ReactNode => <>
  <Shadow W={W} H={H} />
  <Rect x={5} y={2} w={W - 10} h={H - 6} r={3} f={P.wood} />
  <Rect x={8} y={5} w={W - 16} h={H - 12} r={1.5} f="#8a5a3c" op={0.55} o={false} />
  {[0.34, 0.66].map((p) => <Rect key={p} x={7} y={H * p} w={W - 14} h={2.8} r={1} f={P.woodD} />)}
  {[[9, P.rose, 11], [13.5, P.sky, 9], [18, P.butter, 12], [22.5, P.mint, 10], [27, P.lav, 8]].map(([x, c, h], i) => <Rect key={i} x={x as number} y={H * 0.34 - (h as number) - 0.5} w={4} h={h as number} r={1} f={c as string} />)}
  {[[9, P.lav, 9], [13.5, P.pink, 11], [18, P.mint, 8]].map(([x, c, h], i) => <Rect key={i} x={x as number} y={H * 0.66 - (h as number) - 0.5} w={4} h={h as number} r={1} f={c as string} />)}
  <path d={'M' + W * 0.62 + ' ' + (H * 0.66 - 1) + 'h' + W * 0.2 + 'l-2 -9h-' + (W * 0.2 - 4) + 'Z'} fill="#f0a077" stroke={L} strokeWidth={1} /><Leaf x={W * 0.72} y={H * 0.66 - 9} rot={-20} s={0.5} /><Leaf x={W * 0.72} y={H * 0.66 - 9} rot={22} s={0.5} />
  <Rect x={W * 0.2} y={H * 0.72} w={W * 0.6} h={H * 0.18} r={2} f={P.cream} op={0.0} o={false} /><Rect x={10} y={H * 0.7} w={W - 20} h={H * 0.2} r={2} f={P.sand} /><Dot x={W / 2} y={H * 0.8} r={1.6} f={P.gold} />
</>;
const rainbowShelf = (W: number, H: number): ReactNode => <>
  <Rect x={3} y={H * 0.7} w={W - 6} h={5} r={2.5} f={P.white} />
  {['#ff8fa8', '#ffc58a', '#ffe58a', '#a8e6b8', '#9bd0ff'].map((c, i) => <path key={c} d={'M' + (W * 0.18 + i * 3) + ' ' + H * 0.7 + 'a' + (W * 0.17 - i * 3) + ' ' + (W * 0.17 - i * 3) + ' 0 0 1 ' + 2 * (W * 0.17 - i * 3) + ' 0'} stroke={c} strokeWidth={3} fill="none" />)}
  <path d={'M' + W * 0.12 + ' ' + H * 0.7 + 'q-3 -4 2 -6q4 -3 7 0M' + W * 0.5 + ' ' + H * 0.7 + 'q3 -4 -2 -6q-4 -3 -7 0'} stroke="#fff" strokeWidth={4} fill="none" strokeLinecap="round" />
  <Rect x={W * 0.62} y={H * 0.32} w={10} h={H * 0.38} r={2} f={P.lav} /><Rect x={W * 0.62 + 11} y={H * 0.42} w={8} h={H * 0.28} r={2} f={P.pink} />
  <Dot x={W * 0.9} y={H * 0.6} r={4} f={P.butter} />
</>;
const piano = (W: number, H: number): ReactNode => <>
  <Shadow W={W} H={H} />
  <Rect x={4} y={H * 0.04} w={W - 8} h={H * 0.64} r={5} f="#5a4670" />
  <Hi x={8} y={H * 0.08} w={W - 16} h={3} />
  <Rect x={W * 0.26} y={H * 0.1} w={W * 0.48} h={H * 0.3} r={2} f="#fff" /><path d={'M' + W * 0.3 + ' ' + H * 0.2 + 'h' + W * 0.4 + 'M' + W * 0.3 + ' ' + H * 0.3 + 'h' + W * 0.4} stroke="#b9b2c9" strokeWidth={1} />
  <Rect x={7} y={H * 0.56} w={W - 14} h={H * 0.2} r={2} f="#fff" />
  {Array.from({ length: 10 }, (_, i) => <Rect key={i} x={10 + i * ((W - 24) / 9)} y={H * 0.56} w={3} h={H * 0.12} r={1} f="#2f2540" o={false} />)}
  <Rect x={9} y={H * 0.76} w={4} h={H * 0.18} r={1} f="#3d2f52" /><Rect x={W - 13} y={H * 0.76} w={4} h={H * 0.18} r={1} f="#3d2f52" />
  <Heart x={W * 0.5} y={H * 0.5} s={0.9} f={P.rose} />
</>;

type Draw = (W: number, H: number) => ReactNode;
const ART: Record<string, Draw> = {
  bed_simple: (W, H) => bed(W, H, false), bed_canopy: (W, H) => bed(W, H, true), nightstand, vanity,
  sofa_small: (W, H) => sofa(W, H, P.rose, P.deep, {}), sofa_velvet: (W, H) => sofa(W, H, '#a07be0', '#7a55c0', { tufts: true, legs: P.gold }),
  sofa_cloud: (W, H) => sofa(W, H, '#fdfdff', '#dfe6ff', { cloud: true }), armchair, stool, bench_entry: bench,
  coffee_table: coffee, kitchen_table: kTable, laundry_basket: foldTable, island_marble: island,
  stove, fridge, washer: (W, H) => washer(W, H, '#f4f6fb', '#9cc7ff', false), dryer: (W, H) => washer(W, H, '#f6eefc', '#d9c2ff', true),
  bathtub: (W, H) => bathtub(W, H, '#fff', '#bfe3ff', P.gold, false), clawfoot_tub: (W, H) => bathtub(W, H, '#fff7fb', '#ffd0e4', P.gold, false),
  bath_spa: (W, H) => bathtub(W, H, '#e8fffb', '#a9f0e2', P.gold, true), sink, towel_rack: towels, shoe_rack: shoes, coat_hooks: hooks,
  rug_round: rug, lamp_floor: lampFloor, lamp_moon: moonLamp, candles, plant_monstera: monstera, plant_succulents: succ, plant_hanging: hanging, herb_pots: herbs,
  wall_art: wallArt, mirror_gold: mirror, bookshelf, shelf_rainbow: rainbowShelf, piano,
};
export const ART_KEYS = Object.keys(ART);

/** Draws a piece to fill its footprint (wFootprint x hFootprint cells). flip mirrors it for the turned facings. */
export function ItemArt({ itemKey, w = 1, h = 1, flip, className, style }: { itemKey: string; w?: number; h?: number; flip?: boolean; className?: string; style?: CSSProperties }) {
  const draw = ART[itemKey];
  const W = 40 * w, H = 40 * h;
  return (
    <svg className={className} style={{ ...style, transform: [style?.transform, flip ? 'scaleX(-1)' : ''].filter(Boolean).join(' ') || undefined }}
      viewBox={'0 0 ' + W + ' ' + H} preserveAspectRatio="none" aria-hidden="true" overflow="visible">
      {draw ? draw(W, H) : <Rect x={4} y={4} w={W - 8} h={H - 8} f={P.sand} />}
    </svg>
  );
}

/** Light glows given off by lit pieces (cells of radius, colour). */
export const GLOWS: Record<string, { r: number; c: string; dy: number }> = {
  lamp_floor: { r: 2.4, c: 'rgba(255, 214, 120, 0.55)', dy: 0.25 },
  lamp_moon: { r: 2.4, c: 'rgba(232, 214, 255, 0.55)', dy: 0.35 },
  candles: { r: 1.5, c: 'rgba(255, 190, 90, 0.5)', dy: 0.3 },
  stove: { r: 1.1, c: 'rgba(255, 150, 90, 0.25)', dy: 0.55 },
};

/** Wallpapers: soft patterns on a pastel ground. */
export const WALLPAPER: Record<string, string> = {
  default: 'radial-gradient(circle at 20% 35%, rgba(255,179,209,0.35) 1.6px, transparent 2.4px) 0 0/22px 18px, radial-gradient(circle at 70% 70%, rgba(255,214,150,0.35) 1.4px, transparent 2.2px) 0 0/22px 18px, linear-gradient(180deg, #fff8ec, #fbeed9)',
  wall_cream: 'repeating-linear-gradient(90deg, rgba(190,150,110,0.12) 0 1px, transparent 1px 14px), linear-gradient(180deg, #fff9ee, #f6e6cd)',
  wall_blush: 'repeating-linear-gradient(90deg, #ffd3e4 0 9px, #ffe9f1 9px 18px)',
  wall_sage: 'radial-gradient(ellipse 5px 3px at 30% 40%, #86c79a 90%, transparent) 0 0/20px 16px, radial-gradient(ellipse 5px 3px at 80% 80%, #a9dcb7 90%, transparent) 0 0/20px 16px, #e6f5e8',
  wall_floral: 'radial-gradient(circle at 25% 30%, #ff8fc0 2.6px, transparent 3.2px) 0 0/18px 18px, radial-gradient(circle at 25% 30%, #fff 5px, transparent 5.6px) 0 0/18px 18px, radial-gradient(circle at 75% 75%, #ffd36b 2px, transparent 2.8px) 0 0/18px 18px, #fff0f6',
  wall_damask: 'radial-gradient(ellipse 4px 7px at 50% 50%, rgba(242,193,78,0.85) 90%, transparent) 0 0/20px 24px, radial-gradient(circle at 0 0, rgba(242,193,78,0.5) 3px, transparent 4px) 0 0/20px 24px, linear-gradient(180deg, #8a3d68, #6d2d52)',
  wall_starry: 'radial-gradient(circle, #fff 1px, transparent 1.6px) 0 0/15px 13px, radial-gradient(circle, #ffe9a8 1.2px, transparent 2px) 7px 6px/23px 19px, linear-gradient(180deg, #243a7a, #4b3a8c)',
  wall_iridescent: 'linear-gradient(120deg, #ffe1f0, #e1f0ff 30%, #e9ffe9 55%, #fff2d9 80%, #ffe1f0)',
};
const GRAIN = 'repeating-linear-gradient(0deg, rgba(255,255,255,0.06) 0 2px, transparent 2px 9px)';
export const FLOOR: Record<string, string> = {
  default: GRAIN + ', repeating-linear-gradient(90deg, rgba(110,60,30,0.28) 0 1.2px, transparent 1.2px 30px), repeating-linear-gradient(90deg, transparent 0 10px, rgba(255,255,255,0.08) 10px 20px), linear-gradient(180deg, #ecc9a0, #deb685)',
  floor_oak: GRAIN + ', repeating-linear-gradient(90deg, rgba(100,55,25,0.32) 0 1.2px, transparent 1.2px 26px), repeating-linear-gradient(90deg, transparent 0 8px, rgba(255,235,200,0.12) 8px 16px), linear-gradient(180deg, #e2b886, #cf9f6b)',
  floor_tile: 'conic-gradient(#fbf7f0 25%, #e3dcf3 0 50%, #fbf7f0 0 75%, #e3dcf3 0) 0 0/28px 28px',
  floor_herring: 'repeating-linear-gradient(45deg, #b87d4d 0 9px, #cc9560 9px 18px), repeating-linear-gradient(-45deg, rgba(0,0,0,0.06) 0 1px, transparent 1px 12px)',
  floor_marble: 'linear-gradient(115deg, transparent 38%, rgba(160,150,190,0.35) 39%, transparent 41%), linear-gradient(60deg, transparent 58%, rgba(160,150,190,0.3) 59%, transparent 61%), linear-gradient(135deg, #fbf9fd, #ece8f4)',
  floor_pearl: 'linear-gradient(135deg, #fff3fb, #eef7ff 40%, #f4fff1 70%, #fff6e8)',
};
export const LIGHT: Record<string, string> = {
  light_warm: 'radial-gradient(70% 60% at 50% 0%, rgba(255, 214, 140, 0.4), transparent 72%)',
  light_fairy: 'radial-gradient(circle, rgba(255, 244, 170, 1) 1.6px, rgba(255,230,120,0.4) 3px, transparent 4.5px) 0 5px/20px 100% repeat-x, radial-gradient(70% 60% at 50% 0%, rgba(255, 190, 220, 0.28), transparent 72%)',
  light_chandelier: 'radial-gradient(50% 55% at 50% 0%, rgba(255, 232, 170, 0.55), transparent 72%)',
  light_stars: 'radial-gradient(circle, rgba(255,255,255,0.95) 1px, transparent 1.7px) 0 0/17px 15px, radial-gradient(70% 60% at 50% 0%, rgba(176,150,255,0.3), transparent 72%)',
};
