'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';

type Place = 'mira' | 'hearth' | 'gate';
type Save = { v: 1; owner: string; step: number; savedAt: number };

const KEY = 'la.brackenlight.lantern.v1';
const STEPS = [
  'Ask Mira why the road lantern went dark',
  'Carry a live ember from the Hearth',
  'Relight the lantern at the Crypt Gate',
] as const;

function readSave(raw: string | null, owner: string): number {
  if (!raw) return 0;
  try {
    const value = JSON.parse(raw) as Partial<Save>;
    if (value.v !== 1 || value.owner !== owner || !Number.isInteger(value.step)) return 0;
    return Math.max(0, Math.min(STEPS.length, value.step as number));
  } catch {
    return 0;
  }
}

function storageKey(owner: string) {
  return `${KEY}:${owner}`;
}

function writeSave(owner: string, step: number) {
  try {
    window.localStorage.setItem(storageKey(owner), JSON.stringify({ v: 1, owner, step, savedAt: Date.now() } satisfies Save));
    return true;
  } catch {
    // The scene remains playable when browser storage is unavailable.
    return false;
  }
}

const PLACES: { id: Place; title: string; subtitle: string; glyph: string }[] = [
  { id: 'mira', title: 'Lantern Keeper', subtitle: 'Mira is waiting by the old post', glyph: '✦' },
  { id: 'hearth', title: 'Hearth House', subtitle: 'A warm ember still glows inside', glyph: '⌂' },
  { id: 'gate', title: 'Crypt Gate', subtitle: 'The road disappears into the dark', glyph: '⌑' },
];

function placeCopy(place: Place, step: number) {
  if (place === 'mira') {
    return step === 0
      ? '“The road lantern used to guide every traveler home. The wind took its flame, but a coal may still be alive at the Hearth.”'
      : 'Mira steadies the iron frame while the ember catches. “There. Brackenlight can find its way again.”';
  }
  if (place === 'hearth') {
    return step === 0
      ? 'The Hearth House is warm and quiet. Mira knows what happened to the road lantern.'
      : step === 1
        ? 'Under a layer of ash, one coal glows. You cup it in the lantern’s old glass.'
        : 'The fireplace settles into a soft orange glow. The lantern has what it needs.';
  }
  return step < 2
    ? 'The iron post is cold. First find out what happened to the lantern, then bring it a live ember.'
    : step === 2
      ? 'The glass is ready. Set the ember in place and give Brackenlight its first light.'
      : 'A steady light reaches from the town square to the crypt road. The dark is no longer the only way forward.';
}

export function BrackenlightTown() {
  const [owner, setOwner] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [place, setPlace] = useState<Place>('mira');
  const [storageReady, setStorageReady] = useState(false);
  const [savedLocally, setSavedLocally] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      let nextOwner = 'guest';
      try {
        const { data, error } = await supabase().auth.getUser();
        if (!error && data.user?.id) nextOwner = `user:${data.user.id}`;
      } catch {
        // Guest progress remains isolated from signed-in account keys.
      }
      if (!active) return;
      setOwner(nextOwner);
      let savedStep = 0;
      let canSave = false;
      try {
        savedStep = readSave(window.localStorage.getItem(storageKey(nextOwner)), nextOwner);
        canSave = true;
      } catch {
        // Storage can be unavailable in private browsing.
      }
      setStep(savedStep);
      setSavedLocally(canSave);
      setStorageReady(true);
    }
    void load();
    return () => { active = false; };
  }, []);

  function advance(nextStep: number, nextPlace: Place) {
    if (!owner || nextStep <= step || nextStep > STEPS.length) return;
    setStep(nextStep);
    setPlace(nextPlace);
    setSavedLocally(writeSave(owner, nextStep));
  }

  const activePlace = PLACES.find((item) => item.id === place)!;

  return (
    <main className="screen play-screen town-screen" data-screen="town">
      <header className="town-top">
        <Link href="/play" className="btn ghost town-back">‹ <span>Adventure map</span></Link>
        <span className="town-region">BRACKENLIGHT</span>
      </header>

      <p className="eyebrow">THE FIRST NIGHT</p>
      <h1>Brackenlight</h1>
      <p className="lede">A quiet town at the edge of the old road.</p>

      <section className="town-quest" aria-labelledby="town-quest-title">
        <div className="town-quest-heading">
          <div>
            <p className="town-kicker">LANTERN QUEST</p>
            <h2 id="town-quest-title">A light for the road</h2>
          </div>
          <span className="town-progress-count">{step}/{STEPS.length}</span>
        </div>
        <ol className="town-step-list">
          {STEPS.map((label, index) => (
            <li key={label} className={index < step ? 'is-done' : index === step ? 'is-current' : ''}>
              <span className="town-step-mark" aria-hidden="true">{index < step ? '✓' : index + 1}</span>
              <span>{label}</span>
            </li>
          ))}
        </ol>
        <p className="town-save-note" role="status">
          {!storageReady ? 'Restoring your town…' : savedLocally ? 'Your town progress saves on this device.' : 'Progress lasts this visit; browser storage is unavailable.'}
        </p>
      </section>

      <section className="town-explore" aria-label="Places to explore">
        <p className="town-kicker">WHERE TO?</p>
        <div className="town-place-grid">
          {PLACES.map((item) => (
            <button
              className={`town-place${place === item.id ? ' is-selected' : ''}`}
              type="button"
              key={item.id}
              aria-pressed={place === item.id}
              onClick={() => setPlace(item.id)}
            >
              <span className="town-place-glyph" aria-hidden="true">{item.glyph}</span>
              <span className="town-place-copy"><strong>{item.title}</strong><small>{item.subtitle}</small></span>
              <span className="town-place-arrow" aria-hidden="true">›</span>
            </button>
          ))}
        </div>
      </section>

      <section className="town-scene" aria-live="polite" aria-labelledby="town-scene-title">
        <div className="town-scene-art" aria-hidden="true">{activePlace.glyph}</div>
        <div className="town-scene-copy">
          <p className="town-kicker">YOU ARRIVE AT</p>
          <h2 id="town-scene-title">{activePlace.title}</h2>
          <p>{placeCopy(place, step)}</p>
          {place === 'mira' && step === 0 ? (
            <button className="btn town-action" type="button" disabled={!storageReady} onClick={() => advance(1, 'hearth')}>
              Ask Mira about the lantern
            </button>
          ) : null}
          {place === 'hearth' && step === 1 ? (
            <button className="btn town-action" type="button" disabled={!storageReady} onClick={() => advance(2, 'gate')}>
              Carry the ember to the gate
            </button>
          ) : null}
          {place === 'gate' && step === 2 ? (
            <button className="btn town-action" type="button" disabled={!storageReady} onClick={() => advance(3, 'gate')}>
              Light the road lantern
            </button>
          ) : null}
          {step === STEPS.length ? <p className="town-complete">The lantern is lit. The first path is yours to explore.</p> : null}
        </div>
      </section>

      <Link className="btn ghost town-crypt-link" href="/play/delve">Head to the Forgotten Crypt <span aria-hidden="true">→</span></Link>
      <p className="town-note">Story progress is separate from your real-life quests and XP.</p>
    </main>
  );
}
