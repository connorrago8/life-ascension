'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { DailyJournal } from '../../../../components/home/DailyJournal';
import { CompanionHero } from '../../../../components/companion/CompanionHero';
import { useCompanionWardrobe } from '../../../../components/companion/CompanionWardrobe';
import { HeartsMeter } from '../../../../components/couple/HeartsMeter';
import { SundayRecapCard } from '../../../../components/couple/SundayRecapCard';
import { IzzyStoryTutorial } from '../../../../components/companion/IzzyStoryTutorial';
import { TodaysGames } from '../../../../components/izzy/DailyGames';
import { ConnorSawYou } from '../../../../components/izzy/credits';
import { SealedPhotos } from '../../../../components/izzy/SealedPhotos';
import { SendConnorQuest } from '../../../../components/izzy/SendConnorQuest';
import { NextRewardCard, StreakCard } from '../../../../components/izzy/RewardPath';
import { loadDailyStatus, recordDailyPlay, type DailyStatus } from '../../../../components/izzy/dailyClient';
import { COMPANION_LOG_RECEIPT_KEY, IZZY_TUTORIAL_STORAGE_KEY, activityReceiptMessage, izzyTutorialAlreadySeen, type ActivityReceipt } from '../../../../lib/companionAccess';
import { cosmeticTitle } from '../../../../lib/levelTitles';
import { levelFor } from '../../../../lib/level';
import { greeting, pickLook } from '../../../../lib/izzyCompanion/ladder';
import { supabase } from '../../../../lib/supabase';
import { useCompanionBoard } from '../useCompanionBoard';

export const IZZY_LOOK_KEY = 'la.izzy.look';

function chicagoHour(): number {
  return Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hourCycle: 'h23' }).format(new Date())) % 24;
}

