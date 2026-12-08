-- TEST only. Reusable daily-lever templates backed by the existing quest system.
-- No XP rules or Lights Out auto-credit behavior are changed.
-- Reverse with supabase/rollbacks/202612070080_daily_quest_templates_down.sql.

create table public.life_quest_templates (
  id uuid primary key,
  template_key text not null unique check (template_key in ('lights_out', 'clean_day', 'money_move', 'izzy_moment', 'move_20')),
  title text not null,
  description text not null,
  domain text not null,
  template_kind text not null check (template_kind in ('auto_credit', 'finance_verified', 'quest')),
  cadence text not null default 'daily' check (cadence = 'daily'),
  active boolean not null default true
);

insert into public.life_quest_templates (id, template_key, title, description, domain, template_kind) values
('f0000000-0000-4000-8000-000000000001', 'lights_out', 'Lights Out', 'Be in bed by 11 PM. Existing sleep receipt and auto-credit remain authoritative.', 'physical_health', 'auto_credit'),
('f0000000-0000-4000-8000-000000000002', 'clean_day', 'Clean day', 'Choose a clear day. Urges count; only a confirmed slip resets the streak.', 'mental_health', 'quest'),
('f0000000-0000-4000-8000-000000000003', 'money_move', 'Money move', 'Make one useful money decision. Owner-only; never display transaction amounts on shared screens.', 'finance', 'finance_verified'),
('f0000000-0000-4000-8000-000000000004', 'izzy_moment', 'Izzy moment', 'Do one thoughtful thing for Izzy.', 'relationships', 'quest'),
('f0000000-0000-4000-8000-000000000005', 'move_20', 'Move 20', 'Move your body for at least 20 minutes.', 'physical_health', 'quest');

alter table public.life_daily_levers
  add column template_id uuid references public.life_quest_templates(id),
  add column quest_id uuid references public.quests(id) on delete set null;

update public.life_daily_levers l
set template_id = t.id
from public.life_quest_templates t
where t.template_key = l.lever_key;

alter table public.life_daily_levers alter column template_id set not null;
create unique index life_daily_levers_quest_unique
  on public.life_daily_levers (quest_id) where quest_id is not null;

alter table public.life_quest_templates enable row level security;
create policy life_quest_templates_read on public.life_quest_templates
  for select to authenticated using (true);
revoke all on public.life_quest_templates from public, anon, authenticated;
grant select on public.life_quest_templates to authenticated;

create or replace function public.life_lever_enable(p_key text, p_title text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  u uuid := auth.uid();
  t public.life_quest_templates%rowtype;
  v_quest uuid;
  v_day date;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  select * into t
  from public.life_quest_templates
  where template_key = p_key and active;
  if not found then raise exception 'Unknown daily lever'; end if;

  insert into public.life_daily_levers(owner_id, lever_key, title, template_id)
  values (u, t.template_key, t.title, t.id)
  on conflict (owner_id, lever_key) do update
    set title = excluded.title, template_id = excluded.template_id;

  select quest_id into v_quest
  from public.life_daily_levers
  where owner_id = u and lever_key = t.template_key
  for update;

  -- These two templates are fulfilled by their existing authoritative sources.
  -- Do not create a second Lights Out quest or a manually completed money quest.
  if t.template_kind = 'quest' and v_quest is null then
    v_day := public.quest_game_day(pg_catalog.now(), public.quest_timezone(u));
    insert into public.quests(owner_id, title, description, domain, cadence, quest_type, scheduled_for)
    values (u, t.title, t.description, t.domain, 'daily', 'scheduled', v_day)
    returning id into v_quest;
    update public.life_daily_levers
    set quest_id = v_quest
    where owner_id = u and lever_key = t.template_key;
  end if;
end $$;
revoke all on function public.life_lever_enable(text, text) from public, anon;
grant execute on function public.life_lever_enable(text, text) to authenticated;

create function public.life_lever_board()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Sign-in required'; end if;
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'key', t.template_key,
      'title', t.title,
      'description', t.description,
      'kind', t.template_kind,
      'templateId', t.id,
      'enabled', l.owner_id is not null or t.template_kind in ('auto_credit', 'finance_verified'),
      'questId', l.quest_id
    ) order by case t.template_key
      when 'lights_out' then 1 when 'clean_day' then 2 when 'money_move' then 3
      when 'izzy_moment' then 4 else 5 end)
    from public.life_quest_templates t
    left join public.life_daily_levers l
      on l.owner_id = u and l.lever_key = t.template_key
    where t.active
  ), '[]'::jsonb);
end $$;
revoke all on function public.life_lever_board() from public, anon;
grant execute on function public.life_lever_board() to authenticated;

-- Completing the reusable Clean day quest records the same non-XP streak evidence
-- used by the existing urge/slip logic. Lights Out remains on its separate path.
create function public.life_lever_record_quest_completion()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'completed' and new.completed_at is not null then
    insert into public.life_lever_ticks(owner_id, lever_key, game_day, kind)
    select new.owner_id, 'clean_day',
      public.quest_game_day(new.completed_at, public.quest_timezone(new.owner_id)), 'done'
    from public.life_daily_levers l
    where l.owner_id = new.owner_id and l.lever_key = 'clean_day' and l.quest_id = new.quest_id
    on conflict (owner_id, lever_key, game_day) do update set kind = 'done';
  end if;
  return new;
end $$;
revoke all on function public.life_lever_record_quest_completion() from public, anon, authenticated;

create trigger life_lever_quest_completion
after insert or update of status, completed_at on public.quest_instances
for each row execute function public.life_lever_record_quest_completion();
