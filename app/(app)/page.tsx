'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { HomeCharacter } from '../../components/preview/HomeCharacter';
import { homeCharacterModel } from '../../lib/preview/characterRender';
import { appearanceFromLoadout } from '../../lib/preview/appearance';
import { characterGearView, parseAuthenticatedGearSnapshot, type AuthenticatedGearSnapshot } from '../../lib/preview/characterGearView';
import { adventurerName } from '../../lib/attributes';
import { ADVENTURER_CLASS } from '../../lib/character';
import { levelFor, levelProgress } from '../../lib/level';
import { verifiedLifetimeXp } from '../../lib/characterXpProof';
import { supabase } from '../../lib/supabase';
import { CharacterPlaceholder } from '../../components/ascension/CharacterPlaceholder';
import { QuestScheduleBanner } from '../../components/ascension/QuestScheduleBanner';
import { FinanceBriefing } from '../../components/ascension/FinanceBriefing';
import { SundayRecapCard } from '../../components/couple/SundayRecapCard';
import { DailyJournal } from '../../components/home/DailyJournal';
import { PartnerQuestInbox } from '../../components/quests/PartnerQuestInbox';
import { PlanReminders, PlansCard } from '../../components/plans/Plans';
import { ReturnBanner } from '../../components/home/ReturnBanner';
import { useCompanionRole } from '../../components/useCompanionRole';
import { usePersonalSetup } from '../../components/usePersonalSetup';
import CompanionModeHome from './companion/home/page';

type HomeState =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      name: string;
      xp: number;
      gear: AuthenticatedGearSnapshot | null;
      preview: boolean;
    };

const FALLBACK_APPEARANCE = appearanceFromLoadout({ equipmentIds: [] });

/** Home keeps the character and private, explicitly confirmed daily journal. */
export default function Home() {
  const role = useCompanionRole();
  if (role.status === 'loading') return <main className="wrap home-hub" aria-busy="true"><p className="muted" role="status">Loading…</p></main>;
  if (role.mode === 'companion') return <CompanionModeHome />;
  return <AdventurerHome />;
}

function AdventurerHome() {
  const personal = usePersonalSetup();
  const [state, setState] = useState<HomeState>({ status: 'loading' });
  const loadSeq = useRef(0);

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    const commit = (next: HomeState) => { if (seq === loadSeq.current) setState(next); };
    const preview = process.env.NODE_ENV === 'development'
      && typeof window !== 'undefined'
      && new URLSearchParams(window.location.search).get('preview') === '1';
    if (preview) {
      commit({ status: 'ready', name: 'Adventurer', xp: 7, gear: null, preview: true });
      return;
    }
    try {
      const client = supabase();
      const { data: authData, error: authError } = await client.auth.getUser();
      const user = authError ? null : authData.user;
      if (!user) { commit({ status: 'signed-out' }); return; }
      const [xpResult, profileResult, gearResult] = await Promise.all([
        client.rpc('get_lifetime_xp'),
        client.from('profiles').select('display_name').eq('id', user.id).maybeSingle(),
        client.rpc('get_earned_gear'),
      ]);
      const verifiedXp = xpResult.error ? null : verifiedLifetimeXp(xpResult.data);
      if (verifiedXp === null) {
        commit({ status: 'error', message: 'Could not verify lifetime XP. Your quests are unchanged.' });
        return;
      }
      const profile = profileResult.error ? null : (profileResult.data as Record<string, unknown> | null);
      commit({
        status: 'ready',
        name: adventurerName(user.email, profile?.display_name),
        xp: verifiedXp,
        gear: gearResult.error ? null : parseAuthenticatedGearSnapshot(gearResult.data),
        preview: false,
      });
    } catch {
      commit({ status: 'error', message: 'Could not load your adventurer. Your quests are unchanged.' });
    }
  }, []);

  useEffect(() => {
    void load();
    const refresh = () => { if (document.visibilityState === 'visible') void load(); };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
      loadSeq.current += 1;
    };
  }, [load]);

  if (state.status === 'loading') {
    return (
      <main className="wrap home-hub" aria-busy="true">
        <CharacterPlaceholder name="" />
        <p className="muted">Loading your adventurer…</p>
      </main>
    );
  }
  if (state.status === 'signed-out') {
    return (
      <main className="wrap home-hub">
        <ReturnBanner />
        <div className="eyebrow">LIFE ASCENSION</div>
        <h1>Your adventure awaits</h1>
        <p className="muted">Real actions. Real progress. Your private quest journal.</p>
        <a className="btn" href="/login?next=%2F">Sign in</a>
      </main>
    );
  }
  if (state.status === 'error') {
    return (
      <main className="wrap home-hub">
        <div className="eyebrow">LIFE ASCENSION</div>
        <p className="message" role="status">{state.message}</p>
        <button type="button" className="btn ghost" onClick={() => { setState({ status: 'loading' }); void load(); }}>Try again</button>
      </main>
    );
  }

  const progress = levelFor(state.xp);
  const fraction = levelProgress(state.xp);
  const gearView = characterGearView(state.gear ? 'verified' : 'unverified', FALLBACK_APPEARANCE, state.gear);
  const model = homeCharacterModel({ ...gearView.appearance, name: state.name });

  return (
    <main className="wrap home-hub">
      {state.preview && <p className="preview-banner" role="status">Layout preview. Sign in to load your adventurer.</p>}
      <ReturnBanner />
      <PartnerQuestInbox accent="cyan" />
      <PlanReminders accent="cyan" preview={state.preview} onXp={() => void load()} />
      <header className="hub-header">
        <div className="eyebrow">LIFE ASCENSION</div>
        <h1 className="hub-name">{state.name}</h1>
        <p className="hub-class">{ADVENTURER_CLASS}</p>
      </header>

      <section className="hub-stage" aria-label="Your adventurer">
        <div className="hub-stage-glow" aria-hidden="true" />
        <HomeCharacter model={model} idPrefix="hub" beltPreviewStage={gearView.beltStage} />
      </section>

      <section className="hub-level" aria-label="Level and XP">
        <div className="hub-level-row">
          <span className="hub-level-badge">Lv {progress.level}</span>
          <span className="hub-level-xp">{progress.xpIntoLevel} / {progress.xpForNext} XP</span>
        </div>
        <div className="hub-xp-track" role="progressbar" aria-valuemin={0} aria-valuemax={progress.xpForNext} aria-valuenow={progress.xpIntoLevel}
          aria-label={`Level ${progress.level}: ${progress.xpIntoLevel} of ${progress.xpForNext} XP to next level`}>
          <span className="hub-xp-fill" style={{ width: `${fraction * 100}%` }} />
        </div>
        <p className="hub-lifetime muted">{state.xp} lifetime XP</p>
        <p className="hub-next">{progress.xpForNext - progress.xpIntoLevel} XP to the next level</p>
        <Link className="btn ghost hub-upgrades" href="/character">View upgrades & unlocks</Link>
      </section>
      <QuestScheduleBanner />
      <SundayRecapCard viewer="owner" />
      {personal === true && <FinanceBriefing companion={false} />}
      <DailyJournal name={state.name} preview={state.preview} onComplete={() => void load()} />
      <PlansCard accent="cyan" preview={state.preview} />
    </main>
  );
}
