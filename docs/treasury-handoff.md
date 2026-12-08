# Life Ascension Treasury quest handoff

Build this after the hosted Two-Heroes trials clear. Start with Gambling-free week. Keep the existing transaction importer and the existing payment, review, and no-spend quest flows. Build against synthetic TEST patterns. The historical reviews inform the quest design. Real records and amounts belong in the private analysis workspace.

## Quest rules

| Quest | Completion and threshold | Required evidence |
| --- | --- | --- |
| Gambling-free week | Zero posted sportsbook deposits or gambling purchases in a closed game week. A withdrawal or refund never cancels a deposit for this quest. Month 1 practice windows are 1–3 days and carry a different label. | Full coverage for designated funding accounts for the window. Show “Data missing for this week. Sync or import transactions to verify it.” when account coverage is absent or incomplete. Keep the result unknown, with no XP or penalty. Use “Pending verification” when coverage exists and a transaction is awaiting posting or classification. |
| Budget Guardian | Monthly posted flex spending at or below the owner-configured ceiling. Use $3,000 in synthetic QA. Use agreed flexible categories and exclude transfers, card payments, and duplicate records. Keep gambling spending visible as its own flex category whenever the configured budget includes it. | Closed calendar month with complete coverage and definitions pinned at the start of the period. |
| Low-spend days | Earn the period's target number of qualifying days according to the ramp. A qualifying day has zero posted discretionary spending by default. Scheduled bills, minimum debt payments, internal transfers, and essential spending are outside the discretionary count. | Closed game day and complete coverage of the spending accounts. Reuse the existing No-Spend Day verifier where its category definition matches. |
| Debt Slayer | Once per month, meet the user-set extra-payment target beyond minimums, with a smaller ending balance for the targeted debt and the reserve still at or above its floor. Eligible targets include credit cards and loans, including a 401(k) loan when tracked as a separate debt account. Leave at 0 XP until the evidence is available. | Comparable verified debt snapshots, an identified extra payment, and a current reserve snapshot. A transaction alone does not establish debt progress. |
| Never Miss a Payment | Verify every configured minimum reached its creditor by its due date. Preserve per-bill confirmation. A partial payment earns no completion until the minimum is met. | Verified amount and due date, plus matched posted payments or creditor confirmation. Use the creditor's stated effective date where available. |
| Treasury Review | Review the week's posted totals and explicitly acknowledge one decision or adjustment. Existing spending-review verification supplies the totals. | Owner acknowledgment tied to the closed week and a saved summary version. |
| Protect the Reserve | Weekly verified eligible cash is at or above the owner-set floor. Days without usable balance data remain unknown. | Recent comparable cash snapshots for eligible accounts. Exclude available credit and retirement balances. |
| Subscription Audit | Review one recurring charge each month and record Keep, Cancel, or Investigate. A Keep decision counts. | A recurring charge linked to an owner acknowledgment. Cancellation is optional and happens outside the quest. |

## Six-month ramp

Months count from Treasury enrollment. These are proposed defaults. Minimum payments and the reserve floor remain safeguards throughout. A blank debt target or reserve floor keeps its quest in setup.

| Month | Gambling practice | Other active targets |
| --- | --- | --- |
| 1 | One 24-hour deposit-free window per week. Start with three consecutive days once ready. | Confirm upcoming minimum payments, do one Treasury Review, and set the flex ceiling and reserve floor. |
| 2 | One three-day deposit-free window per week. | Review weekly, aim for one low-spend day per week, and audit one subscription. Observe the monthly flex ceiling. |
| 3 | One full deposit-free week in the month. | Aim for two low-spend days per week. Activate Budget Guardian and Protect the Reserve when data is available. |
| 4 | Two full deposit-free weeks in the month. | Maintain two low-spend days per week. Start Debt Slayer if balance data is available and the extra target is affordable. |
| 5 | Three full deposit-free weeks in the month. | Maintain two low-spend days per week, the configured flex ceiling, and the monthly extra-payment target. |
| 6 | Aim for every full game week in the month. | Maintain the Month 5 targets. Close the month with a Treasury Review and choose the targets for the next cycle. |

## Implementation and acceptance

- Use the existing 5 AM Chicago game-day boundary for day and week quests. Use Chicago calendar dates for the monthly budget and creditor-specific dates for payment deadlines.
- Distinguish observed zero, known activity, and incomplete data. A successful import alone does not prove date or account coverage. Require source coverage evidence or leave the result unknown. Reevaluate pending, late-arriving, and recategorized transactions.
- Use the existing importer identities and XP receipts. Award XP once per owner, quest, and period. Use the game's current quest XP schedule. Keep manual acknowledgments explicit and owned by the signed-in account. No XP for importing, rerunning a job, or increasing the dollar amount moved. Missed targets can open a recovery review without a penalty.
- Add owner-only balance snapshots before enabling Debt Slayer or Protect the Reserve. Use an opaque account identifier, a masked display label, account type, currency, amount, and as-of date. Repeat imports with the same account and date update the existing snapshot. Never infer a zero balance from a missing account.
- Use fixtures for posted sportsbook deposits, withdrawals, refunds, pending-to-posted transitions, missing coverage, duplicate replays, period boundaries, corrected categories, matched minimum payments, a full week with no coverage, and missing or stale balance snapshots. Include a 401(k) loan fixture with separate debt and retirement balances, and verify that only the loan liability is used for Debt Slayer. Verify that a withdrawal never erases a deposit for the abstinence quest, and verify that both Izzy and an unrelated solo account see zero private rows. A private historical backtest can compare periods and outcomes after the implementation is verified without putting the historical records in the repository.
