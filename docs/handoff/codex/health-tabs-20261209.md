# Health tabs cleanup

## Branch

- Branch: `codex/health-tabs-20261209`
- Base: `grok/stabilize-20261207` at `c03ba9fd4cf9c13c49e155db45a59d8d9afe53af` (includes the requested `3f670b3` stabilization changes).
- Locally tested code commit: `39459fe450eef176d33f614735c30108635420ac`.
- Published code commit, same tree: `32e87d52a16e747e7ae657df3e5a70c190d7d833`.

## Changes

- Split Health into Sleep, Nutrition, and Follow-ups tabs.
- Kept sleep tracking and private sleep/recovery notes together; put Apple Health nutrition, Nutrition Diary, and the optional meal log under Nutrition.
- Moved starter quests, follow-up templates, and Health category quests into Follow-ups.
- Replaced multiple unknown-night prompts with one `X days missing · Add` action. It fills the oldest unknown night through the same idempotent `record_lights_out` RPC.
- Added this branch only to the existing TEST Preview allowlists; no workflow, auth, RLS, main, beta, or production changes.

## Verification

- `npm test`: **929 passed, 0 failed**.
- `npm run lint`: passed.
- `npx next build`: passed; only the existing Autoprefixer warning in `app/preview/preview.css` appeared.
- `npm run build`: stopped at the deployment guard because local `VERCEL_ENV` is unset. No TEST Preview environment values are available in this workspace.
- `git diff --check`: passed.

## Published status

- Draft PR #164: `https://github.com/connorrago8/life-ascension/pull/164`, targeting `grok/stabilize-20261207`.
- The initial connector-created source commit `32e87d52a16e747e7ae657df3e5a70c190d7d833` had a truncated `app/style.css`. The full stylesheet was restored in `7f3b2bc2c50b7a256ddc13dcd0638272c6c8799a`; its tree matches the locally tested code commit exactly.
- Current Preview-checked head: `7f3b2bc2c50b7a256ddc13dcd0638272c6c8799a`.
- Vercel deployment `dpl_95zvhG9jZ2PJoevdjDzJUUu8QdYC` failed before Next.js with the first build error: `Supabase public URL and client key are required`.
- No authenticated hosted UI check was possible because the TEST Preview deployment is blocked before build.

## Next

- Grok/Connor needs to configure branch-scoped TEST Preview public Supabase settings. The build guard requires `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_PUBLIC_KEY_SHA256`; no values belong in GitHub. Then check the phone-size tab flow on the exact deployed SHA.
