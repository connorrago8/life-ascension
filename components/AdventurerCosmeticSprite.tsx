'use client';

import type { ReactNode } from 'react';
import { visibleCosmeticIds } from '../lib/adventurerCosmetics';
import { WEAR_SLOT_BY_ID, WEAR_SLOT_LAYER } from '../lib/cosmeticLayers';

/** Connor's cosmetic figure. Pieces paint in wear-slot order, tattoos under gloves and tops. */

const SKIN = '#c4926a';
const SKIN_D = '#8d5e42';
const HAIR = '#141820';
const EYE = '#0c0e12';
const CYAN = '#00f0ff';
const MAGENTA = '#ff2bd6';
const GOLD = '#c9a227';
const MOUTH = '#4a302c';
const TUNIC = '#1c2128';
const TUNIC_D = '#10141a';
const PANTS = '#2c241c';
const PANTS_D = '#1a140f';
const BOOT = '#16110d';
const GUN = '#5c6570';

type Shape = readonly [number, number, number, number, string];

const BASE: readonly Shape[] = [
  [26, 6, 16, 3, HAIR],
  [24, 9, 20, 4, HAIR],
  [22, 13, 3, 8, HAIR],
  [43, 13, 3, 10, HAIR],
  [26, 14, 16, 12, SKIN],
  [26, 24, 16, 2, SKIN_D],
  [30, 26, 8, 4, SKIN],
  [28, 16, 4, 1, HAIR],
  [36, 16, 4, 1, HAIR],
  [28, 17, 3, 3, EYE],
  [37, 17, 3, 3, EYE],
  [29, 18, 1, 1, CYAN],
  [38, 18, 1, 1, CYAN],
  [32, 20, 3, 2, SKIN_D],
  [29, 23, 8, 1, MOUTH],
  [14, 32, 40, 6, TUNIC],
  [18, 38, 32, 16, TUNIC],
  [20, 52, 28, 4, TUNIC_D],
  [28, 32, 12, 1, GOLD],
  [18, 40, 2, 10, TUNIC_D],
  [48, 40, 2, 10, TUNIC_D],
  [33, 44, 2, 1, MAGENTA],
  [8, 34, 8, 16, SKIN],
  [52, 34, 8, 16, SKIN],
  [8, 38, 2, 10, SKIN_D],
  [58, 38, 2, 10, SKIN_D],
  [8, 50, 2, 5, SKIN],
  [11, 50, 2, 5, SKIN],
  [14, 50, 2, 4, SKIN],
  [52, 50, 2, 4, SKIN],
  [55, 50, 2, 5, SKIN],
  [58, 50, 2, 5, SKIN],
  [18, 56, 32, 6, PANTS],
  [20, 62, 8, 30, PANTS],
  [40, 62, 8, 30, PANTS],
  [20, 62, 2, 30, PANTS_D],
  [46, 62, 2, 30, PANTS_D],
  [18, 92, 12, 10, BOOT],
  [38, 92, 12, 10, BOOT],
  [18, 100, 12, 2, '#0a0806'],
  [38, 100, 12, 2, '#0a0806'],
  [20, 94, 3, 2, GOLD],
  [40, 94, 3, 2, GOLD],
];

function Pixels({ shapes }: { shapes: readonly Shape[] }) {
  return shapes.map(([x, y, w, h, fill], index) => (
    <rect key={`${x}-${y}-${w}-${index}`} x={x} y={y} width={w} height={h} fill={fill} />
  ));
}

