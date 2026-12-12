'use client';

import { useMemo, useState } from 'react';
import { markGuess, memoryDeck, numberPuzzle, wordOfDay, type LetterMark } from '../../lib/cat/dailyGames';
import { parseWordleShare } from '../../lib/cat/wordle';

type Finish = (detail: Record<string, unknown>) => Promise<void> | void;

export function WordGame({ gameDay, onFinish, done }: { gameDay: string; onFinish: Finish; done: boolean }) {
  const answer = useMemo(() => wordOfDay(gameDay), [gameDay]);
  const [guesses, setGuesses] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const solved = guesses.includes(answer);
  const over = solved || guesses.length >= 6;
  async function submit() {
    const g = draft.trim().toUpperCase();
    if (!/^[A-Z]{5}$/.test(g)) return;
    const next = [...guesses, g];
    setGuesses(next); setDraft('');
    if (g === answer || next.length >= 6) await onFinish({ solved: g === answer, guesses: next.length });
  }
  return (
    <div data-testid="word-game">
      <div className="cat-word-grid">
        {Array.from({ length: 6 }, (_, r) => {
          const g = guesses[r] ?? '';
          const marks: LetterMark[] = g ? markGuess(g, answer) : [];
          return <div className="cat-word-row" key={r}>{Array.from({ length: 5 }, (_, c) => <span key={c} className={marks[c] ?? ''}>{g[c] ?? ''}</span>)}</div>;
        })}
      </div>
      {over ? (
        <p className="cat-done" role="status">{solved ? 'Solved! ' : 'The word was ' + answer + '. '}{done ? 'Treats saved for today.' : ''}</p>
      ) : (
        <form className="cat-row" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <input className="cat-input" aria-label="Your guess" maxLength={5} value={draft} onChange={(e) => setDraft(e.target.value.replace(/[^a-z]/gi, ''))} autoCapitalize="characters" />
          <button className="btn" type="submit" disabled={draft.length !== 5}>Guess</button>
        </form>
      )}
    </div>
  );
}

export function MemoryMatch({ gameDay, onFinish }: { gameDay: string; onFinish: Finish }) {
  const deck = useMemo(() => memoryDeck(gameDay), [gameDay]);
  const [open, setOpen] = useState<number[]>([]);
  const [matched, setMatched] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  function flip(i: number) {
    if (open.includes(i) || matched.includes(i) || open.length === 2) return;
    const next = [...open, i];
    setOpen(next);
    if (next.length === 2) {
      setMoves((m) => m + 1);
      const [a, b] = next;
      window.setTimeout(() => {
        if (deck[a] === deck[b]) {
          const m = [...matched, a, b];
          setMatched(m);
          if (m.length === deck.length) void onFinish({ moves: moves + 1 });
        }
        setOpen([]);
      }, deck[a] === deck[b] ? 250 : 700);
    }
  }
  return (
    <div data-testid="memory-game">
      <p className="muted">Moves: {moves}{matched.length === deck.length ? ' · All pairs found!' : ''}</p>
      <div className="cat-memory">
        {deck.map((face, i) => {
          const shown = open.includes(i) || matched.includes(i);
          return <button key={i} type="button" data-open={shown} data-done={matched.includes(i)} aria-label={shown ? face : 'Hidden card'} onClick={() => flip(i)}>{shown ? face : '🐾'}</button>;
        })}
      </div>
    </div>
  );
}

export function NumberPuzzle({ gameDay, onFinish }: { gameDay: string; onFinish: Finish }) {
  const { tiles, target } = useMemo(() => numberPuzzle(gameDay), [gameDay]);
  const [picked, setPicked] = useState<number[]>([]);
  const [tries, setTries] = useState(0);
  const [won, setWon] = useState(false);
  const sum = picked.reduce((s, i) => s + tiles[i], 0);
  function tap(i: number) {
    if (won) return;
    const next = picked.includes(i) ? picked.filter((p) => p !== i) : picked.length < 3 ? [...picked, i] : picked;
    setPicked(next);
    if (next.length === 3) {
      const total = next.reduce((s, p) => s + tiles[p], 0);
      setTries((t) => t + 1);
      if (total === target) { setWon(true); void onFinish({ tries: tries + 1 }); }
    }
  }
  return (
    <div data-testid="number-game">
      <p>Target: <strong>{target}</strong> · Your three: {sum}{picked.length === 3 && !won ? ' (not quite, tap a tile to swap)' : ''}</p>
      <div className="cat-tiles">{tiles.map((n, i) => <button key={i} type="button" aria-pressed={picked.includes(i)} onClick={() => tap(i)}>{n}</button>)}</div>
      {won && <p className="cat-done" role="status">Exactly {target}!</p>}
    </div>
  );
}

export function WordlePaste({ gameDay, onFinish, done }: { gameDay: string; onFinish: Finish; done: boolean }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  async function submit() {
    const parsed = parseWordleShare(text, gameDay);
    if (!parsed.ok) { setError(parsed.error); return; }
    setError(null);
    await onFinish({ text });
  }
  return (
    <form data-testid="wordle-paste" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <label className="muted" htmlFor="wordle-text">In the NYT Games app, tap Share, then paste here. Only the grid text is read.</label>
      <textarea id="wordle-text" className="cat-input" value={text} onChange={(e) => setText(e.target.value)} placeholder={'Wordle 1,642 4/6\n\n⬛🟨⬛⬛⬛\n…'} disabled={done} />
      {error && <p className="message" role="alert">{error}</p>}
      <button className="btn" type="submit" disabled={done || !text.trim()}>Check my grid</button>
    </form>
  );
}
