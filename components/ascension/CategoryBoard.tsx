'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { prioritizeQuests, type BoardStatus } from '../../lib/ascension/board';
import { buildCategoryRows, confirmedRowToken, dropConfirmedRows, mergeCategoryInstances, type CategoryInstanceInput } from '../../lib/ascension/boardRows';
import { showsCompleteButton, type QuestCadence } from '../../lib/ascension/missedBoard';
import { gameDayParts, weekStart } from '../../lib/questStreak';
import { lightsOutReceipt } from '../../lib/ascension/appleHealth';
import {
  FINANCE_DECISIONS,
  FINANCE_DECISION_LABEL,
  LIGHTS_OUT_TITLE,
  PAYDAY_TITLE,
  QUEST_CATEGORIES,
  type FinanceDecision,
  type QuestCategoryId,
} from '../../lib/ascension/config';
import { healthRecordWindow } from '../../lib/ascension/lightsOut';
import { isPayday, paydayDates, paydayOpen } from '../../lib/ascension/payday';
import { coupleAvailabilityLabel, coupleBoardPlace, couplePeriodKey, parseCoupleQuest } from '../../lib/coupleQuestView';
import { companionTrackVisible } from '../../lib/companionAccess';
import { useCompanionRole } from '../useCompanionRole';
import { supabase } from '../../lib/supabase';
import { usePersonalSetup } from '../usePersonalSetup';
import { QuietDaysTest } from './QuietDaysTest';
import { PERSONAL_SECTIONS } from '../../lib/personalSetup';
import { MysteryCard, RewardRevealDialog, useRewardStates } from '../rewards/IzzyReward';
import { partnerBadge, withPartnerRows } from '../../lib/ascension/partnerRows';

type Row = {
  key: string;
  title: string;
  due: string | null;
  status: BoardStatus;
  instanceId: string | null;
  questId: string | null;
  couple: boolean;
  kind: 'quest' | 'lights_out' | 'payday';
  category: QuestCategoryId;
  cadence: QuestCadence | null;
  completionPeriod?: string;
  graceUntil?: string;
  fromPartner?: true;
  availabilityLabel?: string;
  place: 'current' | 'upcoming' | 'missed' | 'history';
};

function dueLabel(row: Row, today: string): string {
  const { due, status } = row;
  if (status === 'completed') return 'Done';
  if (row.graceUntil && row.place === 'current') return `Available through ${row.graceUntil}`;
  if (row.availabilityLabel) return row.availabilityLabel;
  if (row.cadence === 'weekly' && row.place === 'current') return 'This week';
  if (!due) return 'Due today';
  if (due < today) return `Overdue · ${due}`;
  if (due === today) return `Due today · ${due}`;
  return `Upcoming · ${due}`;
}

