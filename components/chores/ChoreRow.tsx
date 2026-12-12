import {
  choreState, frequencyLabel, personOf, slotLabel, whoLabel, partnerName, type ChoreBoard, type ChoreItem,
} from '../../lib/chores/board';
import type { Burst } from './useChoreBoard';
import { Burst as BurstView } from './Burst';

export type RowActions = {
  claim: (id: string) => void; release: (id: string) => void; finish: (id: string) => void;
  undo: (id: string) => void; thank: (id: string, on: boolean) => void;
};

export function ChoreRow({ item, board, busy, actions, burst }: {
  item: ChoreItem; board: ChoreBoard; busy: boolean; actions: RowActions; burst: Burst | null;
}) {
  const state = choreState(item, board.me);
  const slot = slotLabel(item);
  const doer = personOf(item.doneBy, board);
  const holder = personOf(item.claimedBy, board);
  const mineDone = state === 'done' && item.doneBy === board.me;
  const theirsDone = state === 'done' && item.doneBy !== board.me;
  return (
    <li className={`chore-row chore-${state}`} data-testid={`chore-${item.key}-${item.slot}`} data-state={state}
      data-person={doer ?? holder ?? undefined}>
      <span className="chore-mark" aria-hidden="true">{state === 'done' ? '✓' : ''}</span>
      <div className="chore-body">
        <strong>{item.name}</strong>
        <small>
          {frequencyLabel(item.slots)}{slot ? ` · ${slot}` : ''} · <span className="chore-xp">+{item.xp} XP</span>
          {state === 'done' && <> · done by {whoLabel(item.doneBy, board)}</>}
          {state === 'theirs' && <> · {whoLabel(item.claimedBy, board)} has this</>}
          {state === 'mine' && <> · you have this</>}
        </small>
        {mineDone && item.thankedMe && (
          <small className="chore-heart-note" data-testid="chore-heart-note">♥ {partnerName(board.role)} said thanks</small>
        )}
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
        {state === 'theirs' && <span className="chore-chip" data-person={holder ?? undefined}>{partnerName(board.role)}’s</span>}
        {state === 'done' && <span className="chore-chip chore-chip-done" data-person={doer ?? undefined}>{whoLabel(item.doneBy, board)}</span>}
        {mineDone && item.canUndo && (
          <button type="button" className="chore-btn chore-quiet" disabled={busy} onClick={() => actions.undo(item.id)} data-testid="chore-undo" aria-label={`Undo ${item.name}`}>Undo</button>
        )}
        {theirsDone && (
          <button type="button" className={`chore-btn chore-heart${item.thankedByMe ? ' is-on' : ''}`} disabled={busy} aria-pressed={item.thankedByMe}
            onClick={() => actions.thank(item.id, !item.thankedByMe)} data-testid="chore-thank"
            aria-label={item.thankedByMe ? 'Take back your thank you' : `Say thanks to ${partnerName(board.role)}`}>
            {item.thankedByMe ? '♥' : '♡'}<span> Thanks</span>
          </button>
        )}
      </div>
      {burst && burst.itemId === item.id && burst.level === 'sparkle' && <BurstView level="sparkle" burstKey={burst.key} />}
    </li>
  );
}
