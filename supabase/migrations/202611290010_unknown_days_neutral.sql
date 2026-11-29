-- Unknown days are not misses. TEST project only: njqwwimzrsunheehnnnt.
-- Do not apply to production ugcvhmrriazbbymjxvch.
--
-- Forward only. Does not update or delete health_lights_out, xp_ledger,
-- quest_instances, streaks already stored, or unlocks. New awards use the
-- rules below. quest_streak_fire is intentionally unchanged: a game day with
-- no quest completion still resets quest-fire XP.
--
-- Lights Out: a night with no lights-out row and no non-credited sleep ingest
-- is unknown and does not break the prior-night bonus. A non-credited ingest
-- with no lights-out row is a real miss and stops the bonus.
-- Finance auto-verify: a week or day with no posted rows is status unknown.
-- It does not write needs_review. Rows that synced and do not match stay
-- needs_review. Manual no-spend uses the same completion helper and pays 0
-- when that day or request id is already stored.
-- Specialist evaluate: an expired unfinished assignment has no evidence, so
-- it is left out of the setback count. The stage is not simplified for it.
-- Health still evaluates from recorded Lights Out nights (the playable
-- dispatcher). Three nights with no row and no non-credited sleep ingest
-- are unknown and do not simplify. Three observed misses still do.
--
-- Reverse with supabase/rollbacks/202611290010_unknown_days_neutral_down.sql.

alter table public.finance_no_spend_days
  add column if not exists request_id uuid;

create unique index if not exists finance_no_spend_owner_request
  on public.finance_no_spend_days (owner_id, request_id)
  where request_id is not null;

