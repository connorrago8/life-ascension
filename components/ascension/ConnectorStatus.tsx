'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { OURA_AUTO_SYNC_AFTER_MS } from '../../lib/oura/sleep';
import { MONARCH_AUTO_SYNC_AFTER_MS } from '../../lib/monarch/sync';
import { supabase } from '../../lib/supabase';

export type ConnectorRow = {
  connector: 'oura' | 'apple_health' | 'monarch';
  label: string;
  connected: boolean;
  can_sync: boolean;
  status: 'ok' | 'error' | 'not_connected' | 'pending';
  last_synced_at: string | null;
  last_attempt_at: string | null;
  error: string | null;
  rewards: 'on' | 'off' | 'shadow' | null;
  direct?: boolean;
};

const STATUS_LABEL: Record<ConnectorRow['status'], string> = {
  ok: 'OK', error: 'Error', not_connected: 'Not connected', pending: 'Waiting for first sync',
};
const ERROR_LABEL: Record<string, string> = {
  not_configured: 'Not set up on this server yet.',
  sign_in_required: 'Reconnect needed.',
  source_failed: 'The app could not be reached.',
  rate_limited: 'Too many requests. Try again later.',
  import_failed: 'Could not save the data.',
  connector_disabled: 'Sync is turned off for this account.',
  not_connected: 'Not connected.',
  forbidden: 'Only the account owner can connect Monarch.',
  invalid_token: 'That Monarch token does not look right.',
};
const HOW: Record<ConnectorRow['connector'], string> = {
  oura: 'Reads last night\'s sleep and your steps. Asleep by 11 PM earns Lights Out; steps and active minutes earn small daily XP.',
  apple_health: 'Sends from your iPhone Shortcut each morning.',
  monarch: 'Reads Monarch transactions and bills. Auto-tracks Quiet Days, Payment Guardian and Subscription Hunter.',
};

export function formatSyncTime(iso: string | null): string {
  if (!iso) return 'Never';
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return 'Never';
  return new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(date) + ' CT';
}

