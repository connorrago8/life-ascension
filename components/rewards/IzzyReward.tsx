'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { parseRewardForInstance, type RewardForInstance } from '../../lib/rewardPhoto';
import { connorReward, rewardSeen } from '../../lib/izzySentQuests';
import { RewardPhotoView } from './RewardPhotoView';
import './reward-photo.css';

const SEEN_KEY = 'la-reward-seen';

function readSeen(): string[] {
  try { return JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as string[]; } catch { return []; }
}
function markSeen(id: string) {
  try { localStorage.setItem(SEEN_KEY, JSON.stringify([...new Set([...readSeen(), id])].slice(-200))); } catch { /* Private mode. */ }
}

/** The recipient's side of a secret reward on one quest: a generic mystery card until the quest is done, then the gift. */
export function IzzyReward({ instanceId, completed }: { instanceId: string; completed: boolean }) {
  const [reward, setReward] = useState<RewardForInstance>({ state: 'none' });
  const [reveal, setReveal] = useState(false);
  const wasCompleted = useRef(completed);

  const load = useCallback(async () => {
    const { data, error } = await supabase().rpc('companion_reward_for_instance', { p_instance: instanceId });
    if (!error) setReward(parseRewardForInstance(data));
    return error ? null : parseRewardForInstance(data);
  }, [instanceId]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (completed && !wasCompleted.current) {
      // The reward is opened by the server a moment after the quest is confirmed.
      void (async () => {
        for (const wait of [0, 900, 2200]) {
          if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
          const next = await load();
          if (next && next.state !== 'locked') { if (next.state !== 'none') setReveal(true); return; }
        }
      })();
    }
    wasCompleted.current = completed;
  }, [completed, load]);

  if (reward.state === 'none') return null;
  if (reward.state === 'locked') {
    return (
      <div className="rp-mystery" role="note" aria-label="A surprise from Izzy">
        <span className="rp-mystery-icon" aria-hidden="true">🎁</span>
        <span><strong>A surprise from Izzy</strong><span className="rp-sub">Finish this quest to open it.</span></span>
      </div>
    );
  }
  const visible = connorReward({ status: reward.state, body: reward.body });
  if (!visible) return null;
  const seen = rewardSeen(reward.id, readSeen());
  return (
    <>
      <div className="rp-gift">
        <h4>FROM IZZY</h4>
        {visible.body && <p>{visible.body}</p>}
        {reward.hasPhoto && <RewardPhotoView rewardId={reward.id} alt="A photo from Izzy" className="rp-thumb" />}
        {!seen && !reveal && <button className="btn ghost" type="button" onClick={() => setReveal(true)}>Open it</button>}
        <p className="muted">No XP. Just from Izzy.</p>
      </div>
      {reveal && (
        <div className="rp-reveal" role="dialog" aria-modal="true" aria-label="Reward from Izzy">
          <button type="button" className="rp-reveal-scrim" aria-label="Close" onClick={() => { markSeen(reward.id); setReveal(false); }} />
          <div className="rp-reveal-card">
            <i className="rp-spark" /><i className="rp-spark" /><i className="rp-spark" /><i className="rp-spark" />
            <h2>A REWARD FROM IZZY</h2>
            {visible.body && <p>{visible.body}</p>}
            {reward.hasPhoto && <RewardPhotoView rewardId={reward.id} alt="A photo from Izzy" />}
            <p className="muted">No XP. Just from Izzy.</p>
            <button className="btn" type="button" onClick={() => { markSeen(reward.id); setReveal(false); }}>Nice</button>
          </div>
        </div>
      )}
    </>
  );
}
