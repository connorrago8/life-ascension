/** Original, simple SVG art for Izzy's House. No outside assets. */
import type { CSSProperties, ReactNode } from 'react';

type Shape = 'bed' | 'table' | 'sofa' | 'stool' | 'box' | 'tub' | 'sink' | 'rack' | 'rug' | 'lamp' | 'plant' | 'hang'
  | 'frame' | 'candles' | 'shelf' | 'mirror' | 'piano' | 'hooks' | 'pots' | 'moon';
type Art = { shape: Shape; a: string; b: string; c?: string };

const ART: Record<string, Art> = {
  bed_simple: { shape: 'bed', a: '#f6d6e6', b: '#9b7bff' },
  nightstand: { shape: 'box', a: '#c99a6b', b: '#8a6140' },
  sofa_small: { shape: 'sofa', a: '#ff9fc8', b: '#d56b9b' },
  coffee_table: { shape: 'table', a: '#d9a878', b: '#9c6c45' },
  kitchen_table: { shape: 'table', a: '#e8c08f', b: '#a57a4a' },
  stool: { shape: 'stool', a: '#f2c14e', b: '#a7801f' },
  stove: { shape: 'box', a: '#eef0f6', b: '#3a3f55', c: '#ff7a59' },
  fridge: { shape: 'box', a: '#dff6f2', b: '#5fe3d0' },
  bathtub: { shape: 'tub', a: '#ffffff', b: '#8fd8ff' },
  sink: { shape: 'sink', a: '#ffffff', b: '#8fd8ff' },
  towel_rack: { shape: 'rack', a: '#ff9fc8', b: '#c8c8d8' },
  washer: { shape: 'box', a: '#f4f6fb', b: '#7aa8ff', c: '#bfe3ff' },
  dryer: { shape: 'box', a: '#f4f6fb', b: '#c38cff', c: '#efe0ff' },
  shoe_rack: { shape: 'shelf', a: '#c99a6b', b: '#ff9fc8' },
  coat_hooks: { shape: 'hooks', a: '#c99a6b', b: '#5fe3d0' },
  rug_round: { shape: 'rug', a: '#ffb3d1', b: '#ffe1ee' },
  lamp_floor: { shape: 'lamp', a: '#ffe6a0', b: '#6b5a8a' },
  plant_monstera: { shape: 'plant', a: '#3fbf7f', b: '#e08a5a' },
  plant_hanging: { shape: 'hang', a: '#4fcf8a', b: '#f0d6b0' },
  plant_succulents: { shape: 'pots', a: '#7fd9a8', b: '#ffb3c7' },
  herb_pots: { shape: 'pots', a: '#5fcf7a', b: '#e7a06b' },
  wall_art: { shape: 'frame', a: '#ff9a62', b: '#ffd36b', c: '#9b7bff' },
  candles: { shape: 'candles', a: '#fff1d6', b: '#ffb347' },
  laundry_basket: { shape: 'table', a: '#e5d4ff', b: '#9b7bff' },
  armchair: { shape: 'sofa', a: '#5fe3d0', b: '#2fae9c' },
  bookshelf: { shape: 'shelf', a: '#a87850', b: '#ff7eb6' },
  vanity: { shape: 'table', a: '#ffe1ee', b: '#d9a3bd', c: '#cfe9ff' },
  clawfoot_tub: { shape: 'tub', a: '#fff7fb', b: '#ff9fc8' },
  bench_entry: { shape: 'table', a: '#d1a06f', b: '#8a6140' },
  sofa_velvet: { shape: 'sofa', a: '#8f5bd6', b: '#5b3596' },
  bed_canopy: { shape: 'bed', a: '#fff0f6', b: '#f2c14e', c: '#ffd6ea' },
  island_marble: { shape: 'table', a: '#f5f3f8', b: '#b8b2c8' },
  mirror_gold: { shape: 'mirror', a: '#cfe9ff', b: '#f2c14e' },
  sofa_cloud: { shape: 'sofa', a: '#ffffff', b: '#cfd8ff' },
  lamp_moon: { shape: 'moon', a: '#fff3c4', b: '#9b7bff' },
  shelf_rainbow: { shape: 'shelf', a: '#ff7eb6', b: '#5fe3d0', c: '#f2c14e' },
  bath_spa: { shape: 'tub', a: '#e6fffb', b: '#5fe3d0' },
  piano: { shape: 'piano', a: '#2a2440', b: '#ffffff' },
};

