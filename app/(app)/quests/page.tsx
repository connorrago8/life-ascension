import { Suspense } from 'react';
import { quietDaysHostedTestEnabled, quietDaysTestEnabled } from '../../../lib/finance/quietDaysTest';
import { CategoryBoard } from '../../../components/ascension/CategoryBoard';
import { QuestScheduleBanner } from '../../../components/ascension/QuestScheduleBanner';
import { SeasonEventCard } from '../../../components/events/SeasonEventCard';
import { NewQuestForm } from '../../../components/quests/NewQuestForm';
import { PartnerQuestInbox } from '../../../components/quests/PartnerQuestInbox';

export default function QuestsPage() {
  return (
    <Suspense fallback={<main className="wrap"><p role="status">Loading quests…</p></main>}>
      <main className="wrap">
        <SeasonEventCard />
        <QuestScheduleBanner />
        <NewQuestForm />
        <PartnerQuestInbox accent="cyan" />
        <CategoryBoard quietDaysTest={quietDaysTestEnabled() || quietDaysHostedTestEnabled()} />
      </main>
    </Suspense>
  );
}
