import type { ReactNode } from 'react';
import type { StatBarModel } from '../../lib/character/statBars';
import { LevelRing } from './LevelRing';
import { StatBars } from './StatBars';

type Props = {
  /** The big avatar, drawn by CharacterScreen so it matches the worn gear. */
  avatar: ReactNode;
  name: string;
  level: number;
  title: string;
  xpIntoLevel: number;
  xpForNext: number;
  stats: StatBarModel;
};

/** Hero header: big avatar, level ring with the XP that is left, title, and stat bars. */
export function CharacterHero({ avatar, name, level, title, xpIntoLevel, xpForNext, stats }: Props) {
  return (
    <section className="char-hero" aria-label="Level and stats">
      <div className="char-hero-top">
        <div className="char-hero-avatar">{avatar}</div>
        <div className="char-hero-info">
          <p className="char-hero-name">{name}</p>
          <LevelRing level={level} xpIntoLevel={xpIntoLevel} xpForNext={xpForNext} />
          <p className="char-hero-title">{title}</p>
          <p className="char-hero-xp" data-testid="char-xp-line"><b>{xpIntoLevel}</b> / {xpForNext} XP to Lv {level + 1}</p>
        </div>
      </div>
      <StatBars model={stats} />
    </section>
  );
}
