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
- `OURA_CLIENT_ID`, `OURA_CLIENT_SECRET`: from an Oura API application created on the new developer portal (developer.ouraring.com). The old cloud.ouraring.com portal no longer creates apps.
- `OURA_TOKEN_ENCRYPTION_KEY`: 32 random bytes, base64.
- `OURA_REDIRECT_URI` (optional): defaults to `<app origin>/api/connectors/oura/callback`. It must be
  listed as a redirect URI on the Oura application.
- `OURA_AUTHORIZE_URL` (optional): OAuth authorize URL. Default `https://developer.ouraring.com/authorize`,
  the universal link Oura documents for new OAuth clients. It redirects to the cloud consent page.
  Legacy value: `https://cloud.ouraring.com/oauth/authorize`.
- `OURA_TOKEN_URL` (optional): token endpoint for the code exchange and refresh. Default
  `https://moi.ouraring.com/oauth/v2/ext/oauth-token`, the endpoint used by apps from the new portal.
  Legacy value: `https://api.ouraring.com/oauth/token`.
- `OURA_TOKEN_FALLBACK_URL` (optional): endpoint tried once when the token endpoint rejects a request
  with 400 or 401. Unset means the other known endpoint (legacy if the default is used). `off` disables it.
  Overrides are accepted only as `https://` URLs on an `ouraring.com` host; anything else is ignored.
- `OURA_TEST_FIXTURE=1` (TEST only): synthetic Oura data. Ignored on Production and on any
  non-TEST Supabase project.

## New developer portal (Dec 11, 2026)
- Oura's authentication docs (cloud.ouraring.com/docs/authentication) list
  `https://developer.ouraring.com/authorize` as the authorization URL "for new OAuth clients", but still
  name only `https://api.ouraring.com/oauth/token` as the token URL.
- Integrations report that apps created on developer.ouraring.com are issued by Oura's newer
  authorization server and are rejected by the legacy token endpoint: refresh fails with 400, and the
  first code exchange can fail with 401. Setting the token endpoint to
  `https://moi.ouraring.com/oauth/v2/ext/oauth-token` fixes both (Home Assistant Oura integration
  issue #71, fixed in v2.8.7; mcp-oura 0.4.0 notes; HealthLog docs). The endpoint is undocumented but
  live: a bogus request gets an OAuth2 `invalid_client` response (checked Dec 11, 2026).
- The connector therefore defaults to the new-portal endpoints and retries the other known token
  endpoint once on a 400/401, for both the code exchange and refresh. A successful exchange is never
  retried, so single-use codes and refresh tokens are not spent twice.
- Scopes: `daily` is "Daily summaries of sleep, activity and readiness" and covers both
  `/v2/usercollection/sleep` and `/v2/usercollection/daily_sleep`. No other scope is needed. The user
  can untick a scope on the consent screen; a missing scope shows up as a 403 on sync.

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
