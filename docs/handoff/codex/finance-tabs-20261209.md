# Finance tabs — 2026-12-09

- Branch: `codex/finance-tabs-20261209`
- Base: `grok/stabilize-20261207` at `c03ba9f`
- Published PR head: `10702a2a6d0d45e1048bf242a68bd2929043587b`
- Draft PR: #166 against `grok/stabilize-20261207`
- Latest local code commit: `1ef1a32b11797c494afd023d61fd6a2293b91e99`

## Change

Organized the Finance page into Payday, Due dates, Import, and Templates tabs. Payday appears in one place: the dedicated panel. The Finance specialist, category board, and payday template are filtered from the other Finance panes; reusable templates remain available elsewhere. Added the branch to existing TEST QA allowlists. No workflow, database, production, or real financial data changes.

## Checks

- `npm test`: 931 passed, 0 failed.
- `npm run lint`: passed (`tsc --noEmit`).
- `npx next build`: passed.
- `git diff --check`: passed.

## Next

PR #166 is open as a draft. Branch-scoped TEST Preview values for `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_PUBLIC_KEY_SHA256` are configured in Vercel for this branch only; no values are recorded here, and no privileged Preview variables were added. Preview `dpl_EXyoKzzxy9xKoJGBqS3FXeAusvXv` reached READY at head `d3a5637`; hosted navigation confirmed all four tabs work and exposed the duplicate payday template. That duplicate is now fixed in local commit `1ef1a32`; deploy and verify the new head to finish hosted QA.
