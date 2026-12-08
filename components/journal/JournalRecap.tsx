'use client';

import { dayRecap, recapLine } from '../../lib/journal/recap';
import type { DiaryDay } from '../../lib/journal/types';

/** Today's recap card. Numbers come from the saved diary rows; the line is built on the device. */
export function JournalRecap({ day, partnerName }: { day: DiaryDay | null; partnerName: string | null }) {
  const r = dayRecap(day);
  const stats: [string, string, number | string][] = [
    ['entries', 'Entries', r.entries],
    ['quests', 'Quests done', r.quests],
    ['xp', 'XP gained', `+${r.xp}`],
    ['assigned', 'Assigned', r.assigned],
  ];
  return <section className="jd-recap" aria-label="Today's recap">
    <dl className="jd-stats">
      {stats.map(([key, label, value]) => <div key={key}><dt>{label}</dt><dd data-stat={key}>{value}</dd></div>)}
    </dl>
    <p className="jd-line" data-testid="recap-line">{recapLine(r, partnerName)}</p>
    <p className="jd-note">Counts quests and XP confirmed through your journal today.</p>
  </section>;
}
