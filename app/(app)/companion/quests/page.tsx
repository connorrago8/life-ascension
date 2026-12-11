'use client';

import { useState } from 'react';
import { QuestDeck } from '../../../../components/companion/QuestDeck';
import { QuestReview } from '../../../../components/companion/QuestReview';
import { QuestWrite } from '../../../../components/companion/QuestWrite';
import { SentQuests } from '../../../../components/companion/SentQuests';
import { RewardInbox } from '../../../../components/companion/RewardInbox';
import { IZZY_QUEST_DECK } from '../../../../lib/izzyQuestDeck';

export default function CompanionQuestsPage() {
  const [tab, setTab] = useState<'give' | 'sent' | 'review' | 'write' | 'receipt' | 'inbox'>('give');
  const [cardId, setCardId] = useState<string | null>(null);
  const [sentTitle, setSentTitle] = useState('');
  const card = IZZY_QUEST_DECK.find((row) => row.id === cardId);
  return (
    <main className="wrap">
      <h1>Quests for Connor</h1>
      <button type="button" onClick={() => setTab('give')}>Give a Quest</button>
      <button type="button" onClick={() => setTab('sent')}>Sent Quests</button>
      {tab === 'give' && <QuestDeck onReview={(id) => { setCardId(id); setTab('review'); }} onEdit={(id) => { setCardId(id); setTab('write'); }} />}
      {tab === 'write' && <QuestWrite initial={card?.title} onReview={() => setTab('review')} onCancel={() => setTab('give')} />}
      {tab === 'review' && card && (
        <QuestReview title={card.title} note={card.note} due={null} cardKey={card.id} onBack={() => setTab('give')} onSent={(title) => { setSentTitle(title); setTab('receipt'); }} />
      )}
      {tab === 'receipt' && (
        <section>
          <h2>Sent to Connor's board.</h2>
          <p>{sentTitle}</p>
          <p>Assigned</p>
          <button type="button" onClick={() => setTab('sent')}>View Sent Quests</button>
          <button type="button" onClick={() => setTab('give')}>Send Another</button>
        </section>
      )}
      {tab === 'sent' && <SentQuests quests={[]} />}
      {tab === 'inbox' && <RewardInbox drafts={[]} rewards={[]} />}
    </main>
  );
}
