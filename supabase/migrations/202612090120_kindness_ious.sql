-- TEST only. Mutually agreed acts, private trigger rules, permanent redemption receipts.
-- Source tables are read only; no quest, XP, health or finance records are modified.
create table public.kindness_agreements (
  bond_id uuid primary key references public.companion_bonds(id),
  acts text[] not null check (cardinality(acts) between 1 and 6 and
    acts <@ array['groceries','massage','dinner','movie','coffee','walk']::text[]),
  proposed_by uuid not null references auth.users(id),
  revision uuid not null default gen_random_uuid(),
  accepted_at timestamptz,
  paused_at timestamptz
);
create table public.kindness_rules (
  bond_id uuid not null references public.kindness_agreements(bond_id),
  trigger_key text not null check (trigger_key in ('late_nights','chore','clean_slip')),
  act text not null check (act in ('groceries','massage','dinner','movie','coffee','walk')),
  active boolean not null default true,
  effective_on date not null,
  primary key (bond_id,trigger_key)
);
create table public.kindness_ious (
  id uuid primary key default gen_random_uuid(),
  bond_id uuid not null references public.kindness_agreements(bond_id),
  trigger_key text not null check (trigger_key in ('late_nights','chore','clean_slip')),
  occurrence text not null,
  act text not null check (act in ('groceries','massage','dinner','movie','coffee','walk')),
  created_at timestamptz not null default now(),
  redeemed_at timestamptz,
  unique(bond_id,trigger_key,occurrence)
);
alter table public.kindness_agreements enable row level security;
alter table public.kindness_rules enable row level security;
alter table public.kindness_ious enable row level security;
revoke all on public.kindness_agreements, public.kindness_rules, public.kindness_ious from public,anon,authenticated;
-- All reads/writes go through purpose-specific authenticated RPCs. No reason column is exposed.

create function public.kindness_propose(p_acts text[]) returns void
language plpgsql security definer set search_path='' as $$
declare b public.companion_bonds%rowtype; v_acts text[];
begin
  b:=public._couple_active_bond();
  select array_agg(distinct x order by x) into v_acts from unnest(p_acts) as x;
  if v_acts is null or array_position(v_acts,null) is not null or cardinality(v_acts) not between 1 and 6
    or not (v_acts <@ array['groceries','massage','dinner','movie','coffee','walk']::text[]) then
    raise exception 'Choose at least one supported kind act'; end if;
  -- Reject duplicate pending proposal changes by the same person.
  insert into public.kindness_agreements(bond_id,acts,proposed_by) values(b.id,v_acts,auth.uid())
  on conflict(bond_id) do update set acts=excluded.acts,proposed_by=excluded.proposed_by,
    revision=gen_random_uuid(),accepted_at=null,paused_at=null
  where public.kindness_agreements.paused_at is not null or public.kindness_agreements.acts is distinct from excluded.acts
    or (public.kindness_agreements.accepted_at is null and public.kindness_agreements.proposed_by<>auth.uid());
end $$;

create function public.kindness_respond(p_revision uuid,p_accept boolean) returns void
language plpgsql security definer set search_path='' as $$
declare b public.companion_bonds%rowtype; a public.kindness_agreements%rowtype;
begin
  b:=public._couple_active_bond();
  select * into a from public.kindness_agreements where bond_id=b.id for update;
  if not found or a.revision<>p_revision or p_revision is null or p_accept is null then raise exception 'Proposal changed'; end if;
  if a.proposed_by=auth.uid() then raise exception 'Your partner must accept'; end if;
  if a.accepted_at is not null or a.paused_at is not null then return; end if;
  if p_accept then
    update public.kindness_agreements set accepted_at=now() where bond_id=b.id;
    -- Consent applies prospectively. Existing receipts remain even when the list changes.
    update public.kindness_rules set active=false where bond_id=b.id;
  else
    -- Passing pauses all new triggers. The proposal can be revised without guilt or debt.
    update public.kindness_agreements set paused_at=now() where bond_id=b.id;
    update public.kindness_rules set active=false where bond_id=b.id;
  end if;
end $$;

create function public.kindness_pause() returns void
language plpgsql security definer set search_path='' as $$
declare b public.companion_bonds%rowtype;
begin
  b:=public._couple_active_bond();
  update public.kindness_agreements set accepted_at=null,paused_at=now() where bond_id=b.id;
  update public.kindness_rules set active=false where bond_id=b.id;
end $$;

