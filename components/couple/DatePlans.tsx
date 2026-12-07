'use client';

import { useCallback, useEffect, useState } from 'react';
import '../../app/couple.css';
import { nextDate, planState, type PlannedDate } from '../../lib/dateNightView';
import { coupleMarkMessage } from '../../lib/coupleQuestView';
import { supabase } from '../../lib/supabase';

type DateRow = PlannedDate & {
  planStatus: string;
  proposedByMe?: boolean;
  steps?: string[];
  kind?: string;
};

type Board = { quests?: DateRow[]; dates?: DateRow[] };

export function DatePlans({ partnerName }: { partnerName: string }) {
  const [board, setBoard] = useState<Board | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [weekday, setWeekday] = useState(5);
  const [hour, setHour] = useState(19);
  const [minute, setMinute] = useState(0);

  const load = useCallback(async () => {
    const { data, error } = await supabase().rpc('couple_board');
    if (error) {
      setMessage(error.message);
      return;
    }
    setBoard(data as Board);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const agreed = (board?.quests ?? [])
    .filter((row) => row.kind === 'date_night')
    .map((row) => ({ ...row, planStatus: 'agreed' }));
  const upcoming = nextDate(agreed, new Date().toISOString());
  const waiting = (board?.dates ?? []).filter((row) => planState(row) === 'proposed');
  const declined = (board?.dates ?? []).filter((row) => planState(row) === 'declined');

  async function respond(id: string, accept: boolean) {
    setBusy(true);
    const { error } = await supabase().rpc('couple_date_respond', { p_quest: id, p_accept: accept });
    setBusy(false);
    setMessage(error ? error.message : accept ? 'Date agreed.' : 'Declined. No penalty.');
    await load();
  }

  async function reschedule(id: string) {
    setBusy(true);
    const { error } = await supabase().rpc('couple_date_reschedule', {
      p_quest: id, p_weekday: weekday, p_hour: hour, p_minute: minute,
    });
    setBusy(false);
    setMessage(error ? error.message : `Sent to ${partnerName}. They can accept, decline, or pick another time.`);
    await load();
  }

  async function mark(id: string) {
    setBusy(true);
    const { data, error } = await supabase().rpc('couple_quest_mark', { p_quest: id });
    setBusy(false);
    setMessage(error ? error.message : coupleMarkMessage(data));
    await load();
  }

  return (
    <section aria-label="Next date">
      <article className="couple-card">
        <h2>Next date</h2>
        {upcoming ? (
          <>
            <p>{upcoming.title}</p>
            {upcoming.dueAt && <p className="muted">{new Date(upcoming.dueAt).toLocaleString()}</p>}
            <button className="btn" type="button" disabled={busy} onClick={() => void mark(upcoming.id)}>Mark my part</button>
          </>
        ) : <p className="muted">No agreed date yet.</p>}
      </article>
      {waiting.length > 0 && (
        <article className="couple-card" aria-label="Waiting">
          <h2>Waiting</h2>
          {waiting.map((row) => (
            <div key={row.id}>
              <p>{row.title}</p>
              {row.proposedByMe ? <p className="muted">Waiting for {partnerName} to accept.</p> : (
                <div className="couple-actions">
                  <button className="btn" type="button" disabled={busy} onClick={() => void respond(row.id, true)}>Accept</button>
                  <button className="btn ghost" type="button" disabled={busy} onClick={() => void respond(row.id, false)}>Decline</button>
                </div>
              )}
              <div className="couple-actions">
                <label>Weekday<input className="field" type="number" min={1} max={7} value={weekday} onChange={(event) => setWeekday(Number(event.target.value))} /></label>
                <label>Hour<input className="field" type="number" min={0} max={23} value={hour} onChange={(event) => setHour(Number(event.target.value))} /></label>
                <label>Minute<input className="field" type="number" min={0} max={59} value={minute} onChange={(event) => setMinute(Number(event.target.value))} /></label>
                <button className="btn ghost" type="button" disabled={busy} onClick={() => void reschedule(row.id)}>Pick another time</button>
              </div>
            </div>
          ))}
        </article>
      )}
      {declined.length > 0 && (
        <details className="couple-card">
          <summary>Declined</summary>
          {declined.map((row) => <p key={row.id}>{row.title}</p>)}
        </details>
      )}
      {message && <p className="message" role="status">{message}</p>}
    </section>
  );
}
