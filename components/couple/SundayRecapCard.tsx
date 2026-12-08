'use client';

import { useEffect, useState } from 'react';
import '../../app/couple.css';
import { homeRecapLines, type RecapFacts, type RecapViewer } from '../../lib/recapTemplate';
import { supabase } from '../../lib/supabase';

type Partner = {
  role?: string;
  xp?: number;
  level?: number;
  done?: number;
  longestStreak?: number;
  levelsGained?: number;
};

type RecapPayload = {
  visible?: boolean;
  weekStart?: string | null;
  weekEnd?: string | null;
  coupleQuestsCompleted?: number;
  bestMomentTitle?: string | null;
  coupleQuestTitle?: string | null;
  unlockNames?: string[];
  nextQuestTitle?: string | null;
  partners?: Partner[];
};

function knownNumber(value: number | null | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
  return value;
}

function factsFrom(recap: RecapPayload, viewer: RecapViewer): (RecapFacts & { ownStreak?: number | null; ownQuestsDone?: number | null }) | null {
  if (!recap.weekStart || !recap.weekEnd) return null;
  const connor = recap.partners?.find((partner) => partner.role === 'adventurer');
  const izzy = recap.partners?.find((partner) => partner.role === 'companion');
  const self = viewer === 'companion' ? izzy : connor;
  return {
    weekStart: recap.weekStart,
    weekEnd: recap.weekEnd,
    connorXp: knownNumber(connor?.xp),
    connorLevel: knownNumber(connor?.level),
    izzyXp: knownNumber(izzy?.xp),
    izzyLevel: knownNumber(izzy?.level),
    coupleQuestsCompleted: knownNumber(recap.coupleQuestsCompleted),
    bestMomentTitle: recap.bestMomentTitle ?? null,
    coupleQuestTitle: recap.coupleQuestTitle ?? null,
    unlockNames: recap.unlockNames ?? [],
    nextQuestTitle: recap.nextQuestTitle ?? null,
    ownQuestsDone: knownNumber(self?.done),
    ownStreak: knownNumber(self?.longestStreak),
    seed: `${recap.weekStart}:${viewer}`,
  };
}

/** Sunday recap. Connor's numbers render only for the owner. Missing values stay unknown. */
export function SundayRecapCard({ previewFacts, viewer = 'owner' }: { previewFacts?: RecapFacts | null; viewer?: RecapViewer }) {
  const [recap, setRecap] = useState<RecapPayload | null>(null);

  useEffect(() => {
    if (previewFacts) return undefined;
    let active = true;
    void (async () => {
      try {
        const { data, error } = await supabase().rpc('couple_weekly_recap');
        if (!active || error || !data || typeof data !== 'object') return;
        setRecap(data as RecapPayload);
      } catch { /* Supabase is not configured in this browser. */ }
    })();
    return () => { active = false; };
  }, [previewFacts]);

  const facts = previewFacts ?? (recap ? factsFrom(recap, viewer) : null);
  if (recap && recap.visible === false && !previewFacts) return null;
  if (!facts) return null;
  const lines = homeRecapLines(facts, viewer);
  return (
    <div>
      <p className="couple-kicker">My week</p>
      <p className="muted">Only you</p>
      <h2>{lines[0]}</h2>
      {lines.slice(1).map((line) => <p key={line}>{line}</p>)}
      <p className="couple-kicker">Together</p>
      <p className="muted">Shared highlights only.</p>
    </div>
  );
}
