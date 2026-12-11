-- TEST only. Extend existing owner-only reflections; legacy check-ins remain intact.
alter table public.couple_checkins alter column bond_id drop not null;
alter table public.couple_checkins
  add column heavy text check (heavy is null or char_length(heavy) <= 500),
  add column appreciation text check (appreciation is null or char_length(appreciation) <= 500),
  add column weekly boolean not null default false,
  add column shared_fields text[] check (shared_fields <@ array['feeling','help','heavy','appreciation']::text[]);
alter table public.couple_checkins drop constraint couple_checkins_check;
alter table public.couple_checkins add constraint couple_checkins_has_response
  check (feeling is not null or help is not null or heavy is not null or appreciation is not null);

create function public.my_checkin_save(p_feeling text, p_heavy text, p_help text, p_appreciation text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid();
  v_id uuid;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  insert into public.couple_checkins(author_id, feeling, heavy, help, appreciation, weekly, shared_fields)
  values (u, nullif(public._couple_plain(coalesce(p_feeling,''),500),''),
    nullif(public._couple_plain(coalesce(p_heavy,''),500),''),
    nullif(public._couple_plain(coalesce(p_help,''),500),''),
    nullif(public._couple_plain(coalesce(p_appreciation,''),500),''),
    true, array[]::text[])
  returning id into v_id;
  return v_id;
end $$;

-- Explicit, per-response consent. Legacy all-entry consent is preserved until edited.
create function public.my_checkin_set_share(p_id uuid, p_field text, p_share boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid();
  c public.couple_checkins%rowtype;
  b public.companion_bonds%rowtype;
  fields text[];
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if p_field is null or p_field not in ('feeling','heavy','help','appreciation') or p_share is null then
    raise exception 'Invalid response';
  end if;
  select * into c from public.couple_checkins where id=p_id and author_id=u for update;
  if not found then raise exception 'Check-in not found'; end if;
  if (pg_catalog.to_jsonb(c)->>p_field) is null then raise exception 'Response is empty'; end if;
  fields := coalesce(c.shared_fields, case when c.shared_at is not null then
      array_remove(array[case when c.feeling is not null then 'feeling' end,case when c.help is not null then 'help' end],null)
    else array[]::text[] end);
  if p_share then
    b := public._couple_active_bond();
    -- A new connection receives only the answer explicitly selected for that connection.
    if c.bond_id is distinct from b.id then fields := array[]::text[]; end if;
    if not p_field=any(fields) then fields := array_append(fields,p_field); end if;
    update public.couple_checkins set bond_id=b.id,shared_fields=fields,shared_at=null where id=p_id and author_id=u;
  else
    update public.couple_checkins set shared_fields=array_remove(fields,p_field),shared_at=null where id=p_id and author_id=u;
  end if;
end $$;

create function public.my_checkins(p_limit integer default 20)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign-in required'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'weekly',c.weekly,
    'createdAt',c.created_at,'feeling',c.feeling,'heavy',c.heavy,'help',c.help,'appreciation',c.appreciation,
    'sharedFields',coalesce(c.shared_fields,case when c.shared_at is not null then
      array_remove(array[case when c.feeling is not null then 'feeling' end,case when c.help is not null then 'help' end],null)
      else array[]::text[] end)) order by c.created_at desc)
    from (select * from public.couple_checkins where author_id=auth.uid() order by created_at desc limit greatest(1,least(coalesce(p_limit,20),50))) c),'[]'::jsonb);
end $$;

create function public.my_checkins_shared(p_limit integer default 20)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Sign-in required'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'weekly',c.weekly,
      'feeling',case when 'feeling'=any(c.fields) then c.feeling end,
      'heavy',case when 'heavy'=any(c.fields) then c.heavy end,
      'help',case when 'help'=any(c.fields) then c.help end,
      'appreciation',case when 'appreciation'=any(c.fields) then c.appreciation end))
    from (select c.*, coalesce(c.shared_fields,case when c.shared_at is not null then array['feeling','help']::text[] else array[]::text[] end) as fields
      from public.couple_checkins c join public.companion_bonds b on b.id=c.bond_id
      where b.status='active' and u in (b.inviter_id,b.companion_id) and c.author_id<>u
        and c.author_id in (b.inviter_id,b.companion_id)
        and (cardinality(c.shared_fields)>0 or (c.shared_fields is null and c.shared_at is not null))
      order by c.created_at desc limit greatest(1,least(coalesce(p_limit,20),50))) c),'[]'::jsonb);
end $$;

-- Old sharing endpoint cannot change the selective consent of new or converted entries.
create or replace function public.couple_checkin_share(p_id uuid,p_share boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare b public.companion_bonds%rowtype;
begin
  b := public._couple_active_bond();
  update public.couple_checkins set shared_at=case when p_share then pg_catalog.now() else null end
  where id=p_id and bond_id=b.id and author_id=auth.uid() and shared_fields is null;
end $$;

revoke all on function public.my_checkin_save(text,text,text,text), public.my_checkin_set_share(uuid,text,boolean),
  public.my_checkins(integer), public.my_checkins_shared(integer) from public,anon,authenticated;
grant execute on function public.my_checkin_save(text,text,text,text), public.my_checkin_set_share(uuid,text,boolean),
  public.my_checkins(integer), public.my_checkins_shared(integer) to authenticated;