function shape(s: Art, W: number, H: number): ReactNode {
  const { a, b, c } = s;
  switch (s.shape) {
    case 'bed': return <><rect x={2} y={2} width={W - 4} height={H - 4} rx={4} fill={b} /><rect x={4} y={4} width={W - 8} height={H * 0.28} rx={3} fill="#fff" /><rect x={4} y={H * 0.36} width={W - 8} height={H * 0.58} rx={3} fill={a} />{c && <path d={'M2 2h' + (W - 4) + 'v4H2z'} fill={c} />}</>;
    case 'table': return <><rect x={2} y={H * 0.15} width={W - 4} height={H * 0.7} rx={3} fill={b} /><rect x={3} y={H * 0.12} width={W - 6} height={H * 0.62} rx={3} fill={a} />{c && <circle cx={W / 2} cy={H * 0.42} r={H * 0.16} fill={c} />}</>;
    case 'sofa': return <><rect x={1} y={H * 0.15} width={W - 2} height={H * 0.75} rx={5} fill={b} /><rect x={4} y={H * 0.32} width={W - 8} height={H * 0.48} rx={4} fill={a} /></>;
    case 'stool': return <><circle cx={W / 2} cy={H / 2} r={W * 0.32} fill={b} /><circle cx={W / 2} cy={H / 2 - 1} r={W * 0.26} fill={a} /></>;
    case 'box': return <><rect x={2} y={2} width={W - 4} height={H - 4} rx={3} fill={a} stroke={b} strokeWidth={1.5} /><circle cx={W / 2} cy={H / 2 + 1} r={W * 0.22} fill={c ?? b} opacity={0.85} /></>;
    case 'tub': return <><rect x={1} y={H * 0.12} width={W - 2} height={H * 0.76} rx={H * 0.3} fill={a} stroke="#d8dbe8" /><rect x={5} y={H * 0.26} width={W - 10} height={H * 0.48} rx={H * 0.2} fill={b} opacity={0.75} /></>;
    case 'sink': return <><rect x={2} y={3} width={W - 4} height={H - 6} rx={4} fill={a} stroke="#d8dbe8" /><ellipse cx={W / 2} cy={H / 2 + 1} rx={W * 0.28} ry={H * 0.2} fill={b} /></>;
    case 'rack': return <><rect x={2} y={H * 0.25} width={W - 4} height={2} fill={b} /><rect x={W * 0.2} y={H * 0.25} width={W * 0.6} height={H * 0.55} rx={2} fill={a} /></>;
    case 'rug': return <><ellipse cx={W / 2} cy={H / 2} rx={W / 2 - 1} ry={H / 2 - 1} fill={a} /><ellipse cx={W / 2} cy={H / 2} rx={W / 2 - 6} ry={H / 2 - 6} fill="none" stroke={b} strokeWidth={2} strokeDasharray="3 3" /></>;
    case 'lamp': return <><circle cx={W / 2} cy={H / 2} r={W * 0.42} fill={a} opacity={0.25} /><circle cx={W / 2} cy={H / 2} r={W * 0.22} fill={a} stroke={b} strokeWidth={1.5} /></>;
    case 'plant': return <><circle cx={W / 2} cy={H * 0.62} r={W * 0.2} fill={b} /><path d={'M' + W / 2 + ' ' + H * 0.55 + 'C2 4 6 2 ' + W / 2 + ' ' + H * 0.12 + 'C' + (W - 6) + ' 2 ' + (W - 2) + ' 4 ' + W / 2 + ' ' + H * 0.55} fill={a} /></>;
    case 'hang': return <><path d={'M' + W / 2 + ' 0v' + H * 0.3} stroke="#bba" /><circle cx={W / 2} cy={H * 0.42} r={W * 0.18} fill={b} /><path d={'M' + W * 0.25 + ' ' + H * 0.5 + 'q-2 6 2 12M' + W * 0.75 + ' ' + H * 0.5 + 'q2 6 -2 12M' + W / 2 + ' ' + H * 0.55 + 'v12'} stroke={a} strokeWidth={3} fill="none" strokeLinecap="round" /></>;
    case 'pots': return <>{[0.2, 0.5, 0.8].map((p) => <g key={p}><rect x={W * p - 3} y={H * 0.55} width={6} height={6} rx={1} fill={b} /><circle cx={W * p} cy={H * 0.48} r={3.5} fill={a} /></g>)}</>;
    case 'frame': return <><rect x={3} y={3} width={W - 6} height={H - 6} rx={2} fill="#fff" stroke="#c9a227" strokeWidth={1.5} /><rect x={5} y={5} width={W - 10} height={(H - 10) / 2} fill={b} /><rect x={5} y={H / 2} width={W - 10} height={(H - 10) / 2} fill={c} /><circle cx={W / 2} cy={H / 2} r={3} fill={a} /></>;
    case 'candles': return <>{[0.3, 0.5, 0.7].map((p, i) => <g key={p}><rect x={W * p - 2} y={H * (0.45 + i * 0.05)} width={4} height={H * 0.35} rx={1} fill={a} /><circle cx={W * p} cy={H * (0.4 + i * 0.05)} r={1.8} fill={b} /></g>)}</>;
    case 'shelf': return <><rect x={1} y={2} width={W - 2} height={H - 4} rx={2} fill={a} /><rect x={3} y={H * 0.3} width={W - 6} height={2} fill="#0002" /><rect x={3} y={H * 0.62} width={W - 6} height={2} fill="#0002" /><rect x={W * 0.2} y={H * 0.12} width={3} height={H * 0.18} fill={b} /><rect x={W * 0.55} y={H * 0.42} width={4} height={H * 0.2} fill={c ?? b} /></>;
    case 'mirror': return <><ellipse cx={W / 2} cy={H / 2} rx={W * 0.32} ry={H * 0.42} fill={a} stroke={b} strokeWidth={2.5} /><path d={'M' + W * 0.4 + ' ' + H * 0.3 + 'l4 -3'} stroke="#fff" strokeWidth={1.5} /></>;
    case 'piano': return <><rect x={1} y={2} width={W - 2} height={H - 4} rx={3} fill={a} /><rect x={3} y={H * 0.55} width={W - 6} height={H * 0.3} fill={b} />{Array.from({ length: 8 }, (_, i) => <rect key={i} x={4 + i * (W - 8) / 8} y={H * 0.55} width={1.5} height={H * 0.18} fill={a} />)}</>;
    case 'hooks': return <><rect x={2} y={H * 0.3} width={W - 4} height={3} rx={1} fill={a} />{[0.25, 0.5, 0.75].map((p) => <circle key={p} cx={W * p} cy={H * 0.5} r={2} fill={b} />)}</>;
    case 'moon': return <><circle cx={W / 2} cy={H / 2} r={W * 0.4} fill={a} opacity={0.25} /><circle cx={W / 2} cy={H / 2} r={W * 0.24} fill={a} /><circle cx={W / 2 + 3} cy={H / 2 - 2} r={W * 0.2} fill={b} opacity={0.35} /></>;
  }
}

