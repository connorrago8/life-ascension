-- Reverse 202612110030_oura_sleep_sync.sql.
-- Removes Oura objects. Oura rows in health_sleep_ingest must go before the source check
-- is narrowed again; Lights Out rows and XP already earned are kept (health_lights_out, xp untouched).
drop function if exists public.connector_sync_overview();
drop function if exists public.ingest_oura_sleep(jsonb);
drop function if exists public.record_connector_sync(text, text, integer);
drop function if exists public.oura_disconnect();
drop function if exists public.oura_connection();
drop function if exists public.oura_save_connection(text, text, timestamptz, boolean);
delete from public.health_sleep_ingest where source = 'oura';
alter table public.health_sleep_ingest drop constraint health_sleep_ingest_source_check;
alter table public.health_sleep_ingest add constraint health_sleep_ingest_source_check check (source = 'apple_health');
drop table if exists public.connector_sync_status;
drop table if exists public.oura_sleep_days;
drop table if exists private.oura_connections;
drop table if exists private.oura_sleep_config;
notify pgrst, 'reload schema';
