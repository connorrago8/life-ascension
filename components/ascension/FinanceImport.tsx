'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useCompanionRole } from '../useCompanionRole';
import type { SessionRole } from '../../lib/companionAccess';
import { financeImportVisible } from '../../lib/ascension/financeAccess';
import { gameDayParts } from '../../lib/questStreak';
import { supabase } from '../../lib/supabase';
import type { SyncReport } from '../../lib/finance/monarchSync';
import { NoDataPrompt } from './NoDataPrompt';

type Preview = { rowCount: number; dateStart: string; dateEnd: string; csv: string; importId: string };
type Summary = {
  owner?: boolean;
  week_start?: string;
  week_end?: string;
  row_count?: number;
  categories?: { category: string; spent: string }[];
  merchants?: { merchant: string; spent: string }[];
  checks?: Record<string, { status?: string }>;
};
type TokenRow = { id: string; token_prefix: string; revoked_at: string | null };

type SyncStatus = {
  last_success_at: string | null; inserted: number; updated: number;
  last_error: 'sign_in_required' | 'source_failed' | 'import_failed' | null;
  report: SyncReport | null;
};

const SYNC_ERRORS = {
  sign_in_required: 'Monarch needs sign-in',
  source_failed: 'Monarch could not be reached or returned invalid data',
  import_failed: 'The transaction import did not complete',
};
const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

const CHECK_LABEL: Record<string, string> = {
  payment_posted: 'Confirm a Payment Posted',
  week_spending: "Review This Week's Spending",
  no_spend_day: 'No-Spend Day',
};

