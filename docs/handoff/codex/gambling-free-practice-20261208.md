# Gambling-free practice handoff

This branch implements one scheduled practice day per Chicago week. It does not enable the full-week quest or the six-month ramp. The Finance page schedules the next full Chicago calendar day because the existing transaction import stores statement dates without transaction times. Calendar days can vary at daylight saving transitions.

Finance evaluates a closed practice day against existing imported transactions. A posted sportsbook deposit or gambling purchase shows Activity found and offers a private recovery prompt with no XP penalty. A withdrawal or refund does not cancel a deposit. Missing coverage shows Data missing. A candidate still awaiting posting or classification shows Pending verification. A verified clean day uses the standard personal completion receipt and awards XP once per owner and practice week.

The coverage table accepts evidence from a trusted reconciler with server-side access. Only record coverage after all designated funding accounts for that owner and statement day have been reconciled. Record it after the day closes and after the settled transaction import has committed. The current Monarch sender and CSV import do not supply this evidence by themselves. For hosted TEST, seed only synthetic coverage with a disposable owner. Use a separate companion and solo account to confirm the owner result is private.

## Next hosted check

Apply migration `202612080110_gambling_free_practice.sql` to TEST through the reviewed migration process. For a disposable owner, create a closed practice-day fixture and exercise missing coverage, pending deposit, posted deposit plus withdrawal, and a clean covered day. Use separate owners or practice weeks to keep an earned result out of later scenarios. Confirm the XP ledger changes once on the clean fixture. The rollback removes practice and coverage state while retaining quest and XP history.

## Verification

Implementation SHA `92ed6ff464ecc598f81e5f9007d49a135d253bd0`. All 926 unit tests passed. A guarded Preview build with synthetic environment and local font fixtures passed. On disposable PostgreSQL 16, the synthetic practice smoke passed before and after rollback and reapply. It verifies missing coverage, a pending deposit, a posted deposit with an offsetting withdrawal, one lifetime XP award, replay after practice-state removal, and companion and solo isolation. Hosted TEST remains unrun.
