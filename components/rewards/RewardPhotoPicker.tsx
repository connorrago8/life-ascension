'use client';

import { useEffect, useRef, useState } from 'react';
import { discardRewardPhoto, shrinkRewardPhoto, uploadRewardPhoto } from '../../lib/rewardPhotoClient';
import './reward-photo.css';

export type PickedPhoto = { path: string; preview: string };

/** Camera roll picker for a secret reward. The preview is a local copy that only the picker sees. */
export function RewardPhotoPicker({ value, onChange, disabled, label = 'Add a photo' }: {
  value: PickedPhoto | null; onChange: (next: PickedPhoto | null) => void; disabled?: boolean; label?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const previewRef = useRef<string | null>(null);
  useEffect(() => { previewRef.current = value?.preview ?? null; }, [value]);
  useEffect(() => () => { if (previewRef.current) URL.revokeObjectURL(previewRef.current); }, []);

  async function choose(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const blob = await shrinkRewardPhoto(file);
      const path = await uploadRewardPhoto(blob);
      if (value) { URL.revokeObjectURL(value.preview); void discardRewardPhoto(value.path); }
      onChange({ path, preview: URL.createObjectURL(blob) });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The photo was not saved.');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  function remove() {
    if (!value) return;
    URL.revokeObjectURL(value.preview);
    void discardRewardPhoto(value.path);
    onChange(null);
  }

  return (
    <div className="rp-picker">
      <input ref={input} className="sr-only" type="file" accept="image/*" aria-label="Choose a reward photo" tabIndex={-1}
        onChange={(event) => void choose(event.target.files?.[0])} disabled={disabled || busy} />
      {value && <img className="rp-photo rp-thumb" src={value.preview} alt="Your hidden photo. Only you see this." />}
      <div className="rp-actions">
        <button className="btn ghost" type="button" disabled={disabled || busy} onClick={() => input.current?.click()}>
          {busy ? 'Saving photo…' : value ? 'Replace photo' : label}
        </button>
        {value && <button className="btn ghost" type="button" disabled={disabled || busy} onClick={remove}>Remove photo</button>}
      </div>
      {value && <p className="muted">Hidden from him until he finishes the quest.</p>}
      {error && <p className="message" role="status">{error}</p>}
    </div>
  );
}
