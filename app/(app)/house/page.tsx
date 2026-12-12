'use client';

import Link from 'next/link';
import '../../house.css';
import { HouseView } from '../../../components/house/HouseView';
import { useHouse } from '../../../components/house/useHouse';

export default function HousePage() {
  const { data, busy, notice, setNotice, reload, buy, place, store, setFinish, heart } = useHouse();
  return (
    <main className="wrap ih-page" data-testid="house-page">
      {data.status === 'loading' && <p role="status">Opening the front door…</p>}
      {data.status === 'signed-out' && <p><Link href="/login?next=%2Fhouse">Sign in</Link> to see the house.</p>}
      {data.status === 'unlinked' && (
        <section className="ih-card"><h1>Izzy's House</h1><p className="ih-muted">The house opens once your accounts are linked.</p><Link className="ih-btn" href="/izzy">Open Together</Link></section>
      )}
      {data.status === 'error' && (
        <section className="ih-card"><p role="alert">{data.message}</p><button className="ih-btn" type="button" onClick={() => void reload()}>Try again</button></section>
      )}
      {data.status === 'ready' && (
        <HouseView house={data.house} busy={busy} notice={notice} onNotice={setNotice} actions={{ buy, place, store, setFinish, heart }} />
      )}
    </main>
  );
}
