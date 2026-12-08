'use client';

import { CategoryBoard } from '../../../../components/ascension/CategoryBoard';
import { CoupleQuestBrowser } from '../../../../components/couple/CoupleQuestBrowser';

export default function CompanionshipQuestsPage() {
  return <main className="wrap"><CategoryBoard only="companionship" limit={null} /><CoupleQuestBrowser /></main>;
}
