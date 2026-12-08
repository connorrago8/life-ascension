# Monarch sync handoff

- Branch `codex/monarch-sync-20261208`, [draft PR #160](https://github.com/connorrago8/life-ascension/pull/160).
- Branch head before this handoff `f771ed01b900ec76b6e077789e4e124dce68427a`. The tested implementation was `829704a68df51506aa84c8831dda1840da3b4a95`; the intervening Treasury handoff changes were documentation only.
- Local passes: 916 unit tests, guarded Preview build and bundle scan, cron authorization and disabled-mode check, and the disposable PostgreSQL smoke for repeats, pending-to-posted updates, account privacy, and preservation of the last good result.
- Hosted TEST results remain unreported. Use the [runbook](../../monarch-sync.md) for the five checks: repeat imports, pending-to-posted update, Izzy privacy, solo privacy, and failure preserving the last good result.
- Next: record the hosted results here. For any failure, include the tested SHA, expected behavior, and a sanitized error or reproduction. Fix and rerun on this branch.
- Use synthetic data and disposable TEST accounts. Credentials and real financial data stay out of handoff files. See the [Treasury handoff](../../treasury-handoff.md) for follow-on work.

## Hosted TEST results (Grok, 2026-12-08)

- Tested code: `829704a68df51506aa84c8831dda1840da3b4a95` (later branch commits are documentation only).
- Deployments (Vercel Preview, Supabase TEST `njqwwimzrsunheehnnnt`, synthetic fixture only):
  - `pending`: `dpl_2P3yQSDFu7JYNx2ik2iqgB39wwJW`
  - `posted`: `dpl_3wyhyeXacvPS9K9H3ubhuigrZAZc`
  - `sign_in_required`: `dpl_B6JBEtLHP52CShJdE7mU6wfJBbxv`
- Accounts: disposable TEST accounts (owner, bonded companion Izzy, solo). The owner finance import token was created through the documented `finance_ingest_token_create` RPC.

| Check | Result | Evidence |
|---|---|---|
| Repeat imports | PASS | Two manual cron calls with the same synthetic batch: 200 and 200. SQL on TEST: 1 synthetic row. |
| Pending to posted | PASS | Fixture `posted`, one call: 200. SQL: still 1 row, now `pending=false`, same `created_at`. Status: 0 added, 1 updated. |
| Bad or missing cron secret | PASS | No header, wrong secret, and `nope`: all 401 `{"error":"Unauthorized"}`. |
| Sync status on Finance page | PASS | Owner (390x844): "Last success ... · 0 added · 1 updated", report, "No balance data"; after `sign_in_required`, also "Monarch needs sign-in". |
| Companion (Izzy) privacy | PASS | UI: `/finance` redirects her to `/`, no sync section. API/RLS as Izzy: 0 owner transactions, 0 sync status rows; `record_finance_monarch_sync` 403. |
| Solo privacy | PASS | UI: own `/finance` shows "No successful sync yet". API/RLS as solo: 0 owner transactions, 0 sync status rows; RPC 403. |
| Failed sync preserves last success | PASS | Fixture `sign_in_required`: cron 502 `{"status":"sign_in_required"}`. Before/after identical: `last_success_at` 15:52:29 UTC (9:52:29 AM CT), 0 added / 1 updated, report preserved, row still posted. Only `last_attempt_at` and `last_error` changed. |
| No amounts or credentials in logs/responses | PASS | Cron response is only `{"status":...}`; no `console` calls in the new route/sender; Vercel preview runtime logs empty. |

- Not run: the `source_failed` fixture. It takes the same error path as `sign_in_required` with a different error class.
- Anon reads of the sync status table and transactions: 401. Anon `record_finance_monarch_sync` with a bad token hash: 403.

### Migration
- Applied to TEST only: `supabase/migrations/202612080070_monarch_sync_status.sql` (new table `finance_monarch_sync_status` with RLS, new function `record_finance_monarch_sync`, grant execute on existing `finance_caller_is_companion()` to `authenticated`).
- The PR has no rollback file. Suggest adding one. A rollback would drop `public.record_finance_monarch_sync(text,timestamptz,text,integer,integer,jsonb)`, drop `public.finance_monarch_sync_status`, and revoke execute on `public.finance_caller_is_companion()` from `authenticated`.

### Design notes
- `record_finance_monarch_sync` is granted to `anon`, so the finance import token hash is the only credential protecting writes to sync status. The function checks the hash and rejects invalid/revoked tokens.
- Each successful sync overwrites the counts, so two runs of the same batch leave the status showing "0 added · 0 updated".

### Left in place for re-runs
- Branch-scoped Preview env vars for `codex/monarch-sync-20261208` (TEST Supabase URL/anon key/pin, cron secret, finance import token, fixture flag).
- The disposable owner import token (prefix `la_fin_91ea23efc` only) is still active.
- The fixture flag is currently `sign_in_required`, so every Preview for this branch builds with that fixture (crons do not run on Preview).
- Cleanup: the synthetic transaction row and the synthetic sync status row were deleted from TEST.

Next: add the rollback file, decide on the two design notes, and re-run `source_failed` if wanted.
