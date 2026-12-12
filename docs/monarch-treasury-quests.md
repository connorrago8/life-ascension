# Monarch direct sync + Treasury money quests

Branch: `grok/monarch-treasury-20261211` (draft PR into main; not merged). TEST only. Built on the Oura branch (291b5cb).

## What it does
- **Connect Monarch** (Settings → Connected apps): the server encrypts a Monarch session token
  (AES-256-GCM, bound to the owner id, purpose `monarch`) and stores it in `private.monarch_connections`.
  The browser and database never see the plaintext token. On TEST, `MONARCH_TEST_FIXTURE=1` uses a synthetic
  connection and synthetic data only.
- **Sync** (on connect, Sync now, or app open when the last attempt is 6+ hours old) pulls ~70 days of
  transactions plus recurring bills, then calls `public.ingest_monarch_sync`. That stores rows through the
  existing importer (`_finance_import`, source `monarch_mcp`), records date/account coverage and bills,
  updates `finance_monarch_sync_status`, and runs the quest evaluator.
- The Monarch row in Connected apps now shows status, last sync, auto-XP mode, Sync now and Disconnect.
- The old bridge/import-token path still works unchanged.

## The 3 quests (auto-tracked, SQL: `public.finance_money_quests_evaluate`)
| Quest | Rule | Period / XP |
|---|---|---|
| Quiet Days | Closed game day (5 AM Chicago) with full Monarch coverage, no pending rows, discretionary spend ≤ `maxDiscretionary` (default 0). Uses `finance_discretionary` minus `excludeCategories`. Skips XP for a day already paid by the old No-Spend Day quest. | per day, 10 XP |
| Payment Guardian | Every synced bill due that day was paid by due date + `graceDays` (Monarch paid flag, or a matching posted payment ≥ minimum in the `matchWindowDays` before). | per due date, 15 XP |
| Subscription Hunter | Recurring charges detected (`finance_detected_subscriptions`: same merchant, ≥ `minCharges`, gaps `minIntervalDays`–`maxIntervalDays`, amounts within `amountTolerancePct`). Owner taps Keep / Cancel / Investigate. Cancelling happens in the other app. | per month (`reviewsPerMonth`, default 1), 10 XP |

- XP goes through `private.finance_treasury_record_result`: once per owner/quest/period, never negative, connector
  mode gate (`disabled`/`shadow` = 0 XP; `active` from the next game day; no row = on). Late data can upgrade a
  miss to a match; a match is never taken back. No randomness, no loot.
- Thresholds and XP are per-owner params in `treasury_quest_defs` (keys `quiet_days`, `payment_guardian`,
  `subscription_hunter`), editable in the existing Treasury tuning UI or with `finance_treasury_save_definition`.
- Owner only: every RPC rejects companion sessions; tables are owner-read RLS.

## Env vars (names only)
- `MONARCH_TOKEN_ENCRYPTION_KEY`: 32 random bytes, base64.
- `MONARCH_TEST_FIXTURE=1` (TEST only): synthetic Monarch. Ignored on Production and on any non-TEST project.

## Going live on production (needs Connor's approval)
1. Set `MONARCH_TOKEN_ENCRYPTION_KEY` on the Vercel Production target.
2. Apply `202612110040_monarch_treasury_quests.sql` to production (after the Oura migration 202612110030).
3. Connor pastes his Monarch session token on Connected apps (live GraphQL client is untested against real Monarch).
4. Flip Connor's `finance` connector mode to `shadow` (data only) or `active` (XP from the next game day).

## Rollback
`supabase/rollbacks/202612110040_monarch_treasury_quests_down.sql`. Keeps transactions, results and XP.

## Known limits
- Live Monarch client (`lib/monarch/server.ts`) uses Monarch's unofficial GraphQL API and has not been run against a real account.
- No background sync without the app open (same as Oura).
