-- TEST first. No awards, hearts or kindness mutations. Existing quests stay intact.
-- Reverse with supabase/rollbacks/202612090130_date_planner_polish_down.sql.
create table public.couple_date_events (
  id bigint generated always as identity primary key,
  quest_id uuid not null references public.couple_quests(id) on delete cascade,
  actor_id uuid not null,
  prior_status text,
  next_status text not null,
  prior_due timestamptz,
  next_due timestamptz,
  created_at timestamptz not null default now()
);
alter table public.couple_date_events enable row level security;
revoke all on public.couple_date_events from public, anon, authenticated;
create index couple_date_events_quest on public.couple_date_events(quest_id, id desc);

create function public._couple_date_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind <> 'date_night' then return new; end if;
  if tg_op = 'INSERT' then
    insert into public.couple_date_events(quest_id, actor_id, next_status, next_due)
    values(new.id, new.created_by, new.plan_status, new.due_at);
  elsif (old.plan_status, old.due_at, old.proposed_by) is distinct from (new.plan_status, new.due_at, new.proposed_by) then
    insert into public.couple_date_events(quest_id, actor_id, prior_status, next_status, prior_due, next_due)
    values(new.id, coalesce(auth.uid(), new.proposed_by, new.created_by), old.plan_status, new.plan_status, old.due_at, new.due_at);
  end if;
  return new;
end $$;
revoke all on function public._couple_date_audit() from public, anon, authenticated;
create trigger couple_date_audit after insert or update of plan_status, due_at, proposed_by on public.couple_quests
for each row execute function public._couple_date_audit();

create function public._couple_date_due(p_date date, p_hour integer, p_minute integer)
returns timestamptz language plpgsql stable set search_path = '' as $$
declare local_slot timestamp; due timestamptz;
begin
  if p_date is null or not isfinite(p_date) or p_hour is null or p_hour not between 0 and 23
    or p_minute is null or p_minute not between 0 and 59 then raise exception 'Invalid date night'; end if;
  local_slot := p_date::timestamp + pg_catalog.make_interval(hours => p_hour, mins => p_minute);
  due := local_slot at time zone 'America/Chicago';
  if due at time zone 'America/Chicago' <> local_slot then raise exception 'That time does not exist in Central time. Choose another.'; end if;
  return due;
end $$;
revoke all on function public._couple_date_due(date, integer, integer) from public, anon, authenticated;

create function public.couple_create_date_night_at(p_title text, p_steps text[], p_date date, p_hour integer, p_minute integer)
returns uuid language plpgsql security definer set search_path = '' as $$
declare b public.companion_bonds%rowtype; q public.couple_quests%rowtype; due timestamptz;
  v_title text; v_step text; v_steps text[] := array[]::text[]; v_seen text[] := array[]::text[]; v_pos integer := 0; v_id uuid;
begin
  b := public._couple_active_bond();
  perform 1 from public.companion_bonds where id = b.id and status = 'active' for update;
  if not found then raise exception 'No active bond'; end if;
  due := public._couple_date_due(p_date, p_hour, p_minute);
  v_title := public._couple_plain(p_title, 120);
  if v_title is null or char_length(v_title) < 1 or p_steps is null or cardinality(p_steps) not between 1 and 5 then raise exception 'Invalid date night'; end if;
  foreach v_step in array p_steps loop
    v_step := public._couple_plain(v_step, 120);
    if v_step is null or char_length(v_step) < 1 then raise exception 'Invalid date night'; end if;
    if public.couple_title_key(v_step) = any(v_seen) then continue; end if;
    v_seen := v_seen || public.couple_title_key(v_step);
    v_steps := v_steps || v_step;
  end loop;
  select * into q from public.couple_quests where bond_id = b.id and title_key = public.couple_title_key(v_title);
  if found then
    if q.kind = 'date_night' and q.created_by = auth.uid() and q.due_at = due and
      v_steps = (select array_agg(s.title order by s.position) from public.couple_quest_steps s where s.quest_id=q.id)
      then return q.id; end if;
    raise exception 'Duplicate title';
  end if;
  if due <= now() then raise exception 'Choose a future date and time.'; end if;
  insert into public.couple_quests(bond_id, title, cadence, kind, title_key, due_at, created_by)
    values(b.id, v_title, 'once', 'date_night', public.couple_title_key(v_title), due, auth.uid()) returning id into v_id;
  foreach v_step in array v_steps loop
    v_pos := v_pos + 1;
    insert into public.couple_quest_steps(quest_id,position,title) values(v_id,v_pos,v_step);
  end loop;
  return v_id;
