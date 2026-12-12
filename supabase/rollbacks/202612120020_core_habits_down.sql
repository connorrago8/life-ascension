-- Reverse 202612120020_core_habits.sql (TEST). Keeps every XP row already earned: the quests, quest_instances and
-- xp_ledger rows that carried Core Habits XP are left alone, so lifetime XP and levels do not change.
-- Drops only the Core Habits functions and tables. Habit progress (tiers, runs, logs) is lost.
drop function if exists public.core_habits_state();
drop function if exists public.core_habits_evaluate();
drop function if exists public.core_habits_log(text, integer, date, uuid, text);
drop function if exists private.core_habit_apply(uuid, text, date, integer, integer, text);
drop function if exists private.core_habit_connector_ok(uuid, text);
drop function if exists private.core_habit_prev_period(text, date);
drop function if exists private.core_habit_period_start(text, date);
drop function if exists private.core_habit_level(integer);
drop table if exists public.core_habit_logs;
drop table if exists public.core_habit_slots;
drop table if exists public.core_habit_periods;
drop table if exists public.core_habit_state;
drop table if exists private.core_habit_tiers;
drop table if exists private.core_habit_defs;
drop table if exists private.core_habit_settings;
