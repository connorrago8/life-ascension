'use client';

import { STREAK_REWARDS } from '../../lib/izzyCompanion/config';
import { nextReward, streakReward, visibleLadder } from '../../lib/izzyCompanion/ladder';

const ICON: Record<string, string> = { title: '❖', outfit: '✧', color: '◐', scene: '▲', mystery: '?' };

/** Exactly what she gets next. Level 10 always shows as a mystery. */
export function NextRewardCard({ level, xpLeft }: { level: number; xpLeft: number }) {
  const next = nextReward(level);
  if (!next) return null;
  return (
    <section className="iz-card iz-next" data-testid="next-reward" aria-label="Next reward">
      <p className="iz-eyebrow">Next reward · Level {next.level}</p>
      <ul className="iz-reward-chips">
        {next.rewards.map((r) => (
          <li key={r.label} data-kind={r.kind}><span aria-hidden="true">{ICON[r.kind]}</span><span><strong>{r.label}</strong><small>{r.detail}</small></span></li>
        ))}
      </ul>
      <p className="iz-fine">{xpLeft} XP to go. Today’s games get you there faster.</p>
    </section>
  );
}

export function StreakCard({ streak, checkedIn, onCheckIn, busy }: { streak: number; checkedIn: boolean; onCheckIn: () => void; busy: boolean }) {
  const { earned, next, toNext } = streakReward(streak);
  return (
    <section className="iz-card iz-streak" data-testid="streak-card" aria-label="Daily streak">
      <div className="iz-streak-num" data-lit={streak > 0}><span aria-hidden="true">✹</span><strong>{streak}</strong><small>day streak</small></div>
      <div className="iz-streak-body">
        <p>{next ? <>{toNext} more {toNext === 1 ? 'day' : 'days'} for <strong>{next.label}</strong></> : 'Every streak reward earned!'}</p>
        <div className="iz-pips" aria-hidden="true">{STREAK_REWARDS.map((r) => <span key={r.days} data-on={streak >= r.days}>{r.days}</span>)}</div>
        {earned.length > 0 && <p className="iz-fine">Earned: {earned.map((r) => r.label).join(', ')}</p>}
        <button type="button" className="iz-btn" onClick={onCheckIn} disabled={checkedIn || busy} data-testid="daily-checkin">
          {checkedIn ? '✓ Checked in today' : 'Daily check-in · +1 XP'}
        </button>
      </div>
    </section>
  );
}

export function RewardLadder({ level }: { level: number }) {
  return (
    <section className="iz-card iz-ladder" data-testid="reward-ladder" aria-labelledby="iz-ladder-title">
      <h2 id="iz-ladder-title">Your reward path</h2>
      <ol>
        {visibleLadder(level).map((step) => (
          <li key={step.level} data-state={level >= step.level ? 'earned' : step.level === level + 1 ? 'next' : 'locked'}>
            <span className="iz-ladder-lv">Lv {step.level}</span>
            <span className="iz-ladder-items">{step.rewards.map((r) => <span key={r.label}><span aria-hidden="true">{ICON[r.kind]}</span> {r.label}</span>)}</span>
            <span className="iz-ladder-mark" aria-label={level >= step.level ? 'Earned' : 'Locked'}>{level >= step.level ? '✓' : ''}</span>
          </li>
        ))}
      </ol>
      <p className="iz-fine">Everything is earned, cosmetic and free. Nothing is random.</p>
    </section>
  );
}
