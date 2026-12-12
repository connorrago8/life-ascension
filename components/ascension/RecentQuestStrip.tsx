'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '../../lib/supabase';
import { XP_DAYS_VISIBLE, groupXpByGameDay, xpDayDetail, type XpDay, type XpEntry } from '../../lib/character/xpDays';

/** Recent XP rows to read. Plenty for a few days; older days fold away. */
const LEDGER_LIMIT = 200;
const NIGHTS_LIMIT = 30;

function DayRow({ day }: { day: XpDay }) {
  const detail = xpDayDetail(day);
  return (
    <li className="char-xp-row" data-day={day.gameDay}>
      <span className="char-xp-day"><strong>{day.label}</strong>{detail && <small>{detail}</small>}</span>
      <strong className="char-xp-amount">+{day.total} XP</strong>
    </li>
  );
}

/** Recent confirmed XP grouped by game day (5 AM Chicago), and the open-quest count. Read-only. */
export function RecentQuestStrip() {
  const [entries, setEntries] = useState<XpEntry[] | null>(null);
  const [openCount, setOpenCount] = useState<number | null>(null);

  useEffect(() => {
    let cancel = false;
    void (async () => {
      const client = supabase();
      const { data: auth } = await client.auth.getUser();
      if (!auth.user || cancel) return;
      const [ledger, nights, open] = await Promise.all([
        client.from('xp_ledger').select('id,amount,awarded_at').eq('owner_id', auth.user.id).order('awarded_at', { ascending: false }).limit(LEDGER_LIMIT),
        client.from('health_lights_out').select('game_day,xp_awarded,created_at').eq('owner_id', auth.user.id).order('created_at', { ascending: false }).limit(NIGHTS_LIMIT),
        client.from('quest_instances').select('id').eq('owner_id', auth.user.id).eq('status', 'available').limit(1000),
      ]);
      if (cancel) return;
      const rows: XpEntry[] = [];
      for (const row of (ledger.data ?? []) as { id?: string; amount?: number; awarded_at?: string }[]) {
        if (row.id && typeof row.amount === 'number') rows.push({ id: row.id, amount: row.amount, kind: 'quest', at: row.awarded_at });
      }
      if (!nights.error) {
        for (const row of (nights.data ?? []) as { game_day?: string; xp_awarded?: number }[]) {
          if (row.game_day && typeof row.xp_awarded === 'number') rows.push({ id: `night:${row.game_day}`, amount: row.xp_awarded, kind: 'lights-out', gameDay: row.game_day });
        }
      }
      setEntries(rows);
      setOpenCount(open.error ? null : (open.data ?? []).length);
    })();
    return () => { cancel = true; };
  }, []);

  const days = useMemo(() => (entries ? groupXpByGameDay(entries) : []), [entries]);
  const recent = days.slice(0, XP_DAYS_VISIBLE);
  const earlier = days.slice(XP_DAYS_VISIBLE);

  return (
    <section className="char-card ascension-strip" aria-label="Recent XP and open quests">
      <h2>Recent XP</h2>
      {entries === null && <p className="muted">Loading recent XP…</p>}
      {entries && days.length === 0 && <p className="muted">No XP recorded yet. Finish a quest to start your streak.</p>}
      {recent.length > 0 && <ul className="char-xp-rows">{recent.map((day) => <DayRow key={day.gameDay} day={day} />)}</ul>}
      {earlier.length > 0 && (
        <details className="char-xp-earlier">
          <summary>Earlier days ({earlier.length})</summary>
          <ul className="char-xp-rows">{earlier.map((day) => <DayRow key={day.gameDay} day={day} />)}</ul>
        </details>
      )}
      {openCount !== null && <p className="char-xp-open"><Link href="/quests">{openCount} open quest{openCount === 1 ? '' : 's'}</Link></p>}
    </section>
  );
}
