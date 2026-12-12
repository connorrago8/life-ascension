'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { newlyEarned, parseRewardStates, type RewardState } from '../../lib/rewardPhoto';
import { RewardPhotoView } from './RewardPhotoView';
import './reward-photo.css';

const SEEN_KEY = 'la-reward-seen';

function readSeen(): string[] {
  try { return JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as string[]; } catch { return []; }
}
function markSeen(id: string) {
  try { localStorage.setItem(SEEN_KEY, JSON.stringify([...new Set([...readSeen(), id])].slice(-200))); } catch { /* Private mode. */ }
}

/**
 * The recipient's secret rewards, keyed by quest instance. `openIds` is the quest instances still on the board:
 * when one leaves the board its reward is fetched again so the reveal can play right after completion.
 */
export function useRewardStates(openIds: string[]) {
  const [states, setStates] = useState<Record<string, RewardState>>({});
  const [reveal, setReveal] = useState<RewardState | null>(null);
  const locked = useRef(new Set<string>());
  const signature = [...openIds].sort().join(',');
  const previous = useRef<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase().rpc('companion_my_reward_states');
    if (error) return null;
    const next = parseRewardStates(data);
    setStates(next);
    const fresh = newlyEarned(next, locked.current, readSeen(), Date.now());
    locked.current = new Set(Object.values(next).filter((row) => row.state === 'locked').map((row) => row.instanceId));
    if (fresh) setReveal((current) => current ?? fresh);
    return next;
  }, []);

  useEffect(() => {
    const wasOpen = previous.current ? previous.current.split(',').filter(Boolean) : [];
    const now = new Set(signature.split(',').filter(Boolean));
    const finished = wasOpen.some((id) => !now.has(id) && locked.current.has(id));
    previous.current = signature;
    void (async () => {
      let next = await load();
      if (!finished) return;
      // The server opens the reward a moment after the quest is confirmed.
      for (const wait of [900, 2200]) {
        if (next && !Object.values(next).some((row) => row.state === 'locked' && wasOpen.includes(row.instanceId) && !now.has(row.instanceId))) return;
        await new Promise((resolve) => setTimeout(resolve, wait));
        next = await load();
      }
    })();
  }, [signature, load]);

  const close = useCallback(() => {
    setReveal((current) => { if (current?.id) markSeen(current.id); return null; });
  }, []);
  return { states, reveal, close };
}

/** Generic card for a reward that is not open yet. It is the same for words and for photos. */
export function MysteryCard() {
  return (
    <div className="rp-mystery" role="note" aria-label="Sealed reward from Izzy" data-testid="sealed-reward">
      <span className="rp-mystery-icon" aria-hidden="true">🎁</span>
      <span><span className="rp-sealed-badge">Sealed reward</span><strong>A surprise from Izzy</strong><span className="rp-sub">Finish this quest to open it.</span></span>
    </div>
  );
}

/** The reveal moment after finishing a quest that had a secret reward. */
export function RewardRevealDialog({ reward, onClose }: { reward: RewardState; onClose: () => void }) {
  if (reward.state === 'locked' || !reward.id) return null;
  return (
    <div className="rp-reveal" role="dialog" aria-modal="true" aria-label="Reward from Izzy">
      <button type="button" className="rp-reveal-scrim" aria-label="Close" onClick={onClose} />
      <div className="rp-reveal-card">
        <i className="rp-spark" /><i className="rp-spark" /><i className="rp-spark" /><i className="rp-spark" />
        <h2>A REWARD FROM IZZY</h2>
        {reward.questTitle && <p className="muted">For: {reward.questTitle}</p>}
        {reward.body && <p>{reward.body}</p>}
        {reward.hasPhoto && <RewardPhotoView rewardId={reward.id} alt="A photo from Izzy" />}
        <p className="muted">No XP. Just from Izzy.</p>
        <button className="btn" type="button" onClick={onClose}>Nice</button>
      </div>
    </div>
  );
}