/** Izzy's Home: her animated hero, level, streak, today's games and one-tap quest sending. */
export default function CompanionModeHome() {
  const { board, ready, message, reload } = useCompanionBoard();
  const { wardrobe, banner } = useCompanionWardrobe();
  const [daily, setDaily] = useState<DailyStatus | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);
  const [showTutorial, setShowTutorial] = useState(false);
  const [xpBonus, setXpBonus] = useState(0);
  const [heroState, setHeroState] = useState<'idle' | 'levelup'>('idle');
  const [busy, setBusy] = useState(false);
  const [look, setLook] = useState<{ scene?: string; glow?: string } | null>(null);
  const lastLevel = useRef<number | null>(null);

  const [openQuests, setOpenQuests] = useState<number | null>(null);
  useEffect(() => {
    if (!ready || !board) return;
    let cancel = false;
    void supabase().rpc('companion_home_metrics').then(({ data, error }) => {
      if (cancel || error || !data) return;
      const metrics = data as { openQuests?: number };
      setOpenQuests(typeof metrics.openQuests === 'number' ? metrics.openQuests : null);
    });
    return () => { cancel = true; };
  }, [ready, board]);
  const refreshDaily = useCallback(async () => { setDaily(await loadDailyStatus()); }, []);
  useEffect(() => { void refreshDaily(); }, [refreshDaily]);
  useEffect(() => {
    try { setLook(JSON.parse(window.localStorage.getItem(IZZY_LOOK_KEY) ?? 'null')); } catch { setLook(null); }
  }, []);
  useEffect(() => {
    const raw = window.sessionStorage.getItem(COMPANION_LOG_RECEIPT_KEY);
    if (!raw) return;
    window.sessionStorage.removeItem(COMPANION_LOG_RECEIPT_KEY);
    try { setReceipt(activityReceiptMessage(JSON.parse(raw) as ActivityReceipt)); } catch { setReceipt(null); }
  }, []);
  useEffect(() => {
    if (!board || board.bond?.role !== 'companion') return;
    let cancel = false;
    void supabase().from('companion_tutorial_seen').select('izzy_seen_at').eq('user_id', board.userId).maybeSingle()
      .then(({ data }) => {
        if (cancel) return;
        const stored = window.localStorage.getItem(IZZY_TUTORIAL_STORAGE_KEY);
        if (data?.izzy_seen_at) window.localStorage.setItem(IZZY_TUTORIAL_STORAGE_KEY, board.userId);
        if (!izzyTutorialAlreadySeen(board.userId, window.localStorage.getItem(IZZY_TUTORIAL_STORAGE_KEY) ?? stored, data?.izzy_seen_at)) setShowTutorial(true);
      });
    return () => { cancel = true; };
  }, [board]);

  const xp = (wardrobe?.xp ?? 0) + xpBonus;
  const progress = levelFor(xp);
  const level = wardrobe ? Math.max(wardrobe.level, progress.level) : 1;
  useEffect(() => {
    if (!wardrobe) return;
    if (lastLevel.current != null && level > lastLevel.current) setHeroState('levelup');
    lastLevel.current = level;
  }, [level, wardrobe]);

  function played(next: DailyStatus) {
    if (next.awarded) setXpBonus((b) => b + (next.awarded ?? 0));
    setDaily(next);
  }
  async function checkIn() {
    setBusy(true);
    const result = await recordDailyPlay('checkin');
    setBusy(false);
    if (result.status) played(result.status);
  }

  if (!ready) return <main className="wrap companion-page iz-home"><p className="role-loading" role="status">Gathering your story…</p></main>;
  const name = board?.identity?.displayName || 'Izzy';
  const title = board?.identity?.title;
  const partnerName = board?.bond?.partnerName || 'Connor';
  const worn = (wardrobe?.items ?? []).filter((item) => item.worn).map((item) => item.id);
  const xpForNext = progress.xpForNext;
  const xpInto = wardrobe ? progress.xpIntoLevel : 0;
  const scene = pickLook(level, look);
  const forMe = (board?.quests ?? []).filter((row) => (row as { toUser?: string }).toUser === board?.userId && !['completed', 'declined'].includes(row.status));
  const loadFailed = Boolean(message && message.startsWith("Couldn't load"));
  return (
    <main className="wrap companion-page companion-mode-home iz-home">
      <section className={`iz-hero iz-scene-${scene.scene} iz-glow-${scene.glow}`} aria-label="Your character" data-testid="izzy-hero">
        <div className="iz-hero-sky" aria-hidden="true"><span /><span /><span /><span /><span /></div>
        <p className="iz-greeting">{greeting(chicagoHour(), name)}</p>
        <div className="iz-hero-stage">
          <div className="iz-hero-aura" aria-hidden="true" />
          <CompanionHero worn={worn} label={name} scale={3} state={heroState} onLevelUpEnd={() => setHeroState('idle')} />
          <div className="iz-hero-floor" aria-hidden="true" />
        </div>
        <div className="iz-nameplate">
          <h1>{name}</h1>
          <p>{title ? `${title} · ` : ''}{cosmeticTitle(level, 'izzy')}</p>
        </div>
        <div className="iz-level">
          <span className="iz-level-badge">Lv {level}</span>
          <div className="iz-xpbar" role="progressbar" aria-valuemin={0} aria-valuemax={xpForNext} aria-valuenow={xpInto} aria-label={`Level ${level}: ${xpInto} of ${xpForNext} XP`}>
            <span style={{ width: `${Math.round((xpInto / xpForNext) * 100)}%` }} />
          </div>
          <span className="iz-level-xp">{xpInto}/{xpForNext}</span>
        </div>
        {daily && daily.xpToday > 0 && <p className="iz-today-xp">+{daily.xpToday} XP today</p>}
      </section>

      {banner.length > 0 && <p className="iz-toast iz-fanfare" role="status">✧ New look unlocked: {banner.join(', ')}. <Link href="/character">Try it on</Link></p>}
      {receipt && <p className="iz-toast" role="status">{receipt}</p>}

      <ConnorSawYou partnerName={partnerName} />

      <StreakCard streak={daily?.streak ?? 0} checkedIn={(daily?.played ?? []).includes('checkin')} onCheckIn={() => void checkIn()} busy={busy || !daily} />

      <SendConnorQuest partnerName={partnerName} onSent={() => void reload()} />

      <TodaysGames status={daily} onPlayed={played} />

      {wardrobe && <NextRewardCard level={level} xpLeft={Math.max(0, xpForNext - xpInto)} />}

      <section className="iz-card iz-quests" aria-labelledby="iz-quests-title">
        <header className="iz-card-head">
          <h2 id="iz-quests-title">Your quests{openQuests != null ? ` · ${openQuests} open` : ''}</h2>
          <Link className="iz-link" href="/log">+ Log something</Link>
        </header>
        {forMe.length === 0 ? (
          <p className="iz-muted">Nothing waiting on you. Log anything you did today for XP.</p>
        ) : (
          <ul className="iz-quest-list">
            {forMe.slice(0, 3).map((row) => <li key={row.id}><Link href="/quests">{row.title}</Link><span className="iz-chip">Open</span></li>)}
          </ul>
        )}
      </section>

      <SealedPhotos />

      <section className="iz-card iz-moments" aria-label="Shared moments">
        <HeartsMeter compact />
      </section>

      <SundayRecapCard viewer="companion" />
      <DailyJournal name={name} onComplete={() => void reload()} />
      {showTutorial && board && (
        <IzzyStoryTutorial
          userId={board.userId}
          initialName={board.identity?.displayName ?? ''}
          initialTitle={board.identity?.title}
          initialColor={board.identity?.questColor}
          onDismiss={() => setShowTutorial(false)}
        />
      )}
      {loadFailed && (
        <p className="message" role="status">
          Home couldn't load. Your saved progress is unchanged.{' '}
          <button className="btn ghost" type="button" onClick={() => void reload()}>Try again</button>
        </p>
      )}
    </main>
  );
}

