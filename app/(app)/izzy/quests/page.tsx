'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { IZZY_QUEST_DECK } from '../../../../lib/izzyQuestDeck';
import { RewardInbox } from '../../../../components/companion/RewardInbox';
import { useCompanionBoard } from '../../companion/useCompanionBoard';
import { supabase } from '../../../../lib/supabase';
import { RewardPhotoPicker, type PickedPhoto } from '../../../../components/rewards/RewardPhotoPicker';
import { RewardPhotoManage } from '../../../../components/rewards/RewardPhotoManage';
import { discardRewardPhoto } from '../../../../lib/rewardPhotoClient';

type Tab = 'ideas' | 'sent' | 'rewards';
type Reward = { id: string; body: string; status: string; questTitle?: string; hasPhoto?: boolean };

/** Izzy's quest deck, sent list, and secret reward inbox. Rewards pay 0 XP and stay hidden from Connor. */
export default function PartnerQuestsPage() {
  const { board, ready, reload } = useCompanionBoard();
  const [tab, setTab] = useState<Tab>('ideas');
  const [openCard, setOpenCard] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [due, setDue] = useState('');
  const [reward, setReward] = useState('');
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const partner = board?.bond?.partnerName || (board?.bond?.role === 'inviter' ? 'Izzy' : 'Connor');

  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('tab');
    if (wanted === 'sent' || wanted === 'rewards' || wanted === 'ideas') setTab(wanted);
  }, []);

  const loadInbox = useCallback(async () => {
    const { data, error } = await supabase().rpc('companion_inbox');
    if (!error) setRewards(((data as { rewards?: Reward[] } | null)?.rewards) ?? []);
  }, []);
  useEffect(() => { void loadInbox(); }, [loadInbox]);

  function pick(id: string | null) {
    const card = IZZY_QUEST_DECK.find((row) => row.id === id);
    setOpenCard(id);
    setTitle(card?.title ?? '');
    setNote(card?.note ?? '');
    setDue('');
    setReward('');
    setPhoto((current) => { if (current) { URL.revokeObjectURL(current.preview); void discardRewardPhoto(current.path); } return null; });
  }

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !title.trim()) return;
    setBusy(true);
    setMessage('');
    const { error } = await supabase().rpc('companion_send_quest_v2', {
      p_title: title.trim(), p_description: note.trim() || null, p_due: due || null, p_cadence: 'daily',
      p_card_key: openCard && openCard !== 'custom' ? openCard : null, p_reward_text: reward.trim() || null, p_draft: null, p_photo_path: photo?.path ?? null,
    });
    setBusy(false);
    if (error) { setMessage(error.message.includes('capacity') ? `${partner}'s board already has plenty from you. Try after one is done.` : "That quest wasn't confirmed. Check Sent before trying again."); return; }
    setMessage(reward.trim() || photo ? `Sent to ${partner}. Your reward stays secret until he finishes it.` : `Sent to ${partner}. It's on his board now.`);
    if (photo) URL.revokeObjectURL(photo.preview);
    setPhoto(null);
    pick(null);
    await Promise.all([reload(), loadInbox()]);
  }

  async function rewardAction(fn: 'companion_reward_fulfill' | 'companion_reward_withdraw', id: string) {
    setBusy(true);
    const { error } = await supabase().rpc(fn, { p_id: id });
    setBusy(false);
    setMessage(error ? error.message : fn === 'companion_reward_fulfill' ? 'Marked as given.' : 'Reward withdrawn. The quest stays.');
    if (!error && fn === 'companion_reward_withdraw') await discardRewardPhoto();
    await loadInbox();
  }

  if (!ready) return <main className="wrap"><p role="status">Loading…</p></main>;
  if (!board?.bond) return <main className="wrap"><h1>Quests</h1><p className="muted">Connect on the Together tab first.</p><Link className="btn" href="/izzy">Together</Link></main>;

  const sent = (board.quests ?? []).filter((quest) => quest.fromUser === board.userId && quest.status !== 'declined');
  const open = sent.filter((quest) => quest.status !== 'completed');
  const done = sent.filter((quest) => quest.status === 'completed');
  const earned = rewards.filter((row) => row.status === 'earned').length;

  const form = (
    <form className="panel companion-card" onSubmit={(event) => void send(event)}>
      <label htmlFor="pq-title">Quest</label>
      <input id="pq-title" className="field" maxLength={120} required value={title} onChange={(event) => setTitle(event.target.value)} />
      <label htmlFor="pq-note">Note (optional)</label>
      <input id="pq-note" className="field" maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
      <label htmlFor="pq-due">Day (optional)</label>
      <input id="pq-due" className="field" type="date" value={due} onChange={(event) => setDue(event.target.value)} />
      <label htmlFor="pq-reward">Secret reward (optional)</label>
      <input id="pq-reward" className="field" maxLength={200} placeholder="Only you see this until he finishes" value={reward} onChange={(event) => setReward(event.target.value)} />
      <RewardPhotoPicker value={photo} onChange={setPhoto} disabled={busy} label="Add a hidden photo" />
      <div className="couple-actions">
        <button className="btn" type="submit" disabled={busy || !title.trim()}>{busy ? 'Sending…' : `Send to ${partner}`}</button>
        <button className="btn ghost" type="button" onClick={() => pick(null)}>Cancel</button>
      </div>
    </form>
  );

  return (
    <main className="wrap partner-quests">
      <p className="eyebrow"><Link href="/izzy">← Together</Link></p>
      <h1>Quests for {partner}</h1>
      <nav className="together-tabs" aria-label="Partner quest sections">
        {(['ideas', 'sent', 'rewards'] as const).map((item) => (
          <button key={item} type="button" aria-pressed={tab === item} onClick={() => setTab(item)}>
            {item === 'ideas' ? 'Ideas' : item === 'sent' ? `Sent (${open.length})` : `Rewards${earned ? ` · ${earned} earned` : ''}`}
          </button>
        ))}
      </nav>
      {message && <p className="message" role="status">{message}</p>}
      {tab === 'ideas' && (
        <section aria-label="Quest ideas">
          {openCard === 'custom' ? form : <button className="btn ghost" type="button" onClick={() => pick('custom')}>Write your own</button>}
          {IZZY_QUEST_DECK.map((card) => (
            <article className="companion-quest" key={card.id}>
              <h3>{card.title}</h3>
              <p className="muted">{card.note}</p>
              {openCard === card.id ? form : <button className="btn ghost" type="button" onClick={() => pick(card.id)}>Send</button>}
            </article>
          ))}
        </section>
      )}
      {tab === 'sent' && (
        <section aria-label="Sent quests">
          {open.length === 0 && <p className="muted">Nothing open. Send one from Ideas.</p>}
          {open.map((quest) => <article className="companion-quest" key={quest.id}><h3>{quest.title}</h3><p className="muted">Waiting for {partner}{quest.dueOn ? ` · ${quest.dueOn}` : ''}</p></article>)}
          {done.length > 0 && <details><summary>Done ({done.length})</summary>{done.map((quest) => <article className="companion-quest" key={quest.id}><h3>{quest.title}</h3><p className="muted">Done</p></article>)}</details>}
        </section>
      )}
      {tab === 'rewards' && (
        <RewardInbox drafts={[]} rewards={rewards}
          onWithdraw={(id) => void rewardAction('companion_reward_withdraw', id)}
          onFulfill={(id) => void rewardAction('companion_reward_fulfill', id)}
          renderPhoto={(row) => (
            <RewardPhotoManage rewardId={row.id} hasWords={row.body.trim().length > 0} editable={row.status === 'offered'} onChanged={() => void loadInbox()} />
          )} />
      )}
    </main>
  );
}