end $$;
revoke all on function public.couple_create_date_night_at(text,text[],date,integer,integer) from public, anon;
grant execute on function public.couple_create_date_night_at(text,text[],date,integer,integer) to authenticated;

create function public.couple_date_respond_at(p_quest uuid,p_accept boolean,p_expected_due timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare b public.companion_bonds%rowtype; q public.couple_quests%rowtype; wanted text;
begin
  b := public._couple_active_bond();
  select * into q from public.couple_quests where id=p_quest and bond_id=b.id and kind='date_night' for update;
  if not found or p_accept is null then raise exception 'Date not found'; end if;
  if q.proposed_by = auth.uid() then raise exception 'Date not agreed yet'; end if;
  if q.due_at is distinct from p_expected_due then raise exception 'Date changed. Review the latest suggestion.'; end if;
  wanted := case when p_accept then 'agreed' else 'declined' end;
  if q.plan_status = wanted then return; end if;
  if q.plan_status <> 'proposed' then raise exception 'Date already responded to'; end if;
  if p_accept and (q.due_at is null or q.due_at <= now()) then raise exception 'Choose a future date and time.'; end if;
  update public.couple_quests set plan_status=wanted where id=q.id;
end $$;
revoke all on function public.couple_date_respond_at(uuid,boolean,timestamptz) from public, anon;
grant execute on function public.couple_date_respond_at(uuid,boolean,timestamptz) to authenticated;

create function public.couple_date_reschedule_at(p_quest uuid,p_date date,p_hour integer,p_minute integer,p_expected_due timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare b public.companion_bonds%rowtype; q public.couple_quests%rowtype; due timestamptz;
begin
  b := public._couple_active_bond();
  select * into q from public.couple_quests where id=p_quest and bond_id=b.id and kind='date_night' for update;
  if not found then raise exception 'Date not found'; end if;
  due := public._couple_date_due(p_date,p_hour,p_minute);
  if q.due_at = due and (q.plan_status='agreed' or (q.plan_status='proposed' and q.proposed_by=auth.uid())) then return; end if;
  if q.due_at is distinct from p_expected_due then raise exception 'Date changed. Review the latest suggestion.'; end if;
  if due <= now() then raise exception 'Choose a future date and time.'; end if;
  if exists(select 1 from public.couple_quest_marks where quest_id=q.id)
    or exists(select 1 from public.couple_quest_awards where quest_id=q.id)
    or exists(select 1 from public.couple_quest_steps where quest_id=q.id and done_at is not null)
    then raise exception 'This date already has recorded progress.'; end if;
  update public.couple_quests set due_at=due, plan_status='proposed', proposed_by=auth.uid() where id=q.id;
end $$;
revoke all on function public.couple_date_reschedule_at(uuid,date,integer,integer,timestamptz) from public, anon;
grant execute on function public.couple_date_reschedule_at(uuid,date,integer,integer,timestamptz) to authenticated;

create function public.couple_date_last_accepted() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare b public.companion_bonds%rowtype;
begin
  b := public._couple_active_bond();
  return coalesce((select jsonb_object_agg(quest_id, due) from (
    select distinct on (e.quest_id) e.quest_id, case when e.next_status='agreed' then e.next_due else e.prior_due end as due
    from public.couple_date_events e join public.couple_quests q on q.id=e.quest_id
    where q.bond_id=b.id and (e.next_status='agreed' or e.prior_status='agreed')
    order by e.quest_id,e.id desc
  ) accepted where due is not null), '{}'::jsonb);
end $$;
revoke all on function public.couple_date_last_accepted() from public, anon;
grant execute on function public.couple_date_last_accepted() to authenticated;

-- Legacy callers retain their RPC signature, but cannot mutate another bond or a non-date quest.
create or replace function public.couple_date_respond(p_quest uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare b public.companion_bonds%rowtype; due timestamptz;
begin
  b := public._couple_active_bond();
  select due_at into due from public.couple_quests where id=p_quest and bond_id=b.id and kind='date_night' for update;
  if not found then raise exception 'Date not found'; end if;
  perform public.couple_date_respond_at(p_quest,p_accept,due);
end $$;

create or replace function public.couple_date_reschedule(p_quest uuid,p_weekday integer,p_hour integer,p_minute integer)
returns void language plpgsql security definer set search_path = '' as $$
declare b public.companion_bonds%rowtype; d date; due timestamptz;
begin
  b := public._couple_active_bond();
  select due_at into due from public.couple_quests where id=p_quest and bond_id=b.id and kind='date_night' for update;
  if not found then raise exception 'Date not found'; end if;
  if p_weekday is null or p_weekday not between 1 and 7 then raise exception 'Invalid date night'; end if;
  d := (now() at time zone 'America/Chicago')::date;
  d := d + ((p_weekday - extract(isodow from d)::integer + 7) % 7);
  if public._couple_date_due(d,p_hour,p_minute) <= now() then d := d+7; end if;
  perform public.couple_date_reschedule_at(p_quest,d,p_hour,p_minute,due);
end $$;

-- Extend checked-in catalog (30 server entries on TEST); retain every existing ID.
alter table public.date_night_ideas drop constraint date_night_ideas_id_check;
alter table public.date_night_ideas add constraint date_night_ideas_id_check check(id between 1 and 50);
insert into public.date_night_ideas(id,title,blurb,cost_tag,duration_tag,setting_tag) values
  (31, 'Candleless Café', 'Brew your favorite drinks and invent a tiny café menu together.', '$', 'short', 'home'),
  (32, 'Window-Seat Stories', 'Sit by the window and each tell a favorite childhood story.', '$', 'short', 'home'),
  (33, 'Pantry Challenge', 'Make a snack from what you already have and name your creation.', '$', 'evening', 'home'),
  (34, 'Living-Room Gallery', 'Choose five favorite photos and give each a playful exhibition title.', '$', 'evening', 'home'),
  (35, 'Blanket-Fort Cinema', 'Turn your couch into a tiny theater with homemade tickets.', '$', 'evening', 'home'),
  (36, 'Two-Person Trivia', 'Write five questions each and discover something surprising.', '$', 'short', 'home'),
  (37, 'Rain Soundtrack', 'Build a playlist for the weather and listen together.', '$', 'short', 'home'),
  (38, 'Future Postcard', 'Write a postcard to your future selves without mailing it yet.', '$', 'evening', 'home'),
  (39, 'The Great Rewatch', 'Revisit a favorite show episode and discuss what changed for you.', '$', 'evening', 'home'),
  (40, 'At-Home Stargazing', 'Turn off the lights and explore a free sky map or tell constellation stories.', '$', 'short', 'home'),
  (41, 'Coffee and a neighborhood walk', 'Pick a café and wander a street you have not explored.', '$', 'short', 'out'),
  (42, 'Mystery ingredient cook-off', 'Choose an unexpected ingredient and each invent a dish.', '$', 'evening', 'home'),
  (43, 'Bookstore browse and book picks', 'Find a book for each other and explain your choices.', '$', 'short', 'out'),
  (44, 'Arcade challenge night', 'Try each other’s favorite arcade games and compare high scores.', '$$', 'evening', 'out'),
  (45, 'Museum plus dessert', 'Explore an exhibit and finish with a favorite dessert.', '$$', 'evening', 'out'),
  (46, 'Sunset walk and takeout picnic', 'Bring takeout somewhere comfortable and watch the sunset.', '$$', 'evening', 'out'),
  (47, 'Co-op game tournament', 'Pick a cooperative game and work through a challenge together.', '$', 'evening', 'home'),
  (48, 'Make-your-own pizza night', 'Choose toppings and make two pizzas to share.', '$', 'evening', 'home'),
  (49, 'Thrift-store outfit challenge', 'Choose a playful outfit for each other and try it on.', '$', 'short', 'out'),
  (50, 'Golf putting or mini-golf challenge', 'Try a putting green or a mini-golf course together.', '$$', 'short', 'out');
