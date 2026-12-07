'use client';

import { IZZY_QUEST_DECK } from '../../lib/izzyQuestDeck';

export function QuestDeck({ onReview, onEdit }: { onReview: (id: string) => void; onEdit: (id: string) => void }) {
  return (
    <section aria-label="Quests for Connor">
      <h2>Send a little mission</h2>
      {IZZY_QUEST_DECK.length === 0 ? (
        <p>No quick quests available. Write your own. <button type="button">Write a Quest</button></p>
      ) : IZZY_QUEST_DECK.map((card) => (
        <article key={card.id}>
          <h3>{card.title}</h3>
          <p>{card.note}</p>
          <button type="button" style={{ minWidth: 44, minHeight: 44 }} onClick={() => onReview(card.id)}>Send Quest</button>
          <button type="button" style={{ minWidth: 44, minHeight: 44 }} onClick={() => onEdit(card.id)}>Edit First</button>
        </article>
      ))}
      <a href="/companion/quests?tab=inbox">Drafts & rewards</a>
    </section>
  );
}
