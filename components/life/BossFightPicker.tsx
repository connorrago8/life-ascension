'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';

type Fight = { id: string; title: string; status: string };

export function BossFightPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const [fights, setFights] = useState<Fight[]>([]);

  useEffect(() => {
    let cancel = false;
    void supabase().rpc('life_map_board').then(({ data }) => {
      if (cancel || !data || typeof data !== 'object') return;
      const rows = (data as { fights?: Fight[] }).fights;
      setFights(Array.isArray(rows) ? rows.filter((fight) => fight.status === 'active') : []);
    });
    return () => { cancel = true; };
  }, []);

  if (fights.length === 0) return null;
  return (
    <label>
      Boss fight
      <select className="field" value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">None</option>
        {fights.map((fight) => <option key={fight.id} value={fight.id}>{fight.title}</option>)}
      </select>
    </label>
  );
}
