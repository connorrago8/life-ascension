# Production apply sequence (as applied 2026-12-11)

Applied to production `ugcvhmrriazbbymjxvch` one migration at a time through the Supabase
connector, 2026-12-11 ~9:20–9:45 AM CT. 128/128 succeeded. Progression counts unchanged
(quests 11, quest_instances 41, quest_events 10, xp_ledger 10 rows / 10 XP).

## How the order was built

The repo's migration files alone are not a complete chain: 33 migrations that TEST ran
(companion mode/assignments, Izzy 202611010001–202611020002, quest board v3, timezone flat XP,
apple health ingest pieces, etc.) live only in TEST's history or on other branches, and
`202611060001_quest_base_xp10` refuses to run unless those exist. So production replayed
**TEST's actual history order** (`supabase_migrations.schema_migrations` on
`njqwwimzrsunheehnnnt`), using TEST's recorded SQL, with these rules:

- Skipped: TEST history markers/placeholders (no SQL), prod-existing
  `revoke_client_truncate_trigger_profiles_quests`, and TEST-only `quiet_days_test`,
  `hosted_quiet_days_playtest`, `evaluate_quiet_days_playtest`,
  `synthetic_bridge_scheduler_extensions`, `run_two_synthetic_bridge_samples_test_only`.
- Filled from repo files where TEST recorded no SQL: `quest_base_xp10`
  (202611060001) and `engagement_pwa_push` (202611140003 file).
- Added two launch helpers (now in repo):
  `202612110010_launch_private_schema.sql` (before connector_award_modes) and
  `202612110020_launch_treasury_gate.sql` (public Treasury RPC routes through the
  connector-mode gate, same as TEST).
- After migrations: `private.connector_modes` rows set to `disabled` (sleep, finance) for every
  existing user, so connector auto-rewards are off.

## History reconciliation

- Repo `202610230001_core` = prod `core_quest_xp` (same tables, functions, policies, indexes).
  `202610230002`–`202610240007` recorded on prod with empty statements but their objects exist.
  Proved by catalog diff: a local DB built from repo core..0007 + the revoke statement is
  **identical** to prod's catalog (columns, functions, policies, constraints, indexes, triggers).
- Prod history now records the TEST names (e.g. `pr21_partial_progress`,
  `treasury_quests_202612090010`) with new version timestamps. Do not `supabase db push` from
  repo files; future migrations: apply one at a time by name.

## Rehearsal

Local Postgres 17 (box), Supabase role/auth/storage stubs (`tests/sql/prelude.sql` +
`tests/sql/rehearsal/platform_stubs.sql`), prod schema rebuilt and verified identical,
backup rows loaded, then the 128 below: all PASS. Rows preserved. Resulting schema matched
TEST except TEST-only objects and newer repo versions of the push/widget functions.

## Order

1. pr21_partial_progress
1. pr21_progress_configuration
1. pr21_progress_completion_guard
1. pr21_atomic_tracked_creation
1. pr21_api_progress_wrapper
1. add_qa_foreign_key_covering_indexes_20261027
1. quest_receipt_v2
1. earned_armor
1. equip_level_gate
1. crypt_delve
1. wellness_readings
1. quest_streaks_weekly
1. per_quest_streak_badges
1. qa_adventure_run_saves_cas_v1
1. rc1_log_quest_progress_sync_0008
1. quest_board_v3_storage
1. quest_board_v3_atomic
1. companion_mode
1. companion_assignments
1. quest_board_bulk_instances
1. player_timezone_flat_xp
1. 202611010001_izzy_submission_inbox
1. 202611010002_izzy_atomic_intake
1. 202611010003_izzy_secret_curses_foundation
1. 202611010004_izzy_curse_resolution_rpc
1. 202611010005_izzy_approved_assignment_links
1. 202611010006_izzy_assignment_integrity
1. 202611010007_izzy_atomic_curse_reveal
1. 202611010008_izzy_exactly_once_xp
1. 202611010009_izzy_companion_identity
1. 202611010010_izzy_companion_xp_gate
1. 202611010011_izzy_companion_curse_gate
1. 202611010012_izzy_consent_timing_fix
1. 202611010013_izzy_submission_ownership
1. 202611010014_izzy_approval_transaction
1. 202611010015_izzy_weekly_claim
1. 202611020001_izzy_six_quest_batch
1. 202611020002_izzy_companion_registration
1. quest_base_xp10
1. quest_game_day_5am
1. companion_bond
1. companion_pgcrypto_digest
1. companion_auto_assign
1. 202611080005_companion_batch2
1. 202611080006_companion_weekly_now
1. 202611110001_companion_finish
1. 202611110002_companion_pass
1. adventurer_cosmetics
1. adventurer_wear
1. pharmacy_weekly_autopilot
1. pharmacy_weekly_descriptions
1. companion_log_activity_v2
1. companion_dark_catalog
1. nightcat_headset
1. content_pack_v1
1. content_pack_v1_functions
1. content_pack_v1_activity_bands
1. content_pack_v1_wardrobe_description
1. couple_features_tables
1. couple_features_shield
1. couple_features_quests
1. couple_features_actions
1. couple_features_recap
1. activity_guide_v3
1. design_pack_v2_catalog
1. design_pack_v2_rules
1. design_pack_v2_shield_copy
1. design_pack_v2_recap
1. explicit_streak_shield_confirmation
1. companion_self_activity_logging
1. engagement_pwa_push
1. replace_cook_dinner_pack
1. bidirectional_assign
1. health_finance
1. track_templates
1. health_followups_unlocked_owner
1. lights_out_bonus_cap
1. finance_transactions
1. apple_health_ingest_tables
1. apple_health_ingest_token_fns
1. apple_health_sleep_fn
1. cronometer_nutrition_fn
1. apple_health_sleep_fn_source_name
1. nutrition_diary
1. specialist_loop
1. specialist_starter_memory
1. specialist_health_allowed
1. starter_quests_playable
1. unknown_days_neutral
1. missed_one_offs
1. finance_intelligence
1. quest_streak_xp_cap
1. shared_lifetime_xp
1. wardrobe_stacking
1. wardrobe_rarity_profile
1. season_event_cosmetics
1. character_appearance
1. izzy_reward_inbox
1. couple_goals_date_plans
1. relationship_hearts
1. couple_checkins
1. life_map
1. recap_privacy
1. activity_xp_path
1. recap_math
1. izzy_profile
1. life_map_v14
1. 202612070080_daily_quest_templates
1. 202612080010_partner_quest_grace
1. 202612080020_home_journal
1. 202612080030_date_night_single_activity
1. 202612080040_couple_date_mark_on_day
1. 202612080050_couple_unbonded_quiet
1. 202612080060_account_personal_setup
1. monarch_sync_status_pr160
1. companion_state_race
1. 202612090010_journal_diary
1. 202612090020_reward_photos
1. 202612090030_reward_states
1. 202612080110_gambling_free_practice
1. treasury_quests_202612090010
1. private_checkin_responses
1. kindness_ious
1. date_planner_polish
1. reward_quest_identity
1. launch_private_schema
1. connector_award_modes
1. launch_treasury_gate
