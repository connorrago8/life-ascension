'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';

/** Shown on Home only when this account has no partner bond at all. One step: enter the invite code. */
export function ConnectPartnerCard() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    let active = true;
    void supabase().rpc('companion_state').then(({ data, error }) => {
      if (!active || error || !data) return;
      setShow((data as { bond?: unknown }).bond == null);
    });
    return () => { active = false; };
  }, []);
  if (!show) return null;
  return (
    <section className="iz-card iz-connect" data-testid="connect-partner">
      <p className="iz-eyebrow">Playing with your partner?</p>
      <h2>Connect with your partner</h2>
      <p className="iz-muted">Got an invite code? Enter it once and your own companion story, avatar and rewards unlock.</p>
      <Link className="iz-btn iz-btn-wide" href="/companion">Enter invite code</Link>
    </section>
  );
}
