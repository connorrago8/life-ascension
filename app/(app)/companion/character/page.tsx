'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CompanionWardrobe, useCompanionWardrobe } from '../../../../components/companion/CompanionWardrobe';
import { IzzyProfileCard } from '../../../../components/companion/IzzyProfileCard';
import { activeDaysThisWeek } from '../../../../lib/izzyProfile';
import { gameDayParts, weekStart } from '../../../../lib/questStreak';
import { cosmeticTitle } from '../../../../lib/levelTitles';
import { clearCompanionRoleCache } from '../../../../lib/companionAccess';
import { supabase } from '../../../../lib/supabase';
import { useCompanionBoard } from '../useCompanionBoard';

export default function CompanionCharacterPage() {
  const { ready, message } = useCompanionBoard();
  const [menu, setMenu] = useState(false);

  async function signOut() {
    clearCompanionRoleCache();
    try {
      await supabase().auth.signOut();
    } catch { /* The role cache is already clear. */ }
    window.location.assign('/');
  }

  if (!ready) return <main className="wrap companion-page"><p className="role-loading" role="status">Gathering your story…</p></main>;
  return (
    <main className="wrap companion-page">
      <header className="cq-char-head">
        <h1>Character</h1>
        <button className="btn ghost" type="button" aria-expanded={menu} onClick={() => setMenu((value) => !value)}>Menu</button>
      </header>
      {menu && (
        <div className="companion-card cq-menu" role="dialog" aria-label="Settings">
          <p className="muted">Name, title, and color stay as they are.</p>
          <button className="btn ghost" type="button" onClick={() => void signOut()}>Sign out</button>
        </div>
      )}
      <p><Link href="/create-hero">Refine Appearance</Link></p>
      <p>Edit Appearance. Save Changes or Discard Changes. Changes won't affect your progress.</p>
      <IzzyProfileMount />
      <CompanionWardrobe />
      <p className="muted">Gear is cosmetic. Logged activities raise the level. Nothing here is for combat.</p>
      {message && <p className="message" role="status">{message}</p>}
    </main>
  );
}

function IzzyProfileMount() {
  const { wardrobe } = useCompanionWardrobe();
  const [days, setDays] = useState<string[]>([]);
  useEffect(() => {
    void supabase().from('companion_activities')
      .select('recorded_on, created_at, voided_at')
      .is('voided_at', null)
      .then(({ data }) => {
        const dates = (data ?? []).map((row) => {
          const raw = (row.recorded_on as string | null) ?? (row.created_at as string);
          return gameDayParts(new Date(raw)).date;
        });
        setDays(dates);
      });
  }, []);
  if (!wardrobe) return <p role="status">Checking wardrobe…</p>;
  const week = weekStart(gameDayParts(new Date()).date);
  const gear = wardrobe.items.filter((item) => item.owned).map((item) => ({
    id: item.id,
    label: item.label,
    unlockLevel: item.unlockLevel,
    wearSlotLabel: item.wearSlotLabel,
    rarity: item.rarity,
    unlockedAt: item.unlockedAt,
    worn: item.worn,
  }));
  return (
    <IzzyProfileCard
      level={wardrobe.level}
      xp={wardrobe.xp}
      xpForNext={wardrobe.xpForNext}
      worn={wardrobe.items.filter((item) => item.worn).map((item) => item.id)}
      gear={gear}
      favoriteId={wardrobe.favoriteId ?? null}
      activeDays={activeDaysThisWeek(days, week)}
      onPin={(id) => { void supabase().rpc('companion_set_favorite', { p_id: id }); }}
    />
  );
}
