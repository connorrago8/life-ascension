-- Restore accept without creating a profile. Profile rows stay so accounts are not deleted.

create or replace function public.companion_accept(p_code text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  u uuid := auth.uid();
  v_hash text;
  b public.companion_bonds%rowtype;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if p_code is null or length(btrim(p_code)) < 8 then raise exception 'Invitation unavailable'; end if;
  v_hash := encode(extensions.digest(pg_catalog.convert_to(lower(btrim(p_code)), 'UTF8'), 'sha256'), 'hex');
  select * into b from public.companion_bonds where token_hash = v_hash for update;
  if not found then raise exception 'Invitation unavailable'; end if;
  if b.inviter_id = u then raise exception 'You cannot accept your own invitation'; end if;
  if b.status = 'revoked' then raise exception 'Invitation revoked'; end if;
  if b.status = 'active' and b.companion_id = u then
    return jsonb_build_object('accepted', true, 'already', true, 'bondId', b.id);
  end if;
  if b.status = 'active' then raise exception 'Invitation unavailable'; end if;
  if b.expires_at <= pg_catalog.now() then raise exception 'Invitation expired'; end if;
  if exists (select 1 from public.companion_bonds where status = 'active' and u in (inviter_id, companion_id)) then
    raise exception 'You already have a companion';
  end if;
  update public.companion_bonds
    set companion_id = u, status = 'active', accepted_at = pg_catalog.now()
    where id = b.id;
  return jsonb_build_object('accepted', true, 'already', false, 'bondId', b.id);
end $$;
revoke all on function public.companion_accept(text) from public, anon;
grant execute on function public.companion_accept(text) to authenticated;

drop function if exists public.companion_ensure_profile(uuid);
alter table public.profiles drop column if exists timezone;
