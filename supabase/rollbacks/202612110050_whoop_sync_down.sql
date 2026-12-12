-- Reverse 202612110050_whoop_sync.sql.
-- Removes WHOOP objects and narrows the checks again. WHOOP rows in health_sleep_ingest go before the source
-- check is narrowed; Lights Out rows and XP already earned are kept (health_lights_out and xp untouched).
-- Activity XP paid through the shared public.activity_awards is also kept. whoop_activity_days is display only.
drop function if exists public.whoop_overview();
drop function if exists public.ingest_whoop_activity(jsonb, jsonb);
drop function if exists public.ingest_whoop_sleep(jsonb);
drop function if exists public.whoop_disconnect();
drop function if exists public.whoop_connection();
drop function if exists public.whoop_save_connection(text, text, timestamptz, boolean);
delete from public.health_sleep_ingest where source = 'whoop';
alter table public.health_sleep_ingest drop constraint health_sleep_ingest_source_check;
alter table public.health_sleep_ingest add constraint health_sleep_ingest_source_check check (source in ('apple_health', 'oura'));
delete from public.connector_sync_status where connector = 'whoop';
alter table public.connector_sync_status drop constraint connector_sync_status_connector_check;
alter table public.connector_sync_status add constraint connector_sync_status_connector_check check (connector in ('oura'));
drop table if exists public.whoop_activity_days;
drop table if exists public.whoop_sleep_days;
drop table if exists private.whoop_connections;
drop table if exists private.whoop_config;
notify pgrst, 'reload schema';
