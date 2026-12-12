import { progressPercent } from '../../lib/chores/board';

const RADIUS = 52;
const CIRC = 2 * Math.PI * RADIUS;

export function ProgressRing({ done, total, cleared }: { done: number; total: number; cleared: boolean }) {
  const percent = progressPercent(done, total);
  return (
    <div className={`chore-ring${cleared ? ' is-cleared' : ''}`} role="progressbar" aria-valuemin={0} aria-valuemax={100}
      aria-valuenow={percent} aria-label="Week progress" data-testid="chore-progress">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <defs>
          <linearGradient id="chore-ring-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--la-cyan, #00f0ff)" />
            <stop offset="100%" stopColor="var(--la-gold, #c9a227)" />
          </linearGradient>
        </defs>
        <circle className="chore-ring-track" cx="60" cy="60" r={RADIUS} />
        <circle className="chore-ring-fill" cx="60" cy="60" r={RADIUS} strokeDasharray={CIRC}
          strokeDashoffset={CIRC * (1 - percent / 100)} transform="rotate(-90 60 60)" data-testid="chore-progress-fill"
          data-percent={percent} />
      </svg>
      <div className="chore-ring-center">
        <strong data-testid="chore-count">{done}/{total}</strong>
        <small>{percent}% done</small>
      </div>
    </div>
  );
}
