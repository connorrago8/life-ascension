# Treasury quest rules

Status: implementation handoff. This file contains generic rules and synthetic fixtures only; it contains no household balances, real transaction amounts, account identifiers, or Monarch exports.

## Source and calibration

The low-spend tiers were selected after a private review of Monarch activity. The historical sample has incomplete source coverage, so it is not a complete statement of household spending. These are fixed starter thresholds; do not infer zero spend from missing rows or automatically retune them. Award XP only when the day has trusted, complete coverage for every designated spending account.

## Low-spend day

Measure posted discretionary outflows for the Chicago game day. Use the existing game-day date helper; date-only imported transactions stay on their posted date. Exclude pending transactions from awards and show Pending verification if a relevant pending or unclassified expense could change the result.

Eligible categories are discretionary food away from home, shopping/personal purchases, entertainment/recreation, travel, cash withdrawals, and rideshare. Do not count groceries, rent, utilities, routine transportation, medical care, education, debt payments, credit-card payments, or transfers toward the threshold. Count sportsbook deposits and gambling fees as discretionary outflows; a gambling deposit or fee disqualifies that day from the low-spend quest regardless of the dollar threshold. Never net a withdrawal, refund, credit, or other inflow against an outflow.

| Verified daily discretionary outflow | XP |
|---|---:|
| $0.00–$25.00 | 15 |
| $25.01–$75.00 | 10 |
| Above $75.00 | 0 |

One payout maximum per owner per Chicago game day. The higher tier replaces the lower tier; never stack both. Missing coverage, pending/unclassified activity, or a gambling outflow yields 0 XP and no penalty. Over-threshold days never remove XP already earned.

## Other Treasury quest rewards

| Quest | Completion rule | XP |
|---|---|---:|
| Treasury Review | Complete the weekly review and choose a next action; no spending outcome required | 10 |
| Budget Guardian | Complete the monthly budget review and set the next month's flexible plan; overspending is not penalized | 15 |
| Debt Slayer | Complete the chosen, user-confirmed debt action or verified balance review; a 401(k) loan is an allowed generic target | 15 |
| Never Miss a Payment | Reconcile every bill due in the cycle and verify each was paid by its due date | 15 per cycle |
| Protect the Reserve | Review the user-defined reserve floor and record a plan; award for the review, not for having a particular balance | 10 |
| Subscription Audit | Review recurring subscriptions and confirm keep, cancel, or change for each | 10 monthly |
| Gambling-free week | Complete verified coverage for the week with no posted sportsbook deposit or gambling purchase | 20 weekly |
| Recovery action | After activity is detected, choose and complete a supportive next action | 10; never subtract XP |
| Six-month ramp step | Complete the current month's planned finance action | 15 per step; 25 XP once for finishing the ramp |

All cadence keys are owner-scoped and idempotent. Replaying a completion returns no additional XP. No Treasury quest can subtract XP.

## Data states

- **Data missing:** one or more designated accounts lack trusted coverage for the full day/cycle, an import failed, or a linked source is disconnected. Award 0 XP; do not infer a clean day from an empty transaction list. Show the missing-source/sync action.
- **Pending verification:** a relevant transaction is pending or its category is unknown/uncategorized. Award 0 XP until it is resolved.
- **Verified:** all designated accounts have reconciled coverage through the closed period and there are no unresolved relevant transactions. Evaluate the rule once and record the receipt.

Coverage must be written by a trusted server-side reconciler after all designated accounts are synced and the posted transaction import commits. Client-provided "clean" claims do not create coverage.

## Synthetic fixture matrix

All fixture owners, transactions, and amounts below are fabricated and must run inside a rollback transaction in disposable TEST.

| Fixture | Synthetic records | Expected state | XP |
|---|---|---|---:|
| Missing source | No coverage for one designated account; no transactions | Data missing | 0 |
| Clean no-spend day | Complete coverage; no eligible outflows | Verified | 15 |
| Strict boundary | Complete coverage; eligible outflow totals $25.00 | Verified | 15 |
| Standard boundary | Complete coverage; eligible outflow totals $25.01 or $75.00 | Verified | 10 |
| Over limit | Complete coverage; eligible outflow totals $75.01 | Verified | 0 |
| Pending category | Complete coverage; pending or uncategorized relevant expense | Pending verification | 0 |
| Gambling outflow | Complete coverage; posted sportsbook deposit plus same-day withdrawal | Verified activity; low-spend ineligible | 0 low-spend XP |
| Retry | Repeat a previously awarded owner/game-day check | Existing receipt | 0 additional |
| Excluded essentials | Complete coverage; groceries, rent, and debt payments only | Verified | 15 |
| Recovery | Activity found; user completes a supportive next action | Recovery action complete | 10; prior XP unchanged |

Tests must also assert that positive withdrawals/refunds do not reduce eligible outflow, accounts cannot read another owner's Treasury state, no XP is awarded for missing/pending data, and all synthetic rows disappear after rollback.
