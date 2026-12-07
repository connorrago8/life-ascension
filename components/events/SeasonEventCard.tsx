'use client';

import { useEffect, useState } from 'react';
import { RarityBadge } from '../wardrobe/RarityBadge';
import type { Rarity } from '../../lib/cosmeticRarity';
import { supabase } from '../../lib/supabase';
import { PROGRESS_EVENT } from '../../lib/progressEvents';

type Board = {
  event: { key: string; name: string; theme: string; endsAt: string; year: number } | null;
  quests: { key: string; title: string; flavor: string; role: string; done: boolean }[];
  done: number;
  needed: number;
  reward: { id: string; label: string; rarity: Rarity; owned: boolean; artReady: boolean } | null;
};

export function SeasonEventCard() {
  const [board, setBoard] = useState<Board | null>(null);
  async function load() {
    const { data, error } = await supabase().rpc('season_event_board');
    if (!error && data) setBoard(data as Board);
  }
  useEffect(() => {
    void load();
    const refresh = () => { void load(); };
    window.addEventListener(PROGRESS_EVENT, refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener(PROGRESS_EVENT, refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  if (!board?.event || !board.reward) return null;
  const ends = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric' }).format(new Date(board.event.endsAt));
  return (
    <details className="season-event">
      <summary>{board.event.name}</summary>
      <p>{board.event.theme}</p>
      <p>{board.done} of {board.needed}</p>
      <p>Ends {ends} at 5 AM</p>
      <p>{board.reward.label} <RarityBadge rarity={board.reward.rarity} /></p>
      {!board.reward.artReady && <p>Art coming soon</p>}
      <ul>
        {board.quests.map((quest) => (
          <li key={quest.key}>
            <span>{quest.role}</span> {quest.title}. {quest.flavor} {quest.done ? 'Done' : ''}
          </li>
        ))}
      </ul>
    </details>
  );
}
