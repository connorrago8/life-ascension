'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KIND_ACTS, type KindAct, type KindnessState } from '../../../../lib/kindness';
import { PRIVATE_TRIGGERS, type KindnessTrigger, type PrivateKindnessState } from '../../../../lib/kindnessPrivate';
import { supabase } from '../../../../lib/supabase';

export default function PrivateKindnessPage() {
  const [state, setState] = useState<PrivateKindnessState | null>(null);
  const [acts, setActs] = useState<KindAct[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [selected, setSelected] = useState<Partial<Record<KindnessTrigger, KindAct>>>({});
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    const current = ++generation.current;
    const { data: privateData, error } = await supabase().rpc('kindness_private_state');
    if (current !== generation.current) return;
    if (error) { setState(null); setActs([]); setMessage('Private settings are available only to the owner.'); return; }
    const { data: shared, error: sharedError } = await supabase().rpc('kindness_state');
    if (current !== generation.current) return;
    if (sharedError) { setMessage('Could not load the agreement.'); return; }
    const agreement = (shared as KindnessState).agreement;
    setActs(agreement?.accepted ? agreement.acts : []);
    setState(privateData as PrivateKindnessState);
  }, []);
  useEffect(() => {
    void refresh();
    const { data: { subscription } } = supabase().auth.onAuthStateChange(() => {
      generation.current++;
      setState(null); setActs([]); setSelected({}); setMessage('');
      setTimeout(() => void refresh(), 0);
    });
    return () => { generation.current++; subscription.unsubscribe(); };
  }, [refresh]);

  async function action(rpc: string, args: Record<string, unknown>) {
    setBusy(true); setMessage('');
    try {
      const { error } = await supabase().rpc(rpc, args);
      if (error) { setMessage('Could not save this change. Try again.'); return; }
      setMessage('Saved.'); await refresh();
    } finally { setBusy(false); }
  }

  return (
    <main className="wrap">
      <Link href="/izzy">‹ Together</Link>
      <h1>Private kindness settings</h1>
      <p className="muted">Only you can see these reasons. Your partner receives the agreed act, never the trigger. New rules start tomorrow. No points are taken away.</p>
      {!state && <p className="muted">Private settings unavailable or loading.</p>}
      {state && !acts.length && <p>Agree on kind acts together before enabling a rule.</p>}
      {state && acts.length > 0 && PRIVATE_TRIGGERS.map(trigger => {
        const rule = state.rules.find(r => r.trigger === trigger.key);
        const act = selected[trigger.key] ?? (rule && acts.includes(rule.act) ? rule.act : acts.includes(trigger.defaultAct) ? trigger.defaultAct : acts[0]);
        return (
          <section className="panel" key={trigger.key}>
            <h2>{trigger.title}</h2>
            <p className="muted">{trigger.description}</p>
            <p>{rule?.active ? 'Enabled' : 'Off'}</p>
            <label htmlFor={`act-${trigger.key}`}>Kind act</label>
            <select className="field" id={`act-${trigger.key}`} value={act} disabled={busy}
              onChange={e => setSelected(prev => ({ ...prev, [trigger.key]: e.target.value as KindAct }))}>
              {acts.map(key => <option key={key} value={key}>{KIND_ACTS[key].label}</option>)}
            </select>
            <button className="btn" type="button" disabled={busy || (rule?.active && rule.act === act)}
              onClick={() => void action('kindness_set_rule', { p_trigger: trigger.key, p_act: act, p_enabled: true })}>{rule?.active ? 'Save rule' : 'Enable rule'}</button>
            {rule?.active && <button className="btn ghost" type="button" disabled={busy}
              onClick={() => void action('kindness_set_rule', { p_trigger: trigger.key, p_act: null, p_enabled: false })}>Turn off</button>}
          </section>
        );
      })}
      {state && state.chores.length > 0 && <section className="panel">
        <h2>Confirm a missed chore</h2>
        <p className="muted">Select only chores you know were actually missed. This creates an agreed kind act, not a quest penalty.</p>
        {state.chores.map(chore => <div className="companion-quest" key={chore.id}>
          <strong>{chore.title}</strong><p className="muted">{chore.day}</p>
          <button type="button" className="btn ghost" disabled={busy}
            onClick={() => void action('kindness_confirm_chore', { p_instance: chore.id })}>Confirm missed</button>
        </div>)}
      </section>}
      {message && <p className="message" role="status">{message}</p>}
    </main>
  );
}
