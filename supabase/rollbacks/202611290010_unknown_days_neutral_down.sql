-- Reverse 202611290010_unknown_days_neutral.sql.
-- Restores the previous function bodies. Does not update or delete
-- health_lights_out, xp_ledger, quest history, or stored no-spend XP.
-- Drops only the request id added for manual no-spend idempotency.

drop function if exists public.record_no_spend_manual(date, uuid);
drop index if exists public.finance_no_spend_owner_request;
alter table public.finance_no_spend_days drop column if exists request_id;

create or replace function public.record_lights_out(p_game_day date, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_owner uuid := auth.uid();
  v_today date;
  v_existing public.health_lights_out%rowtype;
  v_prior integer := 0;
  v_cursor date;
  v_xp integer;
  v_week integer;
begin
  if v_owner is null then raise exception 'Sign-in required'; end if;
  if p_game_day is null or p_request_id is null then raise exception 'Invalid lights-out night'; end if;
  v_today := public.quest_today();
  if p_game_day > v_today or p_game_day < v_today - 2 then
    raise exception 'Choose an eligible lights-out night';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('lights-out:' || v_owner::text, 0));
  select * into v_existing from public.health_lights_out
    where owner_id = v_owner and (game_day = p_game_day or request_id = p_request_id)
    limit 1;
  if found then
    return jsonb_build_object('already', true, 'xp_awarded', 0, 'game_day', v_existing.game_day, 'stored_xp', v_existing.xp_awarded);
  end if;
  v_cursor := p_game_day - 1;
  while exists (select 1 from public.health_lights_out where owner_id = v_owner and game_day = v_cursor) loop
    v_prior := v_prior + 1;
    v_cursor := v_cursor - 1;
  end loop;
  v_xp := public.lights_out_xp(v_prior);
  insert into public.health_lights_out (owner_id, game_day, request_id, prior_streak, xp_awarded)
  values (v_owner, p_game_day, p_request_id, v_prior, v_xp);
  select count(*) into v_week from public.health_lights_out
    where owner_id = v_owner and game_day between v_today - 6 and v_today;
  return jsonb_build_object(
    'already', false, 'xp_awarded', v_xp, 'game_day', p_game_day,
    'prior_streak', v_prior, 'seven_night_count', v_week);
exception when unique_violation then
  select * into v_existing from public.health_lights_out
    where owner_id = v_owner and (game_day = p_game_day or request_id = p_request_id)
    limit 1;
  return jsonb_build_object('already', true, 'xp_awarded', 0, 'game_day', coalesce(v_existing.game_day, p_game_day), 'stored_xp', coalesce(v_existing.xp_awarded, 0));
end $$;
revoke all on function public.record_lights_out(date, uuid) from public, anon;
grant execute on function public.record_lights_out(date, uuid) to authenticated;

