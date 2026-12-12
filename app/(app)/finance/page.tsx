'use client';

import Link from 'next/link';
import { CategoryBoard } from '../../../components/ascension/CategoryBoard';
import { GamblingPractice } from '../../../components/ascension/GamblingPractice';
import { FinanceImport } from '../../../components/ascension/FinanceImport';
import { StarterQuests } from '../../../components/ascension/StarterQuests';
import { FinanceDueList } from '../../../components/ascension/FinanceDueList';
import { FinancePanel } from '../../../components/ascension/FinancePanel';
import { FinanceWorkspace } from '../../../components/ascension/FinanceWorkspace';
import { TrackTemplates } from '../../../components/ascension/TrackTemplates';
import { TreasuryTuning } from '../../../components/ascension/TreasuryTuning';
import { MoneyQuests } from '../../../components/ascension/MoneyQuests';
import { usePersonalSetup } from '../../../components/usePersonalSetup';

export default function FinancePage() {
  // Finance is Connor's personal setup. Clean accounts (no account_setup flag) get a plain empty state, not his tools.
  const personal = usePersonalSetup();
  if (personal === null) {
    return (
      <main className="wrap">
        <div className="ascension-skeleton" role="status" aria-busy="true" aria-label="Loading"><span /><span /></div>
      </main>
    );
  }
  if (personal === false) {
    return (
      <main className="wrap">
        <section className="panel" data-testid="finance-not-set-up">
          <p className="eyebrow">FINANCE</p>
          <h1>Finance isn’t set up on this account</h1>
          <p className="muted">Nothing here yet. Your quests and progress are on the board.</p>
          <Link className="btn" href="/quests">Back to quests</Link>
        </section>
      </main>
    );
  }
  return (
    <main className="wrap">
      <FinanceWorkspace
        payday={<><MoneyQuests /><FinancePanel /><TreasuryTuning /><StarterQuests specialist="finance" hidePayday /></>}
        dueDates={<FinanceDueList />}
        financeImport={<FinanceImport />}
        templates={<><GamblingPractice /><TrackTemplates track="finance" hidePayday /><CategoryBoard only="finance" limit={null} hidePayday /></>}
      />
    </main>
  );
}
