# Treasury quest rules

Status: flexible starting rules for the Treasury engine. This file contains generic settings and synthetic fixtures only. All personal thresholds, account labels, transactions, balances, and notes stay in private owner settings and are not written here.

## Hard rules

- Quests evaluate automatically from trusted, committed Monarch syncs. No manual completion controls.
- A missing source window gives 0 XP, no penalty, and a `Data missing` state. Pending or unclassified activity gives 0 XP until verified.
- No Treasury rule subtracts XP. A miss may end a streak or offer a recovery quest. Previously earned XP is never removed.
- Settings belong to the owner. Every edit is versioned and logged with one-tap undo. Categories and merchant keywords are editable settings.
- Trusted syncs re-evaluate the last seven closed game days so late or corrected activity can update results. Refunds reduce eligible spend.
- Real financial values stay server-side in owner-only data. TEST only; additive migration with rollback; no merge without Connor's approval.

## Engine

A quest definition stores a key, name, description, active state, cadence, rule type, JSON parameters, XP, streak bonus, version, and update time. Supported cadences: daily, weekly, monthly, event. Supported rule types:

- `no_activity_in`
- `spend_under`
- `balance_up` / `balance_down`
- `paid_by_due`
- `milestone`
- `new_recurring_charge`
- `balance_below`

Starter values are editable defaults, not fixed rules. New quests should reuse a supported rule type when possible.

## Starter definitions

- Gambling-free day with a configurable streak bonus.
- Weekly on-pace flexible spending quest.
- Quiet-day tiers, initially 15 XP up to $25 eligible spend and 10 XP up to $75. These are editable starter values.
- Comeback week after a missed week.
- Never Miss a Payment.
- Debt going down, savings going up, and goal-fund milestones.
- New subscription review.
- Reserve-below-floor recovery prompt; the low-balance state itself awards no XP.

XP should stay near non-finance quests requiring similar effort. Thresholds and XP must remain editable in the app without a new build.

## Data and review states

- **Data missing:** trusted sync coverage does not span the whole rule window, or a required account/balance is absent. Award zero and show a sync action.
- **Pending verification:** a potentially relevant transaction is pending or uncategorized. Award zero until resolved.
- **Matched / not matched:** evaluate only with complete trusted coverage. Positive refunds reduce eligible spend. Transfers and configured exclusions do not count toward spending thresholds.
- **Paused for review:** “This isn't right” pauses the quest and records a private case. XP already earned is untouched.

The last-month preview runs against private data on the server and returns only quest names, XP, and status to the signed-in owner. The monthly note is private; automated systems may suggest changes, but Connor approves edits. Change log undo restores previous settings while retaining the history.

## Synthetic fixture matrix

All owners, accounts, transactions, bill entries, and balances below are fabricated and must run in disposable TEST. The SQL smoke test must roll all fixtures back.

| Fixture | Synthetic setup | Expected result |
|---|---|---|
| Missing source | One required account lacks coverage | Data missing; 0 XP |
| Clean daily window | Full coverage, no eligible outflow | Evaluate the configured quiet-day tier |
| Editable threshold | Change a tier in settings | New threshold applies without code change |
| Refund | Eligible spend followed by a posted refund | Refund reduces eligible period spend |
| Pending / unknown | Pending or unclassified expense | Pending verification; 0 XP |
| Gambling activity | Synthetic sportsbook outflow plus a withdrawal | Activity remains found; gambling-free rule misses |
| Late correction | Replace a posted transaction inside the rolling window | All impacted closed daily results re-evaluate |
| Retry | Re-submit a previously awarded sync/result | Existing receipt; no additional XP |
| Balance rule | Missing snapshot or incomplete account coverage | Data missing; 0 XP |
| Reserve prompt | Balance below the private floor | Prompt only; the low balance earns 0 XP |
| Privacy | Read another synthetic owner's records | No rows returned |
| Rollback | Run migration and smoke fixture transaction, then rollback | Synthetic rows removed; existing finance and XP history retained |
