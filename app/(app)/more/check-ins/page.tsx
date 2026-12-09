'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CheckInCard } from '../../../../components/couple/CheckInCard';
import { supabase } from '../../../../lib/supabase';

export default function CheckInsPage() {
  const [state, setState] = useState<{ userId: string; name: string; connected: boolean } | null>(null);
  useEffect(() => {
    let active = true;
    let generation = 0;
    const client = supabase();
    async function load() {
      const current = ++generation;
      const { data: { user } } = await client.auth.getUser();
      if (!active || current !== generation) return;
      setState(null);
      if (!user) return;
      const { data } = await client.rpc('companion_state');
      if (!active || current !== generation) return;
      const bond = data?.bond;
      setState({ userId: user.id, name: bond?.partnerName || 'your partner', connected: bond?.status === 'active' });
    }
    void load();
    const { data: { subscription } } = client.auth.onAuthStateChange(() => { generation++; setState(null); setTimeout(() => { if (active) void load(); }, 0); });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);
  return (
    <main className="wrap">
      <Link href="/more" className="muted">‹ My Space</Link>
      <h1>Check-ins</h1>
      {state ? <CheckInCard key={state.userId} partnerName={state.name} connected={state.connected} /> : <p className="muted">Loading your private space…</p>}
    </main>
  );
}
