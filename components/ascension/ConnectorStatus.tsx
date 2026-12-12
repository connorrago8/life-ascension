'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { OURA_AUTO_SYNC_AFTER_MS } from '../../lib/oura/sleep';
import { WHOOP_AUTO_SYNC_AFTER_MS } from '../../lib/whoop/sleep';
import { supabase } from '../../lib/supabase';

export type ConnectorRow = {
  connector: 'oura' | 'whoop' | 'apple_health' | 'monarch';
  label: string;
  connected: boolean;
  can_sync: boolean;
  status: 'ok' | 'error' | 'not_connected' | 'pending';
  last_synced_at: string | null;
  last_attempt_at: string | null;
  error: string | null;
  rewards: 'on' | 'off' | 'shadow' | null;
  activity?: { game_day: string; workouts: number; workout_minutes: number; day_strain: number | null; steps: number | null } | null;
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
  connector_disabled: 'Sleep sync is turned off for this account.',
};
const HOW: Record<ConnectorRow['connector'], string> = {
  oura: 'Reads last night\'s sleep. Asleep by 11 PM earns Lights Out.',
  whoop: 'Reads last night\'s sleep (naps skipped), workouts, day strain and steps. Asleep by 11 PM earns Lights Out. Steps and workouts earn through the shared activity rules.',
  apple_health: 'Sends from your iPhone Shortcut each morning.',
  monarch: 'Sends from the Monarch bridge.',
};

export function formatSyncTime(iso: string | null): string {
  if (!iso) return 'Never';
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return 'Never';
  return new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(date) + ' CT';
}

type Syncable = 'oura' | 'whoop';
const SYNCABLE: Record<Syncable, { label: string; after: number; sync: string; disconnect: string }> = {
  oura: { label: 'Oura', after: OURA_AUTO_SYNC_AFTER_MS, sync: '/api/connectors/oura/sync', disconnect: '/api/connectors/oura/disconnect' },
  whoop: { label: 'WHOOP', after: WHOOP_AUTO_SYNC_AFTER_MS, sync: '/api/connectors/whoop/sync', disconnect: '/api/connectors/whoop/disconnect' },
};

function activityLine(a: NonNullable<ConnectorRow['activity']>): string {
  const parts = [a.workouts + (a.workouts === 1 ? ' workout' : ' workouts')];
  if (a.day_strain !== null && a.day_strain !== undefined) parts.push('strain ' + Number(a.day_strain).toFixed(1));
  parts.push(a.steps === null || a.steps === undefined ? 'no step data' : a.steps.toLocaleString('en-US') + ' steps');
  return parts.join(' · ');
}

export function ConnectorStatus({ only, onSynced }: { only?: ConnectorRow['connector']; onSynced?: () => void }) {
  const [rows, setRows] = useState<ConnectorRow[] | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const autoTried = useRef(false);
  const syncedRef = useRef(onSynced);
  syncedRef.current = onSynced;

  const load = useCallback(async () => {
    const client = supabase();
    const [overview, whoop] = await Promise.all([client.rpc('connector_sync_overview'), client.rpc('whoop_overview')]);
    if (overview.error || !Array.isArray(overview.data)) { setMessage('Sync status could not load.'); return null; }
    const list = [...(overview.data as ConnectorRow[])];
    // WHOOP has its own status function. If it is missing (older database) the row is simply left out.
    const whoopRow = whoop.error ? null : (whoop.data as ConnectorRow | null);
    if (whoopRow && whoopRow.connector === 'whoop') {
      const at = list.findIndex((row) => row.connector === 'oura');
      list.splice(at + 1, 0, whoopRow);
    }
    setRows(list);
    return list;
  }, []);

  const syncSource = useCallback(async (source: Syncable, auto = false) => {
    const label = SYNCABLE[source].label;
    setBusy(source);
    if (!auto) setMessage('Syncing ' + label + '…');
    try {
      const res = await fetch(SYNCABLE[source].sync, { method: 'POST', credentials: 'same-origin' });
      const body = await res.json().catch(() => ({})) as { status?: string; nights?: number; xpAwarded?: number; activityXp?: number; error?: string };
      if (body.status === 'ok') {
        const xp = body.xpAwarded ?? 0;
        const axp = body.activityXp ?? 0;
        const parts = [xp > 0 ? 'Lights Out earned +' + xp + ' XP' : (body.nights ?? 0) + ' night(s) checked'];
        if (axp > 0) parts.push('activity earned +' + axp + ' XP');
        setMessage(label + ' synced. ' + parts.join(', ') + '.');
      } else if (!auto) {
        setMessage(label + ' sync failed. ' + (ERROR_LABEL[body.error ?? ''] ?? ''));
      }
    } catch {
      if (!auto) setMessage(label + ' sync failed.');
    } finally {
      setBusy(null);
      await load();
      syncedRef.current?.();
    }
  }, [load]);

  useEffect(() => {
    void load().then((list) => {
      if (autoTried.current || !list) return;
      autoTried.current = true;
      for (const source of ['oura', 'whoop'] as const) {
        if (only && only !== source) continue;
        const row = list.find((r) => r.connector === source);
        const last = row?.last_attempt_at ? Date.parse(row.last_attempt_at) : 0;
        if (row?.connected && Date.now() - last > SYNCABLE[source].after) void syncSource(source, true);
      }
    });
  }, [load, syncSource, only]);

  const disconnect = async (source: Syncable) => {
    setBusy(source);
    const res = await fetch(SYNCABLE[source].disconnect, { method: 'POST', credentials: 'same-origin' }).catch(() => null);
    setMessage(res?.ok ? SYNCABLE[source].label + ' disconnected. Your history and XP stay.' : 'Could not disconnect.');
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
          {row.connector === 'whoop' && row.connected && row.activity && (
            <p className="muted">Latest day: <span data-testid="activity-whoop">{activityLine(row.activity)}</span></p>
          )}
          {(row.connector === 'oura' || row.connector === 'whoop') && (row.connected ? (
            <p>
              <button type="button" onClick={() => void syncSource(row.connector as Syncable)} disabled={busy !== null}>Sync now</button>
              {!only && <> <button type="button" className="ghost" onClick={() => void disconnect(row.connector as Syncable)} disabled={busy !== null}>Disconnect</button></>}
            </p>
          ) : (
            <p><a className="button" href={'/api/connectors/' + row.connector + '/connect'}>Connect {row.label}</a></p>
          ))}
          {row.connector === 'apple_health' && !only && <p><a href="/settings/apple-health">Apple Health setup</a></p>}
        </div>
      ))}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
