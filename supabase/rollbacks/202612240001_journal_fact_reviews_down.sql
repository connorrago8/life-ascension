-- Removes only review metadata and RPC. Original journals, confirmed nutrition
-- entries and all XP/quest history are retained. Back up review metadata first.
drop function if exists public.journal_confirm_facts(uuid,jsonb);
drop table if exists public.journal_fact_reviews;
notify pgrst, 'reload schema';
