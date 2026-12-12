'use client';

import Link from 'next/link';
import { useState } from 'react';
import '../../../golf.css';
import { useCompanionRole } from '../../../../components/useCompanionRole';
import { shrinkRewardPhoto } from '../../../../lib/rewardPhotoClient';

export default function GolfUploadPage() {
  const role = useCompanionRole();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (role.mode === 'companion') return <main className="wrap"><h1>Golf mode</h1><p className="muted">Golf mode is on the adventurer account for now.</p></main>;

  async function onPick(file: File | undefined) {
    if (!file) return;
    setBusy(true); setError('');
    try {
      const blob = await shrinkRewardPhoto(file);
      const body = new FormData();
      body.set('photo', blob, 'scorecard.jpg');
      const res = await fetch('/api/golf/scorecard', { method: 'POST', body });
      const json = await res.json().catch(() => ({})) as { id?: string; error?: string };
      if (!res.ok || !json.id) throw new Error(json.error || 'The photo was not saved.');
      window.location.assign('/golf/log?id=' + json.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The photo was not saved.');
      setBusy(false);
    }
  }

  return (
    <main className="wrap golf-page" data-testid="golf-upload">
      <p className="eyebrow">GOLF MODE</p>
      <h1>Upload a scorecard</h1>
      <section className="panel">
        <p>Take a clear photo of your scorecard. It's stored privately on your account (location data removed) and opens a draft round for you to check before anything is saved.</p>
        <p className="golf-fine">Automatic reading isn't turned on yet, so you'll type the scores next to the photo. Nothing is guessed.</p>
        <label className="btn golf-file">
          {busy ? 'Uploading…' : 'Choose photo'}
          <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" disabled={busy} onChange={(e) => { void onPick(e.target.files?.[0]); }} data-testid="golf-file" />
        </label>
        {error && <p role="alert" className="golf-error">{error}</p>}
      </section>
      <p className="foot"><Link href="/golf">Golf season</Link></p>
    </main>
  );
}
