# Gambling-free practice handoff

This branch implements one scheduled practice day per Chicago week. It does not enable the full-week quest or the six-month ramp. The Finance page schedules the next full Chicago calendar day because the existing transaction import stores statement dates without transaction times. Calendar days can vary at daylight saving transitions.

Finance evaluates a closed practice day against existing imported transactions. A posted sportsbook deposit or gambling purchase shows Activity found and offers a private recovery prompt with no XP penalty. A withdrawal or refund does not cancel a deposit. Missing coverage shows Data missing. A candidate still awaiting posting or classification shows Pending verification. A verified clean day uses the standard personal completion receipt and awards XP once per owner and practice week.

The coverage table accepts evidence from a trusted reconciler with server-side access. Only record coverage after all designated funding accounts for that owner and statement day have been reconciled. Record it after the day closes and after the settled transaction import has committed. The current Monarch sender and CSV import do not supply this evidence by themselves. For hosted TEST, seed only synthetic coverage with a disposable owner. Use a separate companion and solo account to confirm the owner result is private.

## Next hosted check

Apply migration `202612080110_gambling_free_practice.sql` to TEST through the reviewed migration process. For a disposable owner, create a closed practice-day fixture and exercise missing coverage, pending deposit, posted deposit plus withdrawal, and a clean covered day. Use separate owners or practice weeks to keep an earned result out of later scenarios. Confirm the XP ledger changes once on the clean fixture. The rollback removes practice and coverage state while retaining quest and XP history.

## Verification

Implementation SHA `92ed6ff464ecc598f81e5f9007d49a135d253bd0`. All 926 unit tests passed. A guarded Preview build with synthetic environment and local font fixtures passed. On disposable PostgreSQL 16, the synthetic practice smoke passed before and after rollback and reapply. It verifies missing coverage, a pending deposit, a posted deposit with an offsetting withdrawal, one lifetime XP award, replay after practice-state removal, and companion and solo isolation. Hosted TEST remains unrun.


## Vercel Preview build failure (2026-12-08)

- Deployment `dpl_Aqpba2c8iL6QngWkgVvzPchnkMbp`, code SHA `cb6bebe9d74fb405103ba4e60bbf8061118a4b8c`.
- First actionable error: `Supabase public URL and client key are required`.
- Failing step: `npm run build` exited in `node scripts/verify-deployment-env.mjs`, before `next build` started.
- The deployment log contains no secret values. A metadata-only Vercel lookup found no variables scoped to `codex/gambling-free-practice-20261208`; therefore the branch has no exact-branch Preview entries for `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, or `SUPABASE_PUBLIC_KEY_SHA256`. The guard needs the URL and public key, then requires the fingerprint pin to verify their project pairing.
- The Vercel install-script and npm config messages were warnings; they were not the build-stopping error.
- Hosted gameplay checks were not run. The synthetic PostgreSQL check passed separately; no hosted result is claimed.


## Hosted TEST verification (2026-12-08)

- Exact Preview deployment `dpl_8zGQ2PoSQ3JtD4s2AEwNpTs5AbbZ` is READY for app commit `803a5c2f1638709ae3a9c354ffddc75637d438e6`.
- Signed in to the Preview TEST account and opened Finance. The first practice RPC returned 404 because TEST did not yet have `finance_gambling_practice_check`; this was a database migration gap, not a build failure.
- Applied `202612080110_gambling_free_practice.sql` to the confirmed `life-ascension-restore-test` Supabase project. The Preview then returned the normal ready state: “Choose a practice day without sportsbook deposits or gambling purchases.”
- Ran `tests/sql/gambling_practice_smoke.sql` against hosted TEST with synthetic owners and transactions in a rolled-back transaction. It passed: missing coverage returned `data_missing` with no XP; a deposit plus an offsetting withdrawal returned `activity_found` with no XP; a verified clean day awarded XP once, and a repeat awarded zero.
- Verified rollback cleanup: 0 synthetic users, practices, coverage rows, or transactions remain. No current user finance/quest records were changed.
- Next: review PR #161. No merge or beta promotion was performed.
