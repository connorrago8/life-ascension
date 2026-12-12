'use client';

import { HouseEntryCard } from '../../../components/house/HouseEntryCard';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { draftSourceLabel } from '../../../lib/companionAccess';
import { collapseCompanionQuests, companionStatusLabel, COMPANION_COLORS, COMPANION_TITLES } from '../../../lib/companion';
import { CompanionHome, type CompanionView } from './CompanionHome';
import { COMPANION_INVITE_STORAGE_KEY, companionInvitePath, readInviteCode } from '../../../lib/companionInvite';
import { fallbackQuestDrafts, type QuestCadence, type QuestDraft } from '../../../lib/companionQuestDraft';
import { parseDateNight, sanitizeDateNight, type DateNightPlan } from '../../../lib/dateNightPlan';
import { DateNightOffer } from '../../../components/couple/DateNightOffer';
import { DatePlanner } from '../../../components/couple/DatePlanner';
import { DatePlans } from '../../../components/couple/DatePlans';
import { GoalsPanel } from '../../../components/couple/GoalsPanel';
import { KindnessCard } from '../../../components/couple/KindnessCard';
import { HeartsMeter } from '../../../components/couple/HeartsMeter';
import { gameDayParts } from '../../../lib/questStreak';
import { supabase } from '../../../lib/supabase';
import { CompanionPortrait } from '../../../components/companion/CompanionPortrait';
import { Tutorial } from './Tutorial';
import { IzzyStoryTutorial } from '../../../components/companion/IzzyStoryTutorial';
import { IzzyProfileCard } from '../../../components/companion/IzzyProfileCard';
import { IZZY_TUTORIAL_STORAGE_KEY, izzyTutorialAlreadySeen } from '../../../lib/companionAccess';

import { partnerQuestWindow, partnerWindowLabel } from '../../../lib/ascension/partnerWindow';

const HUB_TABS = ['Quests', 'Dates', 'Goals', 'More'] as const;
type HubTab = typeof HUB_TABS[number];
const MORE_TABS = ['Partner', 'Activity', 'Plans & rewards'] as const;
type MoreTab = typeof MORE_TABS[number];

type Bond = {
  id: string;
  status: 'pending' | 'active' | 'revoked';
  role: 'inviter' | 'companion';
  expiresAt: string;
  partnerId: string | null;
  partnerName: string | null;
  partnerTitle: string | null;
};
type QuestRow = {
  id: string;
  title: string;
  description: string | null;
  dueOn: string | null;
  rewardText: string | null;
  reward?: { body?: string; status?: string } | null;
  status: 'sent' | 'accepted' | 'declined' | 'completed';
  cadence?: string | null;
  instanceId?: string | null;
  fromUser: string;
  toUser: string;
};
type ActivityRow = {
  id: string;
  title: string;
  note: string | null;
  recordedBy: string;
  subjectId: string;
  xp: number | null;
  voided: boolean;
};
type Board = {
  userId: string;
  bond: Bond | null;
  identity: { displayName: string; title: string; questColor?: string; avatarPath?: string | null } | null;
  quests: QuestRow[];
  activities: ActivityRow[];
  notices?: CompanionView['notices'];
  rewards?: CompanionView['rewards'];
  repeats?: CompanionView['repeats'];
  recap?: CompanionView['recap'];
  milestones?: CompanionView['milestones'];
  tipsSeen?: string[];
};

