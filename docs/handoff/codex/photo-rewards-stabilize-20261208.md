# Photo rewards stabilization port

## Branch and base

- Branch: `codex/photo-rewards-stabilize-20261208`
- Base branch: `codex/journal-stabilize-20261208`
- Base tree: journal port tree `a9964bb25094992b46328ab8155a10368972a5db`, derived from `grok/stabilize-20261207` at `c03ba9fd4cf9c13c49e155db45a59d8d9afe53af`.
- Photo feature source: `grok/photo-rewards-20261208` through `e42d095`; source-specific preview allowlist commit was not ported.
- Candidate code SHA before this handoff entry: `6cfc2f48082d0dc8c7319116d50484bb2e516bdc`.

## Port details

- Added photo rewards, signed URL access, sender management, recipient reveal/history, and reward-state RPC wiring.
- Migration order is journal `202612090010`, photo metadata `202612090020`, reward states `202612090030`; both photo migrations have rollback files.
- Added this branch to the TEST preview protected-branch gates. Updated synthetic tests to accept only the new journal/photo branch names; the old source-branch assertion was removed.
- No workflows, production, or main changes. No real finance data or secrets.

## Verification

- `npm test`: 951 passed, 0 failed.
- `npm run lint` (`tsc --noEmit`): passed before the final test-only allowlist assertion was added.
- `git diff --check`: passed.

## Next

- Publish this exact tree and open a draft PR targeting `codex/journal-stabilize-20261208` (stacked, no merge).
- Confirm exact-head checks and TEST Preview environment readiness. Connor or Grok must configure the Preview TEST environment; no hosted account flow was run here.


## Published status (2026-12-08)

- Draft PR #163: `https://github.com/connorrago8/life-ascension/pull/163`, branch `codex/photo-rewards-stabilize-20261208` stacked on `codex/journal-stabilize-20261208`.
- Published code tree commit: `936d28bd8b3d5b1f5a19a94164b519b85e0b3851` (same tree as local candidate `6cfc2f48082d0dc8c7319116d50484bb2e516bdc`).
- Local verification: 951 unit tests passed, lint passed, and `git diff --check` passed. GitHub Actions returned no workflow runs for this head.
- Vercel Preview build failed before Next.js because the TEST Preview Supabase public URL and client key are not configured for this branch (`Supabase public URL and client key are required`). Connor or Grok must configure the TEST Preview environment; then rerun checks on the resulting exact head. No hosted signed-in test was run.
- PR remains draft and unmerged.

## Stabilization refresh (2026-12-09)

- The journal PR head `a88c954aa1bbb0f68b59cf2f8a2b6253d6a5a45d` already contains stabilization commit `3f670b3` through `c03ba9f`.
- Merged the updated journal branch head into this photo branch with a regular merge commit (no force-push): `bc8e82b9594646b6e5d231b45e5cd146f3b5d289`. This carries the latest journal handoff update and keeps the photo PR stacked on the current journal branch.
- Checks on the refreshed tree: `npm test` **951 passed, 0 failed**; `npm run lint` passed.
- The live Izzy polish share link opened the TEST app, but the observed Together page did not expose the requested Izzy profile card or portrait, and the visible account data did not match the expected 87 XP. No visual acceptance claim is made from that link.
- Next: publish the refreshed photo branch, then recheck Vercel Preview and signed-in photo flows on TEST.
