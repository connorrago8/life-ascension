-- Reverse seasonal event cosmetics. Existing level and activity rows stay.

drop function if exists public.adventurer_mark_event_seen();
drop function if exists public.adventurer_event_wardrobe();
drop function if exists public.season_event_board();
drop function if exists public.season_event_sync();
drop function if exists public._season_event_sync(uuid, timestamptz);
drop function if exists public.season_event_current(timestamptz);
drop function if exists public.season_event_window(text, integer);

drop table if exists public.season_event_progress;
drop table if exists public.season_event_awards;
drop table if exists public.season_event_quests;
drop table if exists public.season_events;
drop table if exists public.adventurer_event_owned;

delete from public.companion_worn_cosmetics where cosmetic_id like 'evt-%';
delete from public.companion_owned_cosmetics where cosmetic_id like 'evt-%';
delete from public.adventurer_worn where cosmetic_id like 'evt-%';
delete from public.companion_cosmetic_catalog where id like 'evt-%';
delete from public.adventurer_cosmetic_catalog where id like 'evt-%';

alter table public.companion_cosmetic_catalog drop column if exists art_ready;
alter table public.adventurer_cosmetic_catalog drop column if exists art_ready;
alter table public.adventurer_cosmetic_catalog drop column if exists grant_kind;

alter table public.companion_cosmetic_catalog drop constraint if exists companion_cosmetic_catalog_grant_kind_check;
alter table public.companion_cosmetic_catalog add constraint companion_cosmetic_catalog_grant_kind_check
  check (grant_kind in ('level', 'activity'));
alter table public.companion_cosmetic_catalog drop constraint if exists companion_cosmetic_catalog_slot_check;
alter table public.companion_cosmetic_catalog add constraint companion_cosmetic_catalog_slot_check
  check (slot in (
    'top', 'bottom', 'boots', 'gloves', 'jacket', 'head', 'face', 'hair', 'tattoo', 'hip', 'aura', 'companion', 'back', 'accessory'
  ));
