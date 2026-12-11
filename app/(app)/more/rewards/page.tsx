'use client';

import CompanionRewardsPage from '../../companion/rewards/page';
import { RewardHistory } from '../../../../components/rewards/RewardHistory';

export default function RewardsPage() {
  return (
    <>
      <div className="wrap"><RewardHistory /></div>
      <CompanionRewardsPage />
    </>
  );
}
