'use client';

import { useState } from 'react';
import '../journal/journal.css';
import { gameDayParts } from '../../lib/questStreak';
import { JournalComposer } from '../journal/JournalComposer';
import { JournalDiary } from '../journal/JournalDiary';
import { JournalRecap } from '../journal/JournalRecap';
import { JournalSuggestions } from '../journal/JournalSuggestions';
import { useJournalDiary } from '../journal/useJournalDiary';
import { useJournalPartner } from '../journal/useJournalPartner';

type Tab = 'write' | 'today' | 'diary';
const TABS: [Tab, string][] = [['write', 'Write'], ['today', 'Today'], ['diary', 'Diary']];

/** Home journal card: write an entry, see today's recap, browse the private diary. */
export function DailyJournal({ name, onComplete, preview = false, accent = 'cyan' }: { name: string; onComplete?: () => void; preview?: boolean; accent?: 'cyan' | 'magenta' }) {
  const [tab, setTab] = useState<Tab>('write');
  const [target, setTarget] = useState<{ id: string; text: string } | null>(null);
  const diary = useJournalDiary(!preview);
  const partner = useJournalPartner(!preview);
  const today = diary.today ?? gameDayParts(new Date()).date;
  const todayRow = diary.days.find(d => d.day === today) ?? null;

  return <section className="hub-card daily-journal" aria-label="Daily journal">
    <div className="daily-journal-kicker"><span>✦ DAILY JOURNAL</span><span className="muted">🔒 Private</span></div>
    <div className="jd-tabs" role="tablist" aria-label="Journal sections">
      {TABS.map(([id, label]) => <button key={id} type="button" role="tab" id={`jd-tab-${id}`} aria-selected={tab === id} aria-controls={`jd-panel-${id}`} className="jd-tab" onClick={() => setTab(id)}>{label}</button>)}
    </div>
    <div role="tabpanel" id={`jd-panel-${tab}`} aria-labelledby={`jd-tab-${tab}`} className="jd-panel">
      {tab === 'write' && (target
        ? <>
            <p className="jd-saved" role="status">Entry saved privately. Tap a card to confirm it, or skip it.</p>
            <JournalSuggestions key={target.id} entryId={target.id} text={target.text} today={today} partner={partner} accent={accent}
              onApplied={() => { void diary.reload(); onComplete?.(); }} onClose={() => { setTarget(null); void diary.reload(); }} />
          </>
        : <JournalComposer name={name} preview={preview} onSaved={entry => { setTarget(entry); void diary.reload(); }} />)}
      {tab === 'today' && <JournalRecap day={todayRow} partnerName={partner.name} />}
      {tab === 'diary' && (diary.status === 'loading' && !preview
        ? <p className="jd-empty" role="status">Loading your diary…</p>
        : <JournalDiary days={diary.days} today={today} hasMore={diary.hasMore} partnerName={partner.name}
            onChanged={() => void diary.reload()} onMore={() => void diary.loadMore()}
            onReview={entry => { setTarget({ id: entry.id, text: entry.body }); setTab('write'); }} />)}
      {diary.message && <p role="status" className="message">{diary.message}</p>}
    </div>
  </section>;
}
