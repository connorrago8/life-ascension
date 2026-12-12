# Golf mode (TEST)

Track rounds and the 2027 golf season. Owner only. Free. No betting, no negative XP.

## Where
- /golf: season stats, monthly chart, personal bests, handicap estimate, skill tree, badges, course passport, rounds.
- /golf/log: hole-by-hole (par, score, fairway on par 4/5, GIR, putts, penalties) or total-only. 9 or 18 holes. Course, date, tees, optional rating/slope.
- /golf/upload: scorecard photo -> private draft -> review next to the photo -> save.
- Linked from Character and More (Settings). Hidden from the companion (Izzy) UI.

## Data
Migration supabase/migrations/202612110080_golf_mode.sql (rollback supabase/rollbacks/202612110080_golf_mode_down.sql).
- public.golf_rounds, public.golf_holes: RLS owner read only, no client writes.
- RPCs: golf_save_round(jsonb), golf_create_draft(text, jsonb), golf_discard_draft(uuid), golf_xp_config().
- Private Storage bucket golf-scorecards, files under <owner id>/; EXIF/GPS stripped on upload; 60 s signed URLs.
- Companion sessions are refused (42501) by the RPCs and the Storage insert policy.

## XP (tunable in private.golf_config, no deploy)
- round_xp 10, detail_bonus_xp 5 (hole-by-hole), max_paid_rounds_per_day 3.
- Paid once per round through quests -> quest_instances -> xp_ledger. Editing / re-saving never pays again.
- Badges and skill levels are display only (no XP) in this first build. Thresholds: lib/golf/config.ts.

## Handicap
Estimate only: (113 / slope) x (gross - rating) on 18-hole rounds with rating and slope, WHS-shaped best-N-of-20 table.
No net double bogey cap, no PCC. Not an official GHIN handicap.

## Scorecard reading (stubbed)
lib/golf/scorecard.ts has a ScorecardParser interface and parseScorecard(). Only the stub is registered: it
returns an empty draft with a note, so nothing is invented. To enable real reading:
1. Pick a provider (vision model via Vercel AI Gateway, Google Cloud Vision, Azure Document Intelligence). All are paid per image.
2. Add a parser that returns { holes, course_name, played_on, tees, hole_scores[{par, strokes, putts}] } and register it in PARSERS.
3. Set GOLF_SCORECARD_PARSER=<name> plus that provider's key in Vercel (server only).
Output always goes through sanitizeScorecardDraft() and the player's review before anything is saved.
