-- Reverse 20261211195000_izzy_cat.sql. Removes the cat, its treats, outfits and game plays. No XP is touched.
drop function if exists public.cat_record_play(text, jsonb);
drop function if exists public.cat_buy(text);
drop function if exists public.cat_set_look(text, text[], boolean);
drop function if exists public.cat_set_name(text);
drop function if exists public.cat_open_carrier();
drop function if exists public.cat_state(boolean);
drop function if exists private._cat_wordle_check(text, date);
drop function if exists private._cat_streak(uuid, date);
drop function if exists private._cat_owner();
drop table if exists public.cat_game_plays;
drop table if exists public.cat_items_owned;
drop table if exists public.cat_companions;
drop table if exists private.cat_items;
drop table if exists private.cat_furs;
drop table if exists private.cat_games;
drop table if exists private.cat_config;
notify pgrst, 'reload schema';