create function public.kindness_set_rule(p_trigger text,p_act text,p_enabled boolean) returns void
language plpgsql security definer set search_path='' as $$
declare b public.companion_bonds%rowtype; a public.kindness_agreements%rowtype; today date;
begin
  b:=public._couple_active_bond();
  if b.inviter_id<>auth.uid() then raise exception 'Private owner setting'; end if;
  if p_trigger is null or p_trigger not in ('late_nights','chore','clean_slip') or p_enabled is null then raise exception 'Invalid rule'; end if;
  select * into a from public.kindness_agreements where bond_id=b.id for update;
  if not found or a.accepted_at is null then raise exception 'Agree on kind acts first'; end if;
  if not p_enabled then
    update public.kindness_rules set active=false where bond_id=b.id and trigger_key=p_trigger;
    return;
  end if;
  if p_act is null or not(p_act=any(a.acts)) then raise exception 'Choose an agreed act'; end if;
  today:=public.quest_game_day(now(),'America/Chicago');
  insert into public.kindness_rules(bond_id,trigger_key,act,effective_on) values(b.id,p_trigger,p_act,today+1)
  on conflict(bond_id,trigger_key) do update set act=excluded.act,active=true,effective_on=excluded.effective_on
  where public.kindness_rules.act<>excluded.act or not public.kindness_rules.active;
end $$;

-- Internal evaluator. It is called only from the active-bond RPC, never exposed directly.
create function public._kindness_evaluate(p_bond uuid) returns void
language plpgsql security definer set search_path='' as $$
declare b public.companion_bonds%rowtype; a public.kindness_agreements%rowtype; r public.kindness_rules%rowtype; today date;
begin
  select * into b from public.companion_bonds where id=p_bond and status='active';
  if not found then return; end if;
  select * into a from public.kindness_agreements where bond_id=b.id and accepted_at is not null for update;
  if not found then return; end if;
  today:=public.quest_game_day(now(),'America/Chicago');
  for r in select * from public.kindness_rules where bond_id=b.id and active and act=any(a.acts) loop
    if r.trigger_key='late_nights' then
      -- Only actual in-night late sleep observations count, after the existing correction window.
      -- A missing import, duplicate/on-time import, or credited manual night is never a miss.
      insert into public.kindness_ious(bond_id,trigger_key,occurrence,act)
      select b.id,r.trigger_key,public.quest_week_start(s.game_day)::text,r.act
      from public.health_sleep_ingest s
      where s.owner_id=b.inviter_id and not s.credited and s.game_day>=r.effective_on and s.game_day<today-2
        and s.sleep_start>((s.game_day::timestamp+time '23:00') at time zone 'America/Chicago')
        and s.sleep_start<(((s.game_day+1)::timestamp+time '05:00') at time zone 'America/Chicago')
        and not exists(select 1 from public.health_lights_out l where l.owner_id=s.owner_id and l.game_day=s.game_day)
      group by public.quest_week_start(s.game_day)
      having count(distinct s.game_day)>=3
      on conflict(bond_id,trigger_key,occurrence) do nothing;
    elsif r.trigger_key='clean_slip' then
      -- Explicit self-report only, never infer from missing data.
      insert into public.kindness_ious(bond_id,trigger_key,occurrence,act)
      select b.id,r.trigger_key,t.game_day::text,r.act from public.life_lever_ticks t
      where t.owner_id=b.inviter_id and t.lever_key='clean_day' and t.kind='slip'
        and t.game_day>=r.effective_on and t.game_day<today
      on conflict(bond_id,trigger_key,occurrence) do nothing;
    end if;
  end loop;
end $$;
revoke all on function public._kindness_evaluate(uuid) from public,anon,authenticated,service_role;

-- One eligibility predicate for both the private candidate list and confirmation.
create function public._kindness_chore_candidates(p_owner uuid,p_from date,p_today date)
returns table(id uuid,title text,due_date date) language sql stable security invoker set search_path='' as $$
  select i.id,q.title,i.due_date from public.quest_instances i
  join public.quests q on q.id=i.quest_id and q.owner_id=i.owner_id
  left join lateral (select max(c.due_on) due_on from public.companion_quests c
    where c.instance_id=i.id and c.to_user=p_owner and c.status='accepted') partner on true
  where i.owner_id=p_owner and q.quest_type='scheduled' and q.cadence in ('daily','once','weekly')
    and (q.domain='home' or (q.domain='relationships' and lower(q.title) ~ '(laundry|dish(es)?|trash|recycl|clean|vacuum|sweep|mop|fold|tidy|chore)'))
    and i.status in ('available','deferred','dismissed') and i.due_date>=p_from
    and (case when q.companion_one_shot or partner.due_on is not null then coalesce(partner.due_on,q.scheduled_for,i.due_date)+7
      when q.cadence='weekly' then i.due_date+8 else i.due_date+2 end)<p_today
    and not exists(select 1 from public.xp_ledger l where l.instance_id=i.id)
    and not exists(select 1 from public.companion_quests c where c.instance_id=i.id and c.status='declined')
