-- Reverse the private journal diary. Saved entries and the diary's completion records are
-- dropped. Quests, XP and companion quests created through the journal are NOT touched.
drop function if exists public.journal_diary(date, integer);
drop function if exists public.journal_entry_assign_partner(uuid, text, date);
drop function if exists public.journal_entry_assign_self(uuid, text, text, date);
drop function if exists public.journal_entry_complete_quest(uuid, uuid, date);
drop function if exists public.journal_entry_delete(uuid);
drop function if exists public.journal_entry_update(uuid, text);
drop function if exists public.journal_entry_save(text);
drop table if exists public.journal_assignments;
drop table if exists public.journal_completions;
drop table if exists public.journal_entries;
