'use client';

import { useEffect, useState } from 'react';
import sprite from '../../public/sprites/izzy/izzy-sprite.json';
import { PASS_TIERS } from '../../lib/companionPass';
import { useSpriteFrame } from './useSpriteFrame';
import rimfix from '../../public/sprites/izzy/rimfix/manifest.json';

/** Strips with a rim-light cleanup patch (see art/izzy-v1/tools/rim_patch.py). */
const RIMFIX = new Set<string>((rimfix as { strips: string[] }).strips);

type CosmeticEntry = string[] | { layers?: string[]; wear_slot?: string; layer_role?: string };

type SpriteFile = {
  z_order: string[];
  cosmetics: Record<string, CosmeticEntry>;
};

const SHEET = sprite as SpriteFile;
const BASE = new Set(['base_rear', 'base_body', 'base_front', 'fx_rear', 'fx_under', 'fx_over']);
const UNLOCK = new Map(PASS_TIERS.map((tier) => [tier.id, tier.unlockLevel]));

function layersOf(id: string): string[] {
  const entry = SHEET.cosmetics[id];
  if (!entry) return [];
  return Array.isArray(entry) ? entry : entry.layers ?? [];
}

function hiddenLayers(): { tattoo: boolean; aura: boolean } {
  if (typeof window === 'undefined') return { tattoo: false, aura: false };
  return {
    tattoo: window.localStorage.getItem('la.wardrobe.hide.tattoo') === '1',
    aura: window.localStorage.getItem('la.wardrobe.hide.aura') === '1',
  };
}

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
  const [hide, setHide] = useState({ tattoo: false, aura: false });
  useEffect(() => {
    const sync = () => setHide(hiddenLayers());
    sync();
    window.addEventListener('la:wardrobe-hide', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('la:wardrobe-hide', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  const size = scale;
  const width = 64 * size;
  const height = 96 * size;
  const strips: { key: string; file: string; patch?: string }[] = [];
  for (const layer of SHEET.z_order) {
    if (hide.tattoo && layer === 'cos_tattoo') continue;
    if (hide.aura && layer === 'cos_aura') continue;
    if (BASE.has(layer)) {
      strips.push({ key: layer, file: `${layer}.png`, patch: RIMFIX.has(layer) ? `${layer}.svg` : undefined });
      continue;
    }
    // every worn id on this layer is drawn; sharing a layer does not drop an id
    const onLayer = worn.filter((id) => layersOf(id).includes(layer));
    onLayer.sort((a, b) => (UNLOCK.get(a) ?? 0) - (UNLOCK.get(b) ?? 0) || a.localeCompare(b));
    for (const id of onLayer) {
      strips.push({ key: `${id}-${layer}`, file: `${id}__${layer}.png`, patch: RIMFIX.has(`${id}__${layer}`) ? `${id}__${layer}.svg` : undefined });
    }
  }
  return (
    <div
      className="companion-hero"
      role="img"
      aria-label={`${label}, a pixel adventurer`}
      style={{ position: 'relative', width, height, overflow: 'visible' }}
    >
      {strips.map((strip) => [strip.file, strip.patch].filter((file): file is string => !!file).map((file, index) => (
        <span
          key={`${strip.key}-${index}`}
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage: `url(/sprites/izzy/${index === 0 ? 'png' : 'rimfix'}/${file})`,
            backgroundRepeat: 'no-repeat',
            backgroundSize: `${1024 * size}px ${96 * size}px`,
            backgroundPosition: `${-64 * size * frame}px 0`,
            imageRendering: 'pixelated',
          }}
        />
      )))}
    </div>
  );
}