function CosmeticPiece({ id }: { id: string }) {
  switch (id) {
    case 'obsidian-pauldrons':
      return (
        <g>
          <ellipse cx="40" cy="60" rx="30" ry="46" stroke={CYAN} strokeWidth="1" opacity="0.45" fill="none" />
          <ellipse cx="40" cy="60" rx="34" ry="50" stroke={MAGENTA} strokeWidth="1" opacity="0.3" fill="none" />
          <rect x="8" y="28" width="14" height="10" fill="#0c0e12" stroke={GOLD} strokeWidth="0.6" />
          <rect x="46" y="28" width="14" height="10" fill="#0c0e12" stroke={GOLD} strokeWidth="0.6" />
        </g>
      );
    case 'void-aura':
      return (
        <g>
          <rect x="60" y="22" width="12" height="8" fill="#101218" stroke={CYAN} strokeWidth="0.6" />
          <rect x="63" y="24" width="4" height="3" fill={CYAN} opacity="0.7" />
        </g>
      );
    case 'pathfinder-cloak':
      return (
        <g>
          <rect x="12" y="32" width="14" height="16" fill="#1a140f" />
          <rect x="46" y="32" width="14" height="16" fill="#1a140f" />
          <rect x="12" y="32" width="14" height="1" fill={GOLD} />
        </g>
      );
    case 'neon-trim-cloak':
      return <rect x="28" y="40" width="12" height="8" fill={MAGENTA} opacity="0.35" />;
    case 'storm-cape':
      return (
        <g>
          <rect x="36" y="16" width="8" height="4" fill="#101218" stroke={CYAN} strokeWidth="0.5" />
          <rect x="38" y="17" width="3" height="2" fill={CYAN} opacity="0.7" />
        </g>
      );
    case 'shadow-hood':
      return (
        <g>
          <rect x="8" y="48" width="8" height="6" fill="#2a241c" />
          <rect x="52" y="48" width="8" height="6" fill="#2a241c" />
          <rect x="8" y="50" width="8" height="1" fill={GOLD} />
          <rect x="52" y="50" width="8" height="1" fill={GOLD} />
        </g>
      );
    case 'ember-circlet':
      return <rect x="10" y="38" width="6" height="2" fill={CYAN} />;
    case 'silver-mask':
      return (
        <g>
          <rect x="26" y="16" width="16" height="6" fill="#c5ccd6" />
          <rect x="28" y="18" width="3" height="2" fill={EYE} />
          <rect x="37" y="18" width="3" height="2" fill={EYE} />
        </g>
      );
    case 'cyber-visor':
      return (
        <g>
          <rect x="24" y="16" width="20" height="6" fill="#14181f" stroke={CYAN} strokeWidth="0.6" />
          <rect x="27" y="18" width="5" height="2" fill={CYAN} opacity="0.8" />
          <rect x="36" y="18" width="5" height="2" fill={MAGENTA} opacity="0.55" />
        </g>
      );
    case 'dark-tunic':
      return <rect x="18" y="56" width="32" height="34" fill="#1a1e24" />;
    case 'obsidian-vest':
      return (
        <g>
          <rect x="20" y="34" width="28" height="18" fill="#0c0e12" stroke={GUN} strokeWidth="0.6" />
          <rect x="32" y="38" width="4" height="8" fill={GUN} />
        </g>
      );
    case 'longcoat':
      return (
        <g>
          <rect x="10" y="50" width="6" height="2" fill={CYAN} />
          <rect x="52" y="50" width="6" height="2" fill={CYAN} />
          <rect x="12" y="52" width="2" height="2" fill={CYAN} opacity="0.7" />
        </g>
      );
    case 'gold-filigree-armor':
      return (
        <g>
          <rect x="8" y="28" width="12" height="10" fill="#12141a" />
          <rect x="8" y="28" width="12" height="1" fill={GOLD} />
          <rect x="10" y="32" width="8" height="1" fill={GOLD} />
        </g>
      );
    case 'legendary-coat':
      return (
        <g>
          <rect x="10" y="34" width="6" height="28" fill="#101218" />
          <rect x="52" y="34" width="6" height="28" fill="#101218" />
          <rect x="12" y="36" width="2" height="16" fill={GOLD} />
          <rect x="54" y="48" width="2" height="8" fill={CYAN} />
        </g>
      );
    case 'traveler-pants':
      return <rect x="42" y="8" width="3" height="12" fill="#9ec9d6" />;
    case 'rune-belt':
      return (
        <g>
          <rect x="10" y="42" width="6" height="2" fill={CYAN} opacity="0.8" />
          <rect x="52" y="42" width="6" height="2" fill={CYAN} opacity="0.8" />
        </g>
      );
    case 'road-boots':
      return (
        <g>
          <rect x="20" y="34" width="28" height="16" fill="#242830" />
          <rect x="24" y="36" width="20" height="1" fill="#3a4150" />
        </g>
      );
    case 'warden-boots':
      return (
        <g>
          <rect x="16" y="88" width="14" height="14" fill="#0c0e12" />
          <rect x="38" y="88" width="14" height="14" fill="#0c0e12" />
          <rect x="18" y="92" width="8" height="1" fill={CYAN} />
          <rect x="40" y="92" width="8" height="1" fill={CYAN} />
        </g>
      );
    case 'leather-bracers':
      return <rect x="14" y="52" width="2" height="2" fill={GUN} />;
    case 'scarred-gloves':
      return <rect x="26" y="12" width="16" height="2" fill={GOLD} />;
    case 'void-gauntlets':
      return (
        <g>
          <rect x="6" y="42" width="10" height="12" fill="#101218" stroke={MAGENTA} strokeWidth="0.6" />
          <rect x="52" y="42" width="10" height="12" fill="#101218" stroke={MAGENTA} strokeWidth="0.6" />
        </g>
      );
    case 'neon-edge-bracers':
      return (
        <g>
          <rect x="8" y="40" width="8" height="8" fill="#14181f" />
          <rect x="52" y="40" width="8" height="8" fill="#14181f" />
          <rect x="8" y="40" width="8" height="1" fill={CYAN} />
          <rect x="52" y="40" width="8" height="1" fill={CYAN} />
        </g>
      );
    case 'iron-pauldrons':
      return (
        <g>
          <rect x="16" y="88" width="14" height="14" fill="#1a140f" />
          <rect x="38" y="88" width="14" height="14" fill="#1a140f" />
          <rect x="18" y="92" width="6" height="1" fill={GUN} />
          <rect x="40" y="92" width="6" height="1" fill={GUN} />
        </g>
      );
    case 'arcane-shoulders':
      return (
        <g>
          <rect x="10" y="28" width="12" height="8" fill="#14121c" stroke={MAGENTA} strokeWidth="0.6" />
          <rect x="46" y="28" width="12" height="8" fill="#14121c" stroke={CYAN} strokeWidth="0.6" />
        </g>
      );
    case 'rune-lantern-pack':
      return (
        <g>
          <rect x="58" y="40" width="8" height="12" fill="#14120c" stroke={GOLD} strokeWidth="0.6" />
          <rect x="60" y="42" width="4" height="6" fill={MAGENTA} />
        </g>
      );
    default:
      return null;
  }
}

function paint(id: string): ReactNode {
  return <g key={id} shapeRendering="crispEdges"><CosmeticPiece id={id} /></g>;
}

export function AdventurerCosmeticSprite({ worn, label = 'Adventurer' }: { worn: readonly string[]; label?: string }) {
  const order = visibleCosmeticIds(worn);
  const behind = order.filter((id) => (WEAR_SLOT_LAYER[WEAR_SLOT_BY_ID.adventurer[id]?.wearSlot ?? ''] ?? 99) < 5);
  const front = order.filter((id) => !behind.includes(id));
  return (
    <svg className="adventurer-cosmetic-sprite" viewBox="0 0 80 112" role="img" aria-label={`${label}, wearing cosmetic gear`}>
      {behind.map(paint)}
      <g shapeRendering="crispEdges">
        <Pixels shapes={BASE} />
      </g>
      {front.map(paint)}
    </svg>
  );
}