export function ConnectorStatus({ only, onSynced }: { only?: ConnectorRow['connector']; onSynced?: () => void }) {
  const [rows, setRows] = useState<ConnectorRow[] | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const autoTried = useRef(false);
  const syncedRef = useRef(onSynced);
  syncedRef.current = onSynced;

  const load = useCallback(async () => {
    const { data, error } = await supabase().rpc('connector_sync_overview');
    if (error || !Array.isArray(data)) { setMessage('Sync status could not load.'); return null; }
    const list = data as ConnectorRow[];
    setRows(list);
    return list;
  }, []);

  const syncOura = useCallback(async (auto = false) => {
    setBusy('oura');
    if (!auto) setMessage('Syncing Oura…');
    try {
      const res = await fetch('/api/connectors/oura/sync', { method: 'POST', credentials: 'same-origin' });
      const body = await res.json().catch(() => ({})) as { status?: string; nights?: number; xpAwarded?: number; error?: string; activity?: { status?: string; xpAwarded?: number } };
      if (body.status === 'ok') {
        const xp = body.xpAwarded ?? 0;
        const act = body.activity?.status === 'ok' ? body.activity.xpAwarded ?? 0 : 0;
        const parts = [xp > 0 ? 'Lights Out +' + xp + ' XP' : '', act > 0 ? 'Activity +' + act + ' XP' : ''].filter(Boolean);
        setMessage(parts.length ? 'Oura synced. ' + parts.join(', ') + '.' : 'Oura synced. ' + (body.nights ?? 0) + ' night(s) checked.');
      } else if (!auto) {
        setMessage('Oura sync failed. ' + (ERROR_LABEL[body.error ?? ''] ?? ''));
      }
    } catch {
      if (!auto) setMessage('Oura sync failed.');
    } finally {
      setBusy(null);
      await load();
      syncedRef.current?.();
    }
  }, [load]);

  const syncMonarch = useCallback(async (auto = false) => {
    setBusy('monarch');
    if (!auto) setMessage('Syncing Monarch…');
    try {
      const res = await fetch('/api/connectors/monarch/sync', { method: 'POST', credentials: 'same-origin' });
      const body = await res.json().catch(() => ({})) as { status?: string; xpAwarded?: number; error?: string };
      if (body.status === 'ok') {
        const xp = body.xpAwarded ?? 0;
        setMessage(xp > 0 ? 'Monarch synced. Money quests earned +' + xp + ' XP.' : 'Monarch synced. No new money quest XP.');
      } else if (!auto) {
        setMessage('Monarch sync failed. ' + (ERROR_LABEL[body.error ?? ''] ?? ''));
      }
    } catch {
      if (!auto) setMessage('Monarch sync failed.');
    } finally {
      setBusy(null);
      await load();
      syncedRef.current?.();
    }
  }, [load]);

  const connectMonarch = async (token?: string) => {
    setBusy('monarch');
    setMessage('Connecting Monarch…');
    try {
      const res = await fetch('/api/connectors/monarch/connect', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(token ? { token } : {}),
      });
      const body = await res.json().catch(() => ({})) as { connected?: boolean; error?: string; sync?: { status?: string; xpAwarded?: number; error?: string } };
      if (body.connected) {
        const xp = body.sync?.xpAwarded ?? 0;
        setMessage(body.sync?.status === 'ok' ? 'Monarch connected.' + (xp > 0 ? ' Money quests earned +' + xp + ' XP.' : '') : 'Monarch connected, first sync failed. ' + (ERROR_LABEL[body.sync?.error ?? ''] ?? ''));
      } else {
        setMessage('Could not connect Monarch. ' + (ERROR_LABEL[body.error ?? ''] ?? ''));
      }
    } catch {
      setMessage('Could not connect Monarch.');
    } finally {
      setBusy(null);
      await load();
      syncedRef.current?.();
    }
  };

  const disconnectMonarch = async () => {
    setBusy('monarch');
    const res = await fetch('/api/connectors/monarch/disconnect', { method: 'POST', credentials: 'same-origin' }).catch(() => null);
    setMessage(res?.ok ? 'Monarch disconnected. Your history and XP stay.' : 'Could not disconnect.');
    setBusy(null);
    await load();
  };

  useEffect(() => {
    void load().then((list) => {
      if (autoTried.current || !list) return;
      autoTried.current = true;
      const oura = list.find((row) => row.connector === 'oura');
      const last = oura?.last_attempt_at ? Date.parse(oura.last_attempt_at) : 0;
      if (oura?.connected && Date.now() - last > OURA_AUTO_SYNC_AFTER_MS) void syncOura(true);
      const monarch = list.find((row) => row.connector === 'monarch');
      const lastM = monarch?.last_attempt_at ? Date.parse(monarch.last_attempt_at) : 0;
      if (monarch?.direct && Date.now() - lastM > MONARCH_AUTO_SYNC_AFTER_MS) void syncMonarch(true);
    });
  }, [load, syncOura, syncMonarch]);

  const disconnect = async () => {
    setBusy('oura');
    const res = await fetch('/api/connectors/oura/disconnect', { method: 'POST', credentials: 'same-origin' }).catch(() => null);
    setMessage(res?.ok ? 'Oura disconnected. Your sleep history and XP stay.' : 'Could not disconnect.');
    setBusy(null);
    await load();
  };

  const visible = (rows ?? []).filter((row) => !only || row.connector === only);
  return (
    <section className="panel" aria-label="Connector sync status" data-testid="connector-status">
      {!only && <h2>Sync status</h2>}
      {rows === null && !message && <p className="muted">Loading…</p>}
      {visible.map((row) => (
        <div key={row.connector} className="connector-row" data-connector={row.connector} data-status={row.status}>
          <p>
            <strong>{row.label}</strong> · <span data-testid={'status-' + row.connector}>{STATUS_LABEL[row.status] ?? row.status}</span>
          </p>
          <p className="muted">
            Last synced: <span data-testid={'synced-' + row.connector}>{formatSyncTime(row.last_synced_at)}</span>
            {row.status === 'error' && row.error ? ' · ' + (ERROR_LABEL[row.error] ?? 'Sync failed.') : ''}
          </p>
          {!only && <p className="muted">{HOW[row.connector]}{row.rewards === 'off' ? ' Auto XP is off for now.' : row.rewards === 'shadow' ? ' Saving data, auto XP not on yet.' : ''}</p>}
          {row.connector === 'oura' && (row.connected ? (
            <p>
              <button type="button" onClick={() => void syncOura()} disabled={busy !== null}>Sync now</button>
              {!only && <> <button type="button" className="ghost" onClick={() => void disconnect()} disabled={busy !== null}>Disconnect</button></>}
            </p>
          ) : (
            <p><a className="button" href="/api/connectors/oura/connect">Connect Oura</a></p>
          ))}
          {row.connector === 'apple_health' && !only && <p><a href="/settings/apple-health">Apple Health setup</a></p>}
          {row.connector === 'monarch' && (row.direct ? (
            <p>
              <button type="button" onClick={() => void syncMonarch()} disabled={busy !== null}>Sync Monarch now</button>
              {!only && <> <button type="button" className="ghost" onClick={() => void disconnectMonarch()} disabled={busy !== null}>Disconnect Monarch</button></>}
            </p>
          ) : !only && <MonarchConnect busy={busy !== null} onConnect={connectMonarch} />)}
        </div>
      ))}
      {message && <p role="status">{message}</p>}
    </section>
  );
}

function MonarchConnect({ busy, onConnect }: { busy: boolean; onConnect: (token?: string) => Promise<void> }) {
  const [token, setToken] = useState('');
  return (
    <form onSubmit={(e) => { e.preventDefault(); void onConnect(token.trim() || undefined); setToken(''); }}>
      <label className="muted" htmlFor="monarch-token">Monarch session token (stays on the server, encrypted)</label>
      <input id="monarch-token" className="field" type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} />
      <p><button type="submit" disabled={busy}>Connect Monarch</button></p>
    </form>
  );
}