export function CategoryBoard({ only, limit = 2, quietDaysTest = false, hidePayday = false }: { only?: QuestCategoryId; limit?: number | null; quietDaysTest?: boolean; hidePayday?: boolean }) {
  const role = useCompanionRole();
  const personal = usePersonalSetup();
  // Lights Out, payday checks and payment sync are Connor's personal setup. Clean accounts skip them.
  const owner = role.status === 'ready' && role.mode === 'adventurer' && personal === true;
  // Hold the first load until the account flag is known, so Lights Out and payday rows arrive with the board instead of popping in.
  const flagReady = role.status === 'ready' && (personal !== null || role.mode === 'signed-out');
  const [loaded, setLoaded] = useState(false);
  const [sleepReceipt, setSleepReceipt] = useState<string | null>(null);
  const [paymentComplete, setPaymentComplete] = useState<boolean | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [today, setToday] = useState('');
  const [message, setMessage] = useState('');
  const [messageCategory, setMessageCategory] = useState<QuestCategoryId | null>(null);
  const [busyKey, setBusyKey] = useState('');
  const [decision, setDecision] = useState<FinanceDecision>('minimum_only');
  const [missedDate, setMissedDate] = useState<Record<string, string>>({});
  const requests = useRef(new Map<string, string>());
  const inFlight = useRef(false);
  const loadSequence = useRef(0);
  const confirmedRows = useRef(new Set<string>());
  const account = useRef<string | null>(null);

  const load = useCallback(async (preserveMessage = false) => {
    const sequence = ++loadSequence.current;
    const gameDay = gameDayParts(new Date()).date;
    setToday(gameDay);
    const client = supabase();
    const { data: auth } = await client.auth.getUser();
    if (sequence !== loadSequence.current) return;
    const user = auth.user;
    if (account.current !== (user?.id ?? null)) {
      confirmedRows.current.clear();
      account.current = user?.id ?? null;
      setRows([]);
      setSleepReceipt(null);
      setPaymentComplete(null);
      setMessage('');
      setMessageCategory(null);
    }
    if (!user) {
      setRows([]);
      setSleepReceipt(null);
      setPaymentComplete(null);
      setMessage('Sign in to see your quests.');
      setLoaded(true);
      return;
    }
    const nights = healthRecordWindow(gameDay);
    const week = weekStart(gameDay);
    const instanceSelect = 'id,quest_id,due_date,status';
    const [questsResult, dayResult, weekResult, openResult, coupleResult, nightResults, checksResult, paymentResult] = await Promise.all([
      client.from('quests').select('id,title,domain,active,cadence,quest_type,companion_one_shot,scheduled_for').eq('owner_id', user.id).eq('active', true).limit(1000),
      client.from('quest_instances').select(instanceSelect).eq('owner_id', user.id).eq('due_date', gameDay),
      week === gameDay
        ? Promise.resolve({ data: [] as CategoryInstanceInput[], error: null })
        : client.from('quest_instances').select(instanceSelect).eq('owner_id', user.id).eq('due_date', week),
      client.from('quest_instances').select(instanceSelect).eq('owner_id', user.id).in('status', ['available', 'deferred']).order('due_date', { ascending: true }),
      client.rpc('couple_board'),
      owner && only !== 'finance' ? Promise.all([
        client.from('health_lights_out').select('game_day').eq('owner_id', user.id).in('game_day', nights),
        client.from('health_sleep_ingest').select('game_day,credited,source_name').eq('owner_id', user.id).in('game_day', nights),
      ]) : null,
      owner && only !== 'health' && !hidePayday
        ? client.from('finance_payday_checks').select('payday').eq('owner_id', user.id).limit(100)
        : null,
      owner && only !== 'health'
        ? client.from('track_template_states').select('status').eq('owner_id', user.id)
          .eq('track', 'finance').eq('template_id', 'payment_posted').maybeSingle()
        : null,
    ]);
    if (sequence !== loadSequence.current) return;
    if (questsResult.error || dayResult.error || weekResult.error || openResult.error) {
      setMessage('Quests could not load. Your progress is unchanged.');
      setLoaded(true);
      return;
    }
    const nightsRecorded = new Set((nightResults?.[0].data ?? []).map((row) => row.game_day));
    const synced = (nightResults?.[1].data ?? []).filter((row) => row.credited && nightsRecorded.has(row.game_day))
      .sort((a, b) => b.game_day.localeCompare(a.game_day))[0];
    setSleepReceipt(synced ? `${lightsOutReceipt(synced.source_name)} · ${synced.game_day}` : null);
    setPaymentComplete(paymentResult && !paymentResult.error ? paymentResult.data?.status === 'complete' : null);
    const checks = new Set((checksResult?.data ?? []).map((row) => row.payday));
    const instances = mergeCategoryInstances([dayResult.data ?? [], weekResult.data ?? [], openResult.data ?? []]);
    const next: Row[] = buildCategoryRows({
      quests: (questsResult.data ?? []) as { id: string; title: string; domain: string; cadence?: string; quest_type?: string; companion_one_shot?: boolean; scheduled_for?: string | null }[],
      instances,
      today: gameDay,
    });
    const couplePayload = coupleResult.data as { quests?: unknown[]; gameDay?: string } | null;
    const coupleRows = Array.isArray(couplePayload?.quests) ? couplePayload.quests : [];
    for (const raw of coupleRows) {
      const quest = parseCoupleQuest(raw);
      if (!quest) continue;
      const placed = coupleBoardPlace(quest);
      next.push({
        key: `couple:${quest.id}`,
        completionPeriod: couplePeriodKey(quest.cadence, couplePayload?.gameDay ?? gameDay),
        title: quest.title,
        due: quest.dueAt ? quest.dueAt.slice(0, 10) : null,
        status: placed.status,
        instanceId: quest.id,
        questId: null,
        couple: true,
        availabilityLabel: quest.dueAt ? undefined : coupleAvailabilityLabel(quest.cadence),
        kind: 'quest',
        category: 'companionship',
        cadence: null,
        place: placed.place,
      });
    }
    const day = gameDay;
    if (nightResults && !nightResults[0].error && !nightsRecorded.has(day)) {
      next.push({
        key: `lights:${day}`,
        title: LIGHTS_OUT_TITLE,
        due: day,
        status: 'available',
        instanceId: null,
        questId: null,
        couple: false,
        kind: 'lights_out',
        category: 'health',
        cadence: null,
        place: 'current',
      });
    }
    const recordedPayday = checks;
    const openPaydays = checksResult && !checksResult.error
      ? paydayDates().filter((day) => paydayOpen(day, gameDay) && !recordedPayday.has(day))
      : [];
    const nextPayday = checksResult && !checksResult.error ? paydayDates().find((day) => day > gameDay) : null;
    for (const day of openPaydays) {
      next.push({
        key: `payday:${day}`,
        title: PAYDAY_TITLE,
        due: day,
        status: 'available',
        instanceId: null,
        questId: null,
        couple: false,
        kind: 'payday',
        category: 'finance',
        cadence: null,
        place: 'current',
      });
    }
    if (openPaydays.length === 0 && nextPayday && isPayday(nextPayday)) {
      next.push({
        key: `payday:${nextPayday}`,
        title: PAYDAY_TITLE,
        due: nextPayday,
        status: 'available',
        instanceId: null,
        questId: null,
        couple: false,
        kind: 'payday',
        category: 'finance',
        cadence: null,
        place: 'current',
      });
    }
    setRows(dropConfirmedRows(next, confirmedRows.current));
    setLoaded(true);
    if (!preserveMessage) { setMessage(''); setMessageCategory(null); }
  }, [only, owner, hidePayday]);

  useEffect(() => {
    if (!flagReady) return;
    const refresh = () => { if (!document.hidden) void load(); };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('pageshow', refresh);
    window.addEventListener('finance-verified', refresh);
    window.addEventListener('quest-created', refresh);
    return () => {
      loadSequence.current += 1;
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('pageshow', refresh);
      window.removeEventListener('finance-verified', refresh);
      window.removeEventListener('quest-created', refresh);
    };
  }, [load, flagReady]);

  function requestId(key: string) {
    const existing = requests.current.get(key);
    if (existing) return existing;
    const created = crypto.randomUUID();
    requests.current.set(key, created);
    return created;
  }

  function rememberCompletion(row: Row) {
    const token = confirmedRowToken(row.key, row.completionPeriod ?? row.due);
    confirmedRows.current.add(token);
    setRows((current) => current.filter((item) => confirmedRowToken(item.key, item.completionPeriod ?? item.due) !== token));
  }

  async function complete(row: Row) {
    if (inFlight.current || busyKey) return;
    setMessageCategory(row.category);
    if (row.kind === 'payday' && row.due && row.due > today) {
      setMessage('This payday check opens on its date. Scheduling it early awards no XP.');
      return;
    }
    inFlight.current = true;
    setBusyKey(row.key);
    setMessage('');
    try {
      const client = supabase();
      if (row.kind === 'payday' && row.due) {
        const { data, error } = await client.rpc('complete_payday_check', {
          p_payday: row.due,
          p_decision: decision,
          p_request_id: requestId(`${row.key}:${decision}`),
        });
        if (error) { setMessage(error.message); return; }
        const payload = data as { already?: boolean; xp_awarded?: number };
        rememberCompletion(row);
        setMessage(payload.already ? 'Already recorded. No additional XP.' : `Payday check complete. +${payload.xp_awarded ?? 0} XP.`);
      } else if (row.couple && row.instanceId) {
        const { error } = await client.rpc('couple_quest_mark', { p_quest: row.instanceId });
        if (error) { setMessage(error.message); return; }
        rememberCompletion(row);
        setMessage(`${row.title} — your part is complete. Your partner’s part stays separate.`);
      } else if (row.kind === 'quest' && row.place !== 'current') {
        setMessage('This quest is outside the completion window.');
        return;
      } else if (row.questId && row.due && !row.instanceId) {
        const ensured = await client.rpc('ensure_quest_instance', { p_quest_id: row.questId, p_date: row.due });
        if (ensured.error || !ensured.data) { setMessage(ensured.error?.message ?? 'This occurrence is not open.'); return; }
        const { data, error } = await client.rpc('set_quest_instance_status_v2', { p_instance_id: ensured.data, p_action: 'complete' });
        if (error) { setMessage(error.message); return; }
        rememberCompletion(row);
        const payload = data as { reward_status?: string; xp_awarded?: number };
        setMessage(payload.reward_status === 'already_awarded' || payload.xp_awarded === 0
          ? `${row.title} — complete. XP already recorded.`
          : `${row.title} — complete. +${payload.xp_awarded ?? 0} XP.`);
      } else if (row.instanceId) {
        const { data, error } = await client.rpc('set_quest_instance_status_v2', { p_instance_id: row.instanceId, p_action: 'complete' });
        if (error) { setMessage(error.message); return; }
        rememberCompletion(row);
        const payload = data as { reward_status?: string; xp_awarded?: number };
        setMessage(payload.reward_status === 'already_awarded' || payload.xp_awarded === 0
          ? `${row.title} — complete. XP already recorded.`
          : `${row.title} — complete. +${payload.xp_awarded ?? 0} XP.`);
      } else {
        setMessage('This quest has no open instance yet.');
        return;
      }
      await load(true);
    } catch {
      setMessage('That did not confirm. Refresh before trying again. XP is not awarded twice.');
    } finally {
      inFlight.current = false;
      setBusyKey('');
    }
  }

  async function reschedule(row: Row) {
    if (!row.instanceId || inFlight.current) return;
    inFlight.current = true;
    setBusyKey(row.key);
    setMessageCategory(null);
    setMessage('');
    try {
      const date = missedDate[row.key] || today;
      const { error } = await supabase().rpc('reschedule_missed_quest', { p_instance: row.instanceId, p_date: date });
      if (error) { setMessage(error.message); return; }
      setMessage('Rescheduled. Completing it awards XP once.');
      await load(true);
    } catch {
      setMessage('Reschedule was not confirmed. Nothing was deleted.');
    } finally {
      inFlight.current = false;
      setBusyKey('');
    }
  }

  async function dismiss(row: Row) {
    if (!row.instanceId || inFlight.current) return;
    inFlight.current = true;
    setBusyKey(row.key);
    setMessageCategory(null);
    setMessage('');
    try {
      const { error } = await supabase().rpc('dismiss_missed_quest', { p_instance: row.instanceId });
      if (error) { setMessage(error.message); return; }
      setMessage('Dismissed. The quest stays in your history. No XP was removed.');
      await load(true);
    } catch {
      setMessage('Dismiss was not confirmed. Nothing was deleted.');
    } finally {
      inFlight.current = false;
      setBusyKey('');
    }
  }

  const rewardStates = useRewardStates(rows.filter((row) => row.kind === 'quest' && !row.couple && row.instanceId && row.status !== 'completed').map((row) => row.instanceId as string));
  const hidePrivate = role.status === 'loading' || role.mode === 'companion';
  const categories = QUEST_CATEGORIES.filter((category) => !only || category.id === only)
    .filter((category) => !hidePrivate || companionTrackVisible('companion', category.id));
  const missed = rows.filter((row) => row.place === 'missed' && (!only || row.category === only)
    && (!hidePrivate || companionTrackVisible('companion', row.category)));
  if (hidePrivate && categories.length === 0) {
    return <p className="muted">This section is not on your board.</p>;
  }
  return (
    <div className="ascension-board">
      {rewardStates.reveal && <RewardRevealDialog reward={rewardStates.reveal} onClose={rewardStates.close} />}
      {!only && <header className="workspace-heading"><div><p className="eyebrow">QUESTS</p><h1>Your board</h1></div></header>}
      {only && <header className="workspace-heading"><div><p className="eyebrow">{categories[0]?.label.toUpperCase()}</p><h1>{categories[0]?.label}</h1></div></header>}
      {message && !messageCategory && <p className="message" role="status">{message}</p>}
      {!loaded && (
        <div className="ascension-skeleton" role="status" aria-busy="true" aria-label="Loading quests">
          <span /><span /><span />
        </div>
      )}
      {loaded && categories.map((category) => {
        const inCategory = rows.filter((row) => row.category === category.id && row.place !== 'missed');
        const ranked = withPartnerRows(prioritizeQuests(inCategory, today, limit), inCategory);
        if (!only && personal === false && PERSONAL_SECTIONS.has(category.id) && ranked.length === 0 && messageCategory !== category.id && !(quietDaysTest && category.id === 'finance')) return null;
        const items = category.id === 'finance' ? ranked.slice(0, 3) : ranked;
        const accent = category.id === 'health' ? 'magenta' : category.id === 'finance' ? 'gold' : category.id === 'companionship' ? 'cyan' : 'muted';
        return (
          <details key={category.id} className="ascension-section" data-accent={accent} open>
            <summary>
              <Link href={category.href} onClick={(event) => event.stopPropagation()}>{category.label}</Link>
            </summary>
            {owner && category.id === 'health' && sleepReceipt && (
              <p className="muted">Lights Out complete · {sleepReceipt}</p>
            )}
            {owner && category.id === 'finance' && paymentComplete !== null && (
              <p className="muted">
                {paymentComplete ? 'Confirm a Payment Posted · Done' : 'Confirm a Payment Posted · Checks imported transactions'}
                {' · '}<Link href="/finance#finance-import">Finance sync</Link>
              </p>
            )}
            {message && messageCategory === category.id && <p className="message" role="status">{message}</p>}
            {quietDaysTest && role.mode === 'adventurer' && category.id === 'finance' && account.current && (
              <QuietDaysTest key={account.current} ownerId={account.current} />
            )}
            {items.length === 0 && <p className="muted">No open quests in this section.</p>}
            <ul className="ascension-rows">
              {items.map((row) => (
                <li key={row.key} className="ascension-row">
                  <div>
                    <strong>{row.title}</strong>
                    {row.fromPartner && <span className="partner-badge" data-testid="from-partner">{partnerBadge(role.mode)}</span>}
                    <span className="muted">{row.kind === 'lights_out' ? 'Syncs from Apple Health' : dueLabel(row, today)}</span>
                  </div>
                  {row.kind === 'payday' && row.due && row.due <= today && (
                    <label className="ascension-decision">Decision
                      <select className="field" value={decision} onChange={(event) => setDecision(event.target.value as FinanceDecision)}>
                        {FINANCE_DECISIONS.map((item) => <option key={item} value={item}>{FINANCE_DECISION_LABEL[item]}</option>)}
                      </select>
                    </label>
                  )}
                  {row.kind === 'lights_out' && <Link href="/health">Add manually</Link>}
                  {row.kind !== 'lights_out' && (showsCompleteButton(row.place, row.status) || row.kind === 'payday') ? (
                    <button type="button" className="btn" disabled={!!busyKey || (row.kind === 'payday' && !!row.due && row.due > today)} onClick={() => { void complete(row); }}>
                      {busyKey === row.key ? 'Saving…' : row.kind === 'payday' && row.due && row.due > today ? 'Not open yet' : 'Complete'}
                    </button>
                  ) : null}
                  {row.instanceId && !row.couple && rewardStates.states[row.instanceId]?.state === 'locked' && <MysteryCard />}
                </li>
              ))}
            </ul>
          </details>
        );
      })}
      {loaded && (
      <details className="ascension-section" data-accent="muted">
        <summary>Missed ({missed.length})</summary>
        {missed.length === 0 && <p className="muted">No missed one-off quests.</p>}
        <ul className="ascension-rows">
          {missed.map((row) => (
            <li key={row.key} className="ascension-row">
              <div>
                <strong>{row.title}</strong>
                <span className="muted">Missed · {row.due}</span>
              </div>
              <label>Reschedule
                <input className="field" type="date" value={missedDate[row.key] || today} onChange={(event) => setMissedDate((current) => ({ ...current, [row.key]: event.target.value }))} />
              </label>
              <button type="button" className="btn" disabled={busyKey === row.key} onClick={() => { void reschedule(row); }}>Reschedule</button>
              <button type="button" className="btn ghost" disabled={busyKey === row.key} onClick={() => { void dismiss(row); }}>Dismiss</button>
            </li>
          ))}
        </ul>
      </details>
      )}
    </div>
  );
}
