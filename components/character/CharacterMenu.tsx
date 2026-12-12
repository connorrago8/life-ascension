import Link from 'next/link';

type Props = { wardrobeOpen: boolean; onToggleWardrobe: () => void };

/** Wardrobe, Refine Appearance and Life Map as one row of small buttons. */
export function CharacterMenu({ wardrobeOpen, onToggleWardrobe }: Props) {
  return (
    <nav className="char-menu" aria-label="Character options">
      <button type="button" className="char-chip" aria-expanded={wardrobeOpen} aria-controls="adventurer-wardrobe-rewards" onClick={onToggleWardrobe}>
        {wardrobeOpen ? 'Close Wardrobe' : 'Wardrobe'}
      </button>
      <Link className="char-chip" href="/create-hero">Refine Appearance</Link>
      <Link className="char-chip" href="/life-map">Life Map</Link>
      <p className="char-menu-note">Look changes won&apos;t affect your progress.</p>
    </nav>
  );
}
