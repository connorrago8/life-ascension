# Core Habits (TEST)

Branch: `grok/core-habits-20261212` (draft PR into main; not merged). TEST only (njqwwimzrsunheehnnnt). Never applied to production.

Seven habits from the "high-ROI habits" post, built as tiered quests on the Quests board (section **Core habits**, under the category sections).
Connor only: nothing here is shared with Izzy, shown on her screens, or counted in couple XP.

## How a habit climbs
Mirrors the Health specialist stages (`lib/specialists/health.ts`) and the character level curve (`lib/level.ts`).
- A **period** is a game week (Mon 05:00 Chicago) or, for Savings, a calendar month. A **slot** is one game day (Savings: the month).
- A slot qualifies when its value reaches the tier amount. A period is **met** at the tier goal of qualifying slots.
- **Tier** = the better of (a) the all-time best run of met periods (tier 2 after 2 in a row, 3 after 4, 4 after 8; Savings 1/2/4/6 months) and
  (b) the habit's own level (the character curve on the XP that habit earned: levels 3 / 5 / 8). A tier never goes down; a miss only resets the current run.
- A tier-up applies from the next period, so the goal never moves mid-week.
- XP is paid once per slot (first `goal` slots of a period) plus a bonus when the period is met. Never negative, no streak multiplier, no randomness.
  XP goes through quests, quest_instances and xp_ledger (same path as golf and Treasury), so lifetime XP and levels pick it up.

## Tiers (all numbers live in `lib/habits/config.ts`)
| Habit | Cadence | Tier 1 (start) | Last tier (full target) | XP per slot / period bonus (tier 1 to last) |
|---|---|---|---|---|
| Exercise | week | 10 min on 3 days | 30 min on 6 days (4 tiers: 10/15/20/30 min on 3/4/5/6 days) | 0 / 6, 8, 10, 14 |
| Sleep | week | 6.5 h on 4 nights | 7 to 9 h on 6 nights (6.5 h/4, 7 h/4, 7 h/5, 7 h/6) | 2, 2, 3, 3 / 4, 6, 8, 10 |
| Reading | week | 10 pages on 3 days | 50 pages on 6 days = about a book (10/3, 20/4, 35/5, 50/6) | 2, 2, 3, 3 / 4, 6, 8, 12 |
| New skill | week | practice once | practice 3 times (1, 2, 3 sessions) | 3 / 3, 5, 8 |
| Friends | week | see a friend once | 3 times (1, 2, 3) | 4 / 3, 5, 8 |
| Gratitude | week | 1 line on 3 nights | 3 lines on 6 nights (1/3, 1/5, 3/5, 3/6) | 2, 2, 3, 3 / 3, 5, 7, 10 |
| Savings | month | any amount (1%) | 20% of income (1, 5, 10, 15, 20%) | 5, 6, 8, 10, 12 / 0 |

Only whole numbers are stored (minutes, pages, lines, sessions, hangouts, percent of income). No dollar amounts, merchants or accounts.

## Overlap audit and decisions
Audited: main (Oura sleep sync, Monarch Treasury quests, Move 20 / Lights Out / Money move / Izzy moment / Clean day levers, couple quests, journal),
and the open drafts #173 WHOOP, #174 Oura activity, #175 Golf, #180 Journal + plans.

| Habit | Already covered by | Decision |
|---|---|---|
| Exercise | **Move 20** daily lever quest (10 XP), **#175 golf round** (10 XP), **#174** move award (8 XP), **#173** WHOOP workouts | Kept as the tier ladder, but it pays no per-day XP, only the weekly bonus. Move 20, golf, Oura/WHOOP activity and manual logs all count as evidence for the day. The day value is the best of the sources, never added, so one workout cannot pay twice. |
| Sleep | **Lights Out** (bedtime by 11 PM, 5 to 10 XP, Oura/WHOOP/Apple Health) | Different measure (hours asleep vs bedtime). Kept, with small per-night XP. Reads total sleep from `oura_sleep_days` (and `whoop_sleep_days` once #173 lands). Does not touch Lights Out. |
| Reading | none | New. |
| New skill | none (golf is a skill Connor already practices) | New. Golf is deliberately not counted, because the habit is a *new* skill. Manual or journal log only. |
| Friends | Izzy moment lever (partner only) | New, separate: friends, not Izzy. Manual or journal log. |
| Gratitude | couple quest "Exchange One Specific Thank-You" (with Izzy, weekly) | Different: a solo nightly line. Connor-only. Manual or journal log. |
| Savings | Monarch Treasury: Quiet Days, Payment Guardian, Subscription Hunter; payday check; Money move | None measures savings rate, so it is new. Auto from Monarch rows when connected (percent only), manual log until then. |

Double-XP guards: exactly one function writes XP (`private.core_habit_apply`); slot value = greatest(manual, auto), never the sum; a slot pays once; a period bonus pays once.
Exercise has no per-day XP, so Move 20, golf and the #174 move award cannot double with it. Sleep and Lights Out reward different things (hours vs bedtime), by design.

## Auto-tracking hooks (`public.core_habits_evaluate()`, runs when the board opens, idempotent)
- Exercise: Move 20 tick or completed Move 20 quest (20 min), saved golf round (60 min, tunable), `activity_days` (#174) and `whoop_activity_days` (#173). Optional tables are read only if they exist, so this applies on main alone.
- Sleep: `oura_sleep_days` and `whoop_sleep_days` total minutes. Respects the `sleep` connector mode (disabled/shadow = ignored).
- Savings: this month's synced Monarch rows: percent = savings-category transfers / income categories (patterns in `private.core_habit_settings`, tunable; **untested against real Monarch data**). Respects the `finance` connector mode. Stores only the percent.
- Reading, skill, friends, gratitude: one-tap logs (`core_habits_log`, source `manual`). Source `journal` is accepted so #180's journal parser can feed them later with the same RPC; nothing reads journal text here.

## Files
- `lib/habits/config.ts` the one tunable config. `node scripts/habits-config-sql.mjs` prints the matching SQL; `--retune` prints idempotent upserts for a live database. A test fails if the migration seed drifts.
- `lib/habits/progress.ts`, `view.ts`, `api.ts` pure rules and wording. `components/habits/CoreHabits.tsx` and `app/habits.css` the board section.
- `supabase/migrations/202612120020_core_habits.sql`, rollback `supabase/rollbacks/202612120020_core_habits_down.sql` (keeps XP already earned).
- `tests/coreHabits.test.mjs` and `tests/sql/core_habits_smoke.sql` (one transaction, rolls back, synthetic users).

## Going live (needs Connor's approval)
1. Apply the migration to production after the Oura (0030) and Monarch (0040) migrations. Hooks for #173/#174/#175 turn on by themselves when those tables exist.
2. Merge the PR. Nothing else to configure.

## Open questions
- Should Sleep (hours) stay next to Lights Out (bedtime), or fold into one sleep quest?
- Is 50 pages x 6 days the right "book a week", and 6 of 7 days for the top tier of the daily habits?
- A yearly "skill learned" milestone is not built; the habit tracks weekly practice only.
