'use client';

import { useCallback, useEffect, useState } from 'react';
import '../../app/couple.css';
import { catalogBoardLabel, catalogCreateCadence, COUPLE_QUEST_CATALOG } from '../../lib/coupleQuestCatalog';
import { supabase } from '../../lib/supabase';

export function CoupleQuestBrowser() {
  const [open, setOpen] = useState(false);
  const [titles, setTitles] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase().rpc('couple_board');
    const quests = data && typeof data === 'object' ? (data as { quests?: { title?: string }[] }).quests : null;
    setTitles(Array.isArray(quests) ? quests.flatMap((quest) => typeof quest.title === 'string' ? [quest.title] : []) : []);
  }, []);

  useEffect(() => { if (open) void load(); }, [open, load]);

  async function add(index: number) {
    const entry = COUPLE_QUEST_CATALOG[index];
    if (!entry) return;
    setBusy(true);
    const { error } = await supabase().rpc('couple_quest_create', {
      p_title: entry.title,
      p_description: entry.description,
      p_cadence: catalogCreateCadence(entry),
    });
    setBusy(false);
    setMessage(error ? error.message : 'Added to your board.');
    await load();
  }

  return (
    <section className="couple-card" aria-label="Couple quest catalog">
      <button className="btn ghost" type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        Browse all couple quests (35)
      </button>
      {open && (
        <div role="dialog" aria-label="Browse all couple quests">
          {COUPLE_QUEST_CATALOG.map((entry, index) => {
            const label = catalogBoardLabel(entry, titles);
            return (
              <article key={entry.key}>
                <h3>{entry.title}</h3>
                <p className="muted">{entry.cadence}</p>
                <p>{entry.description}</p>
                {label && <p className="muted">{label}</p>}
                {label === 'On our board' ? null : (
                  <button className="btn" type="button" disabled={busy} onClick={() => void add(index)}>Add to our board</button>
                )}
              </article>
            );
          })}
        </div>
      )}
      {message && <p className="message" role="status">{message}</p>}
    </section>
  );
}
