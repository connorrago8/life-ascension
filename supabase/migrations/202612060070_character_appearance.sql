-- TEST only. Character appearance. Existing players are not backfilled.
-- Reverse with supabase/rollbacks/202612060070_character_appearance_down.sql.

create table public.appearance_options (
  kind text not null,
  option_key text not null,
  label text not null,
  art_ready boolean not null default false,
  sort smallint not null,
  primary key (kind, option_key)
);
alter table public.appearance_options enable row level security;
create policy appearance_options_read on public.appearance_options for select to authenticated using (true);
revoke all on public.appearance_options from public, anon, authenticated;
grant select on public.appearance_options to authenticated;

insert into public.appearance_options(kind, option_key, label, art_ready, sort) values
  ('body', 'legacy_original', 'Legacy Original', true, 0),
  ('body', 'slim', 'Slim', false, 1),
  ('body', 'average', 'Average', false, 2),
  ('body', 'athletic', 'Athletic', false, 3),
  ('body', 'broad', 'Broad', false, 4),
  ('body', 'curvy', 'Curvy', false, 5),
  ('body', 'stocky', 'Stocky', false, 6),
  ('skin', 'legacy_original', 'Legacy Original', true, 0),
  ('skin', 'porcelain_neutral', 'Porcelain neutral', true, 1),
  ('skin', 'light_warm', 'Light warm', true, 2),
  ('skin', 'light_olive', 'Light olive', true, 3),
  ('skin', 'medium_golden', 'Medium golden', true, 4),
  ('skin', 'medium_neutral', 'Medium neutral', true, 5),
  ('skin', 'deep_warm', 'Deep warm', true, 6),
  ('skin', 'deep_cool', 'Deep cool', true, 7),
  ('skin', 'very_deep_neutral', 'Very deep neutral', true, 8),
  ('hair_cut', 'legacy_original', 'Legacy Original', true, 0),
  ('hair_cut', 'cropped', 'Cropped', false, 1),
  ('hair_cut', 'side_part', 'Side part', false, 2),
  ('hair_cut', 'swept_back', 'Swept back', false, 3),
  ('hair_cut', 'undercut', 'Undercut', false, 4),
  ('hair_cut', 'wavy_medium', 'Wavy medium', false, 5),
  ('hair_cut', 'curly_short', 'Curly short', false, 6),
  ('hair_cut', 'long_straight', 'Long straight', false, 7),
  ('hair_cut', 'long_curly', 'Long curly', false, 8),
  ('hair_color', 'legacy_original', 'Legacy Original', true, 0),
  ('hair_color', 'black', 'Black', true, 1),
  ('hair_color', 'espresso', 'Espresso', true, 2),
  ('hair_color', 'chestnut', 'Chestnut', true, 3),
  ('hair_color', 'auburn', 'Auburn', true, 4),
  ('hair_color', 'ash_brown', 'Ash brown', true, 5),
  ('hair_color', 'dark_blonde', 'Dark blonde', true, 6),
  ('hair_color', 'silver', 'Silver', true, 7),
  ('hair_color', 'vivid_magenta', 'Vivid magenta', true, 8),
  ('eye_shape', 'legacy_original', 'Legacy Original', true, 0),
  ('eye_shape', 'round', 'Round', false, 1),
  ('eye_shape', 'almond', 'Almond', false, 2),
  ('eye_shape', 'narrow', 'Narrow', false, 3),
  ('eye_shape', 'deep_set', 'Deep set', false, 4),
  ('iris', 'legacy_original', 'Legacy Original', true, 0),
  ('iris', 'brown', 'Brown', true, 1),
  ('iris', 'hazel', 'Hazel', true, 2),
  ('iris', 'green', 'Green', true, 3),
  ('iris', 'blue', 'Blue', true, 4),
  ('iris', 'gray', 'Gray', true, 5),
  ('iris', 'violet_accent', 'Violet accent', true, 6),
  ('face', 'legacy_original', 'Legacy Original', true, 0),
  ('face', 'soft', 'Soft', false, 1),
  ('face', 'angular', 'Angular', false, 2),
  ('face', 'oval', 'Oval', false, 3),
  ('face', 'square', 'Square', false, 4),
  ('brow', 'legacy_original', 'Legacy Original', true, 0),
  ('brow', 'straight', 'Straight', false, 1),
  ('brow', 'arched', 'Arched', false, 2),
  ('brow', 'strong', 'Strong', false, 3),
  ('nose', 'legacy_original', 'Legacy Original', true, 0),
  ('nose', 'subtle', 'Subtle', false, 1),
  ('nose', 'straight', 'Straight', false, 2),
  ('nose', 'broad', 'Broad', false, 3),
  ('mouth', 'legacy_original', 'Legacy Original', true, 0),
  ('mouth', 'neutral', 'Neutral', false, 1),
  ('mouth', 'smile', 'Smile', false, 2),
  ('mouth', 'firm', 'Firm', false, 3),
  ('outfit', 'legacy_original', 'Legacy Original', true, 0),
  ('outfit', 'traveler', 'Traveler', false, 1),
  ('outfit', 'night_runner', 'Night runner', false, 2),
  ('outfit', 'lantern_keeper', 'Lantern keeper', false, 3),
  ('outfit', 'city_wanderer', 'City wanderer', false, 4);

