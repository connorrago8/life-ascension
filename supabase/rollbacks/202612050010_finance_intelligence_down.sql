-- Reverse 202612050010_finance_intelligence.sql.
-- Drops the new award, card-config, and review tables. Does not delete xp_ledger or quests.

drop function if exists public.finance_backtest_counts();
drop function if exists public.finance_home_briefing();
drop function if exists public.finance_mark_week_reviewed();
drop function if exists public.finance_discretionary(text, numeric, boolean);
drop function if exists public.finance_grant_award(uuid, text, text, text, integer);
drop table if exists public.finance_week_reviews;
drop table if exists public.finance_card_accounts;
drop table if exists public.finance_xp_awards;
