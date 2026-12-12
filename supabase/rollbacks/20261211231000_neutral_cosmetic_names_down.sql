-- Rollback for 20261211231000_neutral_cosmetic_names: restores the content pack v1 names.
update public.companion_cosmetic_catalog as c
set label = v.label, description = v.description
from (values
  ('nightcat-headset', 'Nightcat Headset', $d$Black cat-ear audio gear with subtle illuminated edges.$d$),
  ('rune-drone', 'Wisp Drone', $d$A floating rune-powered mechanical companion.$d$)
) as v(id, label, description)
where c.id = v.id;
