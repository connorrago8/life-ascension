-- Removes the personal-setup flag table. The app treats a missing table as personal setup on.
drop table if exists public.account_setup;
