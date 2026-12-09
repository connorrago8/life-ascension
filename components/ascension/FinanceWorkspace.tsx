'use client';

import { useState, type ReactNode } from 'react';

type FinanceSection = 'payday' | 'due-dates' | 'import' | 'templates';
const SECTIONS: { id: FinanceSection; label: string }[] = [
  { id: 'payday', label: 'Payday' },
  { id: 'due-dates', label: 'Due dates' },
  { id: 'import', label: 'Import' },
  { id: 'templates', label: 'Templates' },
];

export function FinanceWorkspace({ payday, dueDates, financeImport, templates }: {
  payday: ReactNode;
  dueDates: ReactNode;
  financeImport: ReactNode;
  templates: ReactNode;
}) {
  const [section, setSection] = useState<FinanceSection>('payday');
  const content: Record<FinanceSection, ReactNode> = {
    payday,
    'due-dates': dueDates,
    import: financeImport,
    templates,
  };

  return (
    <section className="finance-workspace" aria-label="Finance workspace">
      <div className="finance-tabs" role="tablist" aria-label="Finance sections">
        {SECTIONS.map((item) => (
          <button
            key={item.id}
            id={`finance-tab-${item.id}`}
            type="button"
            role="tab"
            aria-selected={section === item.id}
            aria-controls={`finance-panel-${item.id}`}
            className={section === item.id ? 'finance-tab is-on' : 'finance-tab'}
            onClick={() => setSection(item.id)}
          >{item.label}</button>
        ))}
      </div>
      <div id={`finance-panel-${section}`} role="tabpanel" aria-labelledby={`finance-tab-${section}`} className="finance-panel">
        {content[section]}
      </div>
    </section>
  );
}
