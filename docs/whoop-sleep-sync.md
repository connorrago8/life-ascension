# WHOOP sleep + activity sync

Branch: `grok/whoop-sleep-sync-20261211` (PR into main; not merged). TEST only (`njqwwimzrsunheehnnnt`).
Mirrors the Oura connector (`docs/oura-sleep-sync.md`).

## What it does
- **Connect WHOOP** (Settings → Connected apps) runs WHOOP OAuth2 (authorization code, confidential client).
  Tokens are encrypted on the server (AES-256-GCM, bound to `whoop:<owner id>`) and stored in
  `private.whoop_connections`. The browser and the database never see plaintext tokens.
- **Sleep**: reads `GET /developer/v2/activity/sleep` for the last 4 game days. Naps (`nap: true`) and rows
  that are not `SCORED` yet are skipped. Total sleep = light + slow-wave + REM. `start` is the sleep onset.
  `public.ingest_whoop_sleep` picks each game day's sleep (5 AM Chicago boundary). If the first eligible sleep
  starts between `night_start` and `lights_out_deadline` it records **Lights Out** through the existing
  `public.record_lights_out` (same XP, streak and cap). One `health_sleep_ingest` row per night (source `whoop`):
  **whichever source reaches a night first wins** (Oura, Apple Health, manual or WHOOP), so nothing pays twice.
  No negative XP. Mode gate = `private.connector_modes` connector `sleep` (disabled / shadow / active / no row).
- **Activity**: reads `/v2/activity/workout` and `/v2/cycle`.
  - workouts: count and minutes per game day (workouts under `min_workout_minutes`, default 5, are ignored)
  - day strain (0 to 21): from the scored cycle, max per game day
  - steps: **WHOOP does expose steps**: `step_count` on the cycle (added 2026-09-23, covered by `read:cycles`).
    It covers a physiological cycle (wake to wake), not midnight to midnight, and is `null` when WHOOP has no data.
  Stored in `public.whoop_activity_days` for display (values only go up on re-sync).
- **Activity XP** is not paid by this PR. The server forwards each day's `{day, steps, workout_count, workout_minutes}`
  to `public.ingest_activity_days('whoop', ...)`, the shared award path from the Oura activity work (one award per
  owner, game day and kind, so Oura and WHOOP can never both pay; thresholds in `private.activity_config`).
  If that function does not exist in the database yet, WHOOP activity is stored and no XP is paid. Day strain has no
  award rule yet; a `strain_goal` rule would belong in `private.activity_config`.
- **Sync status**: `public.whoop_overview()` returns the WHOOP row (status, last synced, latest activity day). The app
  merges it into the Connected apps list. `connector_sync_overview()` is deliberately not touched.
- Syncs when the app is opened and the last attempt is over 3 hours old, or on **Sync now** (3 API calls per sync).

## Tunable (`private.whoop_config`, one row)
| Column | Default |
|---|---|
| night_start | 17:00 |
| lights_out_deadline | 23:00 |
| min_sleep_minutes | 180 |
| min_sleep_performance | null (off) |
| min_workout_minutes | 5 |

Example: `update private.whoop_config set lights_out_deadline = '23:30';`

## WHOOP API facts (developer.whoop.com, checked Dec 2026)
- Authorize `https://api.prod.whoop.com/oauth/oauth2/auth`, token + refresh `https://api.prod.whoop.com/oauth/oauth2/token`.
- Scopes requested: `offline read:sleep read:workout read:cycles`. `offline` is what returns a refresh token.
- Refresh tokens are single use: the new pair is saved before any data call. If a parallel sync already spent the
  token, the saved pair is reloaded. A 401 on a token believed valid triggers one refresh and one retry.
- Rate limits: 100 requests/minute, 10,000/day. A 429 stops the sync and shows "Too many requests".
- `state` must be at least 8 characters (we send 32). No PKCE parameters (the docs describe the plain code flow).
- Disconnect also calls WHOOP's revoke endpoint (best effort), then deletes the stored tokens.

## Env vars (names only)
- `WHOOP_CLIENT_ID`, `WHOOP_CLIENT_SECRET`: from the WHOOP developer app.
- `WHOOP_REDIRECT_URI` (optional): defaults to `<app origin>/api/connectors/whoop/callback`; must be a redirect URL on the app.
- `WHOOP_TOKEN_ENCRYPTION_KEY` (optional): 32 random bytes, base64. If unset, `OURA_TOKEN_ENCRYPTION_KEY` is used
  (the cipher binds `whoop:` and the owner id, so sharing the key is safe).
- `WHOOP_TEST_FIXTURE=1` (TEST only): synthetic WHOOP data. Ignored on Production and on any non-TEST Supabase project.

## Going live on production (needs Connor's approval)
1. Create the WHOOP developer app (name, privacy URL, redirect URL, 4 scopes).
2. Set the env vars above on the Vercel Production target.
3. Apply `202612110050_whoop_sync.sql` to production. For activity XP, the shared activity migration must be there too.
4. Make sure Connor's `sleep` connector mode is what he wants (`shadow` = data only, `active` = XP from the next game day).

## Rollback
`supabase/rollbacks/202612110050_whoop_sync_down.sql`. It keeps Lights Out rows, activity awards and earned XP.
