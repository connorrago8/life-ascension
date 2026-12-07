# LIFE ASCENSION Design Pack v14

**Date:** December 7, 2026  
**Target:** TEST only — repository `connorrago8/life-ascension`, current integration PR #154  
**Status:** Product/design specification. This document does not authorize production deployment, schema changes, XP changes, or a merge.  
**North star:** Build a life the player actually wants to live, then make the next meaningful action obvious and rewarding.

> **Design thesis — identity before optimization.** Adapt Dan Koe's “How to fix your entire life in 1 day” into a repeatable game loop: **vision = win condition; anti-vision = stakes; one-year mission = main mission; one-month project = boss fight; daily levers = quests; constraints = rules.** The system should help each player become “the type of person who…” through small, repeatable evidence—not guilt, streak anxiety, or endless task completion.

Reference: [Dan Koe — How to fix your entire life in 1 day](https://x.com/thedankoe/status/2010751592346030461)

---

## Founder decisions (maximum 3)

These are the only items that need founder-level confirmation. Recommended defaults are locked for implementation planning; do not block the rest of the pack on them.

1. **Mission ownership — personal first, couple mission opt-in.** Default: each player owns a private vision, anti-vision, identity statements, and one-year mission. A couple main mission is a separate, explicitly accepted shared object. Neither person's private mission or check-in is exposed to the other. **Founder confirmation needed:** approve this ownership model as the permanent product rule.
2. **Reset Day cadence — quarterly reset, annual horizon.** Default: a guided quarterly Reset Day that revisits the one-year mission; an annual “year in review” is a longer version, not a competing system. **Founder confirmation needed:** approve quarterly as the default cadence rather than annual-only.
3. **Seasonal inventory permanence.** Default: event quests and shop rotate out, but earned cosmetics never expire, even if unworn. No item is removed for inactivity and no paid/randomized loot is introduced. **Founder confirmation needed:** approve permanence as a core trust rule.

Everything else below is a product recommendation, not a founder vote.

## Non-negotiable product and implementation rules

- Game day begins at **5:00 AM America/Chicago**.
- Connor's first quest is **10 XP**, followed by the existing streak curve.
- Izzy's activity tiers remain **5 / 10 / 20 XP**.
- Couple quest payout remains **Izzy 10 XP; Connor normal quest XP**.
- Lights Out remains **5 + min(prior consecutive nights, 5)**, with an **11:00 PM deadline** and a **5:00 PM–5:00 AM night window**.
- Meal log remains **0 XP**.
- No gambling mechanics, loot boxes, paid random rewards, or negative XP.
- Missing or unverified data means **unknown**, never zero or assumed completion.
- Finance and health data are owner-only. Never show them to Izzy, in Together views, shared cards, couple recaps, push notifications, or shared exports.
- Finance spec **F1–F14 is locked**. Do not reinterpret it in this pack.
- Preserve every existing XP ledger entry, cosmetic, ownership record, and history row. No backfills, resets, destructive rewrites, or reward re-grants.
- No new XP is authorized by this document. Boss fight, Reset Day, Life Map, and review rewards stay at **0 XP** until a separate Balance sign-off.
- Current visual contract remains `docs/DESIGN.md`: dark void canvas, magenta = Today/daily, cyan = Together/partner, gold = weekly, muted gold = misc; Inter/JetBrains Mono; 44px minimum touch targets; pixel art only on character/cosmetic art, never quest rows.
- TEST only. Production project `ugcvhmrriazbbymjxvch` is not a target.

## Current TEST baseline and scope

PR #154 is an open draft targeting `test/integration-20261128`, with head `grok/consolidated-20261128`. Its recorded checks include 883 tests passing, TypeScript/lint/build passing, SQL smoke tests passing, and a READY Vercel Preview. The PR reports Life Map migration `202612070010` applied on TEST and `life map smoke passed`; partner selection currently returns zero. This pack treats Life Map as an existing v1 foundation to polish, not a request to recreate its migration.

Also recorded on the branch:
- Apple Health sleep auto-credit and its receipt flow exist; Oura/Whoop samples are deduplicated through Apple Health.
- Wardrobe stacking/rarity, Izzy favorite pin, seasonal events (12 cosmetics / 60 quests), and character appearance creator are present.
- Izzy's reward inbox is hidden until Connor completes the quest and currently pays nothing.
- Relationship hearts are always on; the migration awarded 0 credits and intentionally did not backfill old activity.
- Private couple check-ins and date-plan proposal/accept/decline/reschedule flows exist.
- All 12 event cosmetics are currently marked `art_ready=false`. Several non-legacy character creator options still need art.
- The next queued Izzy fix pack remains: recap privacy, v2 activity XP, recap math, Izzy profile, copy link, invite link.

**Scope rule:** Prefer polishing existing flows and adding tests over adding new tables or parallel systems. Each task below states behavior and acceptance criteria; implementation should reuse existing paths wherever possible.

---

# A. CURRENT — polish what just shipped or is in progress (1–10)

### 1. Life Map v1: make the hierarchy legible
**Build / decide:** A single editable map with six layers: (1) Vision / “win condition”; (2) Anti-vision / what this path costs; (3) One-year Main Mission; (4) Current Month Boss Fight; (5) Daily Levers; (6) Constraints / rules. Add identity statements as the bridge between mission and daily action. Fields: short title, one-sentence description, optional “why it matters,” owner, status, start date, target date, and last-reviewed timestamp. Daily levers are reusable quest templates, not another task list. A quest may tag one boss-fight milestone and one daily-lever identity.
**Recommended default:** Personal Life Maps are private by default. Shared mission content appears in Together only after both players accept it. The first screen shows the current boss fight, its 1–3 milestones, and 3–5 daily levers; the full vision is one tap deeper. Empty state: “Your map starts with the direction you choose.” One primary action: “Build my map.” Edit in a bottom sheet with Save / Cancel; autosave only after explicit save. A tagged quest links to a milestone, not directly to the whole mission.
**Acceptance criteria:**
- Each layer can be created, edited, archived, and reordered without deleting its history.
- A player can have one active one-year mission and one active monthly boss fight at a time.
- A daily lever can be linked to a quest template; completing an instance does not rewrite the template.
- A quest tag is visible on the quest detail and on the relevant milestone.
- Untagged quests remain normal quests and do not affect boss progress.
- Empty, loading, error, and archived states are defined; missing data never appears as zero progress.
- RLS prevents the partner from reading private map rows.
**Size:** L

### 2. Boss fight progress: completion, not XP
**Build / decide:** A monthly project becomes a boss fight with 1–3 explicit milestones. Each milestone has a title, success condition, optional due date, and tagged quests. Progress is milestone-weighted, not based on XP, time spent, or raw quest volume. A milestone counts complete only when its success condition is explicitly checked by its owner.
**Recommended default:** Three milestones maximum; each milestone has equal weight unless the owner explicitly chooses weights that total 100%. Display “2 of 3 milestones” plus a simple bar. Tagged quests are supporting evidence and a checklist, not a way to inflate the bar. “Defeated” means every required milestone is complete and the owner completes a short final reflection (“What changed?”). If a milestone is blocked, the owner can edit the plan or carry it forward; no shame state. **0 XP and no automatic cosmetic** until Balance signs off.
**Acceptance criteria:**
- Only quests tagged to a milestone appear in its supporting list.
- Completing a quest never silently completes a milestone.
- Progress is derived from completed milestones / total milestone weight; no XP values enter the calculation.
- The boss can be defeated once; duplicate taps/retries cannot duplicate any future reward.
- Defeat records a timestamp and reflection without rewriting past quest or XP rows.
- Carry-forward creates a new month reference while preserving the old boss and its result.
- No XP is awarded by this flow in v14.
**Size:** M

### 3. Sleep auto-credit UX: trust the receipt
**Build / decide:** A quiet receipt when Apple Health/Oura auto-credits Lights Out, plus clear states for late, missed, unavailable, and duplicate nights.
**Recommended default:** Show a small inline confirmation on the Health card: “Lights Out recorded automatically · Oura · +X XP” with a “View night” detail. No modal, confetti, push, or extra action. If source is unavailable, say “Sleep data not received yet”; if the sample is after 11 PM, say “Recorded, but after the 11 PM cutoff — no XP”; if no valid sample exists, say “No sleep record found — you can add it manually.” Distinguish “not received” from “missed.” Do not describe a failed import as a missed bedtime. Manual entry remains available within the existing allowed recording window.
**Acceptance criteria:**
- Auto and manual paths show the same authoritative award amount and duplicate behavior.
- Receipt names the source only when known; no source is fabricated.
- Late nights and missed imports award no XP and are never represented as 0 XP “earned.”
- A duplicate import displays “Already recorded” and does not animate a new award.
- Current 5 PM–5 AM night window, 11 PM cutoff, 5 XP base, capped streak bonus, and three-game-day recording window remain unchanged.
- Receipt is private to the account owner.
**Size:** M

### 4. Izzy's quest deck and hidden rewards: complete the loop
**Build / decide:** A companion-facing deck with clear “available / in progress / completed / reward ready” states. Hidden reward remains a surprise until the triggering quest is completed, then becomes an inbox reveal. The deck should explain what to do without exposing Connor-only notes or private values.
**Recommended default:** One active deck view with “Today,” “This week,” and “Rewards” sections; no separate maze of tabs. A reward reveal is a single lightweight sheet with item name, rarity, equip / later actions, and a link to wardrobe. Preserve the existing hidden-until-complete rule and 0-XP reward behavior.
**Acceptance criteria:**
- Izzy sees only quests assigned to her or explicitly shared with her.
- Hidden reward metadata is not present in pre-completion UI, accessibility labels, API payloads sent to Izzy, or notifications.
- Completion reveals the reward exactly once; refresh/retry cannot reveal duplicates.
- “Later” leaves the reward in the inbox and does not equip it.
- Reward ownership is assigned to Izzy, never Connor.
- Empty deck gives one clear next action; completed deck does not imply more tasks are required.
**Size:** M

### 5. Relationship hearts: warm signal, no pressure
**Build / decide:** Show hearts as a shared relationship signal with plain-language explanation and transparent award history.
**Recommended default:** Keep hearts always on, with no decay, no daily loss, no streak, no leaderboard, and no “you owe your partner” copy. Use a small shared count and a “How hearts work” explanation. Existing heart awards stay as recorded; do not backfill old activity. Do not use hearts as a proxy for relationship quality.
**Acceptance criteria:**
- No scheduled job, missed day, declined date, or skipped quest can remove hearts.
- Every new award has a source event and idempotency protection.
- Existing TEST balance remains unchanged by this polish.
- Both players can see the shared total and neutral award history; private check-in content never appears in that history.
- Hearts cannot be purchased, traded, or randomized.
**Size:** S

### 6. Private check-ins: honest, private, optional
**Build / decide:** A short reflection flow for each player with optional prompts and a clear privacy boundary.
**Recommended default:** Store check-ins under the author only. Prompts: “What felt good this week?”, “What felt heavy?”, “What do I need more/less of?”, and “One thing I appreciate.” A player may explicitly share a selected response; sharing is off by default and is a separate action per response. Locate them under **My Space → Check-ins**, not Together. The partner sees no existence, count, timestamps, or content of a private entry.
**Acceptance criteria:**
- RLS blocks partner reads for private check-ins, including list, count, search, and export.
- A share action creates a separate shared copy or explicit visibility record; it does not make the private source readable.
- Revoking a share hides it from the partner while preserving the author's private original.
- Check-ins award 0 XP and never affect hearts, streaks, or quest completion.
- Empty state says “A private space to think. Nothing is shared unless you choose.”
**Size:** M

### 7. Date planner: frictionless yes / not now / reschedule
**Build / decide:** Polish proposal, accept, decline, and reschedule with a concise card and a useful starter catalog.
**Recommended default:** The receiver gets three choices: **Accept**, **Suggest another time**, **Pass for now**. “Pass” is neutral and does not require an explanation. Keep date details editable by either partner after acceptance, but notify the other of the change. Add these 10 ideas: (1) coffee and a neighborhood walk; (2) cook-off with a mystery ingredient; (3) bookstore browse and pick one book for each other; (4) arcade night; (5) museum plus dessert; (6) sunset walk and takeout picnic; (7) co-op game tournament; (8) make-your-own pizza night; (9) thrift-store outfit challenge; (10) golf putting / mini-golf challenge. Keep the existing 40 ideas and 35-entry catalog; add rather than replace.
**Acceptance criteria:**
- Proposal, accept, decline, and reschedule remain idempotent.
- Both players see the current status and the latest accepted time.
- Declining never awards/loses XP or hearts and never creates a guilt notification.
- Reschedule creates an audit event and updates both views.
- Date suggestions are editable before sending; no external booking is implied.
**Size:** S

### 8. Seasonal events: clear calendar, permanent ownership
**Build / decide:** Define event open/close states and what happens to the 60-quest event catalog and 12 event cosmetics at the boundary.
**Recommended default:** Each event has a visible start/end date, progress summary, and “time remaining” label. At end, new event quests stop spawning and event shop entries become archived; already-earned items stay in inventory forever, worn or unworn. Incomplete event progress is preserved as history but does not keep paying after the event closes. A future rerun may reopen the same catalog, not erase prior progress. No item disappears from a player's wardrobe.
**Acceptance criteria:**
- Event timezone is America/Chicago and boundaries are explicit.
- Event close never deletes cosmetics, ownership, quest history, or earned rewards.
- An unfinished quest is marked “Event ended” without negative XP or penalty.
- The 12 art-ready flags remain false until actual assets are delivered and reviewed; no placeholder is represented as final art.
- Reruns do not duplicate owned items or grant duplicate XP.
**Size:** M

### 9. Character creator: unlock order after art arrives
**Build / decide:** Prioritize hidden appearance options by visible impact, layer compatibility, and art production cost.
**Recommended default:** Art order: (1) hair silhouettes / hairstyles; (2) outfit tops and chest silhouettes; (3) face and eye shapes; (4) brows / nose / mouth variants; (5) body silhouettes; (6) secondary details and color variants. Hair and outfits have the highest immediate character-recognition value. Keep existing gate behavior: creator gate stays on unless `NEXT_PUBLIC_CREATOR_GATE=off`; do not unlock unfinished options.
**Acceptance criteria:**
- Every option has a complete 64×96 source asset, correct anchor, layer order, and fallback.
- No option is visible as selectable while `art_ready=false`.
- Existing appearance selections remain stable if a new option is added.
- Character sprite remains adult-proportioned 16-bit pixel art; no chibi/pastel redesign.
- Creator changes do not alter cosmetic ownership or XP.
**Size:** M

### 10. Sunday recap: personal truth, shared highlights
**Build / decide:** A weekly recap with two privacy-safe views: “My week” and “Together.”
**Recommended default:** Each person sees their own quest completions, own XP, own streak, own activity and personal reflections. Connor sees his own finance/health data only in his private view; Izzy never sees Connor's finance, health, sleep, meal, spending, or private activity numbers. Neither partner sees the other's private check-ins or private personal metrics. Together shows only shared quest completions, date plans, relationship-heart awards, and explicitly shared wins—no per-person XP totals or streaks. Keep recap math based on completed game days and exclude unknown data rather than treating it as zero.
**Acceptance criteria:**
- Recap query and API payload are privacy-filtered server-side; hiding fields in the client is insufficient.
- Izzy cannot retrieve Connor's private totals through UI, API, cache, export, or push.
- Connor's private finance and health data never enter a shared recap payload.
- Shared cards contain no personal XP, sleep, finance, health, or check-in values.
- Recap period is Monday 5 AM through next Monday 4:59 AM Chicago, labelled with exact dates.
- Empty weeks say “No shared highlights this week” rather than implying failure.
**Size:** L

---

# B. FUTURE — next features after this batch (11–20)

### 11. Reset Day: a guided identity reset
**Build / decide:** A quarterly guided protocol: morning reflection, daytime observation prompts, evening synthesis. It should be a deliberate session, not a daily quest pile.
**Recommended default:** Three short stages. Morning (10–15 minutes): write vision, anti-vision, one-year mission, and “what must change?” Daytime (two optional prompts): notice one moment that supports the desired identity and one that reinforces the old pattern. Evening (10–15 minutes): choose one monthly project, 3 milestones, 3–5 daily levers, and constraints. Save a dated snapshot; do not overwrite prior maps.
**Acceptance criteria:**
- Resume works across app close, refresh, and device change.
- Skipping a daytime prompt does not block completion or penalize the player.
- Reset Day awards 0 XP in v14; no streak or push requirement.
- Output creates or updates a draft Life Map, then asks for explicit confirmation before activation.
- Past snapshots remain readable by their owner.
**Size:** L

### 12. Identity statements: evidence, not affirmations
**Build / decide:** Cards that express a behavior identity and accumulate evidence from linked actions.
**Recommended default:** Format: “I am the type of person who [specific action] even when [realistic friction].” Examples: “I am the type of person who closes the kitchen after dinner”; “I am the type of person who makes time for people I care about.” Level the card by evidence milestones (3, 10, 25 completions), not by XP. A player may edit the wording without losing evidence history.
**Acceptance criteria:**
- Each statement links to one or more quest templates or milestones.
- Evidence counts only completed, eligible instances; manual edits cannot fabricate completions.
- Cards can be paused, archived, or rewritten without resetting lifetime quest history.
- No negative level, broken identity, or “failed identity” label.
- No XP is awarded by identity-card level-ups.
**Size:** M

### 13. Anti-vision reminders: stakes without shame
**Build / decide:** Optional reminders of what the player wants to avoid, translated into gentle course-correction language.
**Recommended default:** User-authored anti-vision only; never generate a scary or accusatory version. Show at most once per week and only in a weekly review or when the player asks for a reset. Use “Is this still a direction you want to move away from?” Never show as a push notification, streak warning, or public card.
**Acceptance criteria:**
- Reminders are opt-in and dismissible for the current review.
- Copy contains no insults, threat, shame, or catastrophizing.
- Anti-vision text is private to its owner.
- No inference from finance, health, or partner behavior.
**Size:** S

### 14. Season pass: mission-aligned, not a second job
**Build / decide:** A season pass that turns the one-year mission into optional seasonal chapters and cosmetic goals.
**Recommended default:** One 8-week season, 4 chapters, each with 3–5 optional milestones. Reward tracks are deterministic and cosmetic-first. Progress comes from eligible quests already completed; no separate duplicate chores. No paid pass, random drops, XP multiplier, or deadline penalty in v14.
**Acceptance criteria:**
- Season goals map to one-year mission categories but do not require a specific personal goal to be exposed.
- Rewards and thresholds are visible before work begins.
- A missed week does not erase prior progress.
- All unlocked rewards remain owned permanently.
- No finance/health detail is sent to the shared pass UI.
**Size:** L

### 15. Couple main mission: shared by consent
**Build / decide:** An optional one-year mission that belongs to both players, distinct from their personal missions.
**Recommended default:** One shared sentence, one “why together” note, and up to 3 annual milestones. Both players must accept before activation. Each player may keep personal missions private. Couple mission progress is derived only from explicitly shared milestones and shared quests; it never imports private health or finance data.
**Acceptance criteria:**
- Proposal / accept / decline / edit / pause states are available to both players.
- No player can unilaterally change the other's personal Life Map.
- Either player can pause the shared mission without a penalty.
- Shared mission shows no private check-in or personal metric data.
- No XP until a separate balance decision.
**Size:** L

### 16. Weekly review ritual: five minutes, one next move
**Build / decide:** A short Sunday review that converts the previous week into one actionable next step.
**Recommended default:** Five prompts: (1) What moved forward? (2) What felt harder than expected? (3) What mattered most? (4) What should I stop / simplify? (5) What is the one next move? Personal review is private; a separate optional “share a highlight” action publishes only the chosen sentence.
**Acceptance criteria:**
- Can complete in under five minutes with optional answers.
- No answer is required to proceed.
- Review creates a dated snapshot and one optional quest suggestion, not an automatic quest.
- Review does not award XP or affect streaks.
- Private answers remain owner-only.
**Size:** M

### 17. Achievements and titles: milestones with meaning
**Build / decide:** Expand achievements around consistency, exploration, relationships, and mission milestones.
**Recommended default:** Titles are earned by deterministic, auditable milestones—not random drops or spend. Categories: First Steps, Craft, Exploration, Together, and Main Mission. Display one equipped title on the profile; keep the rest in a collection. Avoid achievements for sensitive health/finance amounts.
**Acceptance criteria:**
- Each achievement has a clear rule and immutable earned timestamp.
- Existing cosmetics and achievements are not reset or re-granted.
- Hidden achievements reveal only after the qualifying event.
- No achievement requires sharing private data.
- Titles are cosmetic display only and do not change XP multipliers.
**Size:** M

### 18. Notifications: signal only
**Build / decide:** Define a minimal push policy that protects attention and privacy.
**Recommended default:** Push only for (1) a quest explicitly assigned by partner; (2) a partner response to a date proposal; (3) an optional evening reminder when the recipient's own streak would break, within existing quiet hours; (4) one daily progress summary only if the user opts in. Do not push anti-vision, private check-in, sleep, finance, spending, meal, XP/level of the partner, or generic “come back” nags. Respect existing notification settings and quiet hours.
**Acceptance criteria:**
- Each category is individually opt-in and respects quiet hours.
- Push content contains no private metrics or health/finance details.
- Partner notifications never expose the other person's XP, level, or streak.
- Idempotency is per recipient, type, and game day.
- Turning off a category stops future sends without breaking quests.
**Size:** M

### 19. Production launch checklist and Izzy invite moment
**Build / decide:** A release gate that proves the TEST build is safe and a welcoming first-use path for Izzy.
**Recommended default:** Do not launch until privacy/RLS, migration parity, data preservation, mobile QA, backup/rollback, and smoke tests pass. Invite flow: Connor generates a one-time invite link; Izzy sees a short explanation of what is shared and what remains private; she accepts with her own account; both land on a simple Together welcome screen. No silent account linking.
**Acceptance criteria:**
- Production launch has an explicit signed checklist and separate environment verification.
- No TEST secret, URL, or database key is reused in Production.
- Invite token is single-use, expiring, revocable, and does not grant access before acceptance.
- Izzy sees a clear privacy summary before joining.
- Existing account data and ownership remain unchanged by invite acceptance.
- Production remains untouched until explicit release approval.
**Size:** L

### 20. Offline and slow-network behavior
**Build / decide:** Make the mobile app resilient to spotty connectivity without inventing successful writes.
**Recommended default:** Cache read-only shell, quest catalog, and last-known personal display data. Queue user-initiated completion/check-in/date actions locally with visible “Waiting to sync” state and stable idempotency key. Do not optimistically show XP as awarded; show “Pending sync” until server confirmation. Private cached data is cleared on sign-out and never included in shared caches.
**Acceptance criteria:**
- Offline completion cannot duplicate XP after reconnect.
- Pending / synced / failed states are visually distinct.
- Retry preserves the original idempotency key.
- No silent loss of text entered into check-ins or date proposals.
- Sign-out clears private local cache.
- Network errors never convert unknown data into zero.
**Size:** L

---

# C. ANYTHING — ten high-leverage ideas ranked by impact vs effort (21–30)

Rank is by **impact first, then effort**. S = small, M = medium, L = large.

### 21. “Next best action” on Home
**Build / decide:** One recommendation that answers “What should I do next?” based on the active mission and today's open quests.
**Recommended default:** Show one top action, with “Why this?” and “Show all.” Never create a new quest automatically. If no mission exists, recommend completing the first Life Map step.
**Acceptance criteria:** Exactly one primary suggestion; it links to an existing quest or map action; no duplicate task is created; user can dismiss it for the day.
**Impact / effort:** Very high / S. **Size:** S

### 22. Friction tags and “make it easier”
**Build / decide:** Let a player mark a quest as blocked by time, energy, money, uncertainty, or environment.
**Recommended default:** A one-tap friction tag plus one suggested simplification (e.g., 20 minutes → 5 minutes). Never infer a health condition or financial status.
**Acceptance criteria:** Tags are optional and private unless explicitly shared; suggestion edits the next instance only; no penalty for blocked tasks.
**Impact / effort:** High / S. **Size:** S

### 23. Quest recipes: save a repeatable routine
**Build / decide:** Bundle 2–5 existing quests into a named routine (morning launch, after-work reset, Sunday setup).
**Recommended default:** Recipes are personal by default; shared recipes require explicit share. A recipe schedules existing quests but does not create a second XP path.
**Acceptance criteria:** Completing a recipe does not auto-complete its child quests; child XP remains idempotent; recipes can be paused without losing history.
**Impact / effort:** High / M. **Size:** M

### 24. “Minimum viable day” mode
**Build / decide:** A calm fallback view for days when the full quest list is unrealistic.
**Recommended default:** Player chooses up to 3 existing quests as a minimum set. The app labels it “A smaller day,” not “easy mode.” No bonus XP or penalty.
**Acceptance criteria:** No XP multiplier; skipped normal quests remain neutral; chosen quests remain normal instances; mode can be turned off any time.
**Impact / effort:** High / M. **Size:** M

### 25. Mission-to-quest coverage map
**Build / decide:** Show which parts of the active mission have daily levers and which are neglected.
**Recommended default:** A simple three-column view: milestone, linked levers, last completed. Show “No lever yet” rather than a red warning.
**Acceptance criteria:** Derived from existing tags; no private metrics; no new XP; stale links can be edited.
**Impact / effort:** High / M. **Size:** M

### 26. Personal bests, not leaderboards
**Build / decide:** Celebrate a player's own meaningful records (most consistent week, first completed boss, longest healthy routine) without comparing partners.
**Recommended default:** Personal-only records; exclude sensitive health and finance values. Allow opt-in sharing of a named achievement, not its underlying private data.
**Acceptance criteria:** No cross-player ranking; records use deterministic data; corrections to source events recompute only derived records without rewriting ledger history.
**Impact / effort:** Medium-high / M. **Size:** M

### 27. Cosmetic loadouts by mood / context
**Build / decide:** Save a few named wardrobe combinations.
**Recommended default:** Three slots: Everyday, Adventure, Special. Loadouts are references to owned cosmetics; equipping never changes ownership.
**Acceptance criteria:** No duplicate ownership rows; missing/archived cosmetics fall back safely; loadout edit is reversible.
**Impact / effort:** Medium / S. **Size:** S

### 28. Quest quality scorecard
**Build / decide:** A lightweight owner tool to spot quests that are vague, too big, or not connected to a mission.
**Recommended default:** Checklist: verb-first title, observable done state, realistic duration, clear owner, optional mission link. No numeric score shown to players.
**Acceptance criteria:** Recommendations only; never changes XP or deletes quests; edits preserve old completion history.
**Impact / effort:** Medium / S. **Size:** S

### 29. “Remember why” note on a quest
**Build / decide:** Optional one-line context explaining why a quest matters.
**Recommended default:** Private by default; shared only if the quest is shared and owner explicitly chooses to share the note. Show collapsed beneath the quest detail, not on the row.
**Acceptance criteria:** Quest row remains clean; private note is excluded from partner payload; note edits do not rewrite completed instances.
**Impact / effort:** Medium / S. **Size:** S

### 30. Monthly “keep / change / drop” cleanup
**Build / decide:** A guided cleanup of quest templates and mission levers.
**Recommended default:** At month end, show active templates with Keep / Change / Pause. Never delete completed instances. Limit the review to 10 items at a time.
**Acceptance criteria:** Pausing a template prevents future scheduling but preserves history; existing scheduled instances remain visible; no XP is awarded for cleanup.
**Impact / effort:** Medium / M. **Size:** M

---

# D. BALANCE — economy, pacing, and anti-grind (31–40)

### 31. Lights Out XP vs other daily quests
**Build / decide:** Decide whether the current nightly payout is proportionate to a meaningful daily quest.
**Recommended default:** Keep the locked 5 XP base + 1 XP per prior consecutive qualifying night, capped at +5 (maximum 10). This is appropriately meaningful for a recurring habit and already avoids a runaway streak reward. Do not increase it or add a second bedtime bonus. Auto-credit is convenience, not a reason to inflate payout.
**Acceptance criteria:** Regression tests cover 0, 1, 5, 6, and 60 prior nights => 5, 6, 10, 10, 10 XP; late nights pay 0; duplicate nights pay 0 additional; existing rows are unchanged.
**Size:** S

### 32. Boss fight rewards
**Build / decide:** Decide whether a defeated monthly boss should pay XP or cosmetics.
**Recommended default:** Cosmetic / title / map-history reward only, deterministic and modest. **0 XP for v14** until a balance review uses real progression data. No random drop and no reward for merely opening the boss card.
**Acceptance criteria:** Defeat reward is one-time and auditable; no ledger mutation until sign-off; future reward cannot duplicate after retry; reward does not reveal private mission content to partner.
**Size:** S

### 33. Izzy vs Connor progression pace
**Build / decide:** Verify that the distinct activity/quest earning rules still feel fair without forcing identical rates.
**Recommended default:** Do not normalize the two players' XP or add catch-up multipliers. Connor keeps the existing first-quest / streak curve; Izzy keeps 5/10/20 activity tiers; couple quest stays Izzy 10 / Connor normal. Compare progression over 4 complete weeks using median XP per active game day and level-up intervals, but do not expose private totals to the partner.
**Acceptance criteria:** A test report calculates each player's own XP pace from ledger data; no XP rule changes in v14; no shared ranking or “behind” label; missing days are excluded, not counted as zero.
**Size:** M

### 34. Couple quest frequency and payout
**Build / decide:** Ensure couple quests feel like shared experiences, not an obligation or a shortcut farm.
**Recommended default:** Cap at one XP-paying couple quest per pair per game day; preserve current payout (Izzy 10, Connor normal). Do not require both people to complete separate duplicate checklists. If a task is personal but partner-visible, it is not automatically a couple quest.
**Acceptance criteria:** Duplicate completions pay once per eligible player; no negative XP for declining; no repeat farming by toggling assignment; history identifies the shared quest instance.
**Size:** M

### 35. Streak curve: soft cap and missed-day behavior
**Build / decide:** Keep streaks motivating without making a missed day feel expensive.
**Recommended default:** Preserve the existing Connor streak curve and cap already implemented on TEST. A missed or unknown day stops consecutive growth according to the current rules but never subtracts XP, removes earned cosmetics, or lowers lifetime level. Do not add streak shields or paid recovery.
**Acceptance criteria:** Tests prove no negative XP; unknown days are neutral where the current unknown-day rule applies; one-off missed tasks are not backfilled; streak reset does not mutate lifetime XP or ownership.
**Size:** S

### 36. Seasonal event pacing: 60 quests without burnout
**Build / decide:** Test whether 60 event quests are achievable without turning the event into a second job.
**Recommended default:** Treat 60 as the catalog size, not a completion requirement. Target a 6–8 week event with 8–12 optional quests available per week, and allow players to earn the core event set from a subset. Show “available” and “completed” separately; no daily completion quota.
**Acceptance criteria:** A player can earn every event cosmetic without completing all 60 quests; missed weeks do not remove progress; event end preserves owned items; no event quest repeats for XP unless explicitly marked repeatable and capped.
**Size:** M

### 37. Cosmetic rarity and earn paths: deterministic, never gambling
**Build / decide:** Make rarity communicate art complexity / prestige, not probability.
**Recommended default:** Rarity is fixed metadata. Every cosmetic has a published deterministic earn path: quest milestone, season chapter, creator progression, or direct catalog unlock. No loot box, percentage drop, duplicate roll, currency sink, or paid randomization. If a future reward is surprise-hidden, the trigger and item ownership are deterministic.
**Acceptance criteria:** Every cosmetic has one defined earn path and rarity; no random reward function is used; duplicate unlocks do not create duplicate ownership; rarity never changes player XP.
**Size:** M

### 38. Level curve for levels 20–50
**Build / decide:** Audit the long tail so higher levels remain attainable without adding grind.
**Recommended default:** Do not alter the current curve until a simulation is run against real, privacy-safe aggregate XP histories. Use a target of roughly 4–8 active weeks per level in the mid-to-late game, with slower progression allowed after 40. No level cap or XP multiplier change in v14.
**Acceptance criteria:** Simulation includes low-, median-, and high-engagement patterns; compares current and proposed curves; existing lifetime XP maps to the same or higher level; no player's level decreases; proposal is reviewed before any migration.
**Size:** L

### 39. Reset Day and Life Map rewards
**Build / decide:** Decide if planning and reflection should pay XP.
**Recommended default:** 0 XP. These are navigation and reflection tools, not farmable activity. Reward through a saved map snapshot, boss-fight unlock, title, or cosmetic only after a separate balance review. Completing the ritual is valuable without a numeric payout.
**Acceptance criteria:** No XP ledger writes; repeat sessions do not create rewards; history snapshots save reliably; a future cosmetic reward has an explicit deterministic rule.
**Size:** S

### 40. Anti-grind: repeatable quest limits
**Build / decide:** Prevent one trivial repeatable action from dominating progression.
**Recommended default:** Repeatable XP quests pay once per quest template per owner per game day unless a specific existing rule says otherwise; cap any future repeatable activity at 3 credited completions per game day and require distinct evidence. No new repeatable XP mechanics in v14.
**Acceptance criteria:** Server enforces caps (not client-only); retries use idempotency; cap is visible before the player starts; exceeding the cap is neutral and does not remove earlier XP.
**Size:** M

---

# E. DESIGN — mobile-first visual and interaction direction (41–50)

### 41. Life Map screen visual layout
**Build / decide:** Design a focused, single-column phone screen.
**Recommended default:** Header “Life Map”; compact current one-year mission; dominant monthly boss card with milestone bar; “Daily levers” list; collapsed “Vision & rules” section; “Review map” action. Use existing 12px card radius, 4/8/12/16/24 spacing, hairline dividers, 44px targets, and no decorative art on quest rows.
**Acceptance criteria:** At 390×844, first screen shows mission, boss status, and at least one lever without scrolling; all controls meet 44px; no horizontal scroll; private sections are visually marked “Only you.”
**Size:** M

### 42. Boss fight card art direction
**Build / decide:** Commission one reusable boss-frame illustration system, not a unique expensive painting for every monthly project.
**Recommended default:** Dark fantasy / cyberpunk pixel-art “sealed gate” or “rift core” with 3 milestone sockets. The boss art is atmospheric and sits above or behind the milestone list; it never contains readable text. State changes are conveyed by socket fill and restrained border treatment, not glow spam.
**Acceptance criteria:** Asset works at 2× and 3× integer scaling; contrast preserves text; three milestone states are legible without color alone; reduced-motion mode is static; art does not alter layout height unpredictably.
**Size:** M

### 43. Twelve event cosmetics: 64×96 art briefs
**Build / decide:** Create consistent 64×96 adult-proportion pixel-art briefs for the existing 12 event IDs. All assets must share palette, lighting, anchor points, and pixel density. Do not create new IDs or alter ownership.
**Recommended default:** Transparent background, 64×96 canvas, crisp nearest-neighbor scaling, silhouette readable at 2×, 1px intentional outline, no anti-aliasing, no embedded text, no gradients. Keep all cosmetic art in the established dark fantasy × cyberpunk direction.

| Cosmetic | Art brief |
|---|---|
| **Frostbound Lantern** | Compact iron hand lantern with a pale ice-blue core, frost on the frame, a small warm ember at the base; readable as a hand-held accessory. |
| **Keeper's Lantern** | Older brass-and-black lantern with a guarded flame and two tiny hanging keys; sturdy keeper / archivist feeling, distinct from Frostbound by warm gold metal. |
| **Longnight Aura** | A restrained vertical halo of deep indigo and cold cyan motes behind the character; keep the silhouette clear and avoid a soft pastel glow. |
| **Market Runner Satchel** | Cross-body dark leather satchel, reinforced flap, stitched cyan route mark, one brass clasp; compact and practical. |
| **Riftglass Brooch** | Angular shard of violet-black glass in a dark metal setting, one thin cyan fracture; small chest accessory with a sharp silhouette. |
| **Signal Thread Scarf** | Wrapped charcoal scarf with a single magenta signal-thread stripe and a short trailing end; avoid excessive cloth pixels. |
| **Solstice Wristguards** | Pair of dark bracers with aged-gold sun / moon inlay, symmetrical and readable at small scale. |
| **Stormstep Boots** | Reinforced dark boots with cyan heel plates and tiny lightning notches; clear boot silhouette, no oversized effects. |
| **Thornlight Circlet** | Narrow black-metal circlet with thorn points and one muted gold / magenta center stone; elegant, not a crown. |
| **Veilfall Mantle** | Short layered shoulder mantle, charcoal fabric, torn lower edge, subtle cyan inner lining; back-layer compatible. |
| **Wayfinder's Lens** | Single compact monocle / lens with dark frame, small brass hinge and cyan glass glint; must not obscure the eye layer. |
| **Embertrail Cloak** | Short split-tail cloak, soot-black with restrained ember-red pixel seams; visually distinct from Veilfall through warm trailing edge. |

**Acceptance criteria:**
- Each file is exactly 64×96 with transparent background and correct item-specific anchor.
- Preview at 128×192 and 192×288 shows no blur, fringe, or clipping.
- Worn-layer test passes with base character and at least two overlapping cosmetics.
- Every art-ready flag stays false until asset review passes.
- Asset IDs, rarity, ownership, and earn paths remain unchanged.
**Size:** L

### 44. Character creator art priority list
**Build / decide:** Give art production a sequenced backlog based on visual impact and layer dependencies.
**Recommended default:** Priority 1 haircuts; 2 outfits / chest silhouettes; 3 eye shapes; 4 body silhouettes; 5 face / brow / nose / mouth; 6 secondary details and color variants. Deliver one complete representative set per category before multiplying variants.
**Acceptance criteria:** Each asset includes 64×96 source, anchor coordinates, layer order, fallback, and at least one composite screenshot; non-art-ready choices stay hidden; no existing appearance selection breaks.
**Size:** M

### 45. Izzy's Home: companion-first hierarchy
**Build / decide:** Make Izzy's first screen welcoming and action-oriented, not a copy of Connor's owner dashboard.
**Recommended default:** Order: (1) her character / favorite pin; (2) her next quest; (3) her quest deck; (4) her own progress / activity entry; (5) pending shared plans; (6) reward inbox. Do not show Connor's private numbers or a blank owner-only panel. Keep her profile and preferences under a clear “My Profile” entry.
**Acceptance criteria:** First viewport has one obvious next action; no finance/health widgets or Connor-specific totals render or load; reward inbox is visible only when she has a reward; empty sections collapse to one-line states.
**Size:** M

### 46. Rename “Companion” to “Together”
**Build / decide:** Remove the one-sided “Companion” framing from user-facing navigation.
**Recommended default:** Rename the shared destination to **Together**. It contains shared quests, date plans, couple mission, hearts, and explicitly shared highlights. Personal character, profile, private check-ins, and personal quest deck remain in **My Space**. Do not split Together and Companion into two modes or add another navigation level.
**Acceptance criteria:** One shared nav destination; no duplicate Together / Companion tabs; existing routes and deep links continue to resolve or redirect; accessibility labels use “Together”; cyan remains the partner role color.
**Size:** M

### 47. Celebration moments: earned, brief, skippable
**Build / decide:** Add consistent celebrations for level up, boss defeated, and streak milestones.
**Recommended default:** Small 0.5–1.2 second motion: level-up title and new level; boss defeated with completed milestones; streak milestone with a restrained ring pulse. No full-screen takeover, no looping glow, no loud sound, no confetti. Reduced-motion uses a static receipt. Celebration only fires after server confirmation.
**Acceptance criteria:** Each event fires once per authoritative state change; retry/refresh does not replay; reduced-motion path is tested; all celebrations can be dismissed immediately; no XP amount is fabricated in client state.
**Size:** M

### 48. Typography and color pass for small phones
**Build / decide:** Audit contrast, truncation, and readability on narrow iPhones.
**Recommended default:** Follow `docs/DESIGN.md` exactly: page title 24px / 510, row title 16px / 510, body 16px / 400, meta 12px mono / 400, weights capped at 590. Keep neutral text colors and the assigned role accents; never use magenta/cyan/gold for body paragraphs or filled primary buttons.
**Acceptance criteria:** Verify at 320px, 375px, 390px, and 430px widths; no horizontal overflow; long quest names truncate safely with accessible full labels; contrast meets WCAG AA for normal text; tap targets remain at least 44px.
**Size:** M

### 49. Empty states and first-run tutorial
**Build / decide:** Replace multi-step tours with contextual, dismissible guidance for both players.
**Recommended default:** One action per empty state. Connor's first run: create one-year mission → choose first boss milestone → add one daily lever → complete one quest. Izzy's first run: choose character appearance → view her quest deck → complete or log one activity → visit Together. Use one-line empty copy in the app's existing mono/ash style; show deeper help only on request.
**Acceptance criteria:** Tutorial progress persists; user can skip and restart from Help; no modal stack; no tutorial step awards XP; Connor and Izzy see only their own onboarding state; no private finance/health setup appears in Izzy's flow.
**Size:** M

### 50. Icon set for quest types and tracks
**Build / decide:** Create one coherent, legible icon language for task categories and mission tracks.
**Recommended default:** Use simple 1.5–1.7px stroke icons for UI chrome; pixel art remains reserved for character/cosmetic art. Initial semantic set: Health = pulse; Finance = wallet; Pharmacy / Work = briefcase or cross; Personal = compass; Together = linked rings; Main Mission = flag; Boss Fight = shield; Daily Lever = repeat; Reflection = notebook; Date = calendar-heart (outline only, not decorative heart chrome); Event = banner. Use role color only as a small marker.
**Acceptance criteria:** Icons remain distinguishable at 16px and 20px; every icon has an accessible label; no icon relies on color alone; quest rows remain text-first and art-free; no pastel, emoji art, or filled accent buttons are introduced.
**Size:** M

---

## Recommended delivery order

Do not attempt all 50 in one implementation batch. Sequence by dependency and risk:

1. **Finish current privacy / integrity work:** #10 Sunday recap privacy and math, #6 private check-ins, #4 Izzy deck/reward edge cases, #3 sleep receipt, #5 hearts display.
2. **Finish the current Life Map foundation:** #1 Life Map hierarchy and edit flow, #2 boss progress semantics, #41 mobile layout. Keep XP at 0 for map/boss.
3. **Close current companion polish:** #7 date planner, #45 Izzy Home, #46 Together rename, queued Izzy profile / invite / copy-link work.
4. **Art readiness:** #43 event cosmetics and #44 creator options; do not expose unfinished assets.
5. **Core future loop:** #11 Reset Day, #12 identity cards, #16 weekly review, #13 anti-vision.
6. **Retention without grind:** #21 next action, #22 friction tags, #23 quest recipes, #24 minimum viable day.
7. **Only after evidence:** #31–40 balance simulation, season pass, achievements, notifications, offline support, and launch gate.

## Release gates for this pack

- [ ] Confirm the three founder decisions above.
- [ ] Verify all owner-only RLS and API payload boundaries with two real test accounts.
- [ ] Confirm no shared card, recap, notification, export, or cache contains private finance / health data.
- [ ] Run regression checks proving XP ledger totals, cosmetic ownership, and quest history are unchanged by design-only work.
- [ ] Test game-day boundaries at 4:59 AM and 5:00 AM America/Chicago.
- [ ] Test Lights Out at 10:59 PM and 11:00 PM cutoff boundaries.
- [ ] Verify event close preserves all owned cosmetics, including unworn items.
- [ ] Verify mobile layouts at 320 / 375 / 390 / 430px and reduced-motion settings.
- [ ] Keep all changes on TEST. Production remains untouched pending a separate explicit release decision.

## Explicitly out of scope

- Rewriting Finance F1–F14.
- Changing any XP formula, payout, streak cap, level curve, or reward table.
- Backfilling hearts, XP, cosmetics, check-ins, or Life Map data.
- Adding gambling, loot boxes, randomized cosmetic drops, negative XP, or paid boosts.
- Showing Connor's finance/health data to Izzy or placing private metrics on shared cards.
- Merging PR #154, deploying Production, or changing Production environment variables.