$$;
revoke all on function public._kindness_chore_candidates(uuid,date,date) from public,anon,authenticated,service_role;

-- Chore misses need an explicit owner confirmation. A due date alone never creates an IOU.
create function public.kindness_confirm_chore(p_instance uuid) returns void
language plpgsql security definer set search_path='' as $$
declare b public.companion_bonds%rowtype; a public.kindness_agreements%rowtype; r public.kindness_rules%rowtype; today date;
begin
  b:=public._couple_active_bond();
  if b.inviter_id<>auth.uid() then raise exception 'Private owner setting'; end if;
  select * into a from public.kindness_agreements where bond_id=b.id and accepted_at is not null for update;
  if not found then raise exception 'Agree on kind acts first'; end if;
  select * into r from public.kindness_rules where bond_id=b.id and trigger_key='chore' and active and act=any(a.acts);
  if not found then raise exception 'Chore rule is not enabled'; end if;
  today:=public.quest_game_day(now(),'America/Chicago');
  perform 1 from public.quest_instances where id=p_instance and owner_id=b.inviter_id for update;
  if not found then raise exception 'Choose an unfinished past chore after its completion window'; end if;
  if not exists(select 1 from public._kindness_chore_candidates(b.inviter_id,r.effective_on,today) c where c.id=p_instance) then
    raise exception 'Choose an unfinished past chore after its completion window'; end if;
  insert into public.kindness_ious(bond_id,trigger_key,occurrence,act) values(b.id,'chore',p_instance::text,r.act)
  on conflict(bond_id,trigger_key,occurrence) do nothing;
end $$;

create function public.kindness_state() returns jsonb
language plpgsql security definer set search_path='' as $$
declare b public.companion_bonds%rowtype; a public.kindness_agreements%rowtype;
begin
  b:=public._couple_active_bond();
  perform public._kindness_evaluate(b.id);
  select * into a from public.kindness_agreements where bond_id=b.id;
  return jsonb_build_object('canRedeem',b.companion_id=auth.uid(),
    'agreement',case when a.bond_id is null then null else jsonb_build_object('acts',a.acts,'revision',a.revision,
      'proposedByMe',a.proposed_by=auth.uid(),'accepted',a.accepted_at is not null,'paused',a.paused_at is not null) end,
    'ious',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'act',i.act,'redeemed',i.redeemed_at is not null)
      order by i.redeemed_at nulls first,i.created_at desc) from public.kindness_ious i where i.bond_id=b.id),'[]'::jsonb));
end $$;

create function public.kindness_private_state() returns jsonb
language plpgsql security definer set search_path='' as $$
declare b public.companion_bonds%rowtype; today date;
begin
  b:=public._couple_active_bond();
  if b.inviter_id<>auth.uid() then raise exception 'Private owner setting'; end if;
  today:=public.quest_game_day(now(),'America/Chicago');
  return jsonb_build_object('rules',coalesce((select jsonb_agg(jsonb_build_object('trigger',r.trigger_key,'act',r.act,'active',r.active))
    from public.kindness_rules r where r.bond_id=b.id),'[]'::jsonb),
    'chores',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'title',c.title,'day',c.due_date)) from
      (select c.id,c.title,c.due_date from public.kindness_rules r
       join public.kindness_agreements a on a.bond_id=r.bond_id and a.accepted_at is not null and r.act=any(a.acts)
       cross join lateral public._kindness_chore_candidates(b.inviter_id,r.effective_on,today) c
       where r.bond_id=b.id and r.trigger_key='chore' and r.active
         and not exists(select 1 from public.kindness_ious m where m.bond_id=b.id and m.trigger_key='chore' and m.occurrence=c.id::text)
              order by c.due_date desc limit 30) c),'[]'::jsonb));
end $$;

create function public.kindness_redeem(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare b public.companion_bonds%rowtype;
begin
  b:=public._couple_active_bond();
  if b.companion_id<>auth.uid() then raise exception 'Only the recipient can mark a kind act done'; end if;
  update public.kindness_ious set redeemed_at=coalesce(redeemed_at,now()) where id=p_id and bond_id=b.id;
  if not found then raise exception 'Kind act not found'; end if;
end $$;

revoke all on function public.kindness_propose(text[]),public.kindness_respond(uuid,boolean),
  public.kindness_set_rule(text,text,boolean),public.kindness_confirm_chore(uuid),
  public.kindness_state(),public.kindness_private_state(),public.kindness_redeem(uuid),public.kindness_pause() from public,anon,authenticated;
grant execute on function public.kindness_propose(text[]),public.kindness_respond(uuid,boolean),
  public.kindness_set_rule(text,text,boolean),public.kindness_confirm_chore(uuid),
  public.kindness_state(),public.kindness_private_state(),public.kindness_redeem(uuid),public.kindness_pause() to authenticated;