create or replace function public._finance_verify_money(p_owner uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date;
  v_week date;
  v_match boolean;
  v_window boolean;
  v_week_rows boolean;
  v_viewed boolean;
  v_day boolean;
  v_spend boolean;
  v_payment jsonb;
  v_week_result jsonb;
  v_no_spend jsonb;
begin
  if auth.uid() is distinct from p_owner then raise exception 'Sign-in required'; end if;
  if public.finance_caller_is_companion() then
    raise exception 'Finance import is owner-only' using errcode = '42501';
  end if;
  v_today := public.quest_today();
  v_week := public.quest_week_start(v_today);

  v_match := exists (
    select 1 from public.finance_transactions
    where owner_id = p_owner and pending = false
      and posted_on between v_week and v_today
      and (category ~* 'payment' or (category ~* 'transfer' and amount < 0))
  );
  v_window := exists (
    select 1 from public.finance_transactions
    where owner_id = p_owner and posted_on between v_week and v_today
  );
  if v_match then
    v_payment := public._finance_complete_template('payment_posted');
    perform public._finance_flag(p_owner, 'payment_posted', 'matched');
  elsif v_window then
    v_payment := pg_catalog.jsonb_build_object('status', 'needs_review', 'xp_awarded', 0, 'already', false);
    perform public._finance_flag(p_owner, 'payment_posted', 'needs_review');
  else
    v_payment := pg_catalog.jsonb_build_object('status', 'unchanged', 'xp_awarded', 0, 'already', false);
  end if;

  v_week_rows := exists (
    select 1 from public.finance_transactions
    where owner_id = p_owner and pending = false and posted_on between v_week and v_today
  );
  v_viewed := exists (
    select 1 from public.finance_summary_views
    where owner_id = p_owner and week_start = v_week
  );
  if v_week_rows and v_viewed then
    v_week_result := public._finance_complete_template('week_spending');
    perform public._finance_flag(p_owner, 'week_spending', 'matched');
  elsif v_viewed then
    v_week_result := pg_catalog.jsonb_build_object('status', 'needs_review', 'xp_awarded', 0, 'already', false);
    perform public._finance_flag(p_owner, 'week_spending', 'needs_review');
  else
    v_week_result := pg_catalog.jsonb_build_object('status', 'waiting', 'xp_awarded', 0, 'already', false);
  end if;

  v_day := exists (
    select 1 from public.finance_transactions
    where owner_id = p_owner and pending = false and posted_on = v_today
  );
  v_spend := exists (
    select 1 from public.finance_transactions
    where owner_id = p_owner and pending = false and posted_on = v_today
      and amount < 0 and category !~* 'transfer'
  );
  if v_day and not v_spend then
    v_no_spend := public._finance_complete_no_spend(v_today);
    perform public._finance_flag(p_owner, 'no_spend_day', 'matched');
  elsif v_day and v_spend then
    v_no_spend := pg_catalog.jsonb_build_object('status', 'needs_review', 'xp_awarded', 0, 'already', false);
    perform public._finance_flag(p_owner, 'no_spend_day', 'needs_review');
  else
    v_no_spend := pg_catalog.jsonb_build_object('status', 'unchanged', 'xp_awarded', 0, 'already', false);
  end if;

  return pg_catalog.jsonb_build_object(
    'payment_posted', v_payment,
    'week_spending', v_week_result,
    'no_spend_day', v_no_spend
  );
end
$$;
revoke all on function public._finance_verify_money(uuid) from public, anon, authenticated;

create or replace function public.specialist_evaluate(p_specialist text default 'companionship')
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  u uuid := auth.uid();
  v_habit text := public._st_habit_key(p_specialist);
  st public.specialist_habit_state%rowtype;
  v_n integer; v_c integer; v_through timestamptz;
  v_outcome text; v_stage text; v_adapt text := 'none'; v_size text; v_remind text;
  v_stages text[] := array['awareness','foundation','building','consistency','independence','mastery','maintenance'];
  v_idx integer;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if v_habit is null then raise exception 'Unsupported specialist'; end if;
  perform public._st_sweep(u);
  st := public._st_state(u, p_specialist);
  select count(*), count(*) filter (where state = 'completed'), max(created_at)
    into v_n, v_c, v_through
    from (select state, created_at from public.quest_purpose
           where owner_id = u and specialist_id = p_specialist
             and (state = 'completed' or (state = 'retired' and retired_reason = 'expired_unfinished'))
           order by created_at desc limit 3) t;
  if v_n < 2 or v_through is null then
    return jsonb_build_object('ok', true, 'outcome', 'insufficient', 'stage', st.stage, 'resolved', v_n);
  end if;
  if exists (select 1 from public.specialist_evaluations
             where owner_id = u and specialist_id = p_specialist and habit_key = v_habit and evidence_through = v_through) then
    return jsonb_build_object('ok', true, 'already', true, 'stage', st.stage, 'outcome', 'unchanged');
  end if;
  v_idx := array_position(v_stages, st.stage);
  v_stage := st.stage; v_size := st.suggested_size; v_remind := st.reminder_level;
  if v_n >= 3 and v_c = v_n then
    v_outcome := 'advance'; v_idx := least(v_idx + 1, array_length(v_stages, 1)); v_stage := v_stages[v_idx];
    v_size := 'normal';
    v_remind := case when v_idx <= 3 then 'full' when v_idx <= 5 then 'light' else 'none' end;
    v_adapt := case when v_remind <> st.reminder_level then 'fewer_reminders' else 'none' end;
  elsif v_c * 2 < v_n then
    v_outcome := 'simplify'; v_size := 'small'; v_adapt := 'smaller_next_step';
  else
    v_outcome := 'holding';
  end if;
  insert into public.specialist_evaluations
    (owner_id, specialist_id, habit_key, evidence_through, resolved_count, completed_count, outcome, stage_before, stage_after, adaptation_code)
    values (u, p_specialist, v_habit, v_through, v_n, v_c, v_outcome, st.stage, v_stage, v_adapt);
  update public.specialist_habit_state
     set stage = v_stage, suggested_size = v_size, reminder_level = v_remind,
         consecutive_completed = case when v_outcome = 'advance' then consecutive_completed + 1
                                      when v_outcome = 'simplify' then 0 else consecutive_completed end,
         last_evaluated_at = pg_catalog.now()
   where owner_id = u and specialist_id = p_specialist and habit_key = v_habit;
  perform public._st_memory_system(u, p_specialist, 'recent_follow_through', 'habit', 'verified', 'high',
    'Completed ' || v_c || ' of the last ' || v_n || ' assigned quests.');
  if v_outcome = 'simplify' then
    perform public._st_memory_system(u, p_specialist, 'size_hint', 'strategy', 'interpretation', 'low',
      'Smaller next steps may fit better right now. This is a guess, not a fact.');
  elsif v_outcome = 'advance' then
    perform public._st_memory_system(u, p_specialist, 'size_hint', 'strategy', 'interpretation', 'low',
      'Follow-through looks steady, so fewer reminders may be enough. This is a guess, not a fact.');
  end if;
  return jsonb_build_object('ok', true, 'outcome', v_outcome, 'stage', v_stage, 'adaptation', v_adapt,
    'resolved', v_n, 'completed', v_c, 'suggested_size', v_size, 'reminder_level', v_remind);
end $$;
revoke all on function public.specialist_evaluate(text) from public, anon;
grant execute on function public.specialist_evaluate(text) to authenticated;
