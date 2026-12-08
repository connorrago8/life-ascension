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
