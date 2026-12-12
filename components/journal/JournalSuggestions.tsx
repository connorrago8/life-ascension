'use client';

import { useEffect, useRef, useState } from 'react';
import '../plans/plans.css';
import { supabase } from '../../lib/supabase';
import { suggestCards, type Card, type OpenQuest } from '../../lib/journal/suggest/parse';
import { announcePlansChanged, planDayLabel, timeLabel } from '../../lib/plans/api';
import type { JournalPartner } from './useJournalPartner';

type CardState = Card & { state: 'open' | 'busy' | 'confirmed' | 'skipped'; note?: string };
type CreditStatus = { linked: boolean; role?: 'giver' | 'receiver'; dailyCap?: number; usedToday?: number };

const ICON: Record<Card['kind'], string> = { complete: '✅', done_new: '✅', credit: '💜', todo: '⏳', send: '💌', plan: '📅' };

function label(card: Card, partner: string, today: string): { kind: string; detail: string; yes: string } {
  switch (card.kind) {
    case 'complete': return { kind: 'Done · your quest', detail: 'Completes it on your board', yes: 'Complete' };
    case 'done_new': return { kind: 'Done', detail: 'Logs it as done today', yes: 'Log it' };
    case 'credit': return { kind: `Give ${partner} credit`, detail: `+3 XP to ${partner} only · she can undo`, yes: 'Give credit' };
    case 'todo': return { kind: 'To-do', detail: card.both ? `For you and ${partner}` : 'For you, today', yes: 'Add' };
    case 'send': return { kind: `Send ${partner} a quest`, detail: 'Shows on her board as a title only', yes: 'Send' };
    case 'plan': return { kind: 'Planned', detail: `${planDayLabel(card.date ?? today, today)}${card.time ? ' · ' + timeLabel(card.time) : ''}${card.both ? ` · you + ${partner}` : ''}`, yes: 'Save plan' };
  }
}

/**
 * Suggestion cards for one saved entry, shown right under it. Word matching only; nothing applies
 * until one tap on a card. Cards confirmed or skipped earlier today are not shown again.
 */
export function JournalSuggestions({ entryId, text, today, partner, accent, onApplied, onClose }: {
  entryId: string; text: string; today: string; partner: JournalPartner; accent: 'cyan' | 'magenta';
  onApplied: () => void; onClose: () => void;
}) {
  const [cards, setCards] = useState<CardState[] | null>(null);
  const [message, setMessage] = useState('');
  const account = useRef<string | null>(null);
  const partnerName = partner.name ?? 'your partner';
  const partnerKey = `${partner.bonded}:${partner.name ?? ''}`;

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const client = supabase();
        const { data: auth } = await client.auth.getUser();
        if (!auth.user) { if (active) { setCards([]); setMessage('Sign in to see suggestions.'); } return; }
        account.current = auth.user.id;
        const [options, log, credit] = await Promise.all([
          client.rpc('journal_quest_options'), client.rpc('journal_cards_today'), client.rpc('companion_credit_status'),
        ]);
        if (!active) return;
        if (options.error || log.error) { setCards([]); setMessage('Suggestions could not load. Your entry is saved. Nothing was changed.'); return; }
        const status = (credit.error ? null : credit.data) as CreditStatus | null;
        const seen = new Set(((log.data ?? []) as { key: string }[]).map(r => r.key));
        const built = suggestCards({
          text, today, partnerName: partner.name, bonded: partner.bonded,
          canCredit: !!status?.linked && status.role === 'giver',
          openQuests: (options.data ?? []) as OpenQuest[],
        });
        setCards(built.filter(c => !seen.has(c.key)).map(c => ({ ...c, state: 'open' as const })));
      } catch { if (active) { setCards([]); setMessage('Suggestions could not load. Nothing was changed.'); } }
    })();
    return () => { active = false; };
  }, [entryId, text, today, partnerKey]); // eslint-disable-line react-hooks/exhaustive-deps

  async function act(card: CardState, action: 'confirmed' | 'skipped') {
    if (card.state !== 'open') return;
    setCards(list => list?.map(c => c.key === card.key ? { ...c, state: 'busy' } : c) ?? null);
    const { data: auth } = await supabase().auth.getUser();
    if (auth.user?.id !== account.current) { setCards([]); setMessage('Your account changed. Open the entry again.'); return; }
    const payload = { key: card.key, kind: card.kind, title: card.title, action, domain: card.domain, both: card.both ?? false, questId: card.questId, dueDate: card.dueDate, date: card.date, time: card.time };
    const { data, error } = await supabase().rpc('journal_card_apply', { p_entry: entryId, p_card: payload });
    if (error) {
      const note = /limit/i.test(error.message) ? `That's today's credit limit for ${partnerName}. Try tomorrow.`
        : /Partner connection/i.test(error.message) ? 'Connect with your partner first.' : 'That did not save. Try again.';
      setCards(list => list?.map(c => c.key === card.key ? { ...c, state: 'open', note } : c) ?? null);
      return;
    }
    const xp = (data as { xpAwarded?: number } | null)?.xpAwarded ?? 0;
    const note = action === 'skipped' ? 'Skipped' : card.kind === 'credit' ? `+3 XP for ${partnerName}` : xp ? `Done · +${xp} XP` : card.kind === 'plan' ? 'Saved to Upcoming' : card.kind === 'send' ? `Sent to ${partnerName}` : 'Added';
    setCards(list => list?.map(c => c.key === card.key ? { ...c, state: action, note } : c) ?? null);
    if (action === 'confirmed') { if (card.kind === 'plan') announcePlansChanged(); onApplied(); }
  }

  if (!cards) return <p className="jd-empty" role="status">Reading your entry…</p>;
  const open = cards.filter(c => c.state === 'open' || c.state === 'busy').length;
  return <div className={`jc-wrap pl-${accent}`} aria-label="Suggestions from your entry" data-testid="journal-cards" style={{ ['--jc-partner' as string]: accent === 'cyan' ? 'var(--la-magenta, #ff2bd6)' : 'var(--la-cyan, #00f0ff)' }}>
    {cards.length > 0 && <p className="jc-title">From your entry · {open} to review</p>}
    {cards.map(card => {
      const l = label(card, partnerName, today);
      return <article key={card.key} className="jc-card" data-kind={card.kind} data-state={card.state} data-key={card.key}>
        <span className="jc-icon" aria-hidden="true">{ICON[card.kind]}</span>
        <div className="jc-body"><span className="jc-kind">{l.kind}</span><strong>{card.title}</strong><small>{l.detail}</small></div>
        {(card.state === 'open' || card.state === 'busy')
          ? <div className="jc-actions">
              <button type="button" className="jc-btn jc-yes" disabled={card.state === 'busy'} onClick={() => void act(card, 'confirmed')}>{card.state === 'busy' ? 'Saving…' : l.yes}</button>
              <button type="button" className="jc-btn jc-no" disabled={card.state === 'busy'} aria-label={`Skip ${card.title}`} onClick={() => void act(card, 'skipped')}>Skip</button>
            </div>
          : null}
        {card.note && <p className="jc-done" role="status">{card.state === 'confirmed' ? '✓ ' : ''}{card.note}</p>}
      </article>;
    })}
    {!cards.length && !message && <p className="jd-empty">No new suggestions. Your entry is saved privately.</p>}
    {message && <p role="status" className="message">{message}</p>}
    <button type="button" className="btn ghost" onClick={onClose}>Done</button>
  </div>;
}