create table public.character_appearance (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision integer not null default 1,
  body text not null default 'legacy_original',
  skin text not null default 'legacy_original',
  hair_cut text not null default 'legacy_original',
  hair_color text not null default 'legacy_original',
  eye_shape text not null default 'legacy_original',
  iris text not null default 'legacy_original',
  face text not null default 'legacy_original',
  brow text not null default 'legacy_original',
  nose text not null default 'legacy_original',
  mouth text not null default 'legacy_original',
  outfit text not null default 'legacy_original',
  creator_completed_at timestamptz null,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now()
);
alter table public.character_appearance enable row level security;
create policy character_appearance_read on public.character_appearance
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.character_appearance from public, anon, authenticated;
grant select on public.character_appearance to authenticated;

create function public.appearance_validate_row()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_kind text;
  v_key text;
begin
  foreach v_kind in array array['body','skin','hair_cut','hair_color','eye_shape','iris','face','brow','nose','mouth','outfit'] loop
    v_key := case v_kind
      when 'body' then new.body when 'skin' then new.skin when 'hair_cut' then new.hair_cut
      when 'hair_color' then new.hair_color when 'eye_shape' then new.eye_shape when 'iris' then new.iris
      when 'face' then new.face when 'brow' then new.brow when 'nose' then new.nose
      when 'mouth' then new.mouth else new.outfit end;
    if not exists (select 1 from public.appearance_options o where o.kind = v_kind and o.option_key = v_key) then
      raise exception 'Unknown appearance';
    end if;
  end loop;
  return new;
end $$;
create trigger character_appearance_validate
  before insert or update on public.character_appearance
  for each row execute function public.appearance_validate_row();

create function public.appearance_get()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  u uuid := auth.uid();
  row public.character_appearance%rowtype;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  select * into row from public.character_appearance where user_id = u;
  return jsonb_build_object(
    'revision', case when row.user_id is null then 0 else row.revision end,
    'completed', row.creator_completed_at is not null,
    'appearance', jsonb_build_object(
      'body', coalesce(row.body, 'legacy_original'),
      'skin', coalesce(row.skin, 'legacy_original'),
      'hair_cut', coalesce(row.hair_cut, 'legacy_original'),
      'hair_color', coalesce(row.hair_color, 'legacy_original'),
      'eye_shape', coalesce(row.eye_shape, 'legacy_original'),
      'iris', coalesce(row.iris, 'legacy_original'),
      'face', coalesce(row.face, 'legacy_original'),
      'brow', coalesce(row.brow, 'legacy_original'),
      'nose', coalesce(row.nose, 'legacy_original'),
      'mouth', coalesce(row.mouth, 'legacy_original'),
      'outfit', coalesce(row.outfit, 'legacy_original')
    ),
    'options', (
      select jsonb_object_agg(kind, opts) from (
        select o.kind, jsonb_agg(jsonb_build_object('key', o.option_key, 'label', o.label) order by o.sort) as opts
        from public.appearance_options o
        where o.art_ready
        group by o.kind
      ) s
    )
  );
