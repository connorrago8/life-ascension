import { Suspense } from 'react';
import { CategoryBoard } from '../../../components/ascension/CategoryBoard';
import { QuestScheduleBanner } from '../../../components/ascension/QuestScheduleBanner';
import { SeasonEventCard } from '../../../components/events/SeasonEventCard';

export default function QuestsPage() {
  return (
    <Suspense fallback={<main className="wrap"><p role="status">Loading quests…</p></main>}>
      <main className="wrap">
        <SeasonEventCard />
        <QuestScheduleBanner />
        <CategoryBoard />
      </main>
    </Suspense>
  );
}
