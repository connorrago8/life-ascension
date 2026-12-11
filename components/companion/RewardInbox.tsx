'use client';

import type { ReactNode } from 'react';

export function RewardInbox({
  drafts, rewards, onWithdraw, onFulfill, renderPhoto,
}: {
  drafts: { id: string; title: string; source?: string }[];
  rewards: { id: string; body: string; status: string; questTitle?: string; hasPhoto?: boolean }[];
  onWithdraw?: (id: string) => void;
  onFulfill?: (id: string) => void;
  /** Sender-only photo preview and controls for a reward that has a photo. */
  renderPhoto?: (row: { id: string; body: string; status: string; hasPhoto?: boolean }) => ReactNode;
}) {
  const photo = (row: { id: string; body: string; status: string; hasPhoto?: boolean }) => (row.hasPhoto ? renderPhoto?.(row) : null);
  const words = (row: { body: string; hasPhoto?: boolean }) => row.body || (row.hasPhoto ? 'Photo reward' : '');
  const offered = rewards.filter((row) => row.status === 'offered');
  const earned = rewards.filter((row) => row.status === 'earned');
  const fulfilled = rewards.filter((row) => row.status === 'fulfilled');
  return (
    <section aria-label="Drafts and rewards">
      {drafts.length > 0 && <h2>Drafts to confirm</h2>}
      {drafts.map((draft) => (
        <article key={draft.id}>
          <h3>{draft.title}</h3>
          {draft.source === 'sheet' && <p>From your Drive sheet</p>}
          <button type="button">Edit</button>
          <button type="button">Delete</button>
        </article>
      ))}
      <h2>Offered</h2>
      <p>Only you can see these until Connor finishes the quest.</p>
      {offered.map((row) => (
        <article key={row.id}><p>{words(row)}</p>{photo(row)}<button type="button" onClick={() => onWithdraw?.(row.id)}>Withdraw</button></article>
      ))}
      <h2>Earned</h2>
      <p>Connor finished it. Give it when you're ready.</p>
      {earned.map((row) => (
        <article key={row.id}><p>{words(row)}</p>{photo(row)}<button type="button" onClick={() => onFulfill?.(row.id)}>Mark given</button></article>
      ))}
      <h2>Fulfilled</h2>
      {fulfilled.map((row) => <div key={row.id}><p>{words(row)}</p>{photo(row)}</div>)}
    </section>
  );
}
