create table public.finance_monarch_sync_status (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  last_attempt_at timestamptz not null,
  last_success_at timestamptz,
  inserted integer not null default 0 check (inserted >= 0),
  updated integer not null default 0 check (updated >= 0),
  last_error text check (last_error in ('sign_in_required', 'source_failed', 'import_failed')),
  report jsonb
);

alter table public.finance_monarch_sync_status enable row level security;
revoke all on public.finance_monarch_sync_status from public, anon, authenticated;
grant select on public.finance_monarch_sync_status to authenticated;
grant execute on function public.finance_caller_is_companion() to authenticated;
create policy finance_monarch_sync_status_owner on public.finance_monarch_sync_status
  for select to authenticated using (owner_id = (select auth.uid()) and not public.finance_caller_is_companion());

-- Reuse the existing finance import token, scoped to its current owner.
create function public.record_finance_monarch_sync(
  p_token_hash text, p_started_at timestamptz, p_status text,
  p_inserted integer, p_updated integer, p_report jsonb
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_owner uuid;
begin
  select t.owner_id into v_owner from public.finance_ingest_tokens t
    where t.token_hash = p_token_hash and t.revoked_at is null
      and not exists (
        select 1 from public.companion_bonds b
        where b.companion_id = t.owner_id and b.status = 'active'
      );
  if v_owner is null then
    raise exception 'Invalid or revoked finance token' using errcode = '28000';
  end if;
  if p_started_at is null or p_started_at > pg_catalog.now() + interval '1 minute'
    or p_status is null or p_status not in ('success', 'sign_in_required', 'source_failed', 'import_failed') then
    raise exception 'Invalid sync result';
  end if;
  if p_status = 'success' and (p_inserted is null or p_updated is null or
    p_inserted not between 0 and 2000 or p_updated not between 0 and 2000 or
    p_report is null or pg_catalog.jsonb_typeof(p_report) <> 'object' or pg_catalog.octet_length(p_report::text) > 2000) then
    raise exception 'Invalid sync counts or report';
  end if;

  insert into public.finance_monarch_sync_status as s
    (owner_id, last_attempt_at, last_success_at, inserted, updated, last_error, report)
  values (v_owner, p_started_at, case when p_status = 'success' then pg_catalog.now() end,
    case when p_status = 'success' then p_inserted else 0 end,
    case when p_status = 'success' then p_updated else 0 end,
    nullif(p_status, 'success'), case when p_status = 'success' then p_report end)
  on conflict (owner_id) do update
  set last_attempt_at = excluded.last_attempt_at,
      last_success_at = coalesce(excluded.last_success_at, s.last_success_at),
      inserted = case when excluded.last_error is null then excluded.inserted else s.inserted end,
      updated = case when excluded.last_error is null then excluded.updated else s.updated end,
      last_error = excluded.last_error,
      report = coalesce(excluded.report, s.report)
  where excluded.last_attempt_at >= s.last_attempt_at;
end
$$;
revoke all on function public.record_finance_monarch_sync(text,timestamptz,text,integer,integer,jsonb)
  from public, authenticated;
grant execute on function public.record_finance_monarch_sync(text,timestamptz,text,integer,integer,jsonb) to anon;
