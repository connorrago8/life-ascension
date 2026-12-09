'use client';

import { useEffect, useState } from 'react';
import { type FinanceDecision } from '../../lib/ascension/config';
import type { TemplateState } from '../../lib/ascension/templates';
import { financeSpecialist, healthSpecialist, type SpecialistId, type SpecialistRun } from '../../lib/specialists';
import { StarterQuestView } from '../../lib/specialists/view';
import { gameDayParts } from '../../lib/questStreak';
import { supabase } from '../../lib/supabase';

/**
 * Health and Finance starter quests for today. Read-only: it reads the owner's
 * own completion dates and decision codes, runs the pure specialist rules, and
 * shows each quest with its purpose. Completing still goes through the
 * existing Lights Out and payday controls, so XP and exactly-once are unchanged.
 */
export function StarterQuests({ specialist, hidePayday = false }: { specialist: SpecialistId; hidePayday?: boolean }) {
  const [run, setRun] = useState<SpecialistRun | null>(null);

  useEffect(() => {
    let live = true;
    async function load() {
      const client = supabase();
      const { data: auth } = await client.auth.getUser();
      if (!auth.user || !live) return;
      const gameDay = gameDayParts(new Date()).date;
      if (specialist === 'health') {
        const [nights, states] = await Promise.all([
          client.from('health_lights_out').select('game_day').eq('owner_id', auth.user.id),
          client.from('track_template_states').select('template_id,status').eq('owner_id', auth.user.id).eq('track', 'health'),
        ]);
        const followUps: TemplateState[] = ((states.data ?? []) as { template_id: string; status: TemplateState['status'] }[])
          .map((row) => ({ id: row.template_id, status: row.status }));
        const recordedNights = (nights.data ?? []).map((row) => String((row as { game_day: string }).game_day));
        if (live) setRun(healthSpecialist({ gameDay, recordedNights, followUps }));
      } else {
        const [checks, followUps] = await Promise.all([
          client.from('finance_payday_checks').select('payday,decision').eq('owner_id', auth.user.id),
          client.from('finance_followups').select('kind').eq('owner_id', auth.user.id),
        ]);
        if (live) {
          setRun(financeSpecialist({
            gameDay,
            checks: ((checks.data ?? []) as { payday: string; decision: FinanceDecision }[]).map((row) => ({ payday: String(row.payday), decision: row.decision })),
            acceptedFollowUps: ((followUps.data ?? []) as { kind: string }[]).map((row) => row.kind),
          }));
        }
      }
    }
    void load();
    return () => { live = false; };
  }, [specialist]);

  if (!run) return null;
  const visibleRun = hidePayday && specialist === 'finance'
    ? { ...run, assignments: run.assignments.filter((assignment) => !assignment.ruleId.startsWith('finance.payday_')) }
    : run;
  return <StarterQuestView run={visibleRun} />;
}

