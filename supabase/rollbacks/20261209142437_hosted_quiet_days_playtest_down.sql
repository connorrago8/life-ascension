drop function public.finance_quiet_days_finish_playtest(text,date,integer,boolean,boolean,integer);
drop policy quiet_days_enrollment_read on public.treasury_quiet_days_test;
drop policy quiet_days_weeks_read on public.treasury_quiet_days_weeks;
revoke select on public.treasury_quiet_days_test, public.treasury_quiet_days_weeks from authenticated;
drop table private.quiet_days_playtest_writer;
notify pgrst, 'reload schema';
