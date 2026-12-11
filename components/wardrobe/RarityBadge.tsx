import { RARITY_FRAME, RARITY_LABEL, type Rarity } from '../../lib/cosmeticRarity';

/** Readable rarity text plus a frame. prefers-reduced-motion: reduce disables the reveal glow. */
export function RarityBadge({ rarity }: { rarity: Rarity }) {
  return (
    <span className={`rarity-badge ${RARITY_FRAME[rarity]}`}>
      {RARITY_LABEL[rarity]}
    </span>
  );
}
