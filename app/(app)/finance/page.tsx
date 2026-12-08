'use client';

import { CategoryBoard } from '../../../components/ascension/CategoryBoard';
import { FinanceImport } from '../../../components/ascension/FinanceImport';
import { StarterQuests } from '../../../components/ascension/StarterQuests';
import { FinanceDueList } from '../../../components/ascension/FinanceDueList';
import { FinancePanel } from '../../../components/ascension/FinancePanel';
import { TrackTemplates } from '../../../components/ascension/TrackTemplates';

export default function FinancePage() {
  return (
    <main className="wrap">
      <StarterQuests specialist="finance" />
      <FinancePanel />
      <FinanceDueList />
      <FinanceImport />
      <TrackTemplates track="finance" />
      <CategoryBoard only="finance" limit={null} />
    </main>
  );
}
