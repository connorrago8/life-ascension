# Treasury quests implementation handoff

Status: local implementation complete on `codex/treasury-quests-20261208`.

- Tested source commit: `128233428d11847a97336e0681d3a80f7c71412b` (its exact source tree was published as `fa70ce69d66586a67e6a8946021a9683ada98d2e`).
- Branch base: `3f670b3` (via the private rules handoff commit)
- Scope: flexible Treasury rule engine, owner settings and audit log, tuning UI, private last-month preview, Monarch sync coverage/snapshots, automated re-evaluation, synthetic unit fixtures, and additive migration/rollback.
- No real balances, account identifiers, merchants, transaction exports, or personal financial records are in this branch.

## Verification

- `npm run lint` — passed (`tsc --noEmit`).
- `npm test` — passed: 943 tests, 0 failures.
- `git diff --check` — passed.
- `npx next build` — passed: optimized Next.js production build, page generation, and traces completed. It emitted one existing unrelated Autoprefixer warning in `app/preview/preview.css` about `end` alignment.
- Treasury unit tests cover every rule type, editable tier behavior, refund netting, missing/pending data, no negative XP, event matching, and late/corrected daily rechecks.
- SQL migration and rollback received static review only. This environment has no `psql`, Supabase CLI, or disposable TEST database connection, so the migration was not applied and RLS/rollback behavior has not been run against PostgreSQL.
- Vercel preview for published commit `052974cad65f127703612a0220c7bbdf63d2ce2a` first failed before Next.js compilation: `Blocked preview build: not the protected QA branch`. The branch is now included in the build, browser-bundle, and runtime protected QA allowlists.
- The next preview, commit `fa70ce69d66586a67e6a8946021a9683ada98d2e`, passed the protected-branch gate and stopped at `Supabase public URL and client key are required`. Next.js compilation did not start on Vercel. The same source also passed `npx next build` locally.
- The three public TEST settings are now configured for this branch's Preview scope, copied from the existing journal TEST Preview after verifying its TEST URL and public-key fingerprint. No values are stored in GitHub; no service-role key or Production environment was used.
- No hosted TEST database preview was checked or migration applied. No branch was merged.

## Next step

Check the next deployment after the branch-scoped TEST settings were added. If it builds, apply the additive migration to disposable TEST, run rollback and hosted synthetic checks, and verify owner-only reads, `Data missing` = 0 XP, transaction coverage, corrected imports across the last seven closed game days, repeat-sync idempotency, and that a low reserve creates a zero-XP recovery prompt. Record the successful TEST deployment SHA and results here before requesting review. Beta still requires Connor's explicit approval.
