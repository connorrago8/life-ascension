'use client';

import { useMemo, useState } from 'react';
import { DAILY_GAMES, IZZY_CONFIG, type DailyGameId } from '../../lib/izzyCompanion/config';
import { markGuess, memoryDeck, numberPuzzle, parseWordleShare, wordOfDay, type LetterMark } from '../../lib/izzyCompanion/games';
import { recordDailyPlay, type DailyStatus } from './dailyClient';

type Finish = (detail: Record<string, unknown>) => Promise<void>;

/**
 * "Today's games": Izzy's daily hook. Each finished game earns HER XP once per game day and keeps
 * her daily streak. Other features can add cards through `extra` without editing this list.
 */
export function TodaysGames({ status, onPlayed, extra }: { status: DailyStatus | null; onPlayed: (next: DailyStatus) => void; extra?: React.ReactNode }) {
  const [open, setOpen] = useState<DailyGameId | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const gameDay = status?.gameDay ?? '';
  const played = new Set(status?.played ?? []);
  const done = DAILY_GAMES.filter((game) => played.has(game.id)).length;
  async function finish(game: DailyGameId, detail: Record<string, unknown>) {
    const result = await recordDailyPlay(game, detail);
    if (result.error || !result.status) { setNote(result.error ?? "That didn't save. Try again."); return; }
    setNote(result.status.awarded ? `+${result.status.awarded} XP. Nice!` : 'Already counted today.');
    onPlayed(result.status);
  }
  return (
    <section className="iz-card iz-games" aria-labelledby="iz-games-title" data-testid="todays-games">
      <header className="iz-card-head">
        <h2 id="iz-games-title">Today’s games</h2>
        <span className="iz-chip">{done}/{DAILY_GAMES.length} played</span>
      </header>
      {!status && <p className="iz-muted">Loading today’s puzzles…</p>}
      {status && open === null && (
        <ul className="iz-game-list">
          {DAILY_GAMES.map((game) => (
            <li key={game.id} data-testid={`game-${game.id}`}>
              <button type="button" className="iz-game-row" data-done={played.has(game.id)} onClick={() => { setNote(null); setOpen(game.id); }}>
                <span className="iz-game-glyph" aria-hidden="true">{game.glyph}</span>
                <span className="iz-game-text"><strong>{game.label}</strong><small>{game.blurb}</small></span>
                <span className="iz-game-xp">{played.has(game.id) ? '✓ Done' : `+${game.xp} XP`}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {status && open !== null && (
        <div className="iz-game-stage">
          <button type="button" className="iz-link" onClick={() => setOpen(null)}>← All games</button>
          {open === 'word' && <WordGame gameDay={gameDay} done={played.has('word')} onFinish={(d) => finish('word', d)} />}
          {open === 'memory' && <MemoryMatch gameDay={gameDay} onFinish={(d) => finish('memory', d)} />}
          {open === 'number' && <NumberPuzzle gameDay={gameDay} onFinish={(d) => finish('number', d)} />}
          {open === 'wordle' && <WordlePaste gameDay={gameDay} done={played.has('wordle')} onFinish={(d) => finish('wordle', d)} />}
        </div>
      )}
      {note && <p className="iz-toast" role="status">{note}</p>}
      {extra}
      <p className="iz-fine">New puzzles every day at 5 AM. Your XP is yours alone.</p>
    </section>
  );
}

function WordGame({ gameDay, onFinish, done }: { gameDay: string; onFinish: Finish; done: boolean }) {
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
      <h3>Word of the day</h3>
      <div className="iz-word-grid">
        {Array.from({ length: 6 }, (_, r) => {
          const g = guesses[r] ?? '';
          const marks: LetterMark[] = g ? markGuess(g, answer) : [];
          return <div className="iz-word-row" key={r}>{Array.from({ length: 5 }, (_, c) => <span key={c} className={marks[c] ?? ''}>{g[c] ?? ''}</span>)}</div>;
        })}
      </div>
      {over ? (
        <p className="iz-done" role="status">{solved ? 'Solved!' : `The word was ${answer}.`}{done ? ' Counted for today.' : ''}</p>
      ) : (
        <form className="iz-row" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <input className="iz-input" aria-label="Your guess" maxLength={5} value={draft} onChange={(e) => setDraft(e.target.value.replace(/[^a-z]/gi, '').toUpperCase())} autoCapitalize="characters" autoComplete="off" />
          <button className="iz-btn" type="submit" disabled={draft.length !== 5}>Guess</button>
        </form>
      )}
    </div>
  );
}

function MemoryMatch({ gameDay, onFinish }: { gameDay: string; onFinish: Finish }) {
  const deck = useMemo(() => memoryDeck(gameDay), [gameDay]);
  const [open, setOpen] = useState<number[]>([]);
  const [matched, setMatched] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  function flip(i: number) {
    if (open.includes(i) || matched.includes(i) || open.length === 2) return;
    const next = [...open, i];
    setOpen(next);
    if (next.length !== 2) return;
    const total = moves + 1;
    setMoves(total);
    const [a, b] = next;
    window.setTimeout(() => {
      if (deck[a] === deck[b]) {
        const m = [...matched, a, b];
        setMatched(m);
        if (m.length === deck.length) void onFinish({ moves: total });
      }
      setOpen([]);
    }, deck[a] === deck[b] ? 250 : 700);
  }
  return (
    <div data-testid="memory-game">
      <h3>Memory match</h3>
      <p className="iz-muted">Moves: {moves}{matched.length === deck.length ? ' · All pairs found!' : ''}</p>
      <div className="iz-memory">
        {deck.map((face, i) => {
          const shown = open.includes(i) || matched.includes(i);
          return <button key={i} type="button" data-open={shown} data-done={matched.includes(i)} aria-label={shown ? face : 'Hidden card'} onClick={() => flip(i)}>{shown ? face : ''}</button>;
        })}
      </div>
    </div>
  );
}

function NumberPuzzle({ gameDay, onFinish }: { gameDay: string; onFinish: Finish }) {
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
      const count = tries + 1;
      setTries(count);
      if (total === target) { setWon(true); void onFinish({ tries: count }); }
    }
  }
  return (
    <div data-testid="number-game">
      <h3>Number puzzle</h3>
      <p>Target <strong className="iz-target">{target}</strong> · Your three: {sum}{picked.length === 3 && !won ? ' (not quite, tap a tile to swap)' : ''}</p>
      <div className="iz-tiles">{tiles.map((n, i) => <button key={i} type="button" aria-pressed={picked.includes(i)} onClick={() => tap(i)}>{n}</button>)}</div>
      {won && <p className="iz-done" role="status">Exactly {target}!</p>}
    </div>
  );
}

function WordlePaste({ gameDay, onFinish, done }: { gameDay: string; onFinish: Finish; done: boolean }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  async function submit() {
    const parsed = parseWordleShare(text, gameDay, IZZY_CONFIG.wordleDaySlack);
    if (!parsed.ok) { setError(parsed.error); return; }
    setError(null);
    await onFinish({ text });
  }
  return (
    <form data-testid="wordle-paste" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <h3>Wordle paste-in</h3>
      <label className="iz-muted" htmlFor="wordle-text">In the NYT Games app, tap Share, then paste here. Only the grid is read.</label>
      <textarea id="wordle-text" className="iz-input" rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Wordle 1,636 4/6\n\n⬛🟨⬛⬛⬛\n…'} disabled={done} />
      {error && <p className="iz-error" role="alert">{error}</p>}
      <button className="iz-btn" type="submit" disabled={done || !text.trim()}>{done ? 'Counted today' : 'Check my grid'}</button>
    </form>
  );
}
