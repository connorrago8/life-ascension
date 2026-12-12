import type { MonthPoint } from '../../lib/golf/stats';

/** Simple monthly scoring-average bars (18-hole equivalent). Lower is better. */
export function TrendChart({ points }: { points: MonthPoint[] }) {
  if (points.length === 0) return <p className="muted">Log a round to start the chart.</p>;
  const max = Math.max(...points.map((p) => p.average));
  const min = Math.min(...points.map((p) => p.average));
  const floor = Math.max(0, min - 10);
  const label = (m: string) => new Date(m + '-15T12:00:00Z').toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
  return (
    <div className="golf-trend" role="img" aria-label={'Monthly scoring average: ' + points.map((p) => label(p.month) + ' ' + p.average).join(', ')} data-testid="golf-trend">
      {points.map((p) => (
        <div key={p.month} className={'golf-trend-col' + (p.average === min ? ' best' : '')}>
          <span className="golf-trend-val">{p.average}</span>
          <span className="golf-trend-bar" style={{ height: Math.max(8, ((p.average - floor) / Math.max(1, max - floor)) * 100) + '%' }} />
          <span className="golf-trend-month">{label(p.month)}</span>
        </div>
      ))}
    </div>
  );
}
