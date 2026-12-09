# Two-Heroes Trial

Run the Playwright harness against an operator-approved immutable Vercel TEST
deployment containing the app revision being tested. The deployment must use
Supabase project `njqwwimzrsunheehnnnt`, with the reviewed TEST migrations already
applied. The harness uses the public app and normal password sessions. It does
not need a service-role key or a database password. An operator must arrange the
matching TEST deployment through the approved preview workflow.

## Accounts and environment

Use two fresh, disposable TEST accounts with an active bond between them.
Connor must be the inviter and Izzy the companion. Use these as the display
names, complete any onboarding or tutorial, and acknowledge pending cosmetic
reveals before the run. Do not run against real accounts, production, or shared
TEST fixtures other people rely on. Run one harness at a time per pair.

Set these in your secure environment settings:

| Variable | Value |
| --- | --- |
| `LA_BASE_URL` | Exact immutable HTTPS TEST deployment origin, with no path or query |
| `LA_DISPOSABLE_TEST_ACCOUNTS` | `yes`, after confirming both accounts are disposable |
| `LA_CONNOR_EMAIL`, `LA_CONNOR_PASSWORD` | TEST inviter credentials |
| `LA_IZZY_EMAIL`, `LA_IZZY_PASSWORD` | TEST companion credentials |
| `LA_SHARED_HEART_QUEST` | Exact title of a disposable shared quest both can complete today |
| `LA_FINANCE_FIXTURE` | Synthetic merchant name visible in Connor’s current-week finance summary |
| `LA_HEALTH_FIXTURE` | Synthetic marker in Connor’s current game-day sleep note |
| `LA_SPECIALIST_FIXTURE` | Synthetic marker in an active private specialist memory for Connor |
| `CHROMIUM_PATH` | Optional path to a compatible installed Chromium |

For Trial 3, start with no earlier agreed date occupying the Next date card.
Use the America/Chicago game timezone. Trial 5 needs the bond one shared
credit short of a heart, below the cap, with no credit yet today. The app
earns hearts through shared completion, so the trial marks the two halves
and checks the shared credit and heart count. Trial 6 needs an unlocked,
unworn Ashen Hood for Connor and an owned, unworn item in a free slot for Izzy.
If running Trial 8 outside the actual weekly recap window, the harness checks
the private routes and closed response, then reports the overall trial as
`NOT RUN`. Provision a visible recap for both TEST accounts to complete it.

The suite leaves synthetic quest completions, XP, date history, and reward
history on the disposable pair. It attempts to restore the selected gear and
Life Map mission and removes its check-ins on success. Reprovision the
disposable fixtures for another full run. Keep Playwright protocol logging,
traces, screenshots, and saved browser state disabled for this hosted suite.

## Run

Set `LA_TRIALS=8` to run only the Sunday recap and privacy trial. Comma-separated lists are supported. Excluded trials appear as `NOT RUN` and do not affect the exit code.

```sh
npm ci
npx playwright install chromium  # omit when using CHROMIUM_PATH
npm test
npm run qa:two-account
```

The harness prints one status per trial. Exit code 0 means every trial passed.
Exit code 1 indicates a trial failure. Exit code 2 means configuration or a
prerequisite prevented at least one trial from running. For failures it
reports the source location without printing Playwright diagnostics that
could contain credentials or private fixture values.

## Disposable Cloud TEST

The combined integration can also run the harness against the app at
`http://127.0.0.1:3000`. This exact origin uses the same-origin synthetic TEST
gateway and still requires `LA_DISPOSABLE_TEST_ACCOUNTS=yes`. Keep the app's
database and Storage bound to loopback. The original immutable Vercel TEST
origin check still applies to hosted runs.

The combined branch retains the Monarch migration at `202612080070`, moves the
idempotent companion-state update to `202612080075`, and moves the Quiet Days
migration to `202612090140` so the Journal Diary retains `202612090010`.
The corresponding rollback files use the same new versions. A database
previously used with an individual branch needs its recorded migration versions
reconciled against the actual schema before an upgrade. In the disposable
Quiet Days database, the previously applied Quiet Days schema was retained.
