-- Refuse to erase date audit history after real use. Preserve rows and all quest progress.
do $$ begin
  if exists(select 1 from public.couple_date_events) then
    raise exception 'Date audit history exists; retain it and use a forward compatibility migration.';
  end if;
end $$;
create or replace function public.couple_date_respond(p_quest uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare b public.companion_bonds%rowtype; q public.couple_quests%rowtype;
begin
  b := public._couple_active_bond();
  select * into q from public.couple_quests where id = p_quest and bond_id = b.id;
  if q.plan_status <> 'proposed' or q.proposed_by = auth.uid() then
    raise exception 'Date not agreed yet';
  end if;
  update public.couple_quests set plan_status = case when p_accept then 'agreed' else 'declined' end
  where id = p_quest;
end $$;
revoke all on function public.couple_date_respond(uuid, boolean) from public, anon;
grant execute on function public.couple_date_respond(uuid, boolean) to authenticated;

create or replace function public.couple_date_reschedule(p_quest uuid, p_weekday integer, p_hour integer, p_minute integer)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  b public.companion_bonds%rowtype;
  v_tz text;
  v_date date;
  v_due timestamptz;
begin
  b := public._couple_active_bond();
  if exists (select 1 from public.couple_quest_awards where quest_id = p_quest) then
    raise exception 'Date not agreed yet';
  end if;
  v_tz := public.quest_timezone(b.inviter_id);
  v_date := (pg_catalog.now() at time zone v_tz)::date;
  while pg_catalog.date_part('isodow', v_date)::integer <> p_weekday loop
    v_date := v_date + 1;
  end loop;
  v_due := (v_date::timestamp + pg_catalog.make_interval(hours => p_hour, mins => p_minute)) at time zone v_tz;
  if v_due <= pg_catalog.now() then
    v_due := ((v_date + 7)::timestamp + pg_catalog.make_interval(hours => p_hour, mins => p_minute)) at time zone v_tz;
  end if;
  update public.couple_quests
  set due_at = v_due, plan_status = 'proposed', proposed_by = auth.uid()
  where id = p_quest and bond_id = b.id;
end $$;
revoke all on function public.couple_date_reschedule(uuid, integer, integer, integer) from public, anon;
grant execute on function public.couple_date_reschedule(uuid, integer, integer, integer) to authenticated;


drop trigger couple_date_audit on public.couple_quests;
drop function public._couple_date_audit();
drop function public.couple_date_last_accepted();
drop function public.couple_date_reschedule_at(uuid,date,integer,integer,timestamptz);
drop function public.couple_date_respond_at(uuid,boolean,timestamptz);
drop function public.couple_create_date_night_at(text,text[],date,integer,integer);
drop function public._couple_date_due(date,integer,integer);
drop table public.couple_date_events;
delete from public.date_night_ideas where id between 31 and 50;
alter table public.date_night_ideas drop constraint date_night_ideas_id_check;
alter table public.date_night_ideas add constraint date_night_ideas_id_check check(id between 1 and 30);
