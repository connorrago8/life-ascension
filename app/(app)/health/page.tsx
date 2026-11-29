'use client';

import { HealthPanel } from '../../../components/ascension/HealthPanel';
import { TrackTemplates } from '../../../components/ascension/TrackTemplates';
import { StarterQuests } from '../../../components/ascension/StarterQuests';
import { CategoryBoard } from '../../../components/ascension/CategoryBoard';

export default function HealthPage() {
  return (
    <main className="wrap">
      <StarterQuests specialist="health" />
      <HealthPanel />
      <TrackTemplates track="health" />
      <CategoryBoard only="health" limit={null} />
    </main>
  );
}
