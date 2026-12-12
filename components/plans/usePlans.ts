'use client';

import { useCallback, useEffect, useState } from 'react';
import { loadPlans, PLANS_CHANGED, type PlansState } from '../../lib/plans/api';

/** Own plans plus the partner's shared plans. Reloads when any plan card announces a change. */
export function usePlans(enabled = true) {
  const [state, setState] = useState<PlansState | null>(null);
  const [failed, setFailed] = useState(false);
  const reload = useCallback(async () => {
    const result = await loadPlans();
    if (!result.ok) { setFailed(true); return; }
    setFailed(false); setState(result.data);
  }, []);
  useEffect(() => {
    if (!enabled) return;
    void reload();
    const on = () => void reload();
    window.addEventListener(PLANS_CHANGED, on);
    return () => window.removeEventListener(PLANS_CHANGED, on);
  }, [enabled, reload]);
  return { state, failed, reload };
}
