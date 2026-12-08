'use client';

import { useEffect, useState } from 'react';
import { fetchRewardPhotoUrl } from '../../lib/rewardPhotoClient';
import './reward-photo.css';

/** Loads a hidden photo through a short lived link. Shows nothing if the server says no. */
export function RewardPhotoView({ rewardId, alt, className = '', reloadKey = '' }: { rewardId: string; alt: string; className?: string; reloadKey?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  useEffect(() => {
    let cancelled = false;
    setState('loading');
    void fetchRewardPhotoUrl(rewardId).then((next) => {
      if (cancelled) return;
      setUrl(next);
      setState(next ? 'ready' : 'failed');
    });
    return () => { cancelled = true; };
  }, [rewardId, reloadKey]);
  if (state === 'failed') return <p className="rp-photo-state" role="status">The photo could not be opened.</p>;
  return (
    <div className="rp-photo-wrap" aria-busy={state === 'loading'}>
      {state === 'loading' && <p className="rp-photo-state" role="status">Opening photo…</p>}
      {url && <img className={`rp-photo ${className}`.trim()} src={url} alt={alt} onError={() => setState('failed')} />}
    </div>
  );
}
