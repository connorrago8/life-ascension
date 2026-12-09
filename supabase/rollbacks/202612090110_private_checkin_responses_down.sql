-- Keep real reflections and consent intact: rollback is only safe before new data is written.
do $$ begin
  if exists(select 1 from public.couple_checkins where weekly or shared_fields is not null or bond_id is null) then
    raise exception 'Rollback would lose private reflection data or consent; retain the additive schema';
  end if;
end $$;
drop function public.my_checkins_shared(integer),public.my_checkins(integer),
  public.my_checkin_set_share(uuid,text,boolean),public.my_checkin_save(text,text,text,text);
create or replace function public.couple_checkin_share(p_id uuid,p_share boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare b public.companion_bonds%rowtype;
begin
  b := public._couple_active_bond();
  update public.couple_checkins set shared_at=case when p_share then pg_catalog.now() else null end
  where id=p_id and bond_id=b.id and author_id=auth.uid();
end $$;
alter table public.couple_checkins drop constraint couple_checkins_has_response;
alter table public.couple_checkins add constraint couple_checkins_check check (feeling is not null or help is not null);
alter table public.couple_checkins drop column weekly,drop column shared_fields,drop column heavy,drop column appreciation,
  alter column bond_id set not null;
