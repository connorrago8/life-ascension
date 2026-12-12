import Link from 'next/link';
import { statHint, type StatBarModel } from '../../lib/character/statBars';

/** STR / AGI / INT / END / LCK as small labeled bars, with a friendly line when no points are spent. */
export function StatBars({ model }: { model: StatBarModel }) {
  const hint = statHint(model);
  return (
    <div className="char-stats" data-empty={model.empty ? 'true' : 'false'}>
      <ul className="char-stat-list" aria-label="Stats">
        {model.bars.map((bar) => (
          <li key={bar.key} className="char-stat" aria-label={`${bar.label} ${bar.value}`}>
            <span className="char-stat-short" aria-hidden="true">{bar.short}</span>
            <span className="char-stat-track" aria-hidden="true"><span className="char-stat-fill" style={{ width: `${bar.percent}%` }} /></span>
            <span className="char-stat-value" aria-hidden="true">{bar.value}</span>
          </li>
        ))}
      </ul>
      {hint && (
        <p className="char-stat-hint" data-testid="char-stat-hint">
          {hint} <Link href="/play/delve">Spend in the Crypt</Link>
        </p>
      )}
    </div>
  );
}
