const RADIUS = 52;
const CIRC = 2 * Math.PI * RADIUS;

type Props = { level: number; xpIntoLevel: number; xpForNext: number };

/** Progress ring toward the next level. The center shows the current level. */
export function LevelRing({ level, xpIntoLevel, xpForNext }: Props) {
  const fraction = xpForNext > 0 ? Math.min(1, Math.max(0, xpIntoLevel / xpForNext)) : 0;
  return (
    <div className="char-ring" role="progressbar" aria-valuemin={0} aria-valuemax={xpForNext} aria-valuenow={xpIntoLevel}
      aria-label={`Level ${level}: ${xpIntoLevel} of ${xpForNext} XP toward level ${level + 1}`} data-testid="char-ring">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <defs>
          <linearGradient id="char-ring-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--la-cyan, #00f0ff)" />
            <stop offset="100%" stopColor="var(--la-gold, #c9a227)" />
          </linearGradient>
        </defs>
        <circle className="char-ring-track" cx="60" cy="60" r={RADIUS} />
        <circle className="char-ring-fill" cx="60" cy="60" r={RADIUS} strokeDasharray={CIRC}
          strokeDashoffset={CIRC * (1 - fraction)} transform="rotate(-90 60 60)" data-percent={Math.round(fraction * 100)} />
      </svg>
      <div className="char-ring-center" aria-hidden="true">
        <small>LEVEL</small>
        <strong>{level}</strong>
      </div>
    </div>
  );
}
