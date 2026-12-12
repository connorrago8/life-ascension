# Handoff: grok/consolidated-20261211

Date: 2026-12-11 (America/Chicago)
Owner of this handoff: Grok (game master)
Base for PR: `beta/crypt-intro-exit-accessibility-20261029` (draft PR only; do not merge without Connor's approval)

## What this branch is

The 10 draft PRs were **already merged together** by Codex on `codex/combined-test-20261209`
(merge commits a1b7a53 … 9e61678 plus integration fix d2e0e1d) and carried forward on
`codex/life-ascension-playtest` / `codex/connector-award-modes` (both at
`1a3e48be2428916bc2b3bd963c604d68efc0fbf7`, 2026-12-10 10:11 PM CT).
Rather than redo the merges, this branch starts from `1a3e48b` and adds one test-harness fix
plus this handoff.

Verified (`git merge-base --is-ancestor`) that every PR head is contained:

| PR | Branch | Head |
|----|--------|------|
| #159 | chatgpt/two-account-e2e-20261207 | f81173a |
| #161 | codex/gambling-free-practice-20261208 | 0f7843b |
| #162 | codex/journal-stabilize-20261208 | a88c954 |
| #163 | codex/photo-rewards-stabilize-20261208 | d299045 |
| #164 | codex/health-tabs-20261209 | c0f900d |
| #165 | codex/private-checkins-20261208 | fac8813 |
| #166 | codex/finance-tabs-20261209 | e1ebab2 |
| #167 | codex/kindness-ious-20261208 | 8b79065 |
| #168 | codex/date-planner-polish-20261208 | ee9f832 |
| #169 | codex/together-more-20261209 | 61658fd |

Also included (from the combined branch): Treasury quest evaluators (synthetic only),
Quiet Days TEST playtest, reward quest identity, connector award modes (owner-gated auto XP).

All 10 PRs share the common ancestor `ee1ffc1` (round-2 stabilize), which sits on top of beta.

## Conflicts

No new merges were needed here, so no new conflicts. Codex's integration commit d2e0e1d
"Resolve combined TEST integration, migrations, and acceptance harness" holds the original
conflict resolutions.

## Fix added on this branch

- `tests/deployment-env.test.mjs`: the vm sandbox that evaluates `lib/supabaseRuntimeConfig.ts`
  had no `require`, so 4 runtime-config tests failed after `playtestDeployment.mjs` was imported.
  The sandbox now gets a `require` that returns only `../lib/playtestDeployment.mjs` and throws on
  anything else. Test-only change; no app or auth logic changed.

## Results (local, Node 24, 2026-12-11)

- `npm ci`: ok
- `npm run lint` (tsc --noEmit): pass, 0 errors
- `npm test`: 1017 tests, 1017 pass, 0 fail (was 1013/4 before the fix)
- `next build`: compiled, 56/56 static pages (one CSS warning in app/preview/preview.css)
- `npm run build` full script: the pre-build env guard stops locally because no Supabase env is
  set, by design. Not run on a hosted Preview (preview env setup declined for now).

## TEST Supabase (njqwwimzrsunheehnnnt)

- Every migration file in this branch is already applied on TEST (some under different
  recorded names, e.g. `treasury_quests_202612090010`, `monarch_sync_status_pr160`). Nothing new applied.
- Read-only check: all 20 new public tables exist with RLS on (journal_*, kindness_*, treasury_*,
  finance_gambling_practice, finance_practice_coverage, finance_monarch_sync_status,
  finance_treasury_sync_coverage, finance_account_snapshots, couple_date_events,
  companion_reward_photo_trash).
- TEST has 2 migrations that are not in the repo: `synthetic_bridge_scheduler_extensions`,
  `run_two_synthetic_bridge_samples_test_only`.
- No browser smoke (no Preview deployment for this branch name; the hosted TEST Preview is pinned to
  `codex/life-ascension-playtest` via `lib/playtestDeployment.mjs`).

## Production readiness (NOT approved; production untouched)

1. Reconcile the production migration history first (standing rule: no `db push` to prod until done).
2. TEST recorded names/versions differ from repo filenames; don't use TEST history as the prod template.
3. TEST-only migrations that must NOT go to prod as-is: `202612090140_quiet_days_test.sql`,
   `20261209142437_hosted_quiet_days_playtest.sql`, `20261209143150_evaluate_quiet_days_playtest.sql`
   (the last drops `private.quiet_days_playtest_writer`). Move them out of the prod path or guard them.
4. Prod candidates (additive, need review + backup): 202612070080 … 202612080075, treasury_quests,
   gambling_free_practice, journal_diary, reward_photos, reward_states, private_checkin_responses,
   kindness_ious, date_planner_polish, reward_quest_identity, connector_award_modes.
5. Back up progression tables before any prod migration.
6. Connector auto-rewards stay off in prod until Connor opts in.

## Next steps

1. Connor phone-tests on the hosted TEST playtest (`codex/life-ascension-playtest`), both accounts.
2. Run trial 8 (#159) on Sun Dec 13 after 5 AM CT.
3. Ask Connor before anything touches beta or production.

## Update 2026-12-11 ~9:05 AM CT (launch attempt)

Connor approved production at 8:54 AM CT. Launch stopped at step A/C (audit), before any prod change.

- Added `docs/launch/prod-migration-manifest.md` (84 ordered files, flags, stop reasons) and
  `docs/launch/backup-and-rollback.md`.
- Prod audit (read-only): 8 recorded migrations (last 2026-10-27), 7 public tables, 1 auth user,
  Vercel prod on main @ ddd9918. 84 repo migrations pending; 11 contain top-level drop/rename/
  delete/update (on tables created inside the sequence); history names differ (core, a prod-only
  revoke_client_truncate migration).
- Prod backup taken privately on the box (not in git); counts matched live: quests 11,
  quest_instances 41, quest_events 10, xp_ledger 10, quest_progress 0, profiles 0, api_keys 2.
- No prod migrations applied. No deploy. main untouched.
- `connector_award_modes` needs `create schema if not exists private;` on prod (the schema is
  created only by an excluded TEST-only migration).
- Production build also needs `SUPABASE_PUBLIC_KEY_SHA256` + prod anon key on the Production
  target (not verified).

### Not done: "fix a wrong accomplishment" (spec only)

- Table `quest_completion_voids(id, owner_id, instance_id unique, reason text 1..280,
  voided_at, unvoided_at)`; RLS owner_id = auth.uid() for select; writes via RPC only.
- RPC `void_quest_completion(instance_id, reason)`: checks the instance's owner is auth.uid()
  (never the partner's), marks the void, excludes that entry's xp_ledger rows from totals
  (filter, never delete; never negative XP, never below the pre-entry total).
- RPC `unvoid_quest_completion(instance_id)`: restores it; both actions audited with timestamp.
- Rollback file drops the RPCs and the table. Tests: owner-only, partner denied, idempotent,
  XP total floor, un-void restores the original total.

## Update 2026-12-11 ~9:25 AM CT (production launch)

Connor re-approved production ("Go for prod I trust you", "Whatever you need").

- Rehearsal (local Postgres 17 on the box): prod schema rebuilt from repo core..0007 + the prod
  revoke statement; catalog diff vs prod = identical. Backup rows loaded. TEST-order sequence of
  128 migrations: 128/128 PASS; rows preserved; schema matches TEST minus TEST-only objects.
- Production: same 128 applied one at a time via the Supabase connector, all succeeded.
  Counts after: quests 11, quest_instances 41, quest_events 10, xp_ledger 10 (10 XP), api_keys 2.
  `private.connector_modes` = disabled (sleep, finance) for every existing user.
- Repo additions: `supabase/migrations/202612110010_launch_private_schema.sql`,
  `202612110020_launch_treasury_gate.sql`, `tests/sql/rehearsal/platform_stubs.sql`,
  `docs/launch/prod-apply-sequence.md`.
- Launch PR: #170 into main (merge commit).
- Rollback: Vercel promote `dpl_3JNbi7rZkrcFYRiUwpEZCUBcF8NS`; private data backup on the box.
- Izzy has no production account yet; she signs up on production.
- "Fix a wrong accomplishment" remains spec only (see above).

## Update 2026-12-11 ~7:00 PM CT (Oura sleep sync, TEST only)

- Branch `grok/oura-sleep-sync-20261211`, draft PR into main. See `docs/oura-sleep-sync.md`.
- TEST migration applied: `oura_sleep_sync_202612110030` (file `202612110030_oura_sleep_sync.sql`).
- Verified on TEST: SQL smoke (rolled back), and the real app (local Next.js against TEST, synthetic
  Oura fixture) for Connect, auto sync, Sync now, Health receipt, Disconnect, Izzy isolation.
- Production untouched. Prod needs the Oura app, env vars, the migration and an opt-in mode flip.

## Update 2026-12-11 ~7:50 PM CT (Monarch + Treasury money quests, TEST only)

- Branch `grok/monarch-treasury-20261211` (from Oura 291b5cb), draft PR into main. See `docs/monarch-treasury-quests.md`.
- TEST migration applied: `monarch_treasury_quests_202612110040` (file `202612110040_monarch_treasury_quests.sql`, down file in rollbacks).
- Verified on TEST: SQL smoke (rolled back), real app (local Next.js against TEST, synthetic Monarch fixture): connect, XP, idempotent re-sync,
  Finance money quests panel, Subscription Hunter review, Izzy isolation, disabled/shadow modes give 0 XP.
- Production untouched.
