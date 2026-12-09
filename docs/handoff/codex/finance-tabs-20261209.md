# Finance tabs — 2026-12-09

- Branch: `codex/finance-tabs-20261209`
- Base: `grok/stabilize-20261207` at `c03ba9f`
- Code commit: `a93a1c4ea4cccef7f5efe75925f4bafb6a4789f9`

## Change

Organized the Finance page into Payday, Due dates, Import, and Templates tabs. The Payday tab contains the existing payday panel; the Finance specialist and category board hide payday-specific prompts so the payday check appears once. Added the branch to the existing QA-only allowlists used by deployment and Preview metadata checks. No workflow, database, production, or real financial data changes.

## Checks

- `npm test`: 931 passed, 0 failed.
- `npm run lint`: passed (`tsc --noEmit`).
- `npx next build`: passed.
- `git diff --check`: passed.

## Next

Open a draft PR against `grok/stabilize-20261207`. Hosted QA still needs branch-scoped TEST Preview public Supabase settings; do not add privileged keys to Preview. Once settings exist, verify all four tabs on a phone-sized viewport and confirm the payday check appears once.