export function FinanceImport({ role }: { role?: SessionRole }) {
  const detected = useCompanionRole(role === undefined);
  const mode = role ?? detected.mode;
  const ready = role !== undefined || detected.status === 'ready';
  const [preview, setPreview] = useState<Preview | null>(null);
  const [sync, setSync] = useState<SyncStatus | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [tokens, setTokens] = useState<TokenRow[]>([]);
  const [freshToken, setFreshToken] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const requests = useRef(new Map<string, string>());

  const load = useCallback(async () => {
    const client = supabase();
    const [summaryResult, tokenResult, syncResult] = await Promise.all([
      client.rpc('finance_week_summary'),
      client.from('finance_ingest_tokens_safe').select('id,token_prefix,revoked_at').order('created_at', { ascending: false }).limit(5),
      client.from('finance_monarch_sync_status').select('last_success_at,inserted,updated,last_error,report').maybeSingle(),
    ]);
    setSync(syncResult.error ? null : syncResult.data as SyncStatus | null);
    if (!summaryResult.error && summaryResult.data && typeof summaryResult.data === 'object') {
      setSummary(summaryResult.data as Summary);
    }
    if (!tokenResult.error) setTokens((tokenResult.data ?? []) as TokenRow[]);
  }, []);

  useEffect(() => {
    if (!ready || mode !== 'adventurer') return;
    void load();
  }, [ready, mode, load]);

  if (!ready || !financeImportVisible(mode)) return null;

  async function onFile(file: File | undefined) {
    if (!file || busy) return;
    setBusy(true);
    setMessage('');
    setFreshToken('');
    try {
      const csv = await file.text();
      const response = await fetch('/api/finance/csv/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csv }),
      });
      const payload = await response.json() as { rowCount?: number; dateStart?: string; dateEnd?: string; error?: string };
      if (!response.ok || typeof payload.rowCount !== 'number' || !payload.dateStart || !payload.dateEnd) {
        setPreview(null);
        setMessage(payload.error || 'That file could not be read.');
        return;
      }
      setPreview({ rowCount: payload.rowCount, dateStart: payload.dateStart, dateEnd: payload.dateEnd, csv, importId: crypto.randomUUID() });
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!preview || busy) return;
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/finance/csv/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csv: preview.csv, importId: preview.importId }),
      });
      const payload = await response.json() as { error?: string; inserted?: number; unchanged?: number };
      if (!response.ok) {
        setMessage(payload.error || 'Import did not save.');
        return;
      }
      setMessage(`Imported. ${payload.inserted ?? 0} new, ${payload.unchanged ?? 0} already saved.`);
      setPreview(null);
      window.dispatchEvent(new Event('finance-verified'));
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function tokenAction(action: 'create' | 'rotate' | 'revoke') {
    if (busy) return;
    setBusy(true);
    setMessage('');
    setFreshToken('');
    const rpc = action === 'create' ? 'finance_ingest_token_create' : action === 'rotate' ? 'finance_ingest_token_rotate' : 'finance_ingest_token_revoke';
    try {
      const { data, error } = await supabase().rpc(rpc);
      if (error) { setMessage(error.message); return; }
      const payload = data as { token?: string };
      if (typeof payload?.token === 'string') setFreshToken(payload.token);
      else setMessage(action === 'revoke' ? 'Token revoked.' : 'Token updated.');
      await load();
    } finally {
      setBusy(false);
    }
  }

  const active = tokens.some((token) => !token.revoked_at);
  const reviews = Object.entries(summary?.checks ?? {}).filter(([, check]) => check?.status === 'needs_review');
  const today = gameDayParts(new Date()).date;
  const unknowns = Object.entries(summary?.checks ?? {}).filter(([id, check]) => check?.status === 'unknown' && !dismissed.includes(id));

  function requestId(key: string) {
    const existing = requests.current.get(key);
    if (existing) return existing;
    const created = crypto.randomUUID();
    requests.current.set(key, created);
    return created;
  }

  async function addUnknown(id: string) {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      if (id === 'no_spend_day') {
        const { data, error } = await supabase().rpc('record_no_spend_manual', { p_day: today, p_request_id: requestId(`no-spend:${today}`) });
        if (error) { setMessage(error.message); return; }
        const payload = data as { already?: boolean; xp_awarded?: number };
        setMessage(payload.already ? 'Already recorded. No additional XP.' : `Recorded. +${payload.xp_awarded ?? 0} XP.`);
      } else if (id === 'payment_posted' || id === 'week_spending') {
        const started = await supabase().rpc('start_track_template', { p_track: 'finance', p_template: id, p_request_id: requestId(`start:${id}`) });
        if (started.error) { setMessage(started.error.message); return; }
        const done = await supabase().rpc('complete_track_template', { p_track: 'finance', p_template: id, p_request_id: requestId(`complete:${id}`) });
        if (done.error) { setMessage(done.error.message); return; }
        const payload = done.data as { already?: boolean; xp_awarded?: number };
        setMessage(payload.already ? 'Already recorded. No additional XP.' : `Recorded. +${payload.xp_awarded ?? 0} XP.`);
      }
      window.dispatchEvent(new Event('finance-verified'));
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="finance-import" className="ascension-track" aria-label="Finance import">
      <h2>Import</h2>
      <section aria-label="Monarch sync">
        <h3>Monarch sync</h3>
        <p>{sync?.last_success_at
          ? <>Last success <time dateTime={sync.last_success_at}>{new Date(sync.last_success_at).toLocaleString()}</time>
              {' · '}{sync.inserted} added · {sync.updated} updated</>
          : 'No successful sync yet'}</p>
        {sync?.last_error && <p role="status">{SYNC_ERRORS[sync.last_error]}</p>}
        {sync?.report && <dl>
          <dt>Spending</dt><dd>{dollars.format(sync.report.spending)}</dd>
          <dt>Transfers out</dt><dd>{dollars.format(sync.report.transfersOut)}</dd>
          <dt>Transfers in</dt><dd>{dollars.format(sync.report.transfersIn)}</dd>
          <dt>Card payments</dt><dd>{dollars.format(sync.report.cardPayments)}</dd>
          <dt>Sportsbook deposits</dt><dd>{dollars.format(sync.report.sportsbookDeposits)}</dd>
          <dt>Sportsbook withdrawals</dt><dd>{dollars.format(sync.report.sportsbookWithdrawals)}</dd>
          <dt>Debt balance change</dt><dd>{sync.report.debtChange === null ? 'No balance data' : dollars.format(sync.report.debtChange)}</dd>
        </dl>}
      </section>
      <p className="muted">Upload a Monarch transactions CSV, or send a daily pull to the owner import endpoint. Amounts stay on this page.</p>
      <label>Monarch CSV
        <input className="field" type="file" accept=".csv,text/csv" disabled={busy} onChange={(event) => { void onFile(event.target.files?.[0]); }} />
      </label>
      {preview && (
        <div>
          <p>{preview.rowCount} rows from {preview.dateStart} through {preview.dateEnd}.</p>
          <button type="button" className="btn" disabled={busy} onClick={() => { void confirm(); }}>Confirm import</button>
        </div>
      )}
      <h2>This week</h2>
      {summary?.owner && (
        <>
          <p className="muted">{summary.week_start} through {summary.week_end}. {summary.row_count ?? 0} posted rows.</p>
          <ul className="ascension-summary">
            {(summary.categories ?? []).map((row) => <li key={row.category}><span>{row.category}</span><span>${row.spent}</span></li>)}
          </ul>
          <p className="muted">Top merchants</p>
          <ul className="ascension-summary">
            {(summary.merchants ?? []).map((row) => <li key={row.merchant}><span>{row.merchant}</span><span>${row.spent}</span></li>)}
          </ul>
        </>
      )}
      {reviews.map(([id]) => <p key={id} data-review="needs-review">{CHECK_LABEL[id] ?? id}: Needs review</p>)}
      {unknowns.map(([id]) => (
        <NoDataPrompt
          key={id}
          role={mode}
          day={id === 'no_spend_day' ? today : (summary?.week_start ?? today)}
          busy={busy}
          onAdd={() => { void addUnknown(id); }}
          onDismiss={() => setDismissed((current) => current.includes(id) ? current : [...current, id])}
        />
      ))}
      <h2>Import token</h2>
      <p className="muted">Shown once. The daily pull sends it as a Bearer token. Rotate replaces it.</p>
      {freshToken && <p className="ascension-token" role="status">{freshToken}</p>}
      <button type="button" className="btn" disabled={busy || active} onClick={() => { void tokenAction('create'); }}>Create token</button>
      <button type="button" className="btn ghost" disabled={busy || !active} onClick={() => { void tokenAction('rotate'); }}>Rotate token</button>
      <button type="button" className="btn ghost" disabled={busy || !active} onClick={() => { void tokenAction('revoke'); }}>Revoke token</button>
      {message && <p className="message" role="status">{message}</p>}
    </section>
  );
}
