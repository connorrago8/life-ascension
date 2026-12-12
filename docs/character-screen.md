# Character screen (/character)

Redesign of the signed-in Connor Character screen. No schema change, no new RPC, no new table.

## Layout (top to bottom)
1. **Account settings**: compact pill at the top right (same links, same Sign out).
2. **Hero card**: big avatar (drawn from the worn gear), level ring with the XP left to the next level
   ("39 / 80 XP to Lv 16"), title, and five labeled stat bars (STR, AGI, INT, END, LCK).
3. **Gear row**: six small slots (Headwear, Armor, Shield, Weapon, Cloak, Companion). Tap an unlocked slot to
   open the existing equip sheet. Locked slots are grey with a lock and "Lv N" (3, 5, 10, 15). An earned,
   unequipped item shows a glowing NEW badge on its slot. The Companion slot stays generic.
4. **Menu chips**: Wardrobe, Refine Appearance, Life Map.
5. **Recent XP**: grouped by game day (5 AM America/Chicago): Today, Yesterday, then a short date. Three days
   show; older days fold into "Earlier days". Lights Out nights count toward their game day.
6. **Wellness**: every connected health source with its last sync, plus the latest sleep and steps.

## Why the stats read 0
The five stats are points the player spends in the Crypt (7 to start, +2 per level, `crypt_hero` row).
They are not derived from XP, and `get_crypt_profile()` returns `{}` until the first allocation. So 0 is
the truthful value for a hero who has not spent points. The screen now says so ("No stat points spent yet.
You have N stat points to spend") and links to the Crypt. Nothing was wrong in the data path.

## Why Wellness said "Not connected yet"
The card only read `wellness_readings`, which only the Apple Health Shortcut writes. Oura writes
`connector_sync_status`, `oura_sleep_days` and `health_sleep_ingest`, so an Oura-only account always looked
disconnected. The card now reads `connector_sync_overview()` (Oura and Apple Health), `oura_sleep_days` and
`wellness_readings`, all owner-scoped, and never touches the token table. If every read fails it says
"unavailable" instead of "Not connected yet".

## Code map
- `lib/character/xpDays.ts`, `statBars.ts`, `gearRow.ts`, `wellnessStatus.ts`, `loadWellness.ts`: pure logic and loader.
- `components/character/*`: hero, ring, stat bars, gear row/sheet/icons, menu, wellness card.
- `components/preview/CharacterScreen.tsx`: avatar + gear (also used by /preview/character and the QA harness).
- `app/character.css`: styles, `prefers-reduced-motion` respected.
- Tests: `tests/characterScreenRedesign.test.mjs`.

## Rollback
Code only. Revert the PR; there is no migration.
