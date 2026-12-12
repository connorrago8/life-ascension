'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  defaultRoom, lastWeekLine, partnerName, recapLine, roomStats, streakLabel, type ChoreBoard,
} from '../../lib/chores/board';
import { resetCountdown } from '../../lib/chores/week';
import { Burst as BurstView } from './Burst';
import { ChoreRow, type RowActions } from './ChoreRow';
import { ProgressRing } from './ProgressRing';
import { RoomArt, roomKey } from './RoomArt';
import { RoomMap } from './RoomMap';
import type { Burst } from './useChoreBoard';

function Flame() {
  return (
    <svg className="chore-flame" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 2c1 3.5 5 5.5 5 10.2A5 5 0 0 1 12 17a5 5 0 0 1-5-4.8c0-2 1-3.2 2-4.2.2 1.4.9 2.2 1.7 2.6C10.4 8 10.6 4.6 12 2z" />
    </svg>
  );
}

function tagTeamLine(board: ChoreBoard): string {
  const other = partnerName(board.role);
  const xp = board.tagTeamXp;
  if (board.tagTeam.paidMe) return `Tag team! You both finished a chore today. +${xp} XP each.`;
  if (board.tagTeam.meToday && !board.tagTeam.partnerToday) return `Tag team: when ${other} finishes one today, you each earn +${xp} XP.`;
  if (board.tagTeam.partnerToday && !board.tagTeam.meToday) return `Tag team: ${other} already did one today. Finish one too and you each earn +${xp} XP.`;
  return `Tag team: finish one chore each today and you both earn +${xp} XP.`;
}

export function ChoreBoardView({ board, busyId, notice, burst, actions, onWeekRolled }: {
  board: ChoreBoard; busyId: string | null; notice: string; burst: Burst | null; actions: RowActions; onWeekRolled: () => void;
}) {
  const [now, setNow] = useState(() => new Date());
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (now >= board.resetsAt) onWeekRolled();
  }, [now, board.resetsAt, onWeekRolled]);

  const rooms = useMemo(() => roomStats(board.items, board), [board]);
  const selected = picked && rooms.some((room) => room.area === picked) ? picked : defaultRoom(rooms);
  const room = rooms.find((entry) => entry.area === selected) ?? null;
  const items = board.items.filter((item) => item.area === selected);
  const connorDone = board.role === 'adventurer' ? board.myDone : board.partnerDone;
  const izzyDone = board.role === 'adventurer' ? board.partnerDone : board.myDone;
  const lastWeek = lastWeekLine(board);
  const bigBurst = burst && burst.level !== 'sparkle' ? burst : null;

  return (
    <>
      {bigBurst && <div className="chore-confetti"><BurstView level={bigBurst.level} burstKey={bigBurst.key} /></div>}
      <section className="chore-hero" aria-label="This week">
        <p className="eyebrow">TOGETHER · THIS WEEK</p>
        <div className="chore-hero-main">
          <ProgressRing done={board.done} total={board.total} cleared={board.cleared} />
          <div className="chore-hero-side">
            <h1>Chore board</h1>
            <p className={`chore-streak${board.streakWeeks > 0 ? ' is-lit' : ''}`} data-testid="chore-streak">
              <Flame /> <span>{streakLabel(board.streakWeeks, board.cleared)}</span>
            </p>
            <p className="chore-recap" data-testid="chore-recap">{recapLine(board)}</p>
            <p className="chore-xp-line"><b data-testid="chore-my-xp">{board.myXp}</b> XP for you this week</p>
          </div>
        </div>
        <p className="chore-sub">
          {board.cleared
            ? 'Board cleared. Nice teamwork!'
            : `Clear a room: +${board.roomClearXp} XP each for whoever helped. Clear the whole board: +${board.clearBonusXp} XP each.`}
        </p>
        <div className="chore-stats">
          <span className="who who-connor"><b data-testid={board.role === 'adventurer' ? 'chore-my-done' : 'chore-partner-done'}>{connorDone}</b> Connor</span>
          <span className="who who-izzy"><b data-testid={board.role === 'adventurer' ? 'chore-partner-done' : 'chore-my-done'}>{izzyDone}</b> Izzy</span>
        </div>
        {lastWeek && <p className="chore-last" data-testid="chore-last-week">{lastWeek}</p>}
        <p className="chore-reset" data-testid="chore-reset">Resets Monday 5 AM · in {resetCountdown(now, board.resetsAt)}</p>
      </section>

      <p className={`chore-tag${board.tagTeam.paidMe ? ' is-paid' : ''}`} data-testid="chore-tag">{tagTeamLine(board)}</p>

      {board.cleared && (
        <section className="chore-cleared" data-testid="chore-cleared" role="status">
          <strong>Whole board cleared!</strong>
          <span>{board.myBonusXp > 0 ? `You earned a +${board.myBonusXp} XP bonus.` : 'Bonus already paid for this week.'}</span>
        </section>
      )}
      <p className="chore-notice" role="status" data-testid="chore-notice">{notice}</p>

      <RoomMap rooms={rooms} selected={selected} onSelect={setPicked} />

      {room && (
        <section className={`room-panel room-${roomKey(room.area)}${room.cleared ? ' is-cleared' : ''}`} aria-label={room.area} data-testid="room-panel">
          <header>
            <RoomArt area={room.area} />
            <div>
              <h2>{room.area}</h2>
              <small>{room.cleared ? 'Room cleared. Nice!' : `${room.done} of ${room.total} done`}</small>
            </div>
          </header>
          <ul className="chore-list">
            {items.map((item) => (
              <ChoreRow key={item.id} item={item} board={board} busy={busyId === item.id} actions={actions} burst={burst} />
            ))}
          </ul>
        </section>
      )}
      <p className="chore-fine">Each chore pays only the person who finishes it. XP is never shared, nothing is ever lost, and unfinished chores just start fresh on Monday.</p>
    </>
  );
}
