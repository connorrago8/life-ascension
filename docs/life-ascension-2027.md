# Real Life Is the Reward — execution notes
Baseline: main 67916e31d01ee6680892ff0927bbd887fe74c972. Working branch targets test/life-ascension-2027, not main.

## Verified baseline and architecture
Existing journal intention matching stays unchanged. Reported facts use a distinct pure extraction layer and an explicit private confirmation transaction alongside the existing legacy quest match. Existing nutrition parser/catalog/diary is the only food ledger. New fact reviews do not award XP. Existing quest completion remains the authority for rewards. The existing home, character, companion, Treasury and Health are retained; Today planning is added as a preview, not a replacement. Unknown observations must not become zero or failure.

## Private Treasury configuration (founder forecasts)
At account enrollment, confirm owner identity and verified balances before setting baseline $34,015. Provisional March 31 target $28,556 without bonus, $13,556 if a $15,000 net bonus is received and applied. $10,000 reserve, $3,000 monthly flexible spending, $400 extra per paycheck when safe, OnePay/Southwest payoff, gambling-free spending. The intervening benchmark targets are configurable; never treat an unconfirmed figure as actual. January 1, January 22, February 12, March 5, March 26, March 31. No private numbers bundled into UI. The pure debt benchmark helper accepts confirmed date-keyed actuals; a private settings and chart connection is still required.

## Daily processing contract
Overnight: sync only authorized verified connectors, publish timestamps and freshness, derive plans around confirmed schedule, appointments, due obligations, unfinished items and recovery. Morning: one spoken journal when parked or at home, proposed three priorities ready to adjust. During day: no repeat manual logging; lunch/before-close prompts only if configured. Evening: parked journal, review extracted facts, carry open intentions forward without completion credit. Next morning: show changed verified metrics and unresolved data. Sunday, monthly, four three-week checkpoints, and quarter review remain distinct. No assumed ChatGPT, wearable, finance, golf or notification sync.

## Remaining gaps
Persistent schedule/planner inputs, confirmed journal-to-metric aggregation and deduplication across entries, existing quest reconciliation with hidden/monthly candidates, verified nutrition alias enrollment, financial actuals and charts, health evaluation milestones (including optional appropriately chosen weight target and monthly waist/weekly private photos), and integrations. Progress history requires source IDs and measurements, not checklist completion. Eight pillar screens share a schema. One action at a time and do not reset missed days.

Navigation target Today, Progress, Journal, Our World; retain existing routes. Phase 2 is achievements and world rewards with an XP audit/simulation before any economy change. Phase 3 is one original 2.5D apartment, independent avatars, mutually consented memories, inventory and privacy. Phase 4 adds pharmacy (no confidential data), private treasury, study, recreation, rooms/seasonal items only after tests. No automatic body change, affection score, paid work grinding, negative XP, gambling or random loot.

## XP discrepancy
Baseline lib/questStreak.ts implements a 25% bonus cap while its comment and founder brief describe uncapped 10% per prior game day. Do not change either without authoritative SQL audit and Connor's approval. Preserve current award paths and existing history. Preview roadmap is read-only; fact confirmation has zero XP.
