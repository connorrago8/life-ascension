import { Suspense } from 'react';
import { quietDaysHostedTestEnabled, quietDaysTestEnabled } from '../../../lib/finance/quietDaysTest';
import { CategoryBoard } from '../../../components/ascension/CategoryBoard';
import { QuestScheduleBanner } from '../../../components/ascension/QuestScheduleBanner';
import { SeasonEventCard } from '../../../components/events/SeasonEventCard';
import { NewQuestForm } from '../../../components/quests/NewQuestForm';
import { CoreHabits } from '../../../components/habits/CoreHabits';

export default function QuestsPage() {
  return (
    <Suspense fallback={<main className="wrap"><p role="status">Loading quests…</p></main>}>
      <main className="wrap">
        <SeasonEventCard />
        <QuestScheduleBanner />
        <NewQuestForm />
        <CategoryBoard quietDaysTest={quietDaysTestEnabled() || quietDaysHostedTestEnabled()} afterCategories={<CoreHabits />} />
      </main>
    </Suspense>
  );
}
