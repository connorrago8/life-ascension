'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import '../plans/plans.css';
import { supabase } from '../../lib/supabase';
import { gameDayParts } from '../../lib/questStreak';
import { openReceived, type ReceivedQuest, type ReceivedRow } from '../../lib/partnerInbox';
import { useJournalPartner } from '../journal/useJournalPartner';

/** "From Connor" / "From Izzy": every open quest the partner sent me, never capped or hidden by category. */
export function PartnerQuestInbox({ accent }: { accent: 'cyan' | 'magenta' }) {
  const [rows, setRows] = useState<ReceivedQuest[] | null>(null);
  const partnerName = useJournalPartner(true).name ?? 'your partner';
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const client = supabase();
        const { data: auth } = await client.auth.getUser();
        if (!auth.user) return;
        const { data, error } = await client.from('companion_quests').select('id,title,status,due_on,quest_id,cadence,from_user')
          .eq('to_user', auth.user.id).in('status', ['accepted', 'sent']).order('created_at', { ascending: false }).limit(50);
        if (!active || error || !Array.isArray(data)) return;
        setRows(openReceived(data as ReceivedRow[], auth.user.id, gameDayParts(new Date()).date));
      } catch { /* the section just stays hidden */ }
    })();
    return () => { active = false; };
  }, []);
  if (!rows?.length) return null;
  return <section className={`pl-card pl-inbox pl-${accent}`} aria-label={`Quests from ${partnerName}`} data-testid="partner-quest-inbox">
    <p className="pl-kicker"><span aria-hidden="true">💌</span> From {partnerName} · {rows.length}</p>
    <ul className="pl-list">
      {rows.map(q => <li key={q.id} className="pl-row pl-shared" data-received={q.id}>
        <div className="pl-when"><span className="pl-day">{q.due ? q.due.slice(5).replace('-', '/') : ''}</span></div>
        <div className="pl-what">
          {q.questId ? <Link href={`/quests/${q.questId}`} className="pl-inbox-link"><strong>{q.title}</strong></Link> : <strong>{q.title}</strong>}
          <small>From {partnerName}{q.ends ? ` · open through ${q.ends.slice(5).replace('-', '/')}` : ''}</small>
        </div>
      </li>)}
    </ul>
  </section>;
}
