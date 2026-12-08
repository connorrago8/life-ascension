-- Reverse 202611290120_missed_one_offs.sql.
-- Does not delete quest rows or XP. Dismissed rows are set back to available
-- only when this rollback runs; it is not part of normal play.

drop function if exists public.reschedule_missed_quest(uuid, date);
drop function if exists public.dismiss_missed_quest(uuid);
drop function if exists public._quest_outside_window(text, date, date);

alter table public.companion_quests drop constraint if exists companion_quests_board_notice_check;
alter table public.companion_quests drop column if exists board_notice;

-- Status values return to the previous set. Any dismissed row must be
-- available again before the old check can be restored.
update public.quest_instances set status = 'available' where status = 'dismissed';
delete from public.quest_events where event_type = 'dismissed';

alter table public.quest_instances drop constraint if exists quest_instances_status_check;
alter table public.quest_instances
  add constraint quest_instances_status_check
  check (status in ('available', 'completed', 'deferred'));

alter table public.quest_events drop constraint if exists quest_events_event_type_check;
alter table public.quest_events
  add constraint quest_events_event_type_check
  check (event_type in ('completed', 'deferred', 'resumed'));
