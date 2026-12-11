# Life Ascension Monarch sync

Life Ascension receives Monarch transactions through its existing Finance import endpoint. This change adds a sender that maps the source transactions to that contract, calls the import handler, and records a private sync result. The sender accepts a replaceable Monarch client. The deployment currently uses a fixed synthetic client on TEST.

## TEST operation

- Use an immutable Vercel Preview connected to Supabase TEST project `njqwwimzrsunheehnnnt`. Apply `202612080070_monarch_sync_status.sql` to TEST through the reviewed migration process.
- Use a disposable Finance owner, a bonded companion, and a separate solo TEST account. Create the import token on the disposable owner's Finance page. Set `MONARCH_SYNC_FINANCE_TOKEN` through secure Preview settings and reuse the existing `CRON_SECRET`. Keep real Monarch credentials and financial data out of TEST.
- Set `MONARCH_SYNC_TEST_FIXTURE` to `pending`, then invoke `GET /api/finance/monarch/cron` with the cron bearer secret. Repeat the call on the same Chicago game day and confirm the second import adds zero rows.
- Set the fixture to `posted` on a Preview of the same revision and invoke the route again on that game day. It should update the original row and keep one transaction. Use `sign_in_required` and `source_failed` to exercise the error states. The last successful counts and report stay visible when a later attempt fails.
- Sign in as the companion and solo accounts. Both should see zero rows from the owner's transactions and sync status. Confirm the owner can see the actual result on Finance.

Vercel cron configuration registers a daily call at 12:15 UTC. Vercel schedules cron on production deployments, so the synthetic Preview lane must be invoked manually. The route is inert outside an explicitly configured Preview with the TEST project. The production import flow and workflows are unchanged.

## TEST rollback

Disable `MONARCH_SYNC_TEST_FIXTURE` on the Preview before rolling back. Apply `supabase/rollbacks/202612080070_monarch_sync_status_down.sql` through the reviewed TEST migration process. The rollback removes the sync status history and leaves imported transactions and Finance import tokens in place.

## Data and reporting

The last sync report covers the posted transactions in that pull. It separates spending, transfers in and out, card payments, and sportsbook deposits and withdrawals by source category. It uses the source's normalized convention of negative outflows and positive inflows. It reports debt change only when the source provides comparable current and previous balance snapshots. Without those snapshots, Finance shows “No balance data.” The cron response returns only a status.

## Future live connection

The sender interface accepts a live client after that client has been verified. This branch does not implement a provider login or enable real imports. Verify the community client's session persistence, MFA workflow, lookback window and stable transaction IDs in a suitable runtime. Use a separately approved receiving environment for real data and keep the Monarch session separate from both the scheduling secret and the Finance import token.

## Year-in-review baseline

The design notes mention an annual review. They do not record a completed trial against historical spending. If a prior review exists in Drive or another workspace, reconcile its dates, budget categories, and findings before using it as the baseline. A new review should use an approved historical export, separate transfers and card payments from spending, and link recurring patterns to specific decisions.
