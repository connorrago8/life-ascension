-- TEST only. Private check-ins. Sharing is per entry. Reverse with the matching rollback.

create table public.couple_checkins (
  id uuid primary key default gen_random_uuid(),
  bond_id uuid not null references public.companion_bonds(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  feeling text check (feeling is null or char_length(feeling) <= 500),
  help text check (help is null or char_length(help) <= 500),
  shared_at timestamptz,
  created_at timestamptz not null default pg_catalog.now(),
  check (feeling is not null or help is not null)
);
alter table public.couple_checkins enable row level security;
create policy couple_checkins_author_read on public.couple_checkins
  for select to authenticated using (author_id = (select auth.uid()));
revoke all on public.couple_checkins from public, anon, authenticated;
grant select on public.couple_checkins to authenticated;

create function public.couple_checkin_save(p_feeling text, p_help text, p_share boolean default false)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  b public.companion_bonds%rowtype;
  v_feeling text := nullif(public._couple_plain(coalesce(p_feeling, ''), 500), '');
  v_help text := nullif(public._couple_plain(coalesce(p_help, ''), 500), '');
  v_id uuid;
begin
  b := public._couple_active_bond();
  if v_feeling is null and v_help is null then raise exception 'Invalid check-in'; end if;
  insert into public.couple_checkins(bond_id, author_id, feeling, help, shared_at)
  values (b.id, auth.uid(), v_feeling, v_help, case when p_share then pg_catalog.now() else null end)
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.couple_checkin_save(text, text, boolean) from public, anon;
grant execute on function public.couple_checkin_save(text, text, boolean) to authenticated;

create function public.couple_checkin_share(p_id uuid, p_share boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare b public.companion_bonds%rowtype;
begin
  b := public._couple_active_bond();
  update public.couple_checkins
  set shared_at = case when p_share then pg_catalog.now() else null end
  where id = p_id and bond_id = b.id and author_id = auth.uid();
end $$;
revoke all on function public.couple_checkin_share(uuid, boolean) from public, anon;
grant execute on function public.couple_checkin_share(uuid, boolean) to authenticated;

create function public.couple_checkin_delete(p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare b public.companion_bonds%rowtype;
begin
  b := public._couple_active_bond();
  delete from public.couple_checkins where id = p_id and bond_id = b.id and author_id = auth.uid();
end $$;
revoke all on function public.couple_checkin_delete(uuid) from public, anon;
grant execute on function public.couple_checkin_delete(uuid) to authenticated;

create function public.couple_checkins_mine(p_limit integer default 20)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare b public.companion_bonds%rowtype;
begin
  b := public._couple_active_bond();
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', c.id, 'feeling', c.feeling, 'help', c.help, 'sharedAt', c.shared_at
    ) order by c.created_at desc)
    from (
      select * from public.couple_checkins
      where bond_id = b.id and author_id = auth.uid()
      order by created_at desc
      limit greatest(1, least(coalesce(p_limit, 20), 50))
    ) c
  ), '[]'::jsonb);
end $$;
revoke all on function public.couple_checkins_mine(integer) from public, anon;
grant execute on function public.couple_checkins_mine(integer) to authenticated;

create function public.couple_checkins_shared(p_limit integer default 20)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare b public.companion_bonds%rowtype;
begin
  b := public._couple_active_bond();
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', c.id, 'feeling', c.feeling, 'help', c.help, 'sharedAt', c.shared_at
    ) order by c.shared_at desc)
    from (
      select * from public.couple_checkins
      where bond_id = b.id and author_id <> auth.uid() and shared_at is not null
      order by shared_at desc
      limit greatest(1, least(coalesce(p_limit, 20), 50))
    ) c
  ), '[]'::jsonb);
end $$;
revoke all on function public.couple_checkins_shared(integer) from public, anon;
grant execute on function public.couple_checkins_shared(integer) to authenticated;
