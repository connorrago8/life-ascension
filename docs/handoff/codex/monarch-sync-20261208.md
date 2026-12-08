# Monarch sync handoff

- Branch `codex/monarch-sync-20261208`, [draft PR #160](https://github.com/connorrago8/life-ascension/pull/160).
- Branch head before this handoff `f771ed01b900ec76b6e077789e4e124dce68427a`. The tested implementation was `829704a68df51506aa84c8831dda1840da3b4a95`; the intervening Treasury handoff changes were documentation only.
- Local passes: 916 unit tests, guarded Preview build and bundle scan, cron authorization and disabled-mode check, and the disposable PostgreSQL smoke for repeats, pending-to-posted updates, account privacy, and preservation of the last good result.
- Hosted TEST results remain unreported. Use the [runbook](../../monarch-sync.md) for the five checks: repeat imports, pending-to-posted update, Izzy privacy, solo privacy, and failure preserving the last good result.
- Next: record the hosted results here. For any failure, include the tested SHA, expected behavior, and a sanitized error or reproduction. Fix and rerun on this branch.
- Use synthetic data and disposable TEST accounts. Credentials and real financial data stay out of handoff files. See the [Treasury handoff](../../treasury-handoff.md) for follow-on work.