end $$;
revoke all on function public.appearance_get() from public, anon;
grant execute on function public.appearance_get() to authenticated;

create function public.appearance_save(p_appearance jsonb, p_expected_revision integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  u uuid := auth.uid();
  row public.character_appearance%rowtype;
  v_kind text;
  v_key text;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  foreach v_kind in array array['body','skin','hair_cut','hair_color','eye_shape','iris','face','brow','nose','mouth','outfit'] loop
    v_key := p_appearance->>v_kind;
    if v_key is null or not exists (
      select 1 from public.appearance_options o
      where o.kind = v_kind and o.option_key = v_key and o.art_ready
    ) then
      raise exception 'That style isn''t ready on this device. Choose another or try again.';
    end if;
  end loop;
  select * into row from public.character_appearance where user_id = u for update;
  if row.user_id is null then
    if p_expected_revision is distinct from 0 then
      raise exception 'Appearance changed elsewhere';
    end if;
    insert into public.character_appearance(
      user_id, revision, body, skin, hair_cut, hair_color, eye_shape, iris, face, brow, nose, mouth, outfit, creator_completed_at
    ) values (
      u, 1,
      p_appearance->>'body', p_appearance->>'skin', p_appearance->>'hair_cut', p_appearance->>'hair_color',
      p_appearance->>'eye_shape', p_appearance->>'iris', p_appearance->>'face', p_appearance->>'brow',
      p_appearance->>'nose', p_appearance->>'mouth', p_appearance->>'outfit', pg_catalog.now()
    );
  else
    if p_expected_revision is distinct from row.revision then
      raise exception 'Appearance changed elsewhere';
    end if;
    update public.character_appearance set
      revision = revision + 1,
      body = p_appearance->>'body', skin = p_appearance->>'skin', hair_cut = p_appearance->>'hair_cut',
      hair_color = p_appearance->>'hair_color', eye_shape = p_appearance->>'eye_shape', iris = p_appearance->>'iris',
      face = p_appearance->>'face', brow = p_appearance->>'brow', nose = p_appearance->>'nose',
      mouth = p_appearance->>'mouth', outfit = p_appearance->>'outfit',
      creator_completed_at = coalesce(creator_completed_at, pg_catalog.now()),
      updated_at = pg_catalog.now()
    where user_id = u;
  end if;
  return public.appearance_get();
end $$;
revoke all on function public.appearance_save(jsonb, integer) from public, anon;
grant execute on function public.appearance_save(jsonb, integer) to authenticated;

create function public.appearance_partner()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  u uuid := auth.uid();
  v_partner uuid;
  row public.character_appearance%rowtype;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  select case when inviter_id = u then companion_id else inviter_id end into v_partner
  from public.companion_bonds
  where status = 'active' and u in (inviter_id, companion_id);
  if v_partner is null then raise exception 'Companion connection required'; end if;
  select * into row from public.character_appearance where user_id = v_partner;
  return jsonb_build_object(
    'body', coalesce(row.body, 'legacy_original'),
    'skin', coalesce(row.skin, 'legacy_original'),
    'hair_cut', coalesce(row.hair_cut, 'legacy_original'),
    'hair_color', coalesce(row.hair_color, 'legacy_original'),
    'eye_shape', coalesce(row.eye_shape, 'legacy_original'),
    'iris', coalesce(row.iris, 'legacy_original'),
    'face', coalesce(row.face, 'legacy_original'),
    'brow', coalesce(row.brow, 'legacy_original'),
    'nose', coalesce(row.nose, 'legacy_original'),
    'mouth', coalesce(row.mouth, 'legacy_original'),
    'outfit', coalesce(row.outfit, 'legacy_original')
  );
end $$;
revoke all on function public.appearance_partner() from public, anon;
grant execute on function public.appearance_partner() to authenticated;
