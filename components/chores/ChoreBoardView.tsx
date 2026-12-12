'use client';

import { useEffect, useState } from 'react';
import {
  choreState, frequencyLabel, groupByArea, partnerName, progressPercent, slotLabel, whoLabel,
  type ChoreBoard, type ChoreItem,
} from '../../lib/chores/board';
import { resetCountdown } from '../../lib/chores/week';

type Actions = { claim: (id: string) => void; release: (id: string) => void; finish: (id: string) => void };

function ChoreRow({ item, board, busy, actions }: { item: ChoreItem; board: ChoreBoard; busy: boolean; actions: Actions }) {
  const state = choreState(item, board.me);
  const slot = slotLabel(item);
  return (
    <li className={`chore-row chore-${state}`} data-testid={`chore-${item.key}-${item.slot}`} data-state={state}>
      <span className="chore-mark" aria-hidden="true">{state === 'done' ? '✓' : ''}</span>
      <div className="chore-body">
        <strong>{item.name}</strong>
        <small>
          {frequencyLabel(item.slots)}{slot ? ` · ${slot}` : ''} · <span className="chore-xp">+{item.xp} XP</span>
          {state === 'done' && <> · done by {whoLabel(item.doneBy, board)}</>}
          {state === 'theirs' && <> · {whoLabel(item.claimedBy, board)} has this</>}
          {state === 'mine' && <> · you have this</>}
        </small>
      </div>
      <div className="chore-actions">
        {state === 'open' && <>
          <button type="button" className="chore-btn" disabled={busy} onClick={() => actions.claim(item.id)} data-testid="chore-claim">Claim</button>
          <button type="button" className="chore-btn chore-primary" disabled={busy} onClick={() => actions.finish(item.id)} data-testid="chore-finish">Done</button>
        </>}
        {state === 'mine' && <>
          <button type="button" className="chore-btn chore-quiet" disabled={busy} onClick={() => actions.release(item.id)} data-testid="chore-release" aria-label={`Let go of ${item.name}`}>Let go</button>
          <button type="button" className="chore-btn chore-primary" disabled={busy} onClick={() => actions.finish(item.id)} data-testid="chore-finish">Done</button>
        </>}
        {state === 'theirs' && <span className="chore-chip">{partnerName(board.role)}’s</span>}
        {state === 'done' && <span className="chore-chip chore-chip-done">{whoLabel(item.doneBy, board)}</span>}
      </div>
    </li>
  );
}

export function ChoreBoardView({ board, busyId, notice, actions, onWeekRolled }: {
  board: ChoreBoard; busyId: string | null; notice: string; actions: Actions; onWeekRolled: () => void;
}) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (now >= board.resetsAt) onWeekRolled();
  }, [now, board.resetsAt, onWeekRolled]);

  const percent = progressPercent(board.done, board.total);
  const groups = groupByArea(board.items);
  const other = partnerName(board.role);
  return (
    <>
      <section className="chore-hero" aria-label="This week">
        <div className="chore-hero-top">
          <div>
            <p className="eyebrow">TOGETHER · THIS WEEK</p>
            <h1>Chore board</h1>
          </div>
          <div className="chore-count" aria-label={`${board.done} of ${board.total} chores done`}>
            <strong data-testid="chore-count">{board.done}/{board.total}</strong>
            <small>done</small>
          </div>
        </div>
        <div className="chore-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="Week progress" data-testid="chore-progress">
          <span className="chore-progress-fill" style={{ width: `${percent}%` }} data-testid="chore-progress-fill" />
        </div>
        <p className="chore-sub">
          {board.cleared
            ? 'Board cleared. Nice teamwork!'
            : `Clear every chore this week and each of you who pitched in earns +${board.clearBonusXp} XP.`}
        </p>
        <div className="chore-stats">
          <span><b data-testid="chore-my-done">{board.myDone}</b> you</span>
          <span><b data-testid="chore-partner-done">{board.partnerDone}</b> {other}</span>
          <span><b data-testid="chore-my-xp">{board.myXp}</b> XP for you this week</span>
        </div>
        <p className="chore-reset" data-testid="chore-reset">Resets Monday 5 AM · in {resetCountdown(now, board.resetsAt)}</p>
      </section>

      {board.cleared && (
        <section className="chore-cleared" data-testid="chore-cleared" role="status">
          <strong>Whole board cleared!</strong>
          <span>{board.myBonusXp > 0 ? `You earned a +${board.myBonusXp} XP bonus.` : 'Bonus already paid for this week.'}</span>
        </section>
      )}
      <p className="chore-notice" role="status" data-testid="chore-notice">{notice}</p>

      {groups.map((group) => (
        <section className="chore-area" key={group.area} aria-label={group.area}>
          <h2><span>{group.area}</span><small>{group.done}/{group.items.length}</small></h2>
          <ul className="chore-list">
            {group.items.map((item) => (
              <ChoreRow key={item.id} item={item} board={board} busy={busyId === item.id} actions={actions} />
            ))}
          </ul>
        </section>
      ))}
      <p className="chore-fine">Each chore pays only the person who finishes it. XP is never shared, nothing is ever lost, and unfinished chores just start fresh on Monday.</p>
    </>
  );
}
