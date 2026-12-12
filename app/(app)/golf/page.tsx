'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import '../../golf.css';
import { useCompanionRole } from '../../../components/useCompanionRole';
import { useGolfData } from '../../../components/golf/useGolfData';
import { TrendChart } from '../../../components/golf/TrendChart';
import { GOLF_SEASON_GOAL_YEAR } from '../../../lib/golf/config';
import { golfToday } from '../../../lib/golf/form';
import { coursePassport, golfBadges, personalBestIds, savedRounds, seasonOf, seasonStats, seasonsWithRounds, skillLevels } from '../../../lib/golf/stats';

const fmt = (v: number | null, unit = '') => (v === null ? '—' : v + unit);

export default function GolfPage() {
  const role = useCompanionRole();
  const { data } = useGolfData();
  const current = Number(golfToday().slice(0, 4));
  const [season, setSeason] = useState<number>(current);
  const view = useMemo(() => {
    if (data.status !== 'ready') return null;
    return {
      stats: seasonStats(data.rounds, season),
      seasons: seasonsWithRounds(data.rounds, current),
      skills: skillLevels(data.rounds),
      badges: golfBadges(data.rounds),
      passport: coursePassport(data.rounds),
      pbs: new Set(personalBestIds(data.rounds)),
      rounds: savedRounds(data.rounds).filter((r) => seasonOf(r) === season).reverse(),
      drafts: data.rounds.filter((r) => r.status === 'draft'),
    };
  }, [data, season, current]);

  if (role.status === 'loading' || data.status === 'loading') return <main className="wrap"><p role="status">Loading golf…</p></main>;
  if (role.mode === 'companion') return <main className="wrap"><h1>Golf mode</h1><p className="muted">Golf mode is on the adventurer account for now.</p></main>;
  if (data.status === 'signed-out') return <main className="wrap"><p><Link href="/login?next=%2Fgolf">Sign in</Link> to see your rounds.</p></main>;
  if (data.status === 'error' || !view) return <main className="wrap"><p role="alert">{data.status === 'error' ? data.message : 'Could not load.'}</p></main>;
  const { stats } = view;

  return (
    <main className="wrap golf-page" data-testid="golf-hub">
      <p className="eyebrow">CHARACTER · GOLF MODE</p>
      <h1>Golf season</h1>
      <p className="muted">Each round you log pays {data.xp.round_xp} XP (+{data.xp.detail_bonus_xp} for hole-by-hole), once per round. Free, and never a loss of XP.</p>
      <div className="golf-actions">
        <Link className="btn" href="/golf/log">Log a round</Link>
        <Link className="btn ghost" href="/golf/upload">Upload scorecard photo</Link>
      </div>

      {view.drafts.length > 0 && (
        <section className="panel golf-drafts" aria-label="Scorecards to finish" data-testid="golf-drafts">
          <h2>Scorecards to finish</h2>
          <ul>{view.drafts.map((d) => <li key={d.id}><Link href={'/golf/log?id=' + d.id}>Review photo draft{d.course_name ? ' · ' + d.course_name : ''}</Link></li>)}</ul>
        </section>
      )}

      <section className="panel" aria-label="Season stats" data-testid="golf-stats">
        <div className="golf-season-head">
          <h2>{season} season</h2>
          <label>Season{' '}
            <select value={season} onChange={(e) => setSeason(Number(e.target.value))} data-testid="golf-season">
              {view.seasons.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </label>
        </div>
        <dl className="golf-stat-grid">
          <div><dt>Rounds</dt><dd data-testid="stat-rounds">{stats.rounds}</dd></div>
          <div><dt>Scoring avg (18)</dt><dd data-testid="stat-avg">{fmt(stats.scoringAverage)}</dd></div>
          <div><dt>Best 18</dt><dd data-testid="stat-best18">{stats.best18 ? stats.best18.score : '—'}</dd></div>
          <div><dt>Best 9</dt><dd>{stats.best9 ? stats.best9.score : '—'}</dd></div>
          <div><dt>Fairways</dt><dd data-testid="stat-fir">{fmt(stats.firPct, '%')}</dd></div>
          <div><dt>Greens (GIR)</dt><dd data-testid="stat-gir">{fmt(stats.girPct, '%')}</dd></div>
          <div><dt>Putts / round</dt><dd data-testid="stat-putts">{fmt(stats.puttsPerRound)}</dd></div>
          <div><dt>Scrambling</dt><dd>{fmt(stats.scramblePct, '%')}</dd></div>
          <div><dt>Par 3 avg</dt><dd>{fmt(stats.parAverages[3])}</dd></div>
          <div><dt>Par 4 avg</dt><dd>{fmt(stats.parAverages[4])}</dd></div>
          <div><dt>Par 5 avg</dt><dd>{fmt(stats.parAverages[5])}</dd></div>
          <div><dt>Handicap est.*</dt><dd data-testid="stat-hcp">{fmt(stats.handicapEstimate)}</dd></div>
        </dl>
        <p className="golf-fine">* Estimate from your 18-hole rounds with course rating and slope ({stats.differentialCount} so far, needs 3). Not an official GHIN handicap.</p>
        <h3>Monthly scoring</h3>
        <TrendChart points={stats.monthly} />
      </section>

      <section className="panel" aria-label="Golf skill tree" data-testid="golf-skills">
        <h2>Skill tree</h2>
        <p className="golf-fine">Levels come from your last 20 hole-by-hole rounds.</p>
        <ul className="golf-skills">
          {view.skills.map((s) => (
            <li key={s.key} data-testid={'skill-' + s.key}>
              <div className="golf-skill-head"><strong>{s.name}</strong><span className="golf-level">Lv {s.level}</span></div>
              <div className="golf-bar"><span style={{ width: (s.level * 10) + '%' }} /></div>
              <small>{s.stat}: {s.value === null ? 'no data yet' : s.value + s.unit}{s.next !== null ? ' · next level at ' + s.next + s.unit : ' · max level'}</small>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel" aria-label="Golf badges" data-testid="golf-badges">
        <h2>Badges</h2>
        <ul className="golf-badges">
          {view.badges.map((b) => (
            <li key={b.key} className={b.earned ? 'earned' : 'locked'} data-testid={'badge-' + b.key} data-earned={b.earned ? 'yes' : 'no'}>
              <strong>{b.earned ? '🏅 ' : '🔒 '}{b.name}</strong>
              <small>{b.detail}{b.progress ? ' · ' + b.progress : ''}{b.earnedOn ? ' · ' + b.earnedOn : ''}</small>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel" aria-label="Course passport" data-testid="golf-passport">
        <h2>Course passport</h2>
        {view.passport.length === 0 ? <p className="muted">Every new course you play gets a stamp.</p> : (
          <ul className="golf-passport">{view.passport.map((p) => <li key={p.course}><strong>{p.course}</strong><small>since {p.firstPlayed} · {p.rounds} round{p.rounds === 1 ? '' : 's'}</small></li>)}</ul>
        )}
        <p className="golf-fine">{GOLF_SEASON_GOAL_YEAR} goal: 5 courses new to you.</p>
      </section>

      <section className="panel" aria-label="Rounds" data-testid="golf-rounds">
        <h2>Rounds in {season}</h2>
        {view.rounds.length === 0 ? <p className="muted">No rounds logged for {season} yet.</p> : (
          <ul className="golf-round-list">
            {view.rounds.map((r) => (
              <li key={r.id}>
                <Link href={'/golf/log?id=' + r.id}>
                  <strong>{r.total_score}{r.holes === 9 ? ' (9)' : ''}{view.pbs.has(r.id) ? ' ⭐ PB' : ''}</strong>
                  <span>{r.course_name}</span>
                  <small>{r.played_on}{r.tees ? ' · ' + r.tees : ''}{r.source === 'photo' ? ' · 📷' : ''} · +{r.xp_awarded} XP</small>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="foot"><Link href="/character">Character</Link> · <Link href="/more">Settings</Link></p>
    </main>
  );
}
