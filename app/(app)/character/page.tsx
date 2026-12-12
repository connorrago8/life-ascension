'use client';
import {AccountSettings} from '../../../components/AccountSettings';
import {RecentQuestStrip} from '../../../components/ascension/RecentQuestStrip';

import { useCallback, useEffect, useRef, useState } from 'react';
import '../../preview/preview.css';
import '../../refero.css';
import Link from 'next/link';
import { AdventurerCosmeticTrack } from '../../../components/AdventurerCosmeticTrack';
import { COSMETIC_LOOK_LEVEL, COSMETIC_LOOK_WORN } from '../../../lib/adventurerCosmetics';
import { CharacterScreen } from '../../../components/preview/CharacterScreen';
import { attributeEntries, adventurerName } from '../../../lib/attributes';
import { parseCryptProfile } from '../../../lib/cryptVault';
import { levelFor, levelProgress } from '../../../lib/level';
import { cosmeticTitle } from '../../../lib/levelTitles';
import { verifiedLifetimeXp } from '../../../lib/characterXpProof';
import { createLatestCharacterLoadGate } from '../../../lib/preview/latestCharacterLoadGate';
import { supabase } from '../../../lib/supabase';
import { earnedArmorMilestone, parseAuthenticatedGearSnapshot, type AuthenticatedGearSnapshot } from '../../../lib/preview/characterGearView';
import { SERVER_EQUIPPABLE_ITEMS, canRequestEquip, isSlotUnlocked, levelForVerifiedXp, slotLockText, type GearSlotKey } from '../../../lib/gearSlots';
import { WELLNESS_EMPTY, WELLNESS_HELP_HREF, WELLNESS_READING_COLUMNS, formatSleep, formatSteps, formatWellnessDate, wellnessSnapshot, type WellnessSnapshot } from '../../../lib/wellness';
import { useCompanionRole } from '../../../components/useCompanionRole';
import CompanionCharacter from '../companion/character/page';

type LoadState =
  | { status: 'loading' }
  | { status: 'signed-out'; loginHref: string }
  | { status: 'error'; message: string }
  | { status: 'ready'; name: string; xp: number; profile: Record<string, unknown> | null; wellness: WellnessSnapshot; stats: Record<string, unknown> | null; preview: boolean; gear: AuthenticatedGearSnapshot | null };

function loginHref() {
  return '/login?next=%2Fcharacter';
}

