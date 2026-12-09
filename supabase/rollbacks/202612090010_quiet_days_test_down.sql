drop function public.finance_quiet_days_finish_test(uuid,date,integer,boolean,boolean,integer);
drop table public.treasury_quiet_days_weeks;
drop table public.treasury_quiet_days_test;
notify pgrst, 'reload schema';
