drop function if exists public.couple_checkins_shared(integer);
drop function if exists public.couple_checkins_mine(integer);
drop function if exists public.couple_checkin_delete(uuid);
drop function if exists public.couple_checkin_share(uuid, boolean);
drop function if exists public.couple_checkin_save(text, text, boolean);
drop table if exists public.couple_checkins;
