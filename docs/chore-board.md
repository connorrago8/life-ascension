# Weekly chore co-op board

One shared board per linked couple. Open it from **More → Chore board** or the **Chore board** button on the Together page (`/chores`).

## How it works
- Each week has one set of chore slots (name, area, frequency, XP). Frequency is how many slots a chore gets that week.
- Either person taps **Claim** (it is theirs until they **Let go**) or **Done**. A claimed chore can only be finished by the person who holds it.
- XP goes only to the person who finished the chore, on their own ledger. Connor: `xp_ledger` (a completed "Chore: …" quest in the home domain, fixed amount). Izzy: `companion_xp_ledger` (reasons `chore`, `chore_room`, `chore_tag`, `chore_clear`). Nothing is shared: no XP, levels, streaks or rewards.
- The board resets Monday 05:00 America/Chicago (the app's game-day boundary). New rows are made the first time anyone opens or acts on a new week. Last week's rows stay for history.
- No penalties and nothing random. Unfinished chores cost nothing.

## Round 2: the fun layer
- **Room map.** Each room is a glowing tile with a small drawing. Its pips are colored by who finished each chore (Connor cyan, Izzy magenta). A room glows gold when every chore in it is done.
- **Weekly progress ring** with the count in the middle.
- **Room cleared:** +3 XP to each person who finished at least one chore in that room, once per room per week.
- **Tag team:** +2 XP to each of you when you both finish a chore on the same game day (5 AM to 5 AM), once per day.
- **Whole board cleared:** the round-1 bonus (+15 XP each helper, once per week).
- **Co-op streak flame:** consecutive weeks the whole board was cleared. Display only; it pays nothing and is not a personal streak.
- **Thank-you hearts:** tap ♡ on a chore your partner finished. No XP, just a note on their row.
- **Friendly recap:** "Connor did 6, Izzy did 7", with last week underneath. No winner or loser.
- **Undo:** the person who finished a chore can undo it on the same game day. It takes back only their own XP for that chore and any bonuses that chore triggered for them. The partner's XP is never touched. Redoing the chore pays again.
- **Sparkle / confetti** when you finish a chore, clear a room or clear the board. With reduced motion on, it is a still star instead.

## Tuning (TEST, no deploy)
```sql
update private.chore_config set clear_bonus_xp = 20;      -- whole board (0 turns it off)
update private.chore_config set room_clear_xp = 4;        -- room cleared (0..50)
update private.chore_config set tag_team_xp = 3;          -- tag team (0..50)
update private.chore_config set undo_window_days = 1;     -- 0 = same game day only (0..3)
update private.chore_catalog set xp = 8 where key = 'mop_kitchen';
update private.chore_catalog set active = false where key = 'dust_surfaces';  -- from next week's board
```
A board that already exists for the week is not rebuilt when the catalog changes; chore XP is read live when a chore is finished.

## Event log (for features built on top, like Izzy's house)
`public.chore_events` is the one place to hook into. A row means "earned"; `reversed_at` set means "undone". Rows are readable only by their owner.
| kind | when | unique while not reversed |
|---|---|---|
| `chore_done` | a chore was finished | per item |
| `room_clear` | a room was completed (one row per helper) | per bond, week, area, user |
| `tag_team` | both finished a chore the same game day | per bond, game day, user |
| `board_clear` | whole board done | per bond, week, user |

Columns: `id, bond_id, user_id, kind, week_start, game_day, area, item_id, trigger_item_id, xp_awarded, quest_id, ledger_id, created_at, reversed_at`.
Related: `chore_items`, `chore_week_bonuses` (board bonus rows), `chore_thanks` (hearts).
Functions: `chore_board()`, `chore_claim(uuid)`, `chore_release(uuid)`, `chore_complete(uuid)`, `chore_undo(uuid)`, `chore_thank(uuid, boolean)`; private `chore_pay`, `chore_bonus`.
Do not rename these. Add your own tables that reference `chore_events.id`. If you grant something on an event, key it by `chore_events.id` and skip rows with `reversed_at` set.

## Rollback
Run `supabase/rollbacks/20261211223000_chore_board_round2_down.sql` first, then `20261211220000_chore_board_down.sql`. Both remove the chore XP they paid.

## Files
- `supabase/migrations/20261211220000_chore_board.sql` and `20261211223000_chore_board_round2.sql`.
- `lib/chores/` (week maths, board helpers, burst layout), `components/chores/`, `app/(app)/chores/page.tsx`, `app/chores.css`.
- Tests: `tests/choreBoard.test.mjs`, `tests/sql/chore_board_smoke.sql`, `tests/sql/chore_board_round2_smoke.sql` (TEST only, rolls back).
