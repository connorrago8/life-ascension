'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import '../../app/house.css';
import { supabase } from '../../lib/supabase';
import { parseHouse } from '../../lib/house/house';

/** Home card: a tiny glowing house and her token count. Same card for her (decorate) and Connor (visit). */
export function HouseEntryCard() {
  const [info, setInfo] = useState<{ owner: boolean; tokens: number | null; placed: number } | null>(null);
  useEffect(() => {
    let cancel = false;
    void supabase().rpc('house_state').then(({ data, error }) => {
      if (cancel || error) return;
      const h = parseHouse(data);
      if (h) setInfo({ owner: h.viewer === 'owner', tokens: h.tokens, placed: h.items.filter((i) => i.room).length });
    });
    return () => { cancel = true; };
  }, []);
  if (!info) return null;
  return (
    <Link href="/house" className="ih-entry" data-testid="house-entry">
      <span className="ih-entry-art" aria-hidden="true"><span className="ih-entry-roof" /><span className="ih-entry-body"><i /><i /><i /><i /></span></span>
      <span className="ih-entry-text">
        <strong>{info.owner ? 'Your house' : "Visit Izzy's house"}</strong>
        <small>{info.owner
          ? (info.placed === 0 ? 'Empty and waiting. Chores earn home tokens for furniture.' : info.placed + ' pieces placed · keep decorating')
          : 'Peek inside and leave a heart on a room.'}</small>
      </span>
      {info.owner && <span className="ih-entry-tokens">✦ {info.tokens ?? 0}</span>}
    </Link>
  );
}