export default function CharacterPage() {
  const role = useCompanionRole();
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [equipmentBusy, setEquipmentBusy] = useState(false);
  const [equipmentError, setEquipmentError] = useState('');
  const [wornIds, setWornIds] = useState<readonly string[]>([]);
  const [cosmeticError, setCosmeticError] = useState('');
  const loadGate = useRef(createLatestCharacterLoadGate());
  const equipmentMutationInFlight = useRef(false);

  const load = useCallback(async () => {
    const isCurrent = loadGate.current.begin();
    const commit = (next: LoadState) => { if (isCurrent()) setState(next); };
    const preview = process.env.NODE_ENV === 'development'
      && typeof window !== 'undefined'
      && new URLSearchParams(window.location.search).get('preview') === '1';
    if (preview) {
      commit({ status: 'ready', name: 'Adventurer', xp: 2, profile: null, wellness: { connected: false }, stats: null, preview: true, gear: null });
      return;
    }
    try {
      const client = supabase();
      const { data: authData, error: authError } = await client.auth.getUser();
      const user = authError ? null : authData.user;
      if (!user) {
        commit({ status: 'signed-out', loginHref: loginHref() });
        return;
      }
      const [xpResult, profileResult, gearResult, statsResult, wellnessResult] = await Promise.all([
        client.rpc('get_lifetime_xp'),
        client.from('profiles').select('*').eq('id', user.id).maybeSingle(),
        client.rpc('get_earned_gear'),
        client.rpc('get_crypt_profile'),
        client.from('wellness_readings').select(WELLNESS_READING_COLUMNS).order('reading_date', { ascending: false }).limit(1),
      ]);
      if (xpResult.error) {
        commit({ status: 'error', message: 'Could not read lifetime XP. Your quests are unchanged.' });
        return;
      }
      const verifiedXp = verifiedLifetimeXp(xpResult.data);
      if (verifiedXp === null) {
        commit({ status: 'error', message: 'Could not verify lifetime XP. Your quests and equipment are unchanged.' });
        return;
      }
      const profile = profileResult.error ? null : (profileResult.data as Record<string, unknown> | null);
      commit({
        status: 'ready',
        name: adventurerName(user.email, profile?.display_name),
        xp: verifiedXp,
        profile,
        wellness: wellnessResult.error ? { connected: false } : wellnessSnapshot(wellnessResult.data),
        stats: statsResult.error ? null : parseCryptProfile(statsResult.data).attributes,
        preview: false,
        gear: gearResult.error ? null : parseAuthenticatedGearSnapshot(gearResult.data),
      });
    } catch {
      commit({ status: 'error', message: 'Could not load your character. Your quests and equipment are unchanged.' });
    }
  }, []);

  async function setItemEquipped(slot: GearSlotKey, itemId: string, equip: boolean) {
    if (state.status !== 'ready' || state.preview || !state.gear || equipmentBusy || equipmentMutationInFlight.current) return;
    const verifiedLevel = levelForVerifiedXp(state.xp);
    if (equip && !canRequestEquip(verifiedLevel, state.gear.ownedItemIds, slot, itemId)) {
      setEquipmentError(isSlotUnlocked(verifiedLevel, slot) ? 'That item is not available for this slot.' : `${slotLockText(slot)}.`);
      return;
    }
    if (!equip && SERVER_EQUIPPABLE_ITEMS[itemId] !== slot) return;
    equipmentMutationInFlight.current = true;
    loadGate.current.invalidate();
    setEquipmentBusy(true);
    setEquipmentError('');
    try {
      const { error } = await supabase().rpc('equip_earned_armor', {
        p_item_id: itemId, p_equip: equip,
      });
      if (error) {
        setEquipmentError(error.message === 'Slot locked'
          ? `${slotLockText(slot)}. Your equipment is unchanged.`
          : 'Could not update your equipment. Your equipment is unchanged.');
        return;
      }
      setState({ status: 'loading' });
      await load();
    } catch {
      setEquipmentError('Could not update your equipment. Try again.');
    } finally {
      equipmentMutationInFlight.current = false;
      setEquipmentBusy(false);
    }
  }

  useEffect(() => {
    void load();
    const refreshOnFocus = () => { if (document.visibilityState === 'visible' && !equipmentMutationInFlight.current) void load(); };
    document.addEventListener('visibilitychange', refreshOnFocus);
    window.addEventListener('focus', refreshOnFocus);
    return () => {
      document.removeEventListener('visibilitychange', refreshOnFocus);
      window.removeEventListener('focus', refreshOnFocus);
      loadGate.current.invalidate();
    };
  }, [load]);

  const wornLoadKey = state.status === 'ready' && !state.preview ? 'live' : state.status;
  useEffect(() => {
    if (wornLoadKey !== 'live') return;
    let cancel = false;
    void supabase().rpc('adventurer_get_worn').then(({ data, error }) => {
      if (cancel) return;
      if (error) {
        setCosmeticError(error.message || 'Could not load worn cosmetics.');
        return;
      }
      setCosmeticError('');
      setWornIds(Array.isArray(data) ? data.filter((id): id is string => typeof id === 'string') : []);
    });
    return () => { cancel = true; };
  }, [wornLoadKey]);

  if (role.status === 'loading') return <main className="wrap"><p className="role-loading" role="status">Loading…</p></main>;
  if (role.mode === 'companion') return <CompanionCharacter />;
  if (state.status === 'loading') return <main className="wrap">Loading your character…</main>;
  if (state.status === 'signed-out') {
    return (
      <main className="wrap">
        <div className="eyebrow">LIFE ASCENSION</div>
        <h1>Your adventurer</h1>
        <p className="muted">Sign in to see your level, lifetime XP, and equipment.</p>
        <a className="btn" href={state.loginHref}>Sign in</a>
      </main>
    );
  }
  if (state.status === 'error') {
    return (
      <main className="wrap">
        <div className="eyebrow">LIFE ASCENSION</div>
        <h1>Your adventurer</h1>
        <p className="message" role="status">{state.message}</p>
        <button type="button" className="btn" onClick={() => { setState({ status: 'loading' }); void load(); }}>Try again</button>
      </main>
    );
  }

  const progress = levelFor(state.xp);
  const fraction = levelProgress(state.xp);
  const attributes = attributeEntries(state.stats);
  const wellness = state.wellness;
  const armorMilestone = state.preview ? null : earnedArmorMilestone(state.xp, state.gear);

  return (
    <main className="screen character-screen">
      <h1 className="sr-only">{state.name}</h1><AccountSettings/>
      {state.preview && <p className="preview-banner" role="status">Layout preview with 2 lifetime XP. Sign in to load your character.</p>}
      <section className="character-summary" aria-label="Level and stats">
        <div className="character-stat-row" role="list" aria-label="Stats">
          {attributes.map((attribute) => (
            <div key={attribute.key} className="character-stat" role="listitem" aria-label={attribute.pending ? `${attribute.label}, not set` : `${attribute.label} ${attribute.value}`}>
              <span className="character-stat-label" aria-hidden="true">{attribute.short}</span>
              <span className="character-stat-value" aria-hidden="true">{attribute.value}</span>
            </div>
          ))}
        </div>
        <div className="character-level-line">
          <span className="character-level">Lv {progress.level}</span>
          <div className="xp-track character-xp-track" role="progressbar" aria-valuemin={0} aria-valuemax={progress.xpForNext} aria-valuenow={progress.xpIntoLevel} aria-label={`Level ${progress.level}: ${progress.xpIntoLevel} of ${progress.xpForNext} XP to next level`}><span className="xp-fill" style={{ width: `${fraction * 100}%` }} /></div>
          <span className="character-level-xp" aria-hidden="true">{progress.xpIntoLevel}/{progress.xpForNext}</span>
        </div>
        <p className="character-level-title">{cosmeticTitle(progress.level, 'connor')}</p>
      </section>
      {state.preview && <p className="muted">Equipment below is a visual demo using starter items.</p>}
      {!state.preview && !state.gear && <p className="muted">Equipment unavailable right now. Refresh to retry.</p>}
      <CharacterScreen displayName={state.name} hideSampleStats equipmentMode={state.preview ? 'preview' : state.gear ? 'verified' : 'unverified'} verifiedGear={state.gear} playerLevel={state.preview ? null : levelForVerifiedXp(state.xp)} onEquipItem={(slot, itemId, equip) => { void setItemEquipped(slot, itemId, equip); }} armorBusy={equipmentBusy} />
      {equipmentError && <p className="message" role="status">{equipmentError}</p>}
      {armorMilestone && (
        <p className="muted character-milestone" aria-label="Ashen Hood progress">
          {armorMilestone.status === 'earning' && 'Ashen Hood: earned after 10 quest completions.'}
          {armorMilestone.status === 'owned' && (isSlotUnlocked(progress.level, 'headwear') ? 'Ashen Hood earned. Tap Headwear to equip.' : `Ashen Hood earned. Headwear ${slotLockText('headwear').toLowerCase()}.`)}
          {armorMilestone.status === 'eligible-unconfirmed' && 'Ashen Hood: earned after 10 quest completions. Keep going.'}
          {armorMilestone.status === 'unverified' && 'Ashen Hood status unavailable. Refresh to retry.'}
        </p>
      )}

      <p><Link href="/create-hero">Refine Appearance</Link></p>
      <p><Link href="/life-map">Life Map</Link></p>
      <p><Link href="/golf">Golf mode</Link></p>
      <p>Changes won't affect your progress.</p>
      <AdventurerCosmeticTrack
        level={state.preview && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('cosmeticLook') === '1' ? COSMETIC_LOOK_LEVEL : progress.level}
        wornIds={state.preview && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('cosmeticLook') === '1' ? COSMETIC_LOOK_WORN : wornIds}
        onWornChange={setWornIds}
        readOnly={state.preview && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('cosmeticLook') === '1'}
        label={state.name}
      />
      {cosmeticError && <p className="message" role="status">{cosmeticError}</p>}

      {!state.preview && <RecentQuestStrip />}
      <section className="wellness" id="wellness" aria-labelledby="wellness-heading">
        <h2 id="wellness-heading">Wellness</h2>
        {wellness.connected ? (
          <>
            <div className="wellness-readings" role="list" aria-label={`Latest reading, ${formatWellnessDate(wellness.date)}`}>
              {wellness.sleepHours != null && <div className="wellness-reading" role="listitem"><span>Sleep</span><strong>{formatSleep(wellness.sleepHours)}</strong></div>}
              {wellness.steps != null && <div className="wellness-reading" role="listitem"><span>Steps</span><strong>{formatSteps(wellness.steps)}</strong></div>}
            </div>
            <p className="wellness-date">Apple Health · {formatWellnessDate(wellness.date)}</p>
          </>
        ) : (
          <p className="wellness-empty">{WELLNESS_EMPTY} · <a className="wellness-help" href={WELLNESS_HELP_HREF}>How to connect</a></p>
        )}
      </section>

    </main>
  );
}
