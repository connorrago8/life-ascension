-- Neutral names for three of Izzy's wardrobe entries. Ids, levels, owned and worn rows are unchanged.
-- Rollback: supabase/rollbacks/20261211231000_neutral_cosmetic_names_down.sql.
update public.companion_cosmetic_catalog as c
set label = v.label, description = v.description
from (values
  ('nightcat-headset', 'Nightwave Headset', $d$Black audio gear with subtle illuminated edges.$d$),
  ('rune-drone', 'Wisp Drone', $d$A floating rune-powered drone that glows beside her.$d$)
) as v(id, label, description)
where c.id = v.id;
