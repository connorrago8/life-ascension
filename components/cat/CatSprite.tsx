import './cat.css';
import { traitsFor } from '../../lib/cat/model';

type Props = { level: number; fur: string; worn?: readonly string[]; sleeping?: boolean; size?: number; label?: string; showBowl?: boolean };

const FUR: Record<string, { base: string; accent: string; belly: string }> = {
  orange_tabby: { base: '#f0a04b', accent: '#c46a1f', belly: '#ffe2bf' },
  calico: { base: '#fbf3e6', accent: '#e08a3c', belly: '#ffffff' },
  tuxedo: { base: '#26262c', accent: '#111114', belly: '#f6f6f6' },
  white_persian: { base: '#f7f4f0', accent: '#e4dcd2', belly: '#ffffff' },
  galaxy: { base: '#3b2a7a', accent: '#1b1147', belly: '#8c6bff' },
};

/** Original show-cat art, layered SVG: body, fur pattern, stage gear, then worn outfits. */
export function CatSprite({ level, fur, worn = [], sleeping = false, size = 180, label, showBowl = true }: Props) {
  const t = traitsFor(level);
  const kitten = t.stage.id === 'kitten';
  const pal = FUR[fur] ?? FUR.orange_tabby;
  const id = 'cat-' + fur;
  const wears = (item: string) => worn.includes(item);
  const head = kitten ? 1.12 : 1;
  const crown = wears('crown');
  const cape = wears('cape') || t.cape;
  return (
    <svg className={'cat-sprite' + (sleeping ? ' is-sleeping' : '') + (t.galaxyGlow ? ' is-galaxy' : '')} viewBox="0 0 200 200" width={size} height={size} role="img" aria-label={label ?? t.stage.label}>
      <defs>
        <radialGradient id={id + '-glow'} cx="50%" cy="55%" r="50%">
          <stop offset="0%" stopColor={t.galaxyGlow ? '#a58bff' : '#ff2bd6'} stopOpacity="0.35" />
          <stop offset="100%" stopColor="#000" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id + '-galaxy'} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#5b3cc4" /><stop offset="55%" stopColor="#2a1a6e" /><stop offset="100%" stopColor="#0d0a33" />
        </linearGradient>
      </defs>
      <ellipse cx="100" cy="110" rx="92" ry="80" fill={'url(#' + id + '-glow)'} />
      <ellipse cx="100" cy="178" rx="56" ry="8" fill="#000" opacity="0.35" />
      {cape && <path className="cat-cape" d="M62 112 Q100 96 138 112 L150 176 Q100 186 50 176 Z" fill={wears('cape') ? '#b0123f' : '#7a1fa8'} stroke="#ffd36b" strokeWidth="2" />}
      <path d="M140 160 Q178 150 170 116 Q166 104 158 112 Q164 140 136 150" fill={fur === 'galaxy' ? 'url(#' + id + '-galaxy)' : pal.base} stroke={pal.accent} strokeWidth="2" />
      <ellipse cx="100" cy="146" rx={kitten ? 34 : 40} ry={kitten ? 30 : 36} fill={fur === 'galaxy' ? 'url(#' + id + '-galaxy)' : pal.base} stroke={pal.accent} strokeWidth="2" />
      <ellipse cx="100" cy="154" rx={kitten ? 18 : 22} ry={kitten ? 18 : 22} fill={pal.belly} opacity={fur === 'galaxy' ? 0.5 : 1} />
      <g transform={'translate(100 92) scale(' + head + ') translate(-100 -92)'}>
        <path d="M62 78 L66 38 L90 62 Z" fill={pal.base} stroke={pal.accent} strokeWidth="2" />
        <path d="M138 78 L134 38 L110 62 Z" fill={pal.base} stroke={pal.accent} strokeWidth="2" />
        <path d="M68 70 L69 48 L84 62 Z" fill="#ffb3c8" /><path d="M132 70 L131 48 L116 62 Z" fill="#ffb3c8" />
        <ellipse cx="100" cy="92" rx="44" ry="38" fill={fur === 'galaxy' ? 'url(#' + id + '-galaxy)' : pal.base} stroke={pal.accent} strokeWidth="2" />
        {fur === 'orange_tabby' && <g stroke={pal.accent} strokeWidth="4" strokeLinecap="round"><path d="M100 56 L100 68" /><path d="M88 58 L91 68" /><path d="M112 58 L109 68" /></g>}
        {fur === 'calico' && <g><path d="M60 86 Q70 62 92 66 Q84 84 60 96 Z" fill="#e08a3c" /><path d="M140 84 Q132 64 112 68 Q122 82 142 92 Z" fill="#3a2f2a" /></g>}
        {fur === 'tuxedo' && <path d="M84 108 Q100 92 116 108 Q110 128 100 130 Q90 128 84 108 Z" fill="#f6f6f6" />}
        {fur === 'white_persian' && <g fill="#fff" opacity="0.9"><circle cx="60" cy="100" r="9" /><circle cx="140" cy="100" r="9" /><circle cx="70" cy="118" r="8" /><circle cx="130" cy="118" r="8" /></g>}
        {fur === 'galaxy' && <g fill="#fff">{[[78,74],[120,70],[92,110],[130,100],[70,100],[108,60]].map(([x, y]) => <circle key={x + '-' + y} cx={x} cy={y} r="1.6" className="cat-star" />)}</g>}
        {sleeping ? (
          <g stroke="#2b1a12" strokeWidth="3" fill="none" strokeLinecap="round"><path d="M76 92 Q84 98 92 92" /><path d="M108 92 Q116 98 124 92" /></g>
        ) : (
          <g>
            <ellipse cx="84" cy="90" rx={kitten ? 9 : 8} ry={kitten ? 11 : 10} fill="#2fd27a" /><ellipse cx="116" cy="90" rx={kitten ? 9 : 8} ry={kitten ? 11 : 10} fill="#2fd27a" />
            <ellipse cx="84" cy="91" rx="3.5" ry="8" fill="#111" /><ellipse cx="116" cy="91" rx="3.5" ry="8" fill="#111" />
            <circle cx="86" cy="86" r="2.4" fill="#fff" /><circle cx="118" cy="86" r="2.4" fill="#fff" />
            <path d="M74 80 Q82 74 92 79" stroke="#2b1a12" strokeWidth="2.5" fill="none" /><path d="M108 79 Q118 74 126 80" stroke="#2b1a12" strokeWidth="2.5" fill="none" />
          </g>
        )}
        <path d="M96 104 L104 104 L100 109 Z" fill="#ff7aa2" />
        <path d="M100 109 Q94 116 88 112 M100 109 Q106 116 112 112" stroke="#2b1a12" strokeWidth="2" fill="none" />
        <g stroke={fur === 'tuxedo' || fur === 'galaxy' ? '#ddd' : '#5a3a28'} strokeWidth="1.4"><path d="M70 104 L50 100" /><path d="M70 109 L50 112" /><path d="M130 104 L150 100" /><path d="M130 109 L150 112" /></g>
        {wears('sunglasses') && !sleeping && <g><rect x="70" y="82" width="26" height="16" rx="6" fill="#111" /><rect x="104" y="82" width="26" height="16" rx="6" fill="#111" /><path d="M96 88 L104 88" stroke="#111" strokeWidth="3" /><path d="M74 85 L82 85" stroke="#fff" strokeWidth="2" opacity="0.6" /></g>}
        {t.tiara && !crown && <g className="cat-tiara"><path d="M78 58 L84 46 L92 54 L100 40 L108 54 L116 46 L122 58 Z" fill="#e9e3ff" stroke="#b9a7ff" strokeWidth="1.5" /><circle cx="100" cy="46" r="3" fill="#ff2bd6" /></g>}
        {crown && <g><path d="M74 58 L78 34 L90 48 L100 28 L110 48 L122 34 L126 58 Z" fill="#ffcf3a" stroke="#b8860b" strokeWidth="2" /><circle cx="100" cy="40" r="3.5" fill="#e0115f" /><circle cx="84" cy="50" r="2.5" fill="#00b7ff" /><circle cx="116" cy="50" r="2.5" fill="#00b7ff" /></g>}
        {wears('bow') && <g transform="translate(120 52) rotate(18)"><path d="M0 0 L-14 -9 L-14 9 Z M0 0 L14 -9 L14 9 Z" fill="#ff5fa8" stroke="#c2185b" strokeWidth="1.5" /><circle r="4" fill="#c2185b" /></g>}
      </g>
      {wears('battle_collar') && <g><path d="M70 122 Q100 136 130 122 L130 130 Q100 144 70 130 Z" fill="#3b3f46" stroke="#9aa3ad" strokeWidth="1.5" />{[78,90,100,110,122].map((x) => <path key={x} d={'M' + x + ' 130 l3 7 l3 -7'} fill="#cfd6de" />)}</g>}
      {wears('jingle_bell') && <g><path d="M74 124 Q100 136 126 124" stroke="#e53935" strokeWidth="5" fill="none" /><circle cx="100" cy="138" r="6" fill="#ffd54a" stroke="#b8860b" strokeWidth="1.5" /></g>}
      {showBowl && worn.includes('golden_bowl') && <g><path d="M150 168 Q170 190 190 168 Z" fill="#ffcf3a" stroke="#b8860b" strokeWidth="2" /><ellipse cx="170" cy="168" rx="20" ry="4" fill="#ffe58a" /></g>}
      {sleeping && <text x="140" y="56" className="cat-zzz" fontSize="20" fill="#cfd6ff">z z z</text>}
    </svg>
  );
}
