'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import '../../app/couple.css';
import { datePlanFinished, nextDate, planState, type PlannedDate } from '../../lib/dateNightView';
import { coupleMarkMessage } from '../../lib/coupleQuestView';
import { supabase } from '../../lib/supabase';
import { dateLabel, dateSlot } from '../../lib/dateNightSchedule';
import { gameDayParts } from '../../lib/questStreak';

const dayOf = (iso: string) => gameDayParts(new Date(iso)).date;

type DateRow = PlannedDate & {
  planStatus: string;
  proposedByMe?: boolean;
  steps?: string[];
  kind?: string;
  awarded?: boolean;
  myDone?: boolean;
  partnerDone?: boolean;
};

type Board = { quests?: DateRow[]; dates?: DateRow[] };

export function DatePlans({ partnerName, active = true }: { partnerName: string; active?: boolean }) {
  const [board, setBoard] = useState<Board | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [slot, setSlot] = useState({date: '', time: '19:00'});
  const [accepted, setAccepted] = useState<Record<string, string>>({});

  const loadVersion = useRef(0);
  const load = useCallback(async () => {
    const version = ++loadVersion.current;
    const { data, error } = await supabase().rpc('couple_board');
    if (version !== loadVersion.current) return;
    if (error) {
      setMessage(error.message);
      return;
    }
    setBoard(data as Board);
    const history = await supabase().rpc('couple_date_last_accepted');
    if (!history.error) setAccepted(history.data as Record<string, string>);
  }, []);

  useEffect(() => {
    if (!active) return;
    const refresh = () => { if (document.visibilityState === 'visible') void load(); };
    void load();
    const timer = window.setInterval(refresh, 5000);
    window.addEventListener('date-plans-changed', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      ++loadVersion.current;
      window.clearInterval(timer);
      window.removeEventListener('date-plans-changed', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [active, load]);

  const agreed = (board?.quests ?? [])
    // A date both partners marked is finished. It leaves the Next date card.
    .filter((row) => row.kind === 'date_night' && !datePlanFinished(row))
    .map((row) => ({ ...row, planStatus: 'agreed' }));
  const today = gameDayParts(new Date()).date;
  // A date stays markable for its whole game day, even after its start time passes.
  const tonight = agreed.find((row) => typeof row.dueAt === 'string' && dayOf(row.dueAt) === today) ?? null;
  const upcoming = tonight ?? nextDate(agreed, new Date().toISOString());
  const markOpen = Boolean(upcoming?.dueAt && dayOf(upcoming.dueAt) <= today);
  const waiting = (board?.dates ?? []).filter((row) => planState(row) === 'proposed');
  const declined = (board?.dates ?? []).filter((row) => planState(row) === 'declined');

  async function respond(row: DateRow, accept: boolean) {
    setBusy(true);
    const { error } = await supabase().rpc('couple_date_respond_at', { p_quest: row.id, p_accept: accept, p_expected_due: row.dueAt });
    setBusy(false);
    setMessage(error ? error.message : accept ? 'Date agreed.' : 'Passed for now.');
    await load();
  }

  function edit(row: DateRow) {
    const current = dateSlot(new Date());
    setSlot(row.dueAt && new Date(row.dueAt) > new Date()
      ? dateSlot(new Date(row.dueAt)) : {date: current.date, time: '19:00'});
    setEditing(row.id);
  }

  async function reschedule(row: DateRow) {
    setBusy(true);
    const [hour, minute] = slot.time.split(':').map(Number);
    const { error } = await supabase().rpc('couple_date_reschedule_at', {
      p_quest: row.id, p_date: slot.date, p_hour: hour, p_minute: minute, p_expected_due: row.dueAt,
    });
    setBusy(false);
    if (!error) setEditing(null);
    setMessage(error ? error.message : `Suggestion sent to ${partnerName}.`);
    await load();
  }

  function suggestion(row: DateRow) {
    return editing === row.id ? (
      <div className="couple-actions">
        <label>Date<input className="field" type="date" min={dateSlot(new Date()).date} value={slot.date} onChange={e => setSlot(s => ({...s, date:e.target.value}))} /></label>
        <label>Time (CT)<input className="field" type="time" value={slot.time} onChange={e => setSlot(s => ({...s, time:e.target.value}))} /></label>
        <button className="btn" type="button" disabled={busy || !slot.date || !slot.time} onClick={() => void reschedule(row)}>Send suggestion</button>
        <button className="btn ghost" type="button" disabled={busy} onClick={() => setEditing(null)}>Cancel</button>
      </div>
    ) : <button className="btn ghost" type="button" disabled={busy} onClick={() => edit(row)}>Suggest another time</button>;
  }

  async function mark(id: string) {
    setBusy(true);
    const { data, error } = await supabase().rpc('couple_quest_mark', { p_quest: id });
    setBusy(false);
    setMessage(error ? error.message : coupleMarkMessage(data));
    await load();
  }

  function timePicker(id: string) {
    return (
      <div className="couple-actions">
        <label>Day<select className="field" value={weekday} onChange={(event) => setWeekday(Number(event.target.value))}>
          {WEEKDAYS.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
        </select></label>
        <label>Time<input className="field" type="time" step={300} value={`${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`} onChange={(event) => {
          const [h, m] = event.target.value.split(':').map(Number);
          if (Number.isInteger(h) && Number.isInteger(m)) { setHour(h); setMinute(m); }
        }} /></label>
        <button className="btn ghost" type="button" disabled={busy} onClick={() => void reschedule(id)}>Pick another time</button>
      </div>
    );
  }

  return (
    <section aria-label="Next date">
      <article className="couple-card">
        <h2>Next date</h2>
        {upcoming ? (
          <>
            <p>{upcoming.title}</p>
            {upcoming.dueAt && <p className="muted">{dateLabel(upcoming.dueAt)} · Agreed</p>}
            {upcoming.myDone && !upcoming.partnerDone
              ? <p className="muted">You marked your part. Waiting for {partnerName}.</p>
              : markOpen
              ? <button className="btn" type="button" disabled={busy} onClick={() => void mark(upcoming.id)}>Mark my part</button>
              : <p className="muted">You can mark it done on the day of the date.</p>}
            {!upcoming.myDone && !upcoming.partnerDone && suggestion(upcoming)}
          </>
        ) : <p className="muted">No agreed date yet.</p>}
      </article>
      {waiting.length > 0 && (
        <article className="couple-card" aria-label="Waiting">
          <h2>Waiting</h2>
          {waiting.map((row) => (
            <div key={row.id}>
              <p>{row.title}</p>
              <p className="muted">{row.dueAt ? dateLabel(row.dueAt) : 'Time not picked yet'}</p>
              {accepted[row.id] && <p className="muted">Previously agreed: {dateLabel(accepted[row.id])}</p>}
              {row.proposedByMe ? <p className="muted">Waiting for {partnerName} to respond.</p> : (
                <div className="couple-actions">
                  <button className="btn" type="button" disabled={busy || !row.dueAt || new Date(row.dueAt) <= new Date()} onClick={() => void respond(row, true)}>Accept</button>
                  <button className="btn ghost" type="button" disabled={busy} onClick={() => void respond(row, false)}>Pass for now</button>
                </div>
              )}
              {suggestion(row)}
            </div>
          ))}
        </article>
      )}
      {declined.length > 0 && (
        <details className="couple-card">
          <summary>Passed for now ({declined.length})</summary>
          {declined.map((row) => <div key={row.id}>
            <p>{row.title}</p>
            {row.dueAt && <p className="muted">{dateLabel(row.dueAt)}</p>}
            {accepted[row.id] && <p className="muted">Previously agreed: {dateLabel(accepted[row.id])}</p>}
          </div>)}
        </details>
      )}
      {message && <p className="message" role="status">{message}</p>}
    </section>
  );
}
