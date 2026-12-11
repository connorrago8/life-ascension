-- Reverses 202612080080_treasury_quests.sql.
-- Removes only Treasury configuration, private evaluation metadata, and audit rows.
-- Does not delete finance transactions, Monarch imports, quest history, or XP.

drop function if exists public.finance_treasury_list();
drop function if exists public.finance_treasury_record_result(uuid,text,date,date,text,integer);
drop function if exists public.finance_treasury_save_monthly_note(date,text);
drop function if exists public.finance_treasury_pause_quest(text,text,uuid);
drop function if exists public.finance_treasury_undo_change(uuid,uuid);
drop function if exists public.finance_treasury_save_definition(text,jsonb,uuid);
drop function if exists public.finance_treasury_create_definition(jsonb,uuid);
drop function if exists public._treasury_definition_json(public.treasury_quest_defs);
drop function if exists public.finance_treasury_seed_defaults();
drop function if exists public.finance_treasury_record_sync(uuid,uuid,date,date,text[],jsonb);

drop table if exists public.treasury_monthly_notes;
drop table if exists public.finance_treasury_sync_coverage;
drop table if exists public.finance_account_snapshots;
drop table if exists public.treasury_quest_cases;
drop table if exists public.treasury_quest_results;
drop table if exists public.treasury_quest_change_log;
drop table if exists public.treasury_quest_defs;
