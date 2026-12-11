# Backup and rollback runbook (production launch)

Placeholders only. Never commit secrets, row data, or backup files. Backups live on the box,
outside git, in a `chmod 700` folder (e.g. `/workspace/la-prod-backup-<date>/`).

## 1. Back up (before any prod migration)

Tables that exist on prod today: profiles, quests, quest_instances, quest_progress, quest_events,
xp_ledger, api_keys (metadata only; never export key_hash to chat or git).
After launch, also include: companion_* (bonds, quests, rewards, owned cosmetics), adventurer_*,
character_appearance, quest streak tables, couple_* and journal_* (per user, by owner_id).

Option A (connector, read-only):
```sql
select json_build_object('taken_at', now(),
  'quests', (select coalesce(json_agg(t),'[]') from public.quests t),
  'quest_instances', (select coalesce(json_agg(t),'[]') from public.quest_instances t),
  'quest_events', (select coalesce(json_agg(t),'[]') from public.quest_events t),
  'xp_ledger', (select coalesce(json_agg(t),'[]') from public.xp_ledger t)
  /* ...one key per table above... */);
```
Save the result to `<backup-dir>/prod_progression_backup.json`, then `chmod 600`.

Option B (CLI, needs the DB password from Connor's vault, never typed into chat):
```bash
pg_dump "<PROD_DB_URL>" --data-only --schema=public -Fc -f <backup-dir>/prod_public_<date>.dump
```

## 2. Verify the backup

1. Live counts per table and per owner:
   `select owner_id, count(*), sum(amount) from public.xp_ledger group by 1;` (repeat per table)
2. Count the rows in the backup file per table; they must match exactly.
3. Record only counts and a sha256 of the file in the handoff. No backup = no migration.

## 3. Roll back the deploy

- Vercel: promote the previous READY production deployment
  (`vercel promote <PREVIOUS_DEPLOYMENT_URL> --scope <TEAM>` or Dashboard > Deployments > Promote).
  Current prod deployment before launch: `dpl_3JNbi7rZkrcFYRiUwpEZCUBcF8NS` (main @ ddd9918).
- Git: revert the merge commit on main with a new commit (`git revert -m 1 <MERGE_SHA>`). No force-push.

## 4. Roll back data/schema

- Each migration has a `supabase/rollbacks/<name>_down.sql` (or `.down.sql`). Apply them in
  reverse order, one at a time, through the connector. They drop only objects the migration added.
- If progression rows were damaged: in one transaction, delete the affected owner's rows from
  the table and re-insert from the backup JSON
  (`insert into public.<table> select * from json_populate_recordset(null::public.<table>, '<JSON>')`).
  Do this per table, per owner, then re-run the step 2 counts.

## 5. Post-deploy checks

1. Vercel deployment state READY; the app URL loads; no 5xx in runtime logs for 10 minutes.
2. Per-owner counts for quests, quest_instances, quest_events and xp_ledger match the backup.
3. `private.connector_modes` has no `active` rows (auto-rewards off).
4. Connor signs in, assigns a quest, completes it, sees XP go up, level/streak intact.
5. Izzy signs in (her own account), sees only her progression, completes a quest, gets XP.
   Connor and Izzy never share XP, levels, streaks or rewards.
6. If any check fails: step 3, then step 4.
