# Production migration manifest (built from repo files, 2026-12-11)

Status: **SUPERSEDED (2026-12-11).** The repo-file list below was not runnable as-is. Production was
migrated with the rehearsed TEST-order sequence in `prod-apply-sequence.md` (128/128 applied).
Any prod apply needs Connor's explicit approval, a fresh backup (see backup-and-rollback.md),
and one migration at a time through the Supabase connector (never `db push`).

## Production state (read-only audit, 2026-12-11 ~8:58 AM CT)

- 8 recorded migrations, last one 2026-10-27. 7 public tables (api_keys, profiles, quests,
  quest_instances, quest_progress, quest_events, xp_ledger). 1 auth user. Last XP 2026-10-27.
- Production Vercel runs `main` @ ddd9918 (2026-10-26).
- History vs repo:
  - Repo `202610230001_core.sql` is NOT in prod history; prod has `20261023202730 core_quest_xp`
    instead (assumed equivalent, not diffed).
  - Prod-only `20261027022544 revoke_client_truncate_trigger_profiles_quests` has no repo file.
  - `202610230002`..`202610240007` match by version and name.
- Pre-checks against existing prod rows (all 0 violations): xp_ledger.amount in 1..1000000,
  quest_instances.status and quest_events.event_type within the new check constraints.

## Excluded (TEST-only, never apply to prod)

