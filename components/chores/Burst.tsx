'use client';

import { useEffect, useState } from 'react';
import type { BurstLevel } from '../../lib/chores/board';
import { burstParticles, prefersReducedMotion } from '../../lib/chores/burst';

/** A short sparkle (one chore) or confetti (room or board cleared). Fixed layout, no randomness. With reduced
 * motion it becomes a still star that fades out with no movement. */
export function Burst({ level, burstKey }: { level: BurstLevel; burstKey: number }) {
  const [visible, setVisible] = useState(true);
  const [still, setStill] = useState(false);
  useEffect(() => {
    setVisible(true);
    setStill(prefersReducedMotion());
    const timer = setTimeout(() => setVisible(false), level === 'sparkle' ? 900 : 1600);
    return () => clearTimeout(timer);
  }, [burstKey, level]);
  if (!visible) return null;
  if (still) return <span className={`chore-burst-still level-${level}`} aria-hidden="true">✦</span>;
  return (
    <span className={`chore-burst level-${level}`} aria-hidden="true" data-testid={`chore-burst-${level}`}>
      {burstParticles(level).map((p, i) => (
        <i key={i} className={`tone-${p.tone}`}
          style={{ '--a': `${p.angle}deg`, '--d': `${p.distance}px`, animationDelay: `${p.delay}ms` } as React.CSSProperties} />
      ))}
    </span>
  );
}