create or replace function public.record_lights_out(p_game_day date, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_owner uuid := auth.uid();
  v_today date;
  v_existing public.health_lights_out%rowtype;
  v_prior integer := 0;
  v_cursor date;
  v_floor date;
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
  v_floor := p_game_day - 400;
  while v_cursor >= v_floor loop
    if exists (select 1 from public.health_lights_out where owner_id = v_owner and game_day = v_cursor) then
      v_prior := v_prior + 1;
    elsif exists (
      select 1 from public.health_sleep_ingest
      where owner_id = v_owner and game_day = v_cursor and credited = false
    ) then
      exit;
    elsif not exists (
      select 1 from public.health_lights_out
      where owner_id = v_owner and game_day < v_cursor
    ) then
      exit;
    end if;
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
    v_payment := pg_catalog.jsonb_build_object('status', 'unknown', 'xp_awarded', 0, 'already', false);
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
  elsif v_week_rows then
    v_week_result := pg_catalog.jsonb_build_object('status', 'waiting', 'xp_awarded', 0, 'already', false);
  else
    v_week_result := pg_catalog.jsonb_build_object('status', 'unknown', 'xp_awarded', 0, 'already', false);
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
    v_no_spend := pg_catalog.jsonb_build_object('status', 'unknown', 'xp_awarded', 0, 'already', false);
  end if;

  return pg_catalog.jsonb_build_object(
    'payment_posted', v_payment,
    'week_spending', v_week_result,
    'no_spend_day', v_no_spend
  );
end
$$;
revoke all on function public._finance_verify_money(uuid) from public, anon, authenticated;

create or replace function public.record_no_spend_manual(p_day date, p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := auth.uid();
  v_result jsonb;
begin
  if v_owner is null then raise exception 'Sign-in required'; end if;
  if public.finance_caller_is_companion() then
    raise exception 'Finance import is owner-only' using errcode = '42501';
  end if;
  if p_day is null or p_request_id is null then raise exception 'Invalid no-spend day'; end if;
  if p_day is distinct from public.quest_today() then
    raise exception 'Choose an eligible no-spend day';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('no-spend:' || v_owner::text, 0));
  if exists (
    select 1 from public.finance_no_spend_days
    where owner_id = v_owner and (game_day = p_day or request_id = p_request_id)
  ) then
    return pg_catalog.jsonb_build_object('status', 'matched', 'xp_awarded', 0, 'already', true);
  end if;
  v_result := public._finance_complete_no_spend(p_day);
  update public.finance_no_spend_days
    set request_id = p_request_id
    where owner_id = v_owner and game_day = p_day and request_id is null;
  return v_result;
exception when unique_violation then
  return pg_catalog.jsonb_build_object('status', 'matched', 'xp_awarded', 0, 'already', true);
end
$$;
revoke all on function public.record_no_spend_manual(date, uuid) from public, anon;
grant execute on function public.record_no_spend_manual(date, uuid) to authenticated;

create or replace function public._st_evaluate_health(p_owner uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  st public.specialist_habit_state%rowtype;
  v_today date := public.quest_today();
  v_total integer; v_last7 integer; v_through timestamptz;
  v_stages text[] := array['awareness','foundation','building','consistency','independence','mastery','maintenance'];
  v_idx integer; v_cand integer; v_stage text; v_size text; v_remind text; v_outcome text; v_adapt text := 'none';
  v_misses integer := 0;
  v_cursor date;
begin
  st := public._st_state(p_owner, 'health');
  select count(*), count(*) filter (where game_day between v_today - 6 and v_today), max(created_at)
    into v_total, v_last7, v_through
    from public.health_lights_out where owner_id = p_owner;
  if v_total = 0 then
    return jsonb_build_object('ok', true, 'outcome', 'insufficient', 'stage', st.stage, 'resolved', 0);
  end if;
  -- Walk back from yesterday. A recorded night stops a miss run. A night with
  -- no row and no non-credited ingest is unknown and is skipped. Only three
  -- observed misses in a row simplify the next step.
  v_cursor := v_today - 1;
  while v_cursor >= v_today - 400 and v_misses < 3 loop
    if exists (select 1 from public.health_lights_out where owner_id = p_owner and game_day = v_cursor) then
      exit;
    elsif exists (
      select 1 from public.health_sleep_ingest
      where owner_id = p_owner and game_day = v_cursor and credited = false
    ) then
      v_misses := v_misses + 1;
    end if;
    v_cursor := v_cursor - 1;
  end loop;
  v_cand := case when v_total < 7 then 2 when v_total >= 14 and v_last7 >= 6 then 4 else 3 end;
  v_idx := greatest(array_position(v_stages, st.stage), v_cand);
  v_stage := v_stages[v_idx];
  v_size := case when v_misses >= 3 then 'small' else 'normal' end;
  v_remind := case when v_idx <= 4 then 'full' when v_idx = 5 then 'light' else 'none' end;
  v_outcome := case when v_size = 'small' then 'simplify' when v_idx > array_position(v_stages, st.stage) then 'advance' else 'holding' end;
  v_adapt := case when v_size = 'small' then 'smaller_next_step' when v_remind <> st.reminder_level and v_remind <> 'full' then 'fewer_reminders' else 'none' end;
  if exists (select 1 from public.specialist_evaluations
             where owner_id = p_owner and specialist_id = 'health' and habit_key = 'lights_out' and evidence_through = v_through) then
    return jsonb_build_object('ok', true, 'already', true, 'outcome', 'unchanged', 'stage', st.stage, 'suggested_size', st.suggested_size);
  end if;
  insert into public.specialist_evaluations
    (owner_id, specialist_id, habit_key, evidence_through, resolved_count, completed_count, outcome, stage_before, stage_after, adaptation_code)
    values (p_owner, 'health', 'lights_out', v_through, 7, v_last7, v_outcome, st.stage, v_stage, v_adapt);
  update public.specialist_habit_state
     set stage = v_stage, suggested_size = v_size, reminder_level = v_remind,
         consecutive_completed = v_last7, last_evaluated_at = pg_catalog.now()
   where owner_id = p_owner and specialist_id = 'health' and habit_key = 'lights_out';
  perform public._st_memory_system(p_owner, 'health', 'recent_follow_through', 'habit', 'verified', 'high',
    'Lights Out recorded on ' || v_last7 || ' of the last 7 nights.');
  if v_size = 'small' then
    perform public._st_memory_system(p_owner, 'health', 'size_hint', 'strategy', 'interpretation', 'low',
      'A smaller step, like setting a wind-down cue, may fit better right now. This is a guess, not a fact.');
  end if;
  return jsonb_build_object('ok', true, 'outcome', v_outcome, 'stage', v_stage, 'adaptation', v_adapt,
    'last7', v_last7, 'suggested_size', v_size, 'reminder_level', v_remind);
end $$;
revoke all on function public._st_evaluate_health(uuid) from public, anon, authenticated;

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
  if p_specialist = 'health' then return public._st_evaluate_health(u); end if;
  perform public._st_sweep(u);
  st := public._st_state(u, p_specialist);
  -- Expired unfinished rows have no completion evidence. They are unknown and
  -- are not counted as misses, so they cannot simplify the stage.
  select count(*), count(*) filter (where state = 'completed'), max(created_at)
    into v_n, v_c, v_through
    from (select state, created_at from public.quest_purpose
           where owner_id = u and specialist_id = p_specialist
             and state = 'completed'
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

notify pgrst, 'reload schema';
