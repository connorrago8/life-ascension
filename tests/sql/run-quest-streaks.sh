#!/usr/bin/env bash
# Local runner for the quest & streak SQL checks (not in CI: the workflow lists migrations
# explicitly and is not edited from this branch). Disposable local PostgreSQL only.
# Usage: PGHOST=/tmp PGPORT=5544 PGUSER=postgres bash tests/sql/run-quest-streaks.sh
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
db="${DB:-life_ascension_streak_test}"
psql -v ON_ERROR_STOP=1 -q -c "DROP DATABASE IF EXISTS ${db};" -c "CREATE DATABASE ${db};"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/tests/sql/prelude.sql" >/dev/null
# Hosted Supabase keeps pgcrypto in schema extensions. Mirror that before the migrations.
psql -v ON_ERROR_STOP=1 -q -d "$db" -c "create schema if not exists extensions; create extension if not exists pgcrypto with schema extensions;" >/dev/null
for file in "$root"/supabase/migrations/*.sql; do
  base=$(basename "$file")
  if [[ "$base" == "202611060001_quest_base_xp10.sql" ]]; then
    # The guard compares _award_quest_xp to an Izzy body that exists only on hosted TEST,
    # not in this repo chain. Statements before the guard (half-up rounding, base_amount)
    # commit; 202611080001 then installs the personal base-10 minter. Any other error fails.
    if err=$(psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$file" 2>&1); then
      continue
    fi
    if grep -q 'Unexpected TEST XP mint' <<<"$err"; then
      echo "NOTE: 202611060001 guard refused the repo mint; game-day migration supplies personal base-10"
      continue
    fi
    printf '%s\n' "$err" >&2
    exit 1
  fi
  psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$file" >/dev/null
done
psql -v ON_ERROR_STOP=1 -q -d "$db" -c 'begin' -f "$root/tests/sql/date_planner_polish_smoke.sql" -c 'rollback' | grep -q 'date planner polish smoke passed'
echo "PASS date_planner_polish_smoke.sql"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/supabase/rollbacks/202612090130_date_planner_polish_down.sql" >/dev/null
echo "PASS date planner rollback"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/tests/sql/quest_streaks_smoke.sql" | grep -q 'quest streak smoke passed'
echo "PASS quest_streaks_smoke.sql"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/tests/sql/quest_game_day_smoke.sql" | grep -q 'quest game day smoke passed'
echo "PASS quest_game_day_smoke.sql"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/tests/sql/companion_b1_smoke.sql" | grep -q 'companion batch 1 smoke passed'
echo "PASS companion_b1_smoke.sql"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/tests/sql/activity_xp_smoke.sql" | grep -q 'activity xp smoke passed'
echo "PASS activity_xp_smoke.sql"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/tests/sql/companion_b2_smoke.sql" | grep -q 'companion batch 2 smoke passed'
echo "PASS companion_b2_smoke.sql"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/tests/sql/partner_quest_grace_smoke.sql" | grep -q "partner quest grace smoke passed"
echo "PASS partner_quest_grace_smoke.sql"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/tests/sql/home_journal_smoke.sql" | grep -q "home journal smoke passed"
echo "PASS home_journal_smoke.sql"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/supabase/rollbacks/202612080020_home_journal_down.sql" >/dev/null
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/supabase/rollbacks/202612080010_partner_quest_grace_down.sql" >/dev/null
echo "PASS journal and partner grace rollback"
DB="$db" bash "$root/tests/sql/companion_concurrency.sh"
DB="$db" bash "$root/tests/sql/quest_streaks_concurrency.sh"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/tests/sql/quest_xp10_smoke.sql" | grep -q 'quest xp10 smoke passed'
echo "PASS quest_xp10_smoke.sql"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/tests/sql/quest_streak_xp_cap_smoke.sql" | grep -q 'quest streak xp cap smoke passed'
echo "PASS quest_streak_xp_cap_smoke.sql"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/tests/sql/shared_lifetime_xp_smoke.sql" | grep -q 'shared lifetime xp smoke passed'
echo "PASS shared_lifetime_xp_smoke.sql"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/tests/sql/wardrobe_rarity_smoke.sql" | grep -q 'wardrobe rarity smoke passed'
echo "PASS wardrobe_rarity_smoke.sql"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/tests/sql/season_events_smoke.sql" | grep -q 'season events smoke passed'
echo "PASS season_events_smoke.sql"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/tests/sql/appearance_smoke.sql" | grep -q 'appearance smoke passed'
echo "PASS appearance_smoke.sql"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/tests/sql/reward_inbox_smoke.sql" | grep -q 'reward inbox smoke passed'
echo "PASS reward_inbox_smoke.sql"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/tests/sql/wardrobe_stacking_smoke.sql" | grep -q 'wardrobe stacking smoke passed'
echo "PASS wardrobe_stacking_smoke.sql"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/tests/sql/couple_features_smoke.sql" | grep -q 'couple features smoke passed'
echo "PASS couple_features_smoke.sql"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/tests/sql/recap_privacy_smoke.sql" | grep -q 'recap privacy smoke passed'
echo "PASS recap_privacy_smoke.sql"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/tests/sql/recap_math_smoke.sql" | grep -q 'recap math smoke passed'
echo "PASS recap_math_smoke.sql"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/tests/sql/izzy_profile_smoke.sql" | grep -q 'izzy profile smoke passed'
echo "PASS izzy_profile_smoke.sql"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/tests/sql/couple_goals_smoke.sql" | grep -q 'couple goals smoke passed'
echo "PASS couple_goals_smoke.sql"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/tests/sql/kindness_ious_smoke.sql" | grep -q 'kindness ious smoke passed'
echo "PASS kindness_ious_smoke.sql"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/supabase/rollbacks/202612090120_kindness_ious_down.sql" >/dev/null
echo "PASS kindness IOUs rollback"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/tests/sql/private_checkin_responses_smoke.sql" | grep -q 'private checkin responses smoke passed'
echo "PASS private_checkin_responses_smoke.sql"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/supabase/rollbacks/202612090110_private_checkin_responses_down.sql" >/dev/null
echo "PASS private check-in responses rollback"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/tests/sql/couple_checkins_smoke.sql" | grep -q 'couple checkins smoke passed'
echo "PASS couple_checkins_smoke.sql"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/tests/sql/relationship_hearts_smoke.sql" | grep -q 'relationship hearts smoke passed'
echo "PASS relationship_hearts_smoke.sql"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/tests/sql/life_map_v14_smoke.sql" | grep -q 'life map v14 smoke passed'
echo "PASS life_map_v14_smoke.sql"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/tests/sql/life_map_smoke.sql" | grep -q 'life map smoke passed'
echo "PASS life_map_smoke.sql"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/tests/sql/companion_self_log_smoke.sql" | grep -q "companion self log smoke passed"
echo "PASS companion_self_log_smoke.sql"
DB="$db" bash "$root/tests/sql/streak_shield_concurrency.sh"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/supabase/rollbacks/20261112034218_companion_self_activity_logging_down.sql" >/dev/null
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/supabase/rollbacks/20261112021439_design_pack_v2_down.sql" >/dev/null
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/supabase/rollbacks/202612060030_couple_goals_date_plans_down.sql" >/dev/null
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/supabase/rollbacks/20261112020810_couple_features_down.sql" >/dev/null
psql -v ON_ERROR_STOP=1 -q -d "$db" <<'SQL'
do $$ begin
  assert to_regclass('public.couple_quests') is null;
  assert to_regclass('public.streak_shields') is null;
  assert position('streak_shields' in pg_catalog.pg_get_functiondef('public.quest_streak_fire(uuid,date,text)'::regprocedure)) = 0;
end $$;
SQL
echo "PASS couple features rollback"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/tests/sql/pharmacy_weekly_smoke.sql" | grep -q 'pharmacy weekly smoke passed'
echo "PASS pharmacy_weekly_smoke.sql"
# Restore the seeded reveal before the older rollbacks replace quest_weekly_appears_at.
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/supabase/rollbacks/20261112013258_pharmacy_weekly_descriptions_down.sql" >/dev/null
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/supabase/rollbacks/20261112011949_pharmacy_weekly_autopilot_down.sql" >/dev/null
echo "PASS pharmacy weekly rollback"
# Drop the auto-assign helpers before the game-day rollback removes quest_game_day.
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/supabase/rollbacks/202611080006_companion_weekly_now_down.sql" >/dev/null
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/supabase/rollbacks/202611080005_companion_batch2_down.sql" >/dev/null
echo "PASS companion batch 2 rollback"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/supabase/rollbacks/202611080004_companion_auto_assign_down.sql" >/dev/null
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/supabase/rollbacks/202611080003_companion_pgcrypto_digest_down.sql" >/dev/null
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/supabase/rollbacks/202611080002_companion_bond_down.sql" >/dev/null
echo "PASS companion rollback"
# Game-day rollback restores midnight windows, reapply is idempotent, then the older
# streak rollback still applies. 202611060001 is not re-applied: its guard is not
# idempotent on this chain once _award_quest_xp has been replaced or dropped.
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/supabase/rollbacks/202611080001_quest_game_day_5am_down.sql" >/dev/null
psql -v ON_ERROR_STOP=1 -q -d "$db" <<'SQL'
do $$ begin
  assert to_regprocedure('public.quest_game_day(timestamptz,text)') is null;
  assert position('% 5040' in pg_catalog.pg_get_functiondef('public.quest_weekly_appears_at(uuid,uuid,date,text)'::regprocedure)) > 0;
  assert position('interval ''5 hours''' in pg_catalog.pg_get_functiondef('public.quest_has_completion_on(uuid,date,text)'::regprocedure)) = 0;
end $$;
SQL
echo "PASS game-day rollback restores midnight"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/supabase/migrations/202611080001_quest_game_day_5am.sql" >/dev/null
psql -v ON_ERROR_STOP=1 -q -d "$db" <<'SQL'
do $$ begin
  assert public.quest_game_day('2026-06-15 09:59:00+00', 'America/Chicago') = '2026-06-14';
  assert position('% 4740' in pg_catalog.pg_get_functiondef('public.quest_weekly_appears_at(uuid,uuid,date,text)'::regprocedure)) > 0;
end $$;
SQL
echo "PASS game-day migration reapplied"
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/supabase/rollbacks/202611080001_quest_game_day_5am_down.sql" >/dev/null
psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$root/supabase/rollbacks/202610310001_quest_streaks_weekly_down.sql" >/dev/null
echo "PASS streak rollback applies"
