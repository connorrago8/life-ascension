# Oura sleep sync + connector sync status

Branch: `grok/oura-sleep-sync-20261211` (draft PR into main; not merged). TEST only.

## What it does
- **Connect Oura** (Settings → Connected apps) runs Oura OAuth2 (authorization code + PKCE, scope `daily`).
  Oura deprecated Personal Access Tokens at the end of 2025, so OAuth2 is the only supported method.
- Tokens are encrypted on the server (AES-256-GCM, bound to the owner id) and stored in
  `private.oura_connections`. The browser and the database never see plaintext tokens.
- **Sync** reads `/v2/usercollection/sleep` and `/v2/usercollection/daily_sleep` for the last 4 days.
  It runs when the app is opened and the last attempt is over 3 hours old, or on **Sync now**.
- `public.ingest_oura_sleep` picks each game day's main sleep (5 AM Chicago boundary). If the first
  eligible sleep starts between night_start and lights_out_deadline, it records **Lights Out**
  through the existing `public.record_lights_out` (same XP, streak and cap). It writes one
  `health_sleep_ingest` row per night (source `oura`), so re-syncs, the Apple Health Shortcut and the
  manual button can never pay a night twice. No negative XP.
- Mode gate reuses `private.connector_modes` connector `sleep` (disabled / shadow / active / no row),
  exactly like the Apple Health path. Production rows are `disabled`, so prod Oura sync stays off
  until Connor opts in.
- **Sync status** (`public.connector_sync_overview`): Oura, Apple Health and Monarch with status
  (ok / error / not connected / waiting), last synced time (CT) and Sync now where the server can
  pull (Oura). Apple Health and Monarch push from the phone / bridge, so they show status only.
  Monarch is hidden from a companion session.

## Tunable thresholds (`private.oura_sleep_config`, one row)
| Column | Default |
|---|---|
| night_start | 17:00 |
| lights_out_deadline | 23:00 |
| min_sleep_minutes | 180 |
| credit_types | {long_sleep} |
| min_sleep_score | null (off) |

Example: `update private.oura_sleep_config set lights_out_deadline = '23:30';`

## Env vars (names only)
- `OURA_CLIENT_ID`, `OURA_CLIENT_SECRET`: from an Oura API application (cloud.ouraring.com/oauth/applications).
- `OURA_TOKEN_ENCRYPTION_KEY`: 32 random bytes, base64.
- `OURA_REDIRECT_URI` (optional): defaults to `<app origin>/api/connectors/oura/callback`. It must be
  listed as a redirect URI on the Oura application.
- `OURA_TEST_FIXTURE=1` (TEST only): synthetic Oura data. Ignored on Production and on any
  non-TEST Supabase project.

## Going live on production (needs Connor's approval)
1. Create the Oura API application and add the redirect URI.
2. Set the env vars above on the Vercel Production target.
3. Apply `202612110030_oura_sleep_sync.sql` to production.
4. Flip Connor's `sleep` connector mode to `shadow` (data only) or `active` (XP from the next game day).

## Rollback
`supabase/rollbacks/202612110030_oura_sleep_sync_down.sql`. It keeps Lights Out rows and earned XP.

## Not in this PR
- Background sync with no app open (cron or Oura webhooks). Needs a service-role path, which is
  allowed only on Production by design.
