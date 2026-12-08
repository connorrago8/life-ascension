# Two-Heroes Trial handoff

- Branch `chatgpt/two-account-e2e-20261207`, [draft PR #159](https://github.com/connorrago8/life-ascension/pull/159).
- Branch head before this handoff `720f0d9688c04eac89aba30519b2ea9d7721b9c5`. It includes protected Preview harness updates and the tutorial-seen persistence fix from `2471891`.
- At `da03b1d8da0c4bf9de6e56d6ffd7bd89275cd603`, all 909 unit tests and the full disposable PostgreSQL runner passed. The guarded local build, type check, and five fixture Chromium scripts passed earlier in PR #159. These checks did not use hosted logins.
- Hosted results and the exact tested SHA are recorded below.
- Next: use the [Two-Heroes runbook](../../two-account-qa.md) to run `LA_TRIALS=8 npm run qa:two-account` on Sunday, December 13, after 5 AM Chicago time. Record the tested SHA and the recap result here. Keep credentials, share tokens, private data and debug captures out of Git.

## Hosted TEST results (Grok, 2026-12-08)

- Code SHA tested: `3ebce69211962915af1cf2d361ea31af57f09f7f` (head of this branch). Deployment: Vercel Preview `dpl_MH8GRtoMJSU8LPRCweTqniL1CfgX`, `life-ascension-nl4bm4eao-r6r6bsfbkm-9616.vercel.app`, state READY, branch-scoped TEST env (Supabase `njqwwimzrsunheehnnnt`). Production was not touched.
- Accounts: the two disposable bonded TEST accounts (Connor-role and Izzy-role). Harness run with `npm run qa:two-account` equivalents, Chromium at 390×844. Synthetic fixtures only; no credentials, share tokens or private data are recorded here.
- Full nine-trial run on this SHA, then Trial 5 re-run alone after a fixture reset and a harness fix (see below).

| # | Trial | Result |
|---|---|---|
| 1 | Individual XP isolation | PASS |
| 2 | Quest assignment in both directions | PASS |
| 3 | Date proposal, acceptance, decline and rescheduling | PASS (see flake note) |
| 4 | Secret reward visibility and reveal | PASS |
| 5 | Hearts and couple check-in persistence | PASS on re-run (failed once in the full run, harness/fixture cause, see below) |
| 6 | Wardrobe persistence and account isolation | PASS |
| 7 | Life Map persistence and account isolation | PASS |
| 8 | Finance, health, specialist and recap privacy | NOT FULLY RUN. Private routes (Izzy cannot reach finance/health/specialist, no private markers on companion Home or in the recap payload) passed. The weekly recap assertions did not run because `couple_weekly_recap` is only visible on Sundays (`sunday_chicago_5am_previous_7`); today is Tuesday. Re-run on a Sunday (America/Chicago) to cover the recap half. |
| 9 | Journal completion and duplicate XP prevention | PASS |

Result: 7 PASS, 1 PASS after harness fix, 1 partial (Trial 8, date-gated). No app (product) failures remain on this SHA.

### Failures seen along the way (none were app bugs on this SHA)

**Trial 5 (harness bug, fixed locally, not pushed).**
- Steps: Connor opens More > Check in, fills the note, taps Save privately, fills a second note, taps Share with Izzy.
- Expected: one private row, then one shared row visible to Izzy.
- Actual: shared row never appeared; the app answered "Write at least one note."
- Cause: the harness waited for the saved note with `getByText`, but a controlled textarea mirrors its value into text content, so the wait passed before the save finished and the second `fill` was wiped by the first save's reset. Also the "Share with Izzy" button name matched the form button and each saved row (strict-mode violation). Fix: wait on the saved `article` row and scope the share click to `.couple-actions`. Trial 5 passed after that.
- A second Trial 5 failure in an intermediate run ("Izzy XP did not increase") was a fixture artifact: I had reset the heart credit, award and marks but not the idempotent `companion_xp_ledger` source key. After clearing it, the heart and XP assertions passed.

**Trial 3 (one flaky run).** In the first full run: `page.waitForResponse` timeout (15 s) on the Dates tab, before any plan was submitted. It passed when run alone and in the next full run. Likely a missed/early response after Trial 2 left a first-assignment tip over the page. Worth hardening the `hub()` wait.

**Earlier on this branch (fixed before this SHA, for context).** Trial 4 failed because a finished quest did not show Izzy's secret reward (fixed by `3ebce69`); tutorial overlays swallowed clicks (fixed by the tutorial-seen persistence fix plus a `dismissTips` helper in the harness).

### Harness changes incorporated on this branch
1. Trial 5: wait on saved check-in rows, scope the share button to `.couple-actions`.
2. Trial 3: `Day` and `Time` labels include their current value, so use `getByLabel(/^Day/)` and `getByLabel(/^Time/)` inside the Next date card.
3. Trial 2: scope the `Title` input to the Send a quest form.
4. Trial 1: wait for a `quests?select=id,title` response that contains the new title after reload.
5. `hub()` and `xp()`: call `dismissTips` so tutorial cards do not block clicks.
6. `responseFor` and `verifyBond`: retry reading the response body if the page navigated.
7. Optional `LA_VERCEL_SHARE` (Vercel bypass cookie), `LA_DEBUG_DIR` (sanitized diagnostics and screenshots) and `LA_TRIALS` (run a subset).
Trial 1’s reload wait, tutorial dismissal, response retry, and Preview share support were already present. The follow-up applies the remaining selector fixes, reuses response retry in bond preflight, and adds the optional trial subset. The hosted results above still refer to the historically tested SHA.

### Notes
- Trial 8 needs a Sunday run, or a clock-independent test hook, to cover the recap payload.
- Trials that need fixtures (5, 8) expect: a shared couple quest one heart-credit short, and finance/health/specialist markers on the Connor account (synthetic, TEST only).


## Follow-up status (2026-12-08)

- Current branch head and harness fix commit: `395146eaff51ecdf705e5c1cf0dab109d9928c2e`. No hosted Trial 8 result is claimed for this follow-up SHA.
- Run Trial 8 recap on Sunday, December 13, after 5 AM CT with `LA_TRIALS=8`; record the exact tested SHA and recap outcome here. The Sunday-only gate means it cannot be verified before then.
