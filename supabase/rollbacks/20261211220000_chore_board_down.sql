-- Reverse 20261211220000_chore_board.sql. TEST only.
-- Removes the chore board AND the XP it paid: Connor's 'Chore: ...' and 'Chore board cleared' quests (their
-- completions and xp_ledger rows go with them) and Izzy's companion_xp_ledger rows with reason 'chore' or
-- 'chore_clear'. Everything else is left alone. companion_xp_ledger_reason_check goes back to couple_quest only.
drop function if exists public.chore_complete(uuid);
drop function if exists public.chore_release(uuid);
drop function if exists public.chore_claim(uuid);
drop function if exists public.chore_board();
drop function if exists private.chore_pay(public.companion_bonds, uuid, text, text, integer, date, text, text);
drop function if exists private.chore_ensure_week(uuid, date);
delete from public.quests where id in (
  select quest_id from public.chore_items where quest_id is not null
  union select quest_id from public.chore_week_bonuses where quest_id is not null);
delete from public.companion_xp_ledger where reason in ('chore', 'chore_clear');
alter table public.companion_xp_ledger drop constraint if exists companion_xp_ledger_reason_check;
alter table public.companion_xp_ledger add constraint companion_xp_ledger_reason_check check (reason = 'couple_quest');
drop table if exists public.chore_week_bonuses;
drop table if exists public.chore_items;
drop table if exists private.chore_catalog;
drop table if exists private.chore_config;
notify pgrst, 'reload schema';
