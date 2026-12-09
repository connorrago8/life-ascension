# Journal port: stabilization

## Candidate

- Branch: `codex/journal-stabilize-20261208`
- Base: `grok/stabilize-20261207` at `c03ba9fd4cf9c13c49e155db45a59d8d9afe53af`
- Journal candidate with protected TEST-preview allowlist: `a76192f8b589259709d1c44e02280ddac849dd65`
- TEST migration: `202612090010_journal_diary.sql`
- Rollback: `supabase/rollbacks/202612090010_journal_diary_down.sql`
- The journal migration precedes photo-reward migrations `202612090020` and `202612090030` on the stacked photo branch.

## Review and checks

- The branch ports the private diary, review/recap, and assignment flows onto the current stabilization head. It does not merge into beta or apply a hosted migration.
- Journal rows have owner-only RLS reads; writes use authenticated RPCs. RPCs scope entries and quest actions to `auth.uid()`, and diary text is not included in partner quest assignments.
- `npm test`: **939 passed, 0 failed**.
- `npm run lint`: **passed**.
- Preview allowlist: only this new journal branch was added; no workflow, auth, or RLS policy was widened.
- No hosted TEST deployment or migration has been verified yet.

## Next

Open a draft PR from this branch to `grok/stabilize-20261207`, then confirm exact-head CI and the TEST preview. After that, stack `codex/photo-rewards-stabilize-20261208` on this branch and port photo rewards.


## Published status (2026-12-08)

- Draft PR #162: `https://github.com/connorrago8/life-ascension/pull/162`, branch head `4802180056b4c28c6cdec90e21f15c80273a2d20`, base `grok/stabilize-20261207` at `c03ba9fd4cf9c13c49e155db45a59d8d9afe53af`.
- Local code verification: 939 unit tests passed, lint passed. GitHub Actions returned no workflow runs for this head.
- Vercel Preview build failed before Next.js because the TEST Preview Supabase public URL and client key are not configured for this branch (`Supabase public URL and client key are required`). Connor or Grok must configure the TEST Preview environment; then rerun checks on the resulting exact head. No hosted signed-in test was run.
- PR remains draft and unmerged.
