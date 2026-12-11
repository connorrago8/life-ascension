'use client';

import { useRef, useState } from 'react';
import { deleteEntry, updateEntry } from '../../lib/journal/api';
import { dayLabel, dayRecap } from '../../lib/journal/recap';
import type { DiaryDay, DiaryEntry } from '../../lib/journal/types';

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' });

/** Past days, newest first. Each day opens on its own; entries can be edited or deleted. Deleting never reverses XP. */
export function JournalDiary({ days, today, hasMore, partnerName, onChanged, onReview, onMore }: {
  days: DiaryDay[]; today: string; hasMore: boolean; partnerName: string | null;
  onChanged: () => void; onReview: (entry: DiaryEntry) => void; onMore: () => void;
}) {
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const inFlight = useRef(false);

  async function save() {
    if (!editing || inFlight.current || !editing.body.trim()) return;
    inFlight.current = true; setBusy(true); setMessage('');
    const result = await updateEntry(editing.id, editing.body);
    inFlight.current = false; setBusy(false);
    if (!result.ok) { setMessage('That edit was not saved. Try again.'); return; }
    setEditing(null); onChanged();
  }
  async function remove(id: string) {
    if (inFlight.current) return;
    if (armed !== id) { setArmed(id); return; }
    inFlight.current = true; setBusy(true); setMessage('');
    const result = await deleteEntry(id);
    inFlight.current = false; setBusy(false); setArmed(null);
    if (!result.ok) { setMessage('That entry was not deleted. Try again.'); return; }
    onChanged();
  }

  if (!days.length) return <p className="jd-empty">Nothing in your diary yet.</p>;
  return <div className="jd-diary">
    {days.map(day => {
      const r = dayRecap(day);
      return <details key={day.day} className="jd-day" open={day.day === today}>
        <summary><span className="jd-day-name">{dayLabel(day.day, today)}</span><span className="jd-day-meta">{r.entries} {r.entries === 1 ? 'entry' : 'entries'} · {r.quests} done · +{r.xp} XP</span></summary>
        {day.entries.map(entry => {
          const done = day.completions.filter(c => c.entry_id === entry.id);
          const made = day.assignments.filter(a => a.entry_id === entry.id);
          const isEditing = editing?.id === entry.id;
          return <article key={entry.id} className="jd-entry" data-entry={entry.id}>
            <p className="jd-entry-time">{timeOf(entry.created_at)}{entry.edited_at ? ' · edited' : ''}</p>
            {isEditing
              ? <textarea className="jd-edit" rows={4} maxLength={4000} aria-label="Edit entry" value={editing.body} disabled={busy} onChange={e => setEditing({ id: entry.id, body: e.target.value })} />
              : <p className="jd-entry-body">{entry.body}</p>}
            {done.length > 0 && <ul className="jd-tags" aria-label="Quests completed">{done.map((c, i) => <li key={i}>✓ {c.quest_title}{c.xp_awarded ? ` · +${c.xp_awarded} XP` : ''}</li>)}</ul>}
            {made.length > 0 && <ul className="jd-tags" aria-label="Quests assigned">{made.map((a, i) => <li key={i}>{a.kind === 'self' ? '＋' : '→'} {a.title}{a.kind === 'partner' ? ` · ${partnerName ?? 'partner'}` : ''}</li>)}</ul>}
            <div className="jd-actions">
              {isEditing ? <>
                <button type="button" className="btn" onClick={() => void save()} disabled={busy || !editing.body.trim()}>Save edit</button>
                <button type="button" className="btn ghost" onClick={() => setEditing(null)} disabled={busy}>Cancel</button>
              </> : <>
                {day.day === today && <button type="button" className="btn ghost" onClick={() => onReview(entry)}>Review quests</button>}
                <button type="button" className="btn ghost" onClick={() => { setEditing({ id: entry.id, body: entry.body }); setArmed(null); }}>Edit</button>
                <button type="button" className={`btn ghost${armed === entry.id ? ' jd-armed' : ''}`} onClick={() => void remove(entry.id)} disabled={busy}>{armed === entry.id ? 'Tap again to delete' : 'Delete'}</button>
              </>}
            </div>
            {armed === entry.id && <p className="jd-note">Deleting removes only the words. XP and quests already earned stay.</p>}
          </article>;
        })}
        {!day.entries.length && <p className="jd-empty">Entries from this day were deleted. Quests and XP stay.</p>}
      </details>;
    })}
    {hasMore && <button type="button" className="btn ghost" onClick={onMore}>Older days</button>}
    {message && <p role="status" className="message">{message}</p>}
  </div>;
}
