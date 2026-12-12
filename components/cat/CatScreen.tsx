'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { CAT_CONFIG, CAT_FURS, CAT_GAMES, CAT_ITEMS, CAT_STAGES, type CatGameId } from '../../lib/cat/config';
import { catMood, catRevealed, furnitureFor, cleanCatName, nextStage, quipFor, toggleWorn, traitsFor, canAfford } from '../../lib/cat/model';
import { buyCatItem, loadCatState, openCarrier, recordCatPlay, setCatLook, setCatName, type CatState } from '../../lib/cat/client';
import { CatSprite } from './CatSprite';
import { CatRoom } from './CatRoom';
import { RoleRedirect } from '../RoleRedirect';
import { MemoryMatch, NumberPuzzle, WordGame, WordlePaste } from './CatGames';

const TABS = ['Cat', 'Games', 'Closet', 'Stages'] as const;
type Tab = (typeof TABS)[number];

export function CatScreen() {
  const [state, setState] = useState<CatState | null | 'loading'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('Cat');
  const [game, setGame] = useState<CatGameId | null>(null);
  const [woke, setWoke] = useState(false);
  const [nameDraft, setNameDraft] = useState<string>(CAT_CONFIG.defaultName);
  const [renaming, setRenaming] = useState(false);

  const reload = useCallback(async (touch = false) => {
    const { state: next, error: err } = await loadCatState(touch);
    if (err) setError("Couldn't load your cat. Try again.");
    setState(next);
  }, []);
  useEffect(() => {
    void reload(true);
    if (typeof window !== 'undefined') {
      const t = new URLSearchParams(window.location.search).get('tab');
      if (t && (TABS as readonly string[]).includes(t)) setTab(t as Tab);
    }
  }, [reload]);

  if (state === 'loading') return <main className="wrap cat-page"><p role="status">Calling your cat…</p></main>;
  if (!state) return <main className="wrap cat-page"><p className="message" role="status">{error ?? 'Sign in to see your cat.'}</p></main>;
  // Connor's account (or anyone without the cat) never sees it: quietly go home.
  if (!state.eligible) return <RoleRedirect href="/" />;
  const s = state;
  const run = async (fn: () => Promise<{ error: string | null }>, ok?: string) => {
    setError(null); setNotice(null);
    const res = await fn();
    if (res.error) setError(res.error); else if (ok) setNotice(ok);
    await reload(false);
  };

  // Surprise: no teaser before the reveal level.
  if (!catRevealed(s.level, s.unlockLevel, Boolean(s.cat))) return <RoleRedirect href="/" />;
  if (!s.cat) {
    return (
      <main className="wrap cat-page" data-testid="cat-carrier">
        <p className="eyebrow">QUEST · THE MYSTERY CARRIER</p>
        <h1>Something is scratching inside</h1>
        <span className="cat-carrier" aria-hidden="true">🧳</span>
        <p className="muted">You reached level {s.unlockLevel}. A velvet carrier showed up with your name on the tag. It is making very dramatic noises.</p>
        {error && <p className="message" role="alert">{error}</p>}
        <button className="btn" type="button" onClick={() => void run(openCarrier)}>Open the carrier</button>
      </main>
    );
  }
  const cat = s.cat;
  if (!cat.name || renaming) {
    return (
      <main className="wrap cat-page" data-testid="cat-name">
        <p className="eyebrow">QUEST · THE MYSTERY CARRIER</p>
        <h1>{cat.name ? 'Rename your cat' : 'A kitten! She needs a name'}</h1>
        <CatRoom furniture={furnitureFor(s.level)}><CatSprite level={s.level} fur={cat.fur} worn={cat.worn} /></CatRoom>
        {!cat.name && <p className="muted">She came with her own lil cat house. Of course she did.</p>}
        <form onSubmit={(e) => {
          e.preventDefault();
          const name = cleanCatName(nameDraft, CAT_CONFIG.nameMax);
          if (!name) { setError('Pick a name with 1 to 24 characters'); return; }
          void run(() => setCatName(name), cat.name ? 'Renamed.' : 'Quest complete: ' + name + ' is yours.').then(() => setRenaming(false));
        }}>
          <label htmlFor="cat-name-input" className="muted">Name (we suggest {CAT_CONFIG.defaultName})</label>
          <input id="cat-name-input" className="cat-input" value={nameDraft} maxLength={CAT_CONFIG.nameMax} onChange={(e) => setNameDraft(e.target.value)} />
          {error && <p className="message" role="alert">{error}</p>}
          <button className="btn" type="submit">{cat.name ? 'Save name' : 'Name her'}</button>
        </form>
      </main>
    );
  }

  const traits = traitsFor(s.level);
  const mood = catMood(cat.wasAway, woke);
  const quip = mood === 'awake' ? quipFor(s.gameDay, s.level) : null;
  const played = new Set(s.playsToday.map((p) => p.game));
  const priceOf = (id: string) => s.catalog.items.find((i) => i.id === id)?.price ?? CAT_ITEMS.find((i) => i.id === id)?.price ?? null;
  const treatsOf = (id: string) => s.catalog.games.find((g) => g.game === id)?.treats ?? CAT_GAMES.find((g) => g.id === id)?.treats ?? 0;
  const furLevel = (id: string) => s.catalog.furs.find((f) => f.fur === id)?.unlockLevel ?? CAT_FURS.find((f) => f.id === id)?.unlockLevel ?? 999;
  const next = nextStage(s.level);

  async function finish(id: CatGameId, detail: Record<string, unknown>) {
    setError(null); setNotice(null);
    const res = await recordCatPlay(id, detail);
    if (res.error || !res.data) setError(res.error ?? 'Could not save that game.');
    else if (res.data.already) setNotice('Already earned treats for this game today. Come back after 5 AM.');
    else setNotice('+' + res.data.awarded + ' treats! You have ' + res.data.treats + '.' + (res.data.newItems.length ? ' Streak reward unlocked: ' + res.data.newItems.join(', ') + '.' : ''));
    await reload(false);
  }

  return (
    <main className="wrap cat-page" data-testid="cat-home">
      <section className="cat-hero">
        {traits.title && <p className="cat-title" data-testid="cat-title">{traits.title}</p>}
        <h1 data-testid="cat-name-label">{cat.name}</h1>
        <p className="muted">{traits.stage.label} · Level {s.level}</p>
        <CatRoom furniture={furnitureFor(s.level)}>
          <CatSprite level={s.level} fur={cat.fur} worn={cat.worn} sleeping={mood === 'sleeping'} size={200} label={cat.name + ', ' + traits.stage.label} />
        </CatRoom>
        {mood === 'sleeping'
          ? <><p className="cat-quip">{cat.name} napped while you were away.</p><button className="btn ghost" type="button" onClick={() => setWoke(true)}>Wake her up</button></>
          : quip && <p className="cat-quip" data-testid="cat-quip">“{quip}”</p>}
        <div className="cat-stats"><span data-testid="cat-treats">🐟 {cat.treats} treats</span><span>🔥 {s.streak}-day streak</span></div>
      </section>
      {notice && <p className="message" role="status">{notice}</p>}
      {error && <p className="message" role="alert">{error}</p>}
      <div className="cat-tabs" role="group" aria-label="Cat sections">
        {TABS.map((t) => <button key={t} type="button" aria-pressed={tab === t} onClick={() => { setTab(t); setGame(null); }}>{t}</button>)}
      </div>

      {tab === 'Cat' && (
        <>
          <section className="cat-card">
            <h2>Fur</h2>
            <div className="cat-chip-row">
              {CAT_FURS.filter((f) => furLevel(f.id) <= s.level).map((f) => (
                <button key={f.id} type="button" className="cat-chip" aria-pressed={cat.fur === f.id}
                  onClick={() => void run(() => setCatLook(f.id, cat.worn, cat.tagAlong))}>{f.label}</button>
              ))}
            </div>
          </section>
          <section className="cat-card">
            <h2>Wearing</h2>
            {s.owned.length === 0 ? <p className="muted">Earn treats in Games, then shop the Closet.</p> : (
              <div className="cat-chip-row">
                {s.owned.map((id) => {
                  const item = CAT_ITEMS.find((i) => i.id === id);
                  return <button key={id} type="button" className="cat-chip" aria-pressed={cat.worn.includes(id)}
                    onClick={() => void run(() => setCatLook(cat.fur, toggleWorn(cat.worn, id), cat.tagAlong))}>{item?.emoji} {item?.label ?? id}</button>;
                })}
              </div>
            )}
          </section>
          <section className="cat-card cat-row">
            <div><h2>Dungeon crawls</h2><p className="muted">{cat.tagAlong ? cat.name + ' tags along (just for looks).' : cat.name + ' stays home.'}</p></div>
            <button type="button" className="cat-chip" aria-pressed={cat.tagAlong} onClick={() => void run(() => setCatLook(cat.fur, cat.worn, !cat.tagAlong))}>{cat.tagAlong ? 'Tagging along' : 'Bring her'}</button>
          </section>
          <section className="cat-card cat-row">
            <p className="muted">{next ? 'She is still growing.' : 'Final form reached.'}</p>
            <button type="button" className="btn ghost" onClick={() => { setNameDraft(cat.name ?? CAT_CONFIG.defaultName); setRenaming(true); }}>Rename</button>
          </section>
        </>
      )}

      {tab === 'Games' && !game && (
        <>
          <p className="muted">Each game pays treats once per day. The day resets at 5 AM.</p>
          {CAT_GAMES.map((g) => (
            <section key={g.id} className="cat-card cat-row" data-testid={'game-' + g.id}>
              <div><h3>{g.label}</h3><p className="muted">{g.blurb}</p><p>🐟 {treatsOf(g.id)} treats</p></div>
              {played.has(g.id) ? <span className="cat-done">Done today ✓</span> : <button className="btn" type="button" onClick={() => setGame(g.id)}>Play</button>}
            </section>
          ))}
        </>
      )}
      {tab === 'Games' && game && (
        <section className="cat-card">
          <div className="cat-row"><h2>{CAT_GAMES.find((g) => g.id === game)?.label}</h2><button className="btn ghost" type="button" onClick={() => setGame(null)}>Back</button></div>
          {game === 'word' && <WordGame gameDay={s.gameDay} done={played.has('word')} onFinish={(d) => finish('word', d)} />}
          {game === 'memory' && <MemoryMatch gameDay={s.gameDay} onFinish={(d) => finish('memory', d)} />}
          {game === 'number' && <NumberPuzzle gameDay={s.gameDay} onFinish={(d) => finish('number', d)} />}
          {game === 'wordle' && <WordlePaste gameDay={s.gameDay} done={played.has('wordle')} onFinish={(d) => finish('wordle', d)} />}
        </section>
      )}

      {tab === 'Closet' && (
        <>
          <p className="muted">Fixed prices. Treats only come from games, never money.</p>
          {CAT_ITEMS.map((item) => {
            const owned = s.owned.includes(item.id);
            const price = priceOf(item.id);
            return (
              <section key={item.id} className="cat-card cat-row" data-testid={'item-' + item.id}>
                <div><h3>{item.emoji} {item.label}</h3>
                  <p className="muted">{item.source === 'shop' ? '🐟 ' + price + ' treats' : 'Reach a ' + item.streakDays + '-day game streak (' + Math.min(s.streak, item.streakDays ?? 0) + '/' + item.streakDays + ')'}</p></div>
                {owned ? <span className="cat-done">Owned</span>
                  : item.source === 'shop'
                    ? <button className="btn" type="button" disabled={!canAfford(cat.treats, price)} onClick={() => void run(() => buyCatItem(item.id), item.label + ' is yours. Wear it from the Cat tab.')}>Buy</button>
                    : <span className="muted">Locked</span>}
              </section>
            );
          })}
        </>
      )}

      {tab === 'Stages' && <StageGallery level={s.level} fur={cat.fur} />}
    </main>
  );
}

function StageGallery({ level, fur }: { level: number; fur: string }) {
  return (
    <div className="cat-stage-grid" data-testid="cat-stages">
      {CAT_STAGES.map((stage) => {
        const reached = level >= stage.level;
        return (
          <div key={stage.id} className={'cat-stage' + (reached ? '' : ' is-locked')}>
            <CatSprite level={stage.level} fur={stage.id === 'galaxy' ? 'galaxy' : fur} size={130} showBowl={false} label={stage.label} />
            <p><strong>{reached ? stage.label : '???'}</strong>{reached && stage.title ? ' · ' + stage.title : ''}</p>
            <p className="muted">{reached ? stage.blurb : 'Keep growing to find out.'}</p>
          </div>
        );
      })}
    </div>
  );
}
