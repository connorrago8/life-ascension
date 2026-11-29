'use client';

import { CategoryBoard } from '../../../components/ascension/CategoryBoard';
import { StarterQuests } from '../../../components/ascension/StarterQuests';
import { FinancePanel } from '../../../components/ascension/FinancePanel';
import { TrackTemplates } from '../../../components/ascension/TrackTemplates';

export default function FinancePage() {
  return (
    <main className="wrap">
      <StarterQuests specialist="finance" />
      <FinancePanel />
      <TrackTemplates track="finance" />
      <CategoryBoard only="finance" limit={null} />
    </main>
  );
}
