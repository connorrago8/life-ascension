'use client';

import { useCallback, useEffect, useState } from 'react';
import { discardRewardPhoto } from '../../lib/rewardPhotoClient';
import { supabase } from '../../lib/supabase';

type Row = { id: string; status: string; quest: { title: string } | null };

/** Izzy's sealed photos. She can delete any of them at any time, even after he unlocked it. */
export function SealedPhotos() {
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(async () => {
    const client = supabase();
    const { data: auth } = await client.auth.getUser();
    if (!auth.user) return;
    const { data } = await client.from('companion_rewards').select('id,status,quest:companion_quests(title)')
      .eq('author_id', auth.user.id).not('photo_path', 'is', null).neq('status', 'withdrawn').order('created_at', { ascending: false }).limit(10);
    setRows(((data ?? []) as unknown as Row[]));
  }, []);
  useEffect(() => { void load(); }, [load]);
  if (rows.length === 0) return null;
  async function remove(id: string) {
    setBusy(id);
    const { error } = await supabase().rpc('companion_reward_photo_delete', { p_reward: id });
    if (!error) await discardRewardPhoto();
    setBusy(null);
    await load();
  }
  return (
    <section className="iz-card" data-testid="sealed-photos" aria-labelledby="iz-sealed-title">
      <h2 id="iz-sealed-title">Your sealed photos</h2>
      <ul className="iz-quest-list">
        {rows.map((r) => (
          <li key={r.id}><span><strong>{r.quest?.title ?? 'Quest'}</strong> <span className="iz-chip">{r.status === 'offered' ? 'Sealed' : 'Unlocked'}</span></span>
            <button type="button" className="iz-link" disabled={busy === r.id} onClick={() => void remove(r.id)}>Delete photo</button></li>
        ))}
      </ul>
      <p className="iz-fine">Deleting removes the photo for both of you. The quest stays.</p>
    </section>
  );
}
