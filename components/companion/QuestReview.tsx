'use client';

import { useState } from 'react';
import { supabase } from '../../lib/supabase';

export function QuestReview({
  title, note, due, cardKey, onBack, onSent,
}: {
  title: string; note: string; due: string | null; cardKey?: string | null;
  onBack: () => void; onSent: (title: string) => void;
}) {
  const [reward, setReward] = useState('');
  const [error, setError] = useState('');
  async function send() {
    const { data, error: rpcError } = await supabase().rpc('companion_send_quest_v2', {
      p_title: title, p_description: note, p_due: due, p_cadence: 'daily', p_card_key: cardKey ?? null, p_reward_text: reward || null, p_draft: null,
    });
    if (rpcError || !data) { setError("We couldn't confirm that quest. Check Sent Quests before trying again."); return; }
    onSent(title);
  }
  return (
    <section aria-label="Review Before Sending">
      <h2>Review Before Sending</h2>
      <p>{title}</p>
      <p>From Izzy ♥</p>
      <p>{note}</p>
      <p>{due ?? 'No due date'} America/Chicago. The game day starts at 5 AM.</p>
      <label>Add a secret reward (optional)<input value={reward} onChange={(event) => setReward(event.target.value)} /></label>
      {error && <p role="status">{error}</p>}
      <button type="button" style={{ minWidth: 44, minHeight: 44 }} onClick={() => { void send(); }}>Send to Connor</button>
      <button type="button" onClick={onBack}>Back to Edit</button>
    </section>
  );
}
