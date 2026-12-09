# Treasury quests implementation handoff

Status: local implementation complete on `codex/treasury-quests-20261208`.

- Tested implementation commit: `b38e746a11a8301e2c033b721568bab2cae1ad18`
- Branch base: `3f670b3` (via the private rules handoff commit)
- Scope: flexible Treasury rule engine, owner settings and audit log, tuning UI, private last-month preview, Monarch sync coverage/snapshots, automated re-evaluation, synthetic unit fixtures, and additive migration/rollback.
- No real balances, account identifiers, merchants, transaction exports, or personal financial records are in this branch.

## Verification

- `npm run lint` — passed (`tsc --noEmit`).
- `npm test` — passed: 943 tests, 0 failures.
- `git diff --check` — passed.
- Treasury unit tests cover every rule type, editable tier behavior, refund netting, missing/pending data, no negative XP, event matching, and late/corrected daily rechecks.
- SQL migration and rollback received static review only. This environment has no `psql`, Supabase CLI, or disposable TEST database connection, so the migration was not applied and RLS/rollback behavior has not been run against PostgreSQL.
- No hosted TEST preview was created or checked. No branch was merged.

## Next step

Provision the protected TEST preview/database settings for this branch, apply the additive migration to disposable TEST, then run rollback and hosted synthetic checks there. Verify owner-only reads, `Data missing` = 0 XP, transaction coverage, corrected imports across the last seven closed game days, repeat-sync idempotency, and that a low reserve creates a zero-XP recovery prompt. Record the TEST deployment SHA and results here before requesting review. Beta still requires Connor's explicit approval.
