import type { ReactNode } from 'react';
import type { CatFurniture } from '../../lib/cat/config';

/** The cat's little room. Only furniture already reached is passed in. */
export function CatRoom({ furniture, children }: { furniture: readonly CatFurniture[]; children: ReactNode }) {
  const has = (id: CatFurniture['id']) => furniture.some((f) => f.id === id);
  const litter = furniture.find((f) => f.id === 'litter_box');
  return (
    <>
    <div className="cat-room" data-testid="cat-room">
      <svg className="cat-room-bg" viewBox="0 0 360 220" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
        <rect x="0" y="0" width="360" height="170" fill="#1c1233" />
        <rect x="0" y="170" width="360" height="50" fill="#3a2440" />
        <path d="M0 170 H360" stroke="#5b3d66" strokeWidth="2" />
        <rect x="150" y="30" width="60" height="44" rx="4" fill="#2b2050" stroke="#6b52a8" strokeWidth="3" />
        <path d="M180 30 V74 M150 52 H210" stroke="#6b52a8" strokeWidth="2" />
        {has('cat_house') && <g data-testid="furniture-cat_house"><title>Lil cat house</title>
          <path d="M14 182 L14 128 L48 100 L82 128 L82 182 Z" fill="#ff7ab8" stroke="#c2185b" strokeWidth="3" />
          <path d="M8 130 L48 94 L88 130" fill="none" stroke="#ffd36b" strokeWidth="6" strokeLinecap="round" />
          <path d="M34 182 V156 a14 14 0 0 1 28 0 V182 Z" fill="#2a0f27" />
          <circle cx="48" cy="120" r="5" fill="#ffd36b" /></g>}
        {has('cat_tree') && <g data-testid="furniture-cat_tree"><title>Cat tree</title>
          <rect x="300" y="70" width="12" height="112" fill="#c9a27a" />
          <rect x="276" y="176" width="64" height="10" rx="4" fill="#8a6a8f" />
          <rect x="280" y="120" width="56" height="10" rx="4" fill="#8a6a8f" />
          <rect x="286" y="62" width="44" height="12" rx="5" fill="#a77fb0" />
          <circle cx="292" cy="140" r="5" fill="#ff5fa8" /><path d="M292 130 V135" stroke="#ddd" /></g>}
        {has('litter_box') && <g data-testid="furniture-litter_box"><title>Litter box</title>
          <rect x="222" y="168" width="56" height="18" rx="4" fill="#4fc3c8" stroke="#2a8a8f" strokeWidth="2" />
          <path d="M228 168 q8 -6 14 0 q8 -6 14 0 q8 -6 14 0" fill="#e8d9b5" />
          <text x="250" y="160" fontSize="10" fill="#cfd6ff" textAnchor="middle">✨ do not ✨</text></g>}
      </svg>
      <div className="cat-room-cat">{children}</div>
    </div>
    {litter && <p className="cat-quip cat-room-quip" data-testid="litter-quip">“{litter.quip}”</p>}
    </>
  );
}
