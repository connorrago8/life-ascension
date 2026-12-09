# Together > More cleanup

- Branch: `codex/together-more-20261209`
- Base: `grok/stabilize-20261207` at `c03ba9f`
- Scope: grouped the existing Together > More content into Partner, Activity, and Plans & rewards sections. Kept the primary Quests, Dates, Goals, and More navigation unchanged. Added the branch to the protected QA preview allowlists.
- Checks: `npm test` (928 passed); `npm run lint` passed; `npm run build` passed with a synthetic local TEST Supabase configuration; `git diff --check` passed. The build emitted the existing autoprefixer warning in `app/preview/preview.css`.
- Preview: not visually checked in a hosted authenticated session.
- Next: create a draft PR against `grok/stabilize-20261207`, configure the protected QA Preview environment, and inspect the Together > More tabs on a phone-sized viewport.
