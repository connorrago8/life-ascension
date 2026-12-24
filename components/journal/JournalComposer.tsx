'use client';

import { useRef, useState } from 'react';
import { saveEntry } from '../../lib/journal/api';

/** Free-text box. Saving stores a private entry first; the review step then asks before anything changes. */
export function JournalComposer({ name, preview, onSaved }: {
  name: string; preview: boolean; onSaved: (entry: { id: string; text: string }) => void;
}) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const inFlight = useRef(false);

  async function save() {
    if (inFlight.current || !text.trim()) return;
    if (preview) { setMessage('Sign in to save entries.'); return; }
    inFlight.current = true; setBusy(true); setMessage('');
    const result = await saveEntry(text);
    inFlight.current = false; setBusy(false);
    if (!result.ok) { setMessage('Your entry was not saved. Your words are still here. Try again.'); return; }
    const saved = { id: result.data.id, text };
    setText('');
    onSaved(saved);
  }

  return <div className="jd-composer">
    <h2>How was your day, {name}?</h2>
    <p>Write as many entries as you like. Tell me what you got done, what you need to do, or anything worth remembering. You can use your keyboard’s dictation when safely parked or not driving.</p>
    <label className="daily-journal-input">
      <span className="sr-only">Your journal entry</span>
      <textarea rows={4} maxLength={4000} value={text} placeholder="Today I…" disabled={busy} onChange={e => { setText(e.target.value); setMessage(''); }} />
    </label>
    <p className="muted daily-journal-note">Saved privately. Only you can read your entries. Nothing completes or gets created until you confirm.</p>
    <button type="button" className="btn daily-journal-review" disabled={busy || !text.trim()} onClick={() => void save()}>{busy ? 'Saving…' : 'Save & review →'}</button>
    {message && <p role="status" className="message">{message}</p>}
  </div>;
}

