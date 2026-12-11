-- The hosted evaluator accepts no caller-supplied evidence, tier, or outcome.
-- Match the verified weekly rules in lib/treasury/quiet-days.mjs and mastery.mjs.
create function public.finance_quiet_days_evaluate_playtest()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner_id_from_session uuid := auth.uid();
  week_start date := date_trunc('week', (now() at time zone 'America/Chicago') - interval '5 hours')::date - 7;
  progress public.treasury_quiet_days_test%rowtype;
  week_result public.treasury_quiet_days_weeks%rowtype;
  import_result public.finance_import_log%rowtype;
  import_id_for_week uuid;
  expected_rows integer;
  actual_rows integer;
  pending_rows boolean;
  qualifying_days integer;
  recovery_day boolean;
  last_two_missed boolean;
  main_met boolean;
  recovery_met boolean;
  next_tier integer;
  history_weeks integer;
  history_wins integer;
  daily_cap integer;
  result_status text := 'data_missing';
  result_xp integer := 0;
begin
  if owner_id_from_session is null or public.finance_caller_is_companion()
    or not exists (
      select 1 from auth.users where id = owner_id_from_session
        and raw_app_meta_data @> '{"life_ascension_playtest":true}'::jsonb
    )
  then raise exception 'Quiet Days playtest owner required' using errcode = '42501'; end if;

  select * into progress from public.treasury_quiet_days_test
  where owner_id = owner_id_from_session for update;
  if not found then raise exception 'Quiet Days enrollment required' using errcode = '42501'; end if;

  if week_start < progress.eligible_from then
    result_status := 'waiting';
  else
    select * into week_result from public.treasury_quiet_days_weeks
    where owner_id = owner_id_from_session and start_date = week_start;
    if not found then
      select source_request_id into import_id_for_week from public.finance_treasury_sync_coverage
      where owner_id = owner_id_from_session and date_from = week_start and date_through = week_start + 6
        and account_labels = array['Synthetic Quiet Days']::text[]
      order by recorded_at desc, source_request_id limit 1;

      select * into import_result from public.finance_import_log
      where owner_id = owner_id_from_session and request_id = import_id_for_week;
      if found then
        expected_rows := import_result.inserted_count + import_result.updated_count;
        daily_cap := (array[4000,2500,2500,1500])[progress.tier];
        with daily as (
          select d.day, count(t.id) row_count,
            coalesce(bool_or(t.pending or lower(btrim(t.category)) in ('','unknown','uncategorized')), false) unverified,
            greatest(0, -coalesce(sum(t.amount * 100) filter (
              where lower(btrim(t.category)) in ('restaurants & bars','shopping','entertainment','travel','cash & atm','rideshare')
            ), 0)) flex_cents
          from generate_series(0,6) d(day)
          left join public.finance_transactions t on t.posted_on = week_start + d.day
            and t.owner_id = owner_id_from_session and t.import_id = import_id_for_week
            and t.account_label = 'Synthetic Quiet Days'
          group by d.day
        )
        select sum(row_count), bool_or(unverified), count(*) filter (where flex_cents <= daily_cap),
          bool_or(flex_cents <= 4000)
        into actual_rows, pending_rows, qualifying_days, recovery_day
        from daily;

        if import_result.unchanged_count = 0 and actual_rows = expected_rows and actual_rows < 1000 then
          if pending_rows then
            result_status := 'pending_verification';
          else
            select count(*) = 2 into last_two_missed from public.treasury_quiet_days_weeks
            where owner_id = owner_id_from_session and start_date in (week_start - 7, week_start - 14) and not main;
            main_met := qualifying_days >= (array[2,2,3,3])[progress.tier];
            recovery_met := not main_met and recovery_day and last_two_missed;

            select count(*), count(*) filter (where main) into history_weeks, history_wins
            from public.treasury_quiet_days_weeks
            where owner_id = owner_id_from_session and tier = progress.tier
              and start_date between week_start - 49 and week_start - 7;
            next_tier := case when progress.tier < 4 and history_weeks = 7
              and history_wins + main_met::integer >= 7 then progress.tier + 1 else progress.tier end;
            perform public.finance_quiet_days_finish_test(
              owner_id_from_session, week_start, progress.tier, main_met, recovery_met, next_tier
            );

            select * into week_result from public.treasury_quiet_days_weeks
            where owner_id = owner_id_from_session and start_date = week_start;
            select * into progress from public.treasury_quiet_days_test where owner_id = owner_id_from_session;
          end if;
        end if;
      end if;
    end if;

    if week_result.start_date is not null then
      result_status := case when week_result.main then 'completed' when week_result.recovery then 'recovered' else 'missed' end;
      result_xp := week_result.xp;
    end if;
  end if;
  return jsonb_build_object('status',result_status,'xp',result_xp,'tier',progress.tier,
    'masteryTier',progress.mastery_tier,'week',week_start);
end $$;

revoke all on function public.finance_quiet_days_evaluate_playtest() from public, anon, service_role;
grant execute on function public.finance_quiet_days_evaluate_playtest() to authenticated;
revoke all on function public.finance_quiet_days_finish_playtest(text,date,integer,boolean,boolean,integer) from authenticated;
drop function public.finance_quiet_days_finish_playtest(text,date,integer,boolean,boolean,integer);
drop table private.quiet_days_playtest_writer;
notify pgrst, 'reload schema';
