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
- Vercel preview for published commit `052974cad65f127703612a0220c7bbdf63d2ce2a` failed before Next.js compilation: `Blocked preview build: not the protected QA branch`. The branch is now included in the build, browser-bundle, and runtime protected QA allowlists; the resulting deployment must be checked for its next gate.
- No hosted TEST database preview was checked or migration applied. No branch was merged.

## Next step

Verify the next deployment after the QA allowlist change. If Vercel reaches its environment gate, provision the TEST Preview/database settings and rebuild. Apply the additive migration to disposable TEST, run rollback and hosted synthetic checks, and verify owner-only reads, `Data missing` = 0 XP, transaction coverage, corrected imports across the last seven closed game days, repeat-sync idempotency, and that a low reserve creates a zero-XP recovery prompt. Record the successful TEST deployment SHA and results here before requesting review. Beta still requires Connor's explicit approval.
