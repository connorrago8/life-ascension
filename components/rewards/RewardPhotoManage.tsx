'use client';

import { useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { discardRewardPhoto, shrinkRewardPhoto, uploadRewardPhoto } from '../../lib/rewardPhotoClient';
import { RewardPhotoView } from './RewardPhotoView';
import './reward-photo.css';

/** The sender's view of a reward photo in her inbox, with replace and remove while the reward is still hidden. */
export function RewardPhotoManage({ rewardId, hasWords, editable, onChanged }: {
  rewardId: string; hasWords: boolean; editable: boolean; onChanged: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [version, setVersion] = useState('');

  async function change(file: File | null) {
    setBusy(true);
    setError('');
    try {
      let path: string | null = null;
      if (file) path = await uploadRewardPhoto(await shrinkRewardPhoto(file));
      const { error: rpcError } = await supabase().rpc('companion_reward_photo_set', { p_reward: rewardId, p_path: path });
      if (rpcError) {
        if (path) void discardRewardPhoto(path);
        throw new Error(rpcError.message.includes('Add words') ? 'Add words first, or keep the photo.' : 'The photo was not changed.');
      }
      await discardRewardPhoto();
      setVersion(String(Date.now()));
      onChanged();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The photo was not changed.');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  return (
    <div>
      <RewardPhotoView rewardId={rewardId} alt="Your hidden photo reward" className="rp-thumb" reloadKey={version} />
      {editable && (
        <div className="rp-actions">
          <input ref={input} className="sr-only" type="file" accept="image/*" aria-label="Choose a replacement photo" tabIndex={-1}
            onChange={(event) => void change(event.target.files?.[0] ?? null)} disabled={busy} />
          <button className="btn ghost" type="button" disabled={busy} onClick={() => input.current?.click()}>Replace photo</button>
          <button className="btn ghost" type="button" disabled={busy || !hasWords} onClick={() => void change(null)}>Remove photo</button>
        </div>
      )}
      {error && <p className="message" role="status">{error}</p>}
    </div>
  );
}
