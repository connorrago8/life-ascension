-- Keep completed quest and XP history.
begin;
drop function if exists public.finance_gambling_practice_check(boolean);
drop table if exists public.finance_gambling_practice;
drop table if exists public.finance_practice_coverage;
commit;
