# Weekly chore co-op board

One shared board per linked couple. Open it from **More → Chore board** or the **Chore board** button on the Together page (`/chores`).

## How it works
- Each week has one set of chore slots (name, area, frequency, XP). Frequency is how many slots a chore gets that week.
- Either person taps **Claim** (it is theirs until they **Let go**) or **Done**. A claimed chore can only be finished by the person who holds it.
- XP goes only to the person who finished the chore, on their own ledger. Connor: `xp_ledger` (a completed "Chore: …" quest in the home domain, fixed amount). Izzy: `companion_xp_ledger` (reason `chore`). Nothing is shared: no XP, levels, streaks or rewards.
- When every chore is done, each person who finished at least one gets a small personal bonus, once per person per week (`chore_week_bonuses` primary key). Izzy's bonus is reason `chore_clear`.
- The board resets Monday 05:00 America/Chicago (the app's game-day boundary). New rows are made the first time anyone opens or acts on a new week. Last week's rows stay for history.
- No penalties: unfinished chores cost nothing, a finished chore cannot be undone, and nothing is random.

## Tuning (TEST, no deploy)
```sql
update private.chore_config set clear_bonus_xp = 20;          -- 0 turns the bonus off
update private.chore_catalog set xp = 8 where key = 'mop_kitchen';
update private.chore_catalog set active = false where key = 'dust_surfaces';  -- from next week's board
```
A board that already exists for the week is not rebuilt when the catalog changes; chore XP is read live when a chore is finished.

## Files
- `supabase/migrations/20261211220000_chore_board.sql`, rollback `supabase/rollbacks/20261211220000_chore_board_down.sql` (the rollback also removes the chore XP it paid).
- `lib/chores/` (week maths and board helpers), `components/chores/`, `app/(app)/chores/page.tsx`, `app/chores.css`.
- Tests: `tests/choreBoard.test.mjs`, `tests/sql/chore_board_smoke.sql` (TEST only, rolls back).
