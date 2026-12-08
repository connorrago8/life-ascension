import Link from 'next/link';
import { CompanionHero } from './CompanionHero';
import { RarityBadge } from '../wardrobe/RarityBadge';
import { cosmeticTitle } from '../../lib/levelTitles';
import { PROFILE_EMPTY, activityWeekLine, favoriteGear, recentGear, type ProfileGear } from '../../lib/izzyProfile';
import type { Rarity } from '../../lib/cosmeticRarity';

export function IzzyProfileCard({
  level,
  xp,
  xpForNext,
  worn,
  gear,
  favoriteId,
  activeDays,
  readOnly = false,
  error = false,
  onPin,
}: {
  level: number;
  xp: number;
  xpForNext: number;
  worn: readonly string[];
  gear: readonly ProfileGear[];
  favoriteId: string | null;
  activeDays: number | null;
  readOnly?: boolean;
  error?: boolean;
  onPin?: (id: string) => void;
}) {
  if (error) return <p role="status">{PROFILE_EMPTY.error}</p>;
  const recent = recentGear(gear);
  const favorite = favoriteGear(gear, favoriteId);
  const into = Math.max(0, Math.min(xp, xpForNext));
  return (
    <section className="izzy-profile" aria-label="Izzy's profile">
      <CompanionHero worn={worn} scale={2} />
      <div>
        <h2>Izzy</h2>
        <p>{cosmeticTitle(level, 'izzy')}</p>
        <p>Level {level}</p>
        <div role="progressbar" aria-valuemin={0} aria-valuemax={xpForNext} aria-valuenow={into} aria-label={`${xp} of ${xpForNext}`}>
          <span>{xp}/{xpForNext}</span>
        </div>
        {activeDays != null && <p>{activityWeekLine(activeDays)}</p>}
        <p>Recent gear</p>
        {recent.length === 0 ? <p>{PROFILE_EMPTY.badges}</p> : (
          <ul>
            {recent.map((item) => <li key={item.id}>{item.label}</li>)}
          </ul>
        )}
        {favorite ? (
          <p>
            {favorite.label}
            {favorite.wearSlotLabel ? ` · ${favorite.wearSlotLabel}` : ''}
            {favorite.rarity ? <> <RarityBadge rarity={favorite.rarity as Rarity} /></> : null}
          </p>
        ) : <p>{PROFILE_EMPTY.favorite}</p>}
        <Link href="/companion/character">View Character</Link>
        {!readOnly && <Link href="/companion/history">View History</Link>}
        {!readOnly && favorite && onPin && (
          <button type="button" onClick={() => onPin(favorite.id)}>Pin favorite</button>
        )}
      </div>
    </section>
  );
}
