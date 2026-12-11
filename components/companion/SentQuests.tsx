'use client';

import { useState } from 'react';
import { SENT_FILTERS, sentStatusLabel } from '../../lib/izzySentQuests';

export function SentQuests({ quests }: { quests: { id: string; title: string; status: string; dueOn?: string | null; createdAt?: string | null }[] }) {
  const [filter, setFilter] = useState<(typeof SENT_FILTERS)[number]>('Active');
  const rows = quests.filter((quest) => filter === 'Completed' ? quest.status === 'completed' : quest.status !== 'completed');
  return (
    <section aria-label="Sent Quests">
      <h2>Sent Quests</h2>
      {SENT_FILTERS.map((name) => (
        <button key={name} type="button" aria-pressed={filter === name} onClick={() => setFilter(name)}>{name}</button>
      ))}
      {rows.length === 0 && <p>{filter === 'Active' ? 'No active quests sent yet.' : 'Completed quests will appear here.'}</p>}
      {rows.map((quest) => (
        <article key={quest.id}>
          <h3>{quest.title}</h3>
          <p>From Izzy</p>
          <p>{quest.createdAt} {quest.dueOn} {sentStatusLabel(quest.status)}</p>
          <button type="button">View Details</button>
        </article>
      ))}
      <p>Updates unavailable right now</p>
    </section>
  );
}
