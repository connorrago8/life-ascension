'use client';

import Link from 'next/link';
import { useState } from 'react';
import { CREATOR_COPY, LEGACY_APPEARANCE, READY_KEYS, validateAppearance, type Appearance, type AppearanceKind } from '../../../lib/appearance';
import { supabase } from '../../../lib/supabase';

const STEPS: { title: string; body: string; kinds: AppearanceKind[] }[] = [
  { title: CREATOR_COPY.introTitle, body: CREATOR_COPY.introBody, kinds: [] },
  { title: CREATOR_COPY.bodyTitle, body: CREATOR_COPY.bodyBody, kinds: ['body'] },
  { title: CREATOR_COPY.skinTitle, body: CREATOR_COPY.skinBody, kinds: ['skin'] },
  { title: CREATOR_COPY.hairTitle, body: CREATOR_COPY.hairBody, kinds: ['hair_cut', 'hair_color'] },
  { title: CREATOR_COPY.faceTitle, body: CREATOR_COPY.faceBody, kinds: ['eye_shape', 'iris', 'face', 'brow', 'nose', 'mouth'] },
  { title: CREATOR_COPY.outfitTitle, body: CREATOR_COPY.outfitBody, kinds: ['outfit'] },
  { title: CREATOR_COPY.reviewTitle, body: '', kinds: [] },
];

export default function CreateHeroPage() {
  const [step, setStep] = useState(0);
  const [appearance, setAppearance] = useState<Appearance>(LEGACY_APPEARANCE);
  const [note, setNote] = useState(CREATOR_COPY.currentLook);
  const [done, setDone] = useState(false);
  const current = STEPS[step];
  async function save() {
    const problem = validateAppearance(appearance);
    if (problem) { setNote(problem); return; }
    const { data, error } = await supabase().rpc('appearance_save', { p_appearance: appearance, p_expected_revision: 0 });
    if (error || !data) { setNote(CREATOR_COPY.saveFail); return; }
    setNote(CREATOR_COPY.success);
    setDone(true);
  }
  if (done) {
    return (
      <main className="wrap">
        <h1>{CREATOR_COPY.revealTitle}</h1>
        <p>{CREATOR_COPY.revealBody}</p>
        <Link className="btn" href="/">Go Home</Link>
        <Link className="btn ghost" href="/character">View Wardrobe</Link>
      </main>
    );
  }
  return (
    <main className="wrap">
      <p>{CREATOR_COPY.step.replace('{n}', String(Math.min(step, 6)))}</p>
      <h1>{current?.title}</h1>
      <p>{current?.body}</p>
      {current?.kinds.map((kind) => (
        <fieldset key={kind}>
          <legend>{kind}</legend>
          {READY_KEYS[kind].length === 1 && <p>{CREATOR_COPY.moreStyles}</p>}
          {READY_KEYS[kind].map((key) => (
            <button key={key} type="button" className="btn ghost" aria-pressed={appearance[kind] === key} style={{ minWidth: 44, minHeight: 44 }} onClick={() => setAppearance({ ...appearance, [kind]: key })}>
              {appearance[kind] === key ? `${key}, selected` : `${key}, not selected`}
            </button>
          ))}
        </fieldset>
      ))}
      {note && <p role="status">{note}</p>}
      <button type="button" className="btn ghost" onClick={() => setStep((value) => Math.max(0, value - 1))}>Back</button>
      {step < 6 ? (
        <button type="button" className="btn" onClick={() => setStep((value) => value + 1)}>{step === 0 ? 'Begin' : 'Next'}</button>
      ) : (
        <button type="button" className="btn" onClick={() => { void save(); }}>Save Hero</button>
      )}
    </main>
  );
}
