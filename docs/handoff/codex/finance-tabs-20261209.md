# Finance tabs — 2026-12-09

- Branch: `codex/finance-tabs-20261209`
- Base: `grok/stabilize-20261207` at `c03ba9f`
- Published PR head: `10702a2a6d0d45e1048bf242a68bd2929043587b`
- Draft PR: #166 against `grok/stabilize-20261207`
- Local verification commit: `a93a1c4ea4cccef7f5efe75925f4bafb6a4789f9`

## Change

Organized the Finance page into Payday, Due dates, Import, and Templates tabs. The Payday tab contains the existing payday panel; the Finance specialist and category board hide payday-specific prompts so the payday check appears once. Added the branch to the existing QA-only allowlists used by deployment and Preview metadata checks. No workflow, database, production, or real financial data changes.

## Checks

- `npm test`: 931 passed, 0 failed.
- `npm run lint`: passed (`tsc --noEmit`).
- `npx next build`: passed.
- `git diff --check`: passed.

## Next

PR #166 is open as a draft. Vercel build log for the latest PR head shows the TEST Preview build guard stopped before `next build`: `Supabase public URL and client key are required`. The deployment cannot be browser-tested until branch-scoped TEST public settings exist. Hosted QA needs working branch-scoped TEST Preview public Supabase settings; do not add privileged keys to Preview. Once the deployment is ready, verify all four tabs on a phone-sized viewport and confirm the payday check appears once.
