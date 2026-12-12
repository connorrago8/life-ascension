import Link from 'next/link';
import { WELLNESS_EMPTY, WELLNESS_HELP_HREF } from '../../lib/wellness';
import { readingSummary, sourceLine, type WellnessStatus } from '../../lib/character/wellnessStatus';

/** Wellness: connected sources with their last sync, plus the latest sleep and steps. */
export function WellnessCard({ status }: { status: WellnessStatus | null }) {
  return (
    <section className="char-card wellness" id="wellness" aria-labelledby="wellness-heading" data-testid="wellness-card"
      data-connected={status === null ? 'unknown' : status.connected ? 'true' : 'false'}>
      <h2 id="wellness-heading">Wellness</h2>
      {status === null && <p className="wellness-empty">Wellness status is unavailable right now. Refresh to retry.</p>}
      {status && !status.connected && (
        <p className="wellness-empty">{WELLNESS_EMPTY} · <Link className="wellness-help" href="/settings/connectors">Connect Oura</Link> · <a className="wellness-help" href={WELLNESS_HELP_HREF}>Apple Health</a></p>
      )}
      {status && status.connected && (
        <>
          <ul className="char-wellness-sources" aria-label="Connected health sources">
            {status.sources.map((source) => (
              <li key={source.connector} data-state={source.state} data-connector={source.connector}>
                <span className="char-wellness-dot" aria-hidden="true" />
                <span>{sourceLine(source)}</span>
              </li>
            ))}
          </ul>
          {status.reading && (() => {
            const summary = readingSummary(status.reading);
            return (
              <>
                <div className="wellness-readings" role="list" aria-label={`Latest reading, ${summary.date}`}>
                  {summary.sleep && <div className="wellness-reading" role="listitem"><span>Sleep</span><strong>{summary.sleep}</strong></div>}
                  {summary.steps && <div className="wellness-reading" role="listitem"><span>Steps</span><strong>{summary.steps}</strong></div>}
                </div>
                <p className="wellness-date">Night of {summary.date}</p>
              </>
            );
          })()}
          {!status.reading && <p className="wellness-date">No sleep night saved yet.</p>}
          <p className="wellness-date"><Link className="wellness-help" href="/settings/connectors">Manage connected apps</Link></p>
        </>
      )}
    </section>
  );
}
