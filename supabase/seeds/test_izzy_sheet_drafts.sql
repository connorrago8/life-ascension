-- TEST only. Izzy-only drafts from the one ready Drive row. Nothing is sent.
insert into public.companion_quest_drafts(bond_id, author_id, source, source_key, title, description, cadence)
select b.id, b.companion_id, 'sheet', 'sheet:4aV4xDo:' || b.id::text || ':' || row.slug, row.title, row.note, 'weekly'
from public.companion_bonds b
join (values
  ('closet', 'Clean your clothes out of the closet', null),
  ('shoes', 'Hang up the shoe rack', null),
  ('laundry', 'Do the laundry in the bedroom', null),
  ('garbage', 'Take the garbage out', 'Twice this week.'),
  ('dishes', 'Do the dishes', null),
  ('vacuum', 'Vacuum', 'Probably needed this week.')
) as row(slug, title, note) on true
where b.status = 'active' and b.companion_id is not null
on conflict (source_key) do nothing;