- 202612090140_quiet_days_test.sql
- 20261209142437_hosted_quiet_days_playtest.sql
- 20261209143150_evaluate_quiet_days_playtest.sql (drops `private.quiet_days_playtest_writer`)
- supabase/seeds/* and supabase/repairs/* (TEST history repairs and fixtures)

## Required fix before prod

- `202612100020_connector_award_modes.sql` uses schema `private`, which is only created by the
  excluded `hosted_quiet_days_playtest`. Prod needs `create schema if not exists private;` first
  (additive). Its `connector_modes.mode` defaults to `disabled`, so auto-rewards stay off.

## Ordered list (84 files)

Many headers still say "TEST only / do not apply to production"; they were written before launch
approval. Flags: **[NA]** = non-additive statement at top level (drop table, rename, delete,
data update). **[EX]** = alters an existing prod table (adds columns/constraints).

1. 202610260008_partial_progress.sql [EX]
1. 202610260009_progress_configuration.sql
1. 202610260010_progress_completion_guard.sql
1. 202610260011_atomic_tracked_creation.sql
1. 202610260012_api_progress_wrapper.sql
1. 202610270001_quest_receipt_v2.sql
1. 202610280001_earned_armor.sql
1. 202610290001_equip_level_gate.sql
1. 202610300001_crypt_delve.sql
1. 202610300002_wellness_readings.sql
1. 202610310001_quest_streaks_weekly.sql [EX]
1. 202611060001_quest_base_xp10.sql [EX]
1. 202611080001_quest_game_day_5am.sql [EX]
1. 202611080002_companion_bond.sql
1. 202611080003_companion_pgcrypto_digest.sql
1. 202611080004_companion_auto_assign.sql [EX]
1. 202611080005_companion_batch2.sql
1. 202611080006_companion_weekly_now.sql
1. 202611110001_companion_finish.sql [NA]
1. 202611110002_companion_pass.sql
1. 202611110003_adventurer_cosmetics.sql
1. 202611110004_adventurer_wear.sql
1. 202611110005_companion_log_activity_v2.sql
1. 20261112011949_pharmacy_weekly_autopilot.sql [EX]
1. 20261112013258_pharmacy_weekly_descriptions.sql [EX]
1. 20261112013453_companion_dark_catalog.sql [NA]
1. 20261112014116_nightcat_headset.sql [NA]
1. 20261112014926_content_pack_v1.sql [NA]
1. 20261112020810_couple_features.sql
1. 20261112021405_activity_guide_v3.sql
1. 20261112021439_design_pack_v2.sql [NA]
1. 20261112031108_explicit_streak_shield_confirmation.sql
1. 20261112034218_companion_self_activity_logging.sql
1. 202611140001_replace_cook_dinner_pack.sql [NA]
1. 202611140002_bidirectional_assign.sql
1. 202611140003_engagement_pwa_push.sql
1. 202611260010_health_finance.sql
1. 202611260020_track_templates.sql
1. 202611260030_lights_out_bonus_cap.sql
1. 202611260040_finance_transactions.sql
1. 202611260210_apple_health_sleep.sql
1. 202611280010_nutrition_diary.sql
1. 202611280100_specialist_loop.sql
1. 202611280210_specialist_starter_memory.sql
1. 202611280220_specialist_health_allowed.sql
1. 202611280230_starter_quests_playable.sql
1. 202611290010_unknown_days_neutral.sql
1. 202611290120_missed_one_offs.sql [EX]
1. 202612050010_finance_intelligence.sql
1. 202612060010_quest_streak_xp_cap.sql
1. 202612060020_shared_lifetime_xp.sql
1. 202612060030_couple_goals_date_plans.sql
1. 202612060040_wardrobe_stacking.sql [NA]
1. 202612060050_wardrobe_rarity_profile.sql [NA]
1. 202612060060_season_event_cosmetics.sql
1. 202612060070_character_appearance.sql
1. 202612060080_izzy_reward_inbox.sql [NA]
1. 202612060090_relationship_hearts.sql
1. 202612060100_couple_checkins.sql
1. 202612070010_life_map.sql [EX]
1. 202612070020_recap_privacy.sql
1. 202612070030_activity_xp_path.sql
1. 202612070040_recap_math.sql
1. 202612070050_izzy_profile.sql [EX]
1. 202612070060_life_map_v14.sql [EX]
1. 202612070080_daily_quest_templates.sql [NA]
1. 202612080010_partner_quest_grace.sql
1. 202612080020_home_journal.sql
1. 202612080030_date_night_single_activity.sql
1. 202612080040_couple_date_mark_on_day.sql
1. 202612080050_couple_unbonded_quiet.sql
1. 202612080060_account_personal_setup.sql
1. 202612080070_monarch_sync_status.sql
1. 202612080075_companion_state_race.sql
1. 202612080080_treasury_quests.sql
1. 202612080110_gambling_free_practice.sql
1. 202612090010_journal_diary.sql
1. 202612090020_reward_photos.sql
1. 202612090030_reward_states.sql
1. 202612090110_private_checkin_responses.sql
1. 202612090120_kindness_ious.sql
1. 202612090130_date_planner_polish.sql
1. 202612100010_reward_quest_identity.sql
1. 202612100020_connector_award_modes.sql

## Notes on flagged items

- [NA] statements target tables created earlier in this same sequence (companion/cosmetic catalogs,
  couple quests, `companion_rewards` rename in 202612060080). They don't touch existing prod rows,
  but they are non-additive by rule, so each needs a human look before prod.
- [EX] items add nullable columns/constraints to quests, quest_instances, quest_events, xp_ledger.
  202611290120 drops and recreates the status/event check constraints (data unchanged).
- Function bodies contain `update`/`delete` statements; those run only when called.

## Stop reasons (2026-12-11)

1. Prod is ~6 weeks / 84 migrations behind, and this sequence has never been run end to end
   starting from prod's actual state. TEST's history has different names and repair markers.
2. Launch rule: stop if any migration drops, renames or rewrites data. 11 files have [NA] statements.
3. The new build needs `SUPABASE_PUBLIC_KEY_SHA256` (and the prod anon key) on the Production
   target; not verified.

## Recommended path

1. Rehearse: restore the prod backup into a scratch (free) local Postgres or a fresh TEST-like
   project, apply this exact list in order, run tests/sql smoke. Record pass/fail per file.
2. Connor approves the rehearsed list.
3. Apply to prod one file at a time; stop on the first error (each apply is one transaction).
