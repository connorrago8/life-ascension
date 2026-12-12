'use client';

import { useState } from 'react';
import { SEND_TEMPLATES } from '../../lib/izzyCompanion/config';
import { discardRewardPhoto } from '../../lib/rewardPhotoClient';
import { supabase } from '../../lib/supabase';
import { RewardPhotoPicker, type PickedPhoto } from '../rewards/RewardPhotoPicker';

/**
 * One-tap "Send Connor a quest". Reuses companion_send_quest_v2, so the quest lands on his board with the
 * standard quest XP, paid only to whoever completes it. A sealed photo is opt-in per quest and off by default;
 * it stays locked until he completes that exact quest.
 */
export function SendConnorQuest({ partnerName = 'Connor', onSent }: { partnerName?: string; onSent?: () => void }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [due, setDue] = useState('');
  const [sealed, setSealed] = useState(false);
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  function pick(id: string) {
    const t = SEND_TEMPLATES.find((row) => row.id === id);
    if (!t) return;
    setTitle(t.title); setNote(t.note);
  }
  function dropPhoto() {
    if (photo) { URL.revokeObjectURL(photo.preview); void discardRewardPhoto(photo.path); }
    setPhoto(null);
  }
  async function send() {
    if (!title.trim()) return;
    setBusy(true); setMessage(null);
    const withPhoto = sealed && photo ? photo.path : null;
    const { error } = await supabase().rpc('companion_send_quest_v2', {
      p_title: title.trim(), p_description: note.trim() || null, p_due: due || null, p_cadence: 'daily',
      p_card_key: null, p_reward_text: null, p_draft: null, p_photo_path: withPhoto,
    });
    setBusy(false);
    if (error) {
      setMessage(error.message.includes('capacity') ? `${partnerName}'s board already has plenty from you. Try after one is done.` : "That didn't send. Nothing changed, try again.");
      return;
    }
    if (!withPhoto) dropPhoto(); else { URL.revokeObjectURL(photo!.preview); setPhoto(null); }
    setTitle(''); setNote(''); setDue(''); setSealed(false); setOpen(false);
    setMessage(withPhoto ? `Sent! Your sealed photo unlocks when ${partnerName} finishes it.` : `Sent! It's on ${partnerName}'s quest board.`);
    onSent?.();
  }
  return (
    <section className="iz-send" data-testid="send-connor-quest">
      <button type="button" className="iz-send-cta" onClick={() => { setOpen(!open); setMessage(null); }} aria-expanded={open}>
        <span aria-hidden="true">✉</span> Send {partnerName} a quest
      </button>
      {message && <p className="iz-toast" role="status">{message}</p>}
      {open && (
        <form className="iz-card iz-send-sheet" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <div className="iz-templates" role="group" aria-label="Quick templates">
            {SEND_TEMPLATES.map((t) => (
              <button key={t.id} type="button" className="iz-template" aria-pressed={title === t.title} onClick={() => pick(t.id)}>
                <span aria-hidden="true">{t.glyph}</span>{t.label}
              </button>
            ))}
          </div>
          <label htmlFor="iz-send-title">Quest</label>
          <input id="iz-send-title" className="iz-input" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Take me to brunch Sunday" />
          <label htmlFor="iz-send-note">Note (optional)</label>
          <input id="iz-send-note" className="iz-input" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything he should know" />
          <label htmlFor="iz-send-due">Due date (optional)</label>
          <input id="iz-send-due" className="iz-input" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          <label className="iz-toggle">
            <input type="checkbox" checked={sealed} data-testid="sealed-toggle" onChange={(e) => { setSealed(e.target.checked); if (!e.target.checked) dropPhoto(); }} />
            <span><strong>Add a sealed photo reward</strong><small>Only for quests you think are worth it. He sees it after he finishes.</small></span>
          </label>
          {sealed && <RewardPhotoPicker value={photo} onChange={setPhoto} disabled={busy} label="Choose the photo" />}
          <p className="iz-fine">Standard quest XP, and it goes only to {partnerName} when he completes it.</p>
          <button className="iz-btn iz-btn-wide" type="submit" disabled={busy || !title.trim() || (sealed && !photo)}>{busy ? 'Sending…' : sealed ? 'Send sealed quest' : 'Send quest'}</button>
        </form>
      )}
    </section>
  );
}
