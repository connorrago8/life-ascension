-- Reverse 202612110080_golf_mode.sql.
-- XP already earned stays (quests, quest_instances and xp_ledger rows are not touched). No XP is taken away.
-- Storage: remove files in the golf-scorecards bucket with the Storage API first (direct deletes from
-- storage.objects are blocked on hosted Supabase); the bucket row is then dropped when it is empty.
drop function if exists public.golf_xp_config();
drop function if exists public.golf_discard_draft(uuid);
drop function if exists public.golf_create_draft(text, jsonb);
drop function if exists public.golf_save_round(jsonb);
drop table if exists public.golf_holes;
drop table if exists public.golf_rounds;
drop table if exists private.golf_config;
do $bucket$
begin
  if to_regclass('storage.buckets') is null then return; end if;
  execute 'drop policy if exists golf_scorecards_owner_read on storage.objects';
  execute 'drop policy if exists golf_scorecards_owner_insert on storage.objects';
  execute 'drop policy if exists golf_scorecards_owner_delete on storage.objects';
  begin
    delete from storage.buckets b where b.id = 'golf-scorecards'
      and not exists (select 1 from storage.objects o where o.bucket_id = 'golf-scorecards');
  exception when others then
    raise notice 'golf-scorecards bucket left in place: %', sqlerrm;
  end;
end
$bucket$;
notify pgrst, 'reload schema';