export default function CompanionPage() {
  const [hubTab, setHubTab] = useState<HubTab>('Quests');
  const [moreTab, setMoreTab] = useState<MoreTab>('Partner');
  const [showAllAssignments, setShowAllAssignments] = useState(false);
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [board, setBoard] = useState<Board | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [freshCode, setFreshCode] = useState('');
  const [name, setName] = useState('');
  const [title, setTitle] = useState<string>(COMPANION_TITLES[0]);
  const [color, setColor] = useState<string>(COMPANION_COLORS[0]);
  const [questTitle, setQuestTitle] = useState('');
  const [questCadence, setQuestCadence] = useState<QuestCadence>('daily');
  const [cadenceTouched, setCadenceTouched] = useState(false);
  const [questDescription, setQuestDescription] = useState('');
  const [questDue, setQuestDue] = useState(() => gameDayParts(new Date()).date);
  const [questReward, setQuestReward] = useState('');
  const [activityTitle, setActivityTitle] = useState('');
  const [activityNote, setActivityNote] = useState('');
  const [activityTier, setActivityTier] = useState<'small' | 'medium' | 'big'>('small');
  const [justType, setJustType] = useState(false);
  const [brainDump, setBrainDump] = useState('');
  const [drafts, setDrafts] = useState<QuestDraft[]>([]);
  const [dateNight, setDateNight] = useState<DateNightPlan | null>(null);
  const [draftSource, setDraftSource] = useState<string | null>(null);
  const [showTutorial, setShowTutorial] = useState(false);
  const [showConnorTip, setShowConnorTip] = useState(false);

  const loadSequence = useRef(0);
  const confirmedAssignments = useRef(new Set<string>());
  const currentAccount = useRef<string | null>(null);
  const load = useCallback(async () => {
    const sequence = ++loadSequence.current;
    const client = supabase();
    const { data: authData, error: authError } = await client.auth.getUser();
    if (sequence !== loadSequence.current) return;
    const user = authError ? null : authData.user;
    if (currentAccount.current !== (user?.id ?? null)) {
      currentAccount.current = user?.id ?? null;
      confirmedAssignments.current.clear();
    }
    setSignedIn(!!user);
    setReady(true);
    if (!user) {
      setBoard(null);
      return;
    }
    const { data, error } = await client.rpc('companion_state');
    if (sequence !== loadSequence.current) return;
    if (error) {
      setMessage(error.message);
      return;
    }
    const next = data as Board;
    // Izzy's secret rewards are not part of companion_state. The adventurer reads only the ones
    // already earned (companion_my_rewards) and shows each on its finished quest.
    let earned: { questId: string; body: string; status: string }[] = [];
    if (next.bond?.role === 'inviter') {
      const { data: rewardData } = await client.rpc('companion_my_rewards');
      if (sequence !== loadSequence.current) return;
      if (Array.isArray(rewardData)) earned = rewardData as typeof earned;
    }
    const withReward = (quest: Board['quests'][number]) => {
      if (quest.status !== 'completed') return quest;
      const reward = earned.find((item) => item.questId === quest.id);
      return reward ? { ...quest, reward: { body: reward.body, status: reward.status } } : quest;
    };
    setBoard({ ...next, quests: next.quests.map((quest) => withReward(confirmedAssignments.current.has(quest.id) ? { ...quest, status: 'completed' } : quest)) });
    if (next.identity) {
      setName(next.identity.displayName);
      setTitle(next.identity.title);
      if (next.identity.questColor) setColor(next.identity.questColor);
    }
  }, []);

  useEffect(() => {
    const refresh = () => { if (!document.hidden) void load(); };
    refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      loadSequence.current += 1;
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [load]);

  useEffect(() => {
    const fromLink = readInviteCode(window.location.search);
    if (fromLink) {
      localStorage.setItem(COMPANION_INVITE_STORAGE_KEY, fromLink);
      setCode(fromLink);
      return;
    }
    const stored = localStorage.getItem(COMPANION_INVITE_STORAGE_KEY) ?? '';
    if (readInviteCode(`?invite=${stored}`)) setCode(stored);
  }, []);

  useEffect(() => {
    if (!board || board.bond?.status !== 'active') return;
    let cancel = false;
    void supabase().from('companion_tutorial_seen').select('izzy_seen_at, connor_tip_seen_at').eq('user_id', board.userId).maybeSingle()
      .then(({ data }) => {
        if (cancel) return;
        if (data?.izzy_seen_at) localStorage.setItem(IZZY_TUTORIAL_STORAGE_KEY, board.userId);
        if (data?.connor_tip_seen_at) localStorage.setItem('life-ascension-tutorial-connor', board.userId);
        const izzySeen = izzyTutorialAlreadySeen(board.userId, localStorage.getItem(IZZY_TUTORIAL_STORAGE_KEY), data?.izzy_seen_at);
        const connorSeen = localStorage.getItem('life-ascension-tutorial-connor') === board.userId;
        if (board.bond?.role === 'companion' && !izzySeen) setShowTutorial(true);
        if (board.bond?.role === 'inviter' && !connorSeen && board.quests.some((quest) => quest.status === 'accepted' || quest.status === 'completed')) {
          setShowConnorTip(true);
        }
      });
    return () => { cancel = true; };
  }, [board]);

  function rememberTutorial(which: 'izzy' | 'connor') {
    if (!board) return;
    const key = which === 'izzy' ? IZZY_TUTORIAL_STORAGE_KEY : 'life-ascension-tutorial-connor';
    localStorage.setItem(key, board.userId);
    const patch = which === 'izzy' ? { izzy_seen_at: new Date().toISOString() } : { connor_tip_seen_at: new Date().toISOString() };
    // A Supabase query builder is lazy and only sends when it is awaited or .then() is called.
    void supabase().from('companion_tutorial_seen').upsert({ user_id: board.userId, ...patch }).then(() => undefined);
    if (which === 'izzy') setShowTutorial(false);
    else setShowConnorTip(false);
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage('');
    try {
      await action();
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  function fail(error: { message: string } | null) {
    if (error) throw new Error(error.message);
  }

  function tipSeen(key: string) {
    return (board?.tipsSeen ?? []).includes(key);
  }

  const shownQuests = board?.bond?.role === 'companion' ? collapseCompanionQuests(board.quests) : (board?.quests ?? []);
  const today = gameDayParts(new Date()).date;
  const pendingQuests = shownQuests.filter((quest) => quest.status !== 'completed' && quest.status !== 'declined');
  const expiredQuests = pendingQuests.filter(quest => partnerQuestWindow(quest.dueOn, quest.cadence, today).state === 'expired');
  const activeQuests = pendingQuests.filter(quest => !expiredQuests.includes(quest));
  const finishedQuests = shownQuests.filter((quest) => quest.status === 'completed');

  const connected = board?.bond?.status === 'active';
  const sendTo = board?.bond?.partnerName || (board?.bond?.role === 'companion' ? 'Connor' : 'Izzy');
  return (
    <main className={`wrap companion-page${connected ? ' together-hub' : ''}`}>
      {!connected && <Link className="btn ghost companion-back" href="/">Back</Link>}
      {connected ? <header className="together-heading"><h1>Together</h1><p className="muted">Connected with {sendTo}</p></header> : <header>
        <div className="eyebrow">LIFE ASCENSION</div>
        <h1>Izzy</h1>
        <p className="muted">Invite one person. They use their own account. Her activities are 5, 10, or 20 XP. A couple quest pays her 10.</p>
      </header>}
      {connected && <nav className="together-tabs" aria-label="Together sections">
        {HUB_TABS.map((tab) => <button key={tab} type="button" aria-pressed={hubTab === tab} onClick={() => setHubTab(tab)}>{tab}{tab === 'Quests' && activeQuests.length > 0 ? ` (${activeQuests.length})` : ''}</button>)}
      </nav>}
      {connected && <Link className="btn ghost" style={{ display: "block", textAlign: "center", margin: "10px 0" }} href="/chores">Chore board · this week</Link>}
      {connected && <HouseEntryCard />}
      {message && <p className="message" role="status">{message}</p>}
      {!ready && <p>Loading…</p>}
      {ready && !signedIn && (
        <section className="panel companion-card">
          <h2>Sign in first</h2>
          <p className="muted">An invitation does not share your account.</p>
          <Link className="btn" href={`/login?mode=signup&next=${encodeURIComponent(code ? companionInvitePath(code) : '/izzy')}`}>Create account</Link>
          <Link className="btn ghost" href={`/login?next=${encodeURIComponent(code ? companionInvitePath(code) : '/izzy')}`}>Sign in</Link>
        </section>
      )}
      {board && (!board.bond || board.bond.status === 'revoked') && (
        <section className="panel companion-card">
          <h2>Invite your companion</h2>
          <p className="muted">The code is shown once. They sign in on their own account and accept it.</p>
          <button className="btn" type="button" disabled={busy} onClick={() => void run(async () => {
            const { data, error } = await supabase().rpc('companion_invite');
            fail(error);
            setFreshCode(String((data as { code?: string }).code ?? ''));
          })}>Create invitation</button>
          {freshCode && (
            <div>
              <p className="companion-code" role="status">Code: {freshCode}</p>
              <button className="btn" type="button" onClick={() => {
                const link = `${window.location.origin}${companionInvitePath(freshCode)}`;
                void navigator.clipboard?.writeText(link);
                setMessage('Link copied. Text it to her.');
              }}>Copy link</button>
            </div>
          )}
          <form onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              const { error } = await supabase().rpc('companion_accept', { p_code: code });
              fail(error);
              setCode('');
            });
          }}>
            <h2>Accept an invitation</h2>
            <label htmlFor="invite-code">Invitation code</label>
            <input id="invite-code" className="field" value={code} autoComplete="off" onChange={(event) => setCode(event.target.value)} />
            <button className="btn" type="submit" disabled={busy || code.trim().length < 8}>Accept</button>
          </form>
        </section>
      )}
      <div className="together-panel" hidden={connected && hubTab !== 'Quests'}>
      {board && (connected || board.quests.length > 0) && (
        <section className="panel companion-card" aria-label="Companion quests">
          <h2>Quests</h2>
          {activeQuests.length === 0 && <p className="muted">No active quests.</p>}
          {(showAllAssignments ? activeQuests : activeQuests.slice(0, 3)).map((quest) => {
            const window = partnerQuestWindow(quest.dueOn, quest.cadence, today);
            return (
            <article className="companion-quest together-quest" key={quest.id}>
              <div className="together-quest-copy"><h3>{quest.title}</h3>
              {quest.description && <p>{quest.description}</p>}
              <p className="muted">{board.bond?.role === 'companion' ? companionStatusLabel(quest.status) : quest.status}{` · ${partnerWindowLabel(window)}`}{quest.reward?.body ? ` · Reward from Izzy: ${quest.reward.body}` : ''}</p></div>
              {quest.toUser === board.userId && quest.status === 'accepted' && window.state === 'current' && (
                <button className="btn" type="button" disabled={busy} onClick={() => void run(async () => {
                  const { data, error } = await supabase().rpc('companion_complete_quest', { p_quest: quest.id });
                  fail(error);
                  confirmedAssignments.current.add(quest.id);
                  setBoard((current) => current ? { ...current, quests: current.quests.map((item) => item.id === quest.id ? { ...item, status: 'completed' } : item) } : current);
                  const xp = Number((data as { xp_awarded?: number }).xp_awarded ?? 0);
                  setMessage(xp > 0 ? `Completed. +${xp} XP.` : 'Completed. No extra XP.');
                })}>Complete</button>
              )}
            </article>
            );
          })}
          {activeQuests.length > 3 && <button type="button" className="btn ghost" onClick={() => setShowAllAssignments(value => !value)}>{showAllAssignments ? 'Show fewer' : `Show all ${activeQuests.length} quests`}</button>}
          {expiredQuests.length > 0 && <details>
            <summary>Expired ({expiredQuests.length})</summary>
            {expiredQuests.map(quest => <article className="companion-quest" key={quest.id}>
              <h3>{quest.title}</h3><p className="muted">{partnerWindowLabel(partnerQuestWindow(quest.dueOn, quest.cadence, today))}</p>
            </article>)}
          </details>}
          {finishedQuests.length > 0 && (
            <details>
              <summary>Completed ({finishedQuests.length})</summary>
              {finishedQuests.map((quest) => (
                <article className="companion-quest" key={quest.id}>
                  <h3>{quest.title}</h3>
                  {quest.description && <p>{quest.description}</p>}
                  <p className="muted">Done{quest.dueOn ? ` · due ${quest.dueOn}` : ''}{quest.reward?.body ? ` · Reward from Izzy: ${quest.reward.body}` : ''}</p>
                </article>
              ))}
            </details>
          )}
        </section>
      )}
      {connected && <Link className="btn ghost" href="/quests/companionship">Shared quest board</Link>}
      {board?.bond?.status === 'active' && (
        <details className="together-disclosure"><summary>Send {sendTo} a quest</summary>
          <section className="panel companion-card" id="send-quest">
            <h2>Send {sendTo} a quest</h2>
            <button className="btn ghost" type="button" aria-pressed={justType} onClick={() => setJustType((value) => !value)}>
              {justType ? 'Use the form' : 'Just type'}
            </button>
            {justType ? (
              <form onSubmit={(event) => {
                event.preventDefault();
                void run(async () => {
                  let next = fallbackQuestDrafts(brainDump);
                  let source = 'fallback';
                  let night = parseDateNight(brainDump);
                  try {
                    const response = await fetch('/api/companion/draft', {
                      method: 'POST',
                      headers: { 'content-type': 'application/json' },
                      body: JSON.stringify({ text: brainDump }),
                    });
                    if (response.ok) {
                      const payload = await response.json() as { items?: QuestDraft[]; source?: string; dateNight?: unknown };
                      night = sanitizeDateNight(payload.dateNight) ?? (payload.dateNight ? null : night);
                      if (night) next = [];
                      else if (Array.isArray(payload.items) && payload.items.length > 0) next = payload.items;
                      if (payload.source === 'model' || payload.source === 'fallback' || payload.source === 'date-night') source = payload.source;
                    }
                  } catch { /* The local splitter already filled next. */ }
                  setDateNight(night);
                  setDrafts(night ? [] : next);
                  setDraftSource(source);
                  setMessage(night ? 'That reads as a date night.' : next.length ? 'Check the list, then send.' : 'No quests found in that note.');
                });
              }}>
                <label htmlFor="brain-dump">Type everything on your mind</label>
                <textarea id="brain-dump" className="field" maxLength={1000} value={brainDump} onChange={(event) => setBrainDump(event.target.value)} />
                <button className="btn" type="submit" disabled={busy || brainDump.trim().length < 1}>Turn into quests</button>
                {draftSourceLabel(draftSource) && <p className="companion-draft-source" role="status">{draftSourceLabel(draftSource)}</p>}
                {dateNight && <DateNightOffer key={JSON.stringify(dateNight)} plan={dateNight} partnerName={sendTo} />}
              </form>
            ) : (
            <form onSubmit={(event) => {
              event.preventDefault();
              void run(async () => {
                const { error } = await supabase().rpc('companion_send_quest', {
                  p_title: questTitle,
                  p_description: questDescription,
                  p_due: questDue || null,
                  p_reward: questReward,
                  p_cadence: questCadence,
                });
                fail(error);
                setQuestTitle('');
                setQuestDescription('');
                setQuestReward('');
                setCadenceTouched(false);
                setQuestCadence('daily');
                setMessage(`Quest sent. It is on ${sendTo}'s board. No XP until it is completed.`);
              });
            }}>
              <label htmlFor="quest-title">Title</label>
              <input id="quest-title" className="field" maxLength={120} value={questTitle} onChange={(event) => {
                const value = event.target.value;
                setQuestTitle(value);
                if (!cadenceTouched) setQuestCadence(fallbackQuestDrafts(value)[0]?.cadence ?? 'daily');
              }} required />
              <button className="btn companion-chip" type="button" onClick={() => {
                setCadenceTouched(true);
                setQuestCadence((value) => value === 'daily' ? 'weekly' : 'daily');
              }}>{questCadence === 'weekly' ? 'Weekly' : 'Daily'}</button>
              <label htmlFor="quest-description">Description (optional)</label>
              <textarea id="quest-description" className="field" maxLength={500} value={questDescription} onChange={(event) => {
                const value = event.target.value;
                setQuestDescription(value);
                if (!cadenceTouched) setQuestCadence(fallbackQuestDrafts(`${questTitle}. ${value}`)[0]?.cadence ?? 'daily');
              }} />
              <label htmlFor="quest-due">Due date (optional)</label>
              <input id="quest-due" className="field" type="date" value={questDue} onChange={(event) => setQuestDue(event.target.value)} />
              <label htmlFor="quest-reward">Secret reward (optional, hidden until it is done)</label>
              <input id="quest-reward" className="field" maxLength={200} value={questReward} onChange={(event) => setQuestReward(event.target.value)} />
              <button className="btn" type="submit" disabled={busy || !questTitle.trim()}>Send quest</button>
            </form>
            )}
          {tipSeen('izzy-send') ? null : (
            <p className="companion-tip">Send puts it on {sendTo}'s board right away. Daily is a same-day chore. Weekly is a bigger job for this week.
              <button className="btn ghost" type="button" onClick={() => void run(async () => {
                const { error } = await supabase().rpc('companion_dismiss_tip', { p_key: 'izzy-send' });
                fail(error);
              })}>Got it</button>
            </p>
          )}
            {drafts.length > 0 && (
              <form className="companion-draft" onSubmit={(event) => {
                event.preventDefault();
                void run(async () => {
                  for (const draft of drafts) {
                    if (!draft.title.trim()) continue;
                    const { error } = await supabase().rpc('companion_send_quest', {
                      p_title: draft.title,
                      p_description: draft.note,
                      p_due: questDue || null,
                      p_reward: '',
                      p_cadence: draft.cadence,
                    });
                    fail(error);
                  }
                  setDrafts([]);
                  setBrainDump('');
                  setMessage(`Sent. Each one is on ${sendTo}'s board. No XP until it is finished.`);
                });
              }}>
                <label htmlFor="draft-day">Day for all of these</label>
                <input id="draft-day" className="field" type="date" value={questDue} onChange={(event) => setQuestDue(event.target.value)} />
                {drafts.map((draft, index) => (
                  <div className="companion-quest" key={`${draft.title}-${index}`}>
                    <label htmlFor={`draft-title-${index}`}>Quest</label>
                    <input id={`draft-title-${index}`} className="field" maxLength={120} value={draft.title} onChange={(event) => setDrafts((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, title: event.target.value } : row))} />
                    <button className="btn companion-chip" type="button" onClick={() => setDrafts((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, cadence: (row.cadence === 'daily' ? 'weekly' : 'daily') as QuestCadence } : row))}>
                      {draft.cadence === 'weekly' ? 'Weekly' : 'Daily'}
                    </button>
                    <button className="btn ghost" type="button" onClick={() => setDrafts((rows) => rows.filter((_, rowIndex) => rowIndex !== index))}>Delete</button>
                  </div>
                ))}
                <button className="btn ghost" type="button" onClick={() => setDrafts((rows) => rows.length >= 10 ? rows : [...rows, { title: '', note: '', cadence: 'daily' }])}>Add a quest</button>
                <button className="btn" type="submit" disabled={busy || drafts.every((draft) => !draft.title.trim())}>Send</button>
              </form>
            )}
          </section>
        </details>
      )}
      {board?.bond?.status === 'active' && board.bond.role === 'companion' && (
        <Link className="btn ghost" href="/izzy/quests">Quest ideas &amp; secret rewards</Link>
      )}
      </div>
      {connected && board?.bond && <>
        <div className="together-panel" hidden={hubTab !== 'Dates'}>
          <DatePlans partnerName={sendTo} active={hubTab === 'Dates'} />
          <DatePlanner partnerName={sendTo} compact />
        </div>
        <div className="together-panel" hidden={hubTab !== 'Goals'}><GoalsPanel compact /></div>
      </>}
      <div className="together-panel" hidden={connected && hubTab !== 'More'}>
      <nav className="together-tabs together-more-tabs" role="group" aria-label="Together More sections">
        {MORE_TABS.map((tab) => <button key={tab} type="button" aria-pressed={moreTab === tab} onClick={() => setMoreTab(tab)}>{tab}</button>)}
      </nav>
      <div className="together-more-section" hidden={moreTab !== 'Partner'}>
      {connected && board && hubTab === 'More' && <KindnessCard key={board.userId} partnerName={sendTo} />}
      {board?.bond && board.bond.status !== 'revoked' && (
        <details className="together-disclosure" open={!connected ? true : undefined}><summary>{connected ? 'Connection settings' : 'Invitation status'}</summary><section className="panel companion-card">
          <h2>{board.bond.status === 'active' ? 'Connected' : board.bond.status === 'pending' ? 'Invitation pending' : 'Connection closed'}</h2>
          {board.bond.status === 'active' && <HeartsMeter />}
          {board.bond.partnerName && <p>{board.bond.partnerName}{board.bond.partnerTitle ? ` · ${board.bond.partnerTitle}` : ''}</p>}
          {freshCode && board.bond.status === 'pending' && (
            <div>
              <p className="companion-code" role="status">Code: {freshCode}</p>
              <button className="btn" type="button" onClick={() => {
                const link = `${window.location.origin}${companionInvitePath(freshCode)}`;
                void navigator.clipboard?.writeText(link);
                setMessage('Link copied. Text it to her.');
              }}>Copy link</button>
            </div>
          )}
          {board.bond.status === 'active' && board.bond.role === 'inviter' && (
            <details>
              <summary>Izzy's profile</summary>
              <PartnerIzzyProfile />
            </details>
          )}
        </section></details>
      )}
      {board?.bond && board.bond.status !== 'revoked' && (
        <details className="together-disclosure together-danger" data-testid="disconnect-section"><summary>Disconnect</summary><section className="panel companion-card">
          <p className="muted">{board.bond.status === 'pending'
            ? 'Cancel this invitation. The code stops working right away.'
            : 'End the connection. You both stop seeing each other’s quests and progress. Your own progress stays.'}</p>
          <div className="companion-actions">
            <button className="btn ghost" type="button" disabled={busy} onClick={() => {
              const message = board.bond!.status === 'pending'
                ? 'Cancel this invitation?'
                : 'End the connection? You will both stop seeing each other’s quests and progress.';
              if (!window.confirm(message)) return;
              void run(async () => {
                const { error } = await supabase().rpc('companion_revoke', { p_bond: board.bond!.id });
                fail(error);
              });
            }}>{board.bond.status === 'pending' ? 'Cancel invitation' : 'End connection'}</button>
          </div>
        </section></details>
      )}
      {board?.bond?.status === 'active' && board.bond.role === 'companion' && (
        <details className="together-disclosure"><summary>Your identity</summary>
          <section className="panel companion-card">
            <h2>Your identity</h2>
            <CompanionPortrait />
            <form onSubmit={(event) => {
              event.preventDefault();
              void run(async () => {
                const { error } = await supabase().rpc('companion_set_identity', { p_name: name, p_title: title, p_color: color });
                fail(error);
                setMessage('Identity saved.');
              });
            }}>
              <label htmlFor="companion-name">Display name</label>
              <input id="companion-name" className="field" maxLength={40} value={name} onChange={(event) => setName(event.target.value)} required />
              <label htmlFor="companion-title">Title</label>
              <select id="companion-title" className="field" value={title} onChange={(event) => setTitle(event.target.value)}>
                {COMPANION_TITLES.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
              <label htmlFor="companion-color">Quest color</label>
              <select id="companion-color" className="field" value={color} onChange={(event) => setColor(event.target.value)}>
                {COMPANION_COLORS.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
              <button className="btn" type="submit" disabled={busy}>Save identity</button>
            </form>
          </section>
        </details>
      )}
      {board?.bond?.status === 'active' && (
        <button className="btn ghost" type="button" onClick={() => board.bond?.role === 'companion' ? setShowTutorial(true) : setShowConnorTip(true)}>How it works</button>
      )}
      </div>
      <div className="together-more-section" hidden={moreTab !== 'Activity'}>
      {board?.bond?.status === 'active' && board.bond.role === 'inviter' && (
        <details className="together-disclosure"><summary>Log their activity</summary><section className="panel companion-card">
          <h2>Log their real-life activity</h2>
          <p className="muted">Small is 5, medium is 10, and a big effort is 20. You can void it later.</p>
          <form onSubmit={(event) => {
            event.preventDefault();
            const requestId = crypto.randomUUID();
            void run(async () => {
              const { data, error } = await supabase().rpc('companion_log_activity_v2', {
                p_request: requestId,
                p_title: activityTitle,
                p_note: activityNote,
                p_tier: activityTier,
                p_recorded_on: null,
              });
              fail(error);
              const awarded = Number((data as { xpAwarded?: number }).xpAwarded ?? 0);
              setActivityTitle('');
              setActivityNote('');
              setMessage(awarded > 0 ? `Logged. +${awarded} XP on their account.` : 'Already logged for this game day.');
            });
          }}>
            <label htmlFor="activity-title">What did they do?</label>
            <input id="activity-title" className="field" maxLength={120} value={activityTitle} onChange={(event) => setActivityTitle(event.target.value)} required />
            <label htmlFor="activity-note">Note (optional)</label>
            <textarea id="activity-note" className="field" maxLength={500} value={activityNote} onChange={(event) => setActivityNote(event.target.value)} />
            <label htmlFor="activity-tier">Size</label>
            <select id="activity-tier" className="field" value={activityTier} onChange={(event) => setActivityTier(event.target.value as 'small' | 'medium' | 'big')}>
              <option value="small">Small · 5</option>
              <option value="medium">Medium · 10</option>
              <option value="big">Big · 20</option>
            </select>
            <button className="btn" type="submit" disabled={busy || !activityTitle.trim()}>Log activity</button>
          </form>
        </section></details>
      )}
      {board && board.activities.length > 0 && (
        <details className="together-disclosure"><summary>Activity history</summary><section className="panel companion-card" aria-label="Logged activities">
          <h2>Activities</h2>
          {board.activities.map((activity) => (
            <article className="companion-activity" key={activity.id}>
              <h3>{activity.title}</h3>
              {activity.note && <p>{activity.note}</p>}
              <p className="muted">Recorded by {activity.recordedBy === board.userId ? 'you' : 'your companion'}{activity.xp ? ` · ${activity.xp} XP` : ''}{activity.voided ? ' · voided' : ''}</p>
              {!activity.voided && (activity.recordedBy === board.userId || activity.subjectId === board.userId) && (
                <button className="btn ghost" type="button" disabled={busy} onClick={() => void run(async () => {
                  const { error } = await supabase().rpc('companion_void_activity', { p_activity: activity.id });
                  fail(error);
                  setMessage('Activity voided. The XP reversal is on their account.');
                })}>Void</button>
              )}
            </article>
          ))}
        </section></details>
      )}
      </div>
      <div className="together-more-section" hidden={moreTab !== 'Plans & rewards'}>
      {board?.bond?.status === 'active' && <CompanionHome board={board} busy={busy} reload={load} />}
      </div>
      </div>
      {showTutorial && board && (
        <IzzyStoryTutorial
          userId={board.userId}
          initialName={name}
          initialTitle={title}
          initialColor={color}
          onDismiss={() => { setShowTutorial(false); void load(); }}
        />
      )}
      {showConnorTip && (
        <Tutorial
          cards={[{ title: 'From Izzy', body: 'Quests from Izzy appear on your board automatically. You finish them like any other quest, and you earn the normal XP.' }]}
          finishLabel="Got it"
          onClose={() => rememberTutorial('connor')}
          onFinish={() => rememberTutorial('connor')}
        />
      )}
    </main>
  );
}

function PartnerIzzyProfile() {
  const [card, setCard] = useState<{
    level: number;
    xp: number;
    xpForNext: number;
    favoriteId: string | null;
    items: { id: string; label: string; unlockLevel: number; worn?: boolean; owned?: boolean; wearSlotLabel?: string; rarity?: string; unlockedAt?: string | null }[];
  } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    void supabase().rpc('companion_partner_wardrobe').then(({ data, error }) => {
      if (error || !data) setFailed(true);
      else setCard(data as NonNullable<typeof card>);
    });
  }, []);
  if (failed) return <p role="status">Profile couldn't load. Try again.</p>;
  if (!card) return <p role="status">Checking wardrobe…</p>;
  return (
    <IzzyProfileCard
      level={card.level}
      xp={card.xp}
      xpForNext={card.xpForNext}
      worn={card.items.filter((item) => item.worn).map((item) => item.id)}
      gear={card.items.filter((item) => item.owned)}
      favoriteId={card.favoriteId}
      activeDays={null}
      readOnly
    />
  );
}
