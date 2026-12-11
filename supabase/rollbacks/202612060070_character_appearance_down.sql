-- Reverse character appearance.

drop function if exists public.appearance_partner();
drop function if exists public.appearance_save(jsonb, integer);
drop function if exists public.appearance_get();
drop trigger if exists character_appearance_validate on public.character_appearance;
drop function if exists public.appearance_validate_row();
drop table if exists public.character_appearance;
drop table if exists public.appearance_options;
