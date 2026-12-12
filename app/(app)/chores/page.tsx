'use client';

import Link from 'next/link';
import '../../chores.css';
import { ChoreBoardView } from '../../../components/chores/ChoreBoardView';
import { useChoreBoard } from '../../../components/chores/useChoreBoard';

export default function ChoresPage() {
  const { data, busyId, notice, burst, reload, claim, release, finish, undo, thank } = useChoreBoard();
  return (
    <main className="wrap chore-page" data-testid="chore-board">
      {data.status === 'loading' && <p role="status">Loading the chore board…</p>}
      {data.status === 'signed-out' && <p><Link href="/login?next=%2Fchores">Sign in</Link> to see the chore board.</p>}
      {data.status === 'unlinked' && (
        <section className="panel">
          <h1>Chore board</h1>
          <p className="muted">The board is shared by two linked accounts. Link your partner first and it appears here.</p>
          <Link className="btn" href="/izzy">Open Together</Link>
        </section>
      )}
      {data.status === 'error' && (
        <section className="panel">
          <p role="alert">{data.message}</p>
          <button className="btn ghost" type="button" onClick={() => void reload()}>Try again</button>
        </section>
      )}
      {data.status === 'ready' && (
        <ChoreBoardView board={data.board} busyId={busyId} notice={notice} burst={burst}
          actions={{ claim, release, finish, undo, thank }} onWeekRolled={reload} />
      )}
    </main>
  );
}
