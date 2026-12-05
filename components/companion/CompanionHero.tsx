'use client';

import sprite from '../../public/sprites/izzy/izzy-sprite.json';
import { useSpriteFrame } from './useSpriteFrame';

type SpriteFile = {
  z_order: string[];
  cosmetics: Record<string, string[]>;
};

const SHEET = sprite as SpriteFile;
const BASE = new Set(['base_rear', 'base_body', 'base_front', 'fx_rear', 'fx_under', 'fx_over']);

/** 64×96 strips. Suggested sizes: 2× Home 128×192, 3× wardrobe 192×288, 4× zoom 256×384. */
export function CompanionHero({
  worn,
  label = 'Izzy',
  state = 'idle',
  onLevelUpEnd,
  scale = 2,
}: {
  worn: readonly string[];
  label?: string;
  state?: 'idle' | 'levelup';
  onLevelUpEnd?: () => void;
  scale?: 2 | 3 | 4;
}) {
  const frame = useSpriteFrame(state, onLevelUpEnd);
  const size = scale;
  const width = 64 * size;
  const height = 96 * size;
  const strips: { key: string; file: string }[] = [];
  for (const layer of SHEET.z_order) {
    if (BASE.has(layer)) {
      strips.push({ key: layer, file: `${layer}.png` });
      continue;
    }
    for (const id of worn) {
      const layers = SHEET.cosmetics[id];
      if (!layers?.includes(layer)) continue;
      strips.push({ key: `${id}-${layer}`, file: `${id}__${layer}.png` });
    }
  }
  return (
    <div
      className="companion-hero"
      role="img"
      aria-label={`${label}, a pixel adventurer`}
      style={{ position: 'relative', width, height, overflow: 'hidden' }}
    >
      {strips.map((strip) => (
        <span
          key={strip.key}
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage: `url(/sprites/izzy/png/${strip.file})`,
            backgroundRepeat: 'no-repeat',
            backgroundSize: `${1024 * size}px ${96 * size}px`,
            backgroundPosition: `${-64 * size * frame}px 0`,
            imageRendering: 'pixelated',
          }}
        />
      ))}
    </div>
  );
}
