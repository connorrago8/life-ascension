'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { clearCreatorGateCache } from '../../../components/CreatorGate';
import { APPEARANCE_KINDS, APPEARANCE_LABELS, CREATOR_COPY, appearanceSaveInput, type Appearance, type AppearanceState } from '../../../lib/appearance';
import { supabase } from '../../../lib/supabase';

export default function CreateHeroPage() {
  const [saved, setSaved] = useState<AppearanceState | null>(null);
  const [appearance, setAppearance] = useState<Appearance | null>(null);
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [done, setDone] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setNote('');
    try {
      const { data, error } = await supabase().rpc('appearance_get');
      if (error || !data) throw error ?? new Error('No appearance');
      const next = data as AppearanceState;
      if (!Number.isInteger(next.revision) || !next.appearance || !next.options) throw new Error('Invalid appearance');
      setSaved(next);
      setAppearance({ ...next.appearance });
      setConflict(false);
    } catch {
      setNote("Couldn't load your look. Try again before making changes.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function save() {
    if (!saved || !appearance || saving || conflict) return;
    setSaving(true);
    setNote('');
    try {
      const input = appearanceSaveInput(saved, appearance);
      if (!input) { setNote(CREATOR_COPY.asset); return; }
      const { data, error } = await supabase().rpc('appearance_save', input);
      if (error?.message === 'Appearance changed elsewhere') {
        setConflict(true);
        setNote(CREATOR_COPY.conflict);
        return;
      }
      if (error || !data) {
        setNote(CREATOR_COPY.saveFail);
        return;
      }
      clearCreatorGateCache();
      setNote(CREATOR_COPY.success);
      setDone(true);
    } catch {
      setNote(CREATOR_COPY.uncertain);
    } finally {
      setSaving(false);
    }
  }

  if (done) {
    return (
      <main className="wrap">
        <h1>{CREATOR_COPY.revealTitle}</h1>
        <p role="status">{CREATOR_COPY.success}</p>
        <Link className="btn" href="/">Go Home</Link>
        <Link className="btn ghost" href="/character">View Wardrobe</Link>
      </main>
    );
  }
  return (
    <main className="wrap">
      <h1>{saved?.completed ? CREATOR_COPY.refineTitle : 'Create your hero'}</h1>
      <p className="muted">{CREATOR_COPY.refineNote}</p>
      {loading && <p role="status">Loading your look…</p>}
      {!loading && saved && appearance && (
        <form onSubmit={(event) => { event.preventDefault(); void save(); }} className="panel" style={{ display: 'grid', gap: 16 }}>
          {APPEARANCE_KINDS.filter((kind) => (saved.options[kind]?.length ?? 0) > 1).map((kind) => (
            <label key={kind} htmlFor={`appearance-${kind}`} style={{ display: 'grid', gap: 6 }}>
              {APPEARANCE_LABELS[kind]}
              <select id={`appearance-${kind}`} className="field" style={{ minHeight: 44, width: '100%' }} value={appearance[kind]} disabled={saving || conflict} onChange={(event) => setAppearance((current) => current ? { ...current, [kind]: event.target.value } : current)}>
                {saved.options[kind].map((option) => <option key={option.key} value={option.key}>{option.key === 'legacy_original' ? 'Original' : option.label}</option>)}
              </select>
            </label>
          ))}
          <p className="muted">{CREATOR_COPY.moreStyles}</p>
          <button type="submit" className="btn" disabled={saving || conflict}>{saving ? 'Saving…' : saved.completed ? 'Save Changes' : 'Save Hero'}</button>
          {saved.completed && <Link className="btn ghost" href="/character">Cancel</Link>}
        </form>
      )}
      {note && <p role="status">{note}</p>}
      {!loading && (!saved || conflict) && <button className="btn ghost" type="button" onClick={() => void load()}>Reload your look</button>}
    </main>
  );
}