export function ItemArt({ itemKey, w = 1, h = 1, className, style }: { itemKey: string; w?: number; h?: number; className?: string; style?: CSSProperties }) {
  const s = ART[itemKey] ?? { shape: 'box', a: '#eee', b: '#bbb' };
  const W = 20 * w, H = 20 * h;
  return <svg className={className} style={style} viewBox={'0 0 ' + W + ' ' + H} preserveAspectRatio="none" aria-hidden="true">{shape(s, W, H)}</svg>;
}

/** Wallpapers and floors are CSS backgrounds; lights tint the room. Defaults keep an empty room soft, not blank. */
export const WALLPAPER: Record<string, string> = {
  default: 'linear-gradient(180deg, #fff6e8, #f8e8d2)',
  wall_cream: 'linear-gradient(180deg, #fff6e6, #f3e3c8)',
  wall_blush: 'repeating-linear-gradient(90deg, #ffd9e8 0 8px, #ffeaf2 8px 16px)',
  wall_sage: 'radial-gradient(circle at 25% 40%, #c9e7cf 2px, transparent 3px) 0 0/14px 14px, #e3f3e3',
  wall_floral: 'radial-gradient(circle at 30% 30%, #ff9fc8 2.5px, transparent 3.5px) 0 0/16px 16px, radial-gradient(circle at 70% 70%, #ffd36b 2px, transparent 3px) 0 0/16px 16px, #fff1f6',
  wall_damask: 'radial-gradient(ellipse at 50% 50%, #c9a227 2px, transparent 4px) 0 0/18px 22px, #5b2d4f',
  wall_starry: 'radial-gradient(circle, #fff 1px, transparent 1.5px) 0 0/13px 11px, linear-gradient(180deg, #1d2a5a, #3b2a6b)',
  wall_iridescent: 'linear-gradient(120deg, #ffe1f0, #e1f0ff, #e9ffe9, #fff2d9)',
};
export const FLOOR: Record<string, string> = {
  default: 'repeating-linear-gradient(90deg, #e6c49a 0 22px, #dcb588 22px 23px)',
  floor_oak: 'repeating-linear-gradient(90deg, #c8955f 0 22px, #b98451 22px 23px)',
  floor_tile: 'conic-gradient(#f4f1ea 25%, #d9d3e6 0 50%, #f4f1ea 0 75%, #d9d3e6 0) 0 0/24px 24px',
  floor_herring: 'repeating-linear-gradient(45deg, #b07a4b 0 10px, #c48d5a 10px 20px)',
  floor_marble: 'linear-gradient(135deg, #f7f6fa 0 40%, #e4e1ec 41% 42%, #f7f6fa 43%)',
  floor_pearl: 'linear-gradient(135deg, #fbf3ff, #eef7ff)',
};
export const LIGHT: Record<string, string> = {
  light_warm: 'radial-gradient(70% 60% at 50% 0%, rgba(255, 214, 140, 0.35), transparent 70%)',
  light_fairy: 'radial-gradient(circle, rgba(255, 236, 150, 0.9) 1.5px, transparent 2.5px) 0 4px/18px 100% repeat-x, radial-gradient(70% 60% at 50% 0%, rgba(255, 190, 220, 0.25), transparent 70%)',
  light_chandelier: 'radial-gradient(50% 55% at 50% 0%, rgba(255, 232, 170, 0.5), transparent 70%)',
  light_stars: 'radial-gradient(circle, rgba(255,255,255,0.9) 1px, transparent 1.6px) 0 0/17px 15px, radial-gradient(70% 60% at 50% 0%, rgba(155,123,255,0.25), transparent 70%)',
};
