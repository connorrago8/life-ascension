-- TEST only. Shared-moment hearts. Existing awards are not backfilled. Reverse with the matching rollback.

create table public.relationship_heart_credits (
  id uuid primary key default gen_random_uuid(),
  bond_id uuid not null references public.companion_bonds(id) on delete cascade,
  quest_id uuid references public.couple_quests(id) on delete set null,
  award_id uuid references public.couple_quest_awards(id) on delete set null,
  credit_day date not null,
  created_at timestamptz not null default pg_catalog.now(),
  unique (bond_id, credit_day),
  unique (award_id)
);
alter table public.relationship_heart_credits enable row level security;
create policy relationship_heart_credits_read on public.relationship_heart_credits
  for select to authenticated using (
    exists (
      select 1 from public.companion_bonds b
      where b.id = bond_id and b.status = 'active' and (select auth.uid()) in (b.inviter_id, b.companion_id)
    )
  );
revoke all on public.relationship_heart_credits from public, anon, authenticated;
grant select on public.relationship_heart_credits to authenticated;

create function public.relationship_heart_credit()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  b public.companion_bonds%rowtype;
  v_day date;
begin
  select * into b from public.companion_bonds where id = new.bond_id;
  if not found then return new; end if;
  v_day := public.quest_game_day(new.created_at, public.quest_timezone(b.inviter_id));
  insert into public.relationship_heart_credits(bond_id, quest_id, award_id, credit_day)
  values (new.bond_id, new.quest_id, new.id, v_day)
  on conflict do nothing;
  return new;
end $$;
create trigger relationship_heart_credit
  after insert on public.couple_quest_awards
  for each row execute function public.relationship_heart_credit();

create function public.relationship_hearts_summary(p_bond uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  v_credits integer;
  v_capped integer;
  v_hearts integer;
  v_ranks text[] := array['Cordial','Familiar','Friendly','In Step','Close','Trusted','In Sync','Steady','Devoted','Kindred','Hearthbound'];
begin
  select count(*) into v_credits from public.relationship_heart_credits where bond_id = p_bond;
  v_capped := least(v_credits, 30);
  v_hearts := v_capped / 3;
  return pg_catalog.jsonb_build_object(
    'credits', v_credits,
    'cap', 30,
    'hearts', v_hearts,
    'rank', v_ranks[v_hearts + 1],
    'nextRank', case when v_hearts >= 10 then null else v_ranks[v_hearts + 2] end,
    'creditsTowardNext', v_capped % 3,
    'needed', 3,
    'full', v_hearts = 10,
    'recent', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('day', c.credit_day, 'title', q.title) order by c.credit_day desc)
      from (
        select credit_day, quest_id from public.relationship_heart_credits
        where bond_id = p_bond order by credit_day desc limit 5
      ) c
      left join public.couple_quests q on q.id = c.quest_id
    ), '[]'::jsonb)
  );
end $$;
revoke all on function public.relationship_hearts_summary(uuid) from public, anon, authenticated;

create function public.relationship_hearts()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare b public.companion_bonds%rowtype;
begin
  b := public._couple_active_bond();
  return public.relationship_hearts_summary(b.id);
end $$;
revoke all on function public.relationship_hearts() from public, anon;
grant execute on function public.relationship_hearts() to authenticated;
