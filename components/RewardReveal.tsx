'use client';

import { connorReward, rewardSeen } from '../lib/izzySentQuests';

export function RewardReveal({ reward, seen, onClose }: { reward: { id: string; status: string; body: string } | null; seen: string[]; onClose: () => void }) {
  const visible = connorReward(reward);
  if (!visible || !reward || rewardSeen(reward.id, seen)) return null;
  return (
    <div className="cosmetic-level-up" role="dialog" aria-modal="true">
      <button type="button" className="cosmetic-level-scrim" aria-label="Nice" onClick={onClose} />
      <div className="cosmetic-level-card">
        <h2>Reward from Izzy</h2>
        <p>{visible.body}</p>
        <p>No XP. Just from Izzy.</p>
        <p>{visible.status === 'fulfilled' ? 'Fulfilled' : 'Earned'}</p>
        <button type="button" onClick={onClose}>Nice</button>
      </div>
    </div>
  );
}
