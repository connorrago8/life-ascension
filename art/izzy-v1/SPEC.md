# Izzy: final companion sprite, v1 (PROPOSED). LIFE ASCENSION Item Design

Status: PROPOSED art + build spec. Nothing pushed or committed, and no agents launched.
Source read: `connorrago8/life-ascension` at **8a2336b** (`grok/consolidated-20261128`, PR #154; commit time 7:45 AM CT, Dec 5).
The branch head has since moved to `a2cd6df` (8:06 AM CT, "Credit the latest night when a Shortcut sends a list of sleep times"). That commit touches no companion, cosmetic or CSS files.
Generator: `tools/` (Python). Every SVG and PNG here is produced from `tools/gen.py` + `tools/cosmetics.py`, so art edits happen there and get regenerated. Never hand-edit the outputs.

---

## 1. Files

| Path (in /workspace/izzy-art-v1) | What it is |
|---|---|
| `izzy_base.svg` | Neutral standing pose, front-facing (same as today's hero), 64×96. Identical to `izzy_idle_0.svg`. |
| `izzy_idle_0..5.svg` | Idle frames, base only. 0–4 are the breathing/sway cycle; **5 is the blink** (frame 0's pose with eyes closed). |
| `izzy_levelup_0..9.svg` | Level-up frames, base + FX, no cosmetics. |
| `izzy_spritesheet.svg` | Base sheet, 640×192. Row 0 = idle 0–5, row 1 = level-up 0–9. |
| `overlays/<cosmetic-id>.svg` | One per cosmetic ID, rest frame (idle 0), on the same 64×96 grid. Two IDs have two layers: `hooded-cloak__cos_rear/__cos_jacket`, `silver-neon-hair__cos_hair_rear/__cos_hair`. |
| `sprites/izzy/strips/*.svg` | **Build assets (vector source).** One horizontal strip per layer: 16 frames × 64 = 1024×96. Frames 0–5 = idle 0–5, 6–15 = level-up 0–9. Base: `base_rear`, `base_body`, `base_front`. FX: `fx_rear`, `fx_under`, `fx_over`. Cosmetics: `<id>__<z-layer>.svg`. |
| `sprites/izzy/png/*.png` | **Runtime assets.** The same strips rasterized at 1× (cairosvg, verified pixel-identical; 35 files, 148 KB total, largest 4 KB). Use these at runtime. The SVG strips are 3.9 MB because they hold one rect per run. |
| `sprites/izzy/izzy-sprite.json` | Frame table (anim, frame, dy, arms, sway, eyes, mouth, fx), z-order, layers per cosmetic, palette, frame ms. |
| `preview_*.png`, `izzy_spritesheet_4x.png`, `qa/*` | Previews and QA output (§9). |

Every cosmetic offset, including the head bob, the arm poses and the drone float, is **baked into its strip**. Frame *i* of every strip lines up exactly over frame *i* of the base strips. The build agent never computes offsets: one frame index drives every layer. The offset table in §6 is for reference only.

## 2. Canvas, anchors, scale

- **Native frame: 64×96**, transparent, one SVG unit = one pixel, `shape-rendering="crispEdges"`, rects only. No gradients, opacity or anti-aliasing. Checked: every rasterized frame and strip has alpha values of only 0 or 255.
- Anchors follow design pack v4 §4 (`docs/design-pack-v4.md:73-77`). The feet baseline is the sole row at **y=88**, and the centerline falls between x31 and x32. The ground shadow is at y89–90. Two deviations from v4: the crown is at y4 and the circlet line at y9 (v4's headwear anchor is (32,17)), and the hands sit at x18–21 / x42–45, y49–52 (v4: (18,52) / (46,52)). Head ≈ 1/5 of the height, which keeps the face readable at 2×.
- Everything, FX included, stays inside 64×96. **There is no larger effect box.** Level-up particles and the `neon-aura` ring sit in the side margins.
- **Integer scale only:** 2× = 128×192 CSS px, 3× = 192×288, 4× = 256×384. Always `image-rendering: pixelated` (plus `crisp-edges` fallback). Never use `width: auto` or % sizing on the sprite box.
- Suggested sizes: Home hero card **2× (128 px)**; the grid column at `app/style.css:1463` is 160 px, so change it to 128 px or centre the sprite. Wardrobe stage **3× (192 px)**. Zoomed **4× (256 px)**, which fits a 375 px screen.
- Existing bug: `app/style.css:1556` sets `.cq-stage .companion-hero { width: 180px }` (it overrides the 240 px at :1467). On today's 80-wide art that's **2.25×, a non-integer scale**. Replace it with 192 px.

## 3. Palette

Base sprite: **16 colours** (checked: exactly these 16 used). FX and cosmetics add 8 more, for 24 total.

| Key | Hex | Role |
|---|---|---|
| O | `#0b0910` | outline, lashes, soles, ground shadow |
| S1 | `#dba47c` | skin light |
| S2 | `#c4926a` | skin base (kept: CompanionHero `SKIN`, :10) |
| S3 | `#8d5e42` | skin shadow (kept: `SKIN_D`, :11) |
| H1 | `#101218` | hair base (kept: `HAIR`, :12); boots |
| H2 | `#2e3446` | hair shine, boot scuff |
| W1 | `#e9e3d6` | tank, bone white (Level-1 outfit locked by v4 :66 and `lib/companionPass.ts:3`) |
| W2 | `#a69d8e` | tank shadow |
| P1 | `#4a3628` | pants brown |
| P2 | `#2b1f17` | pants shadow, waistband |
| M2 | `#d01aa6` | magenta: **left rim light**, stitch |
| M3 | `#5e0a4c` | deep magenta: hair underlight, lips |
| C1 | `#00f0ff` | cyan: eye glints (kept `--cyan`) |
| C2 | `#0a8fa3` | deep cyan: **right rim light** |
| G1 | `#c9a227` | aged gold: neckline trim, buckles (kept `--gold`) |
| G2 | `#7a5e14` | aged gold shadow |
| *M1* | `#ff2bd6` | neon magenta (kept `--neon`): FX and cosmetics only |
| *V1/V2/V3* | `#d0d4dc` / `#8c94a3` / `#565d6b` | silver (circlet, ring, buckles, Ghostsilver hair) |
| *K1/K2* | `#151920` / `#272e3b` | black cloth/leather (jackets, gown, cargo, headset, drones) |
| *B1/B2* | `#3e2e1f` / `#241a12` | belt leather |

No pastels. The bone-white tank isn't pastel; it's the v4-locked Level-1 outfit.

**Readability on dark backgrounds:** the outline and hair are about 1.0–1.4:1 on every app background, so the outline alone disappears. Every dark exterior edge therefore gets a **1px rim light: magenta on the left half, cyan on the right half**. That applies to the base and to dark cosmetics (the generator applies it automatically). WCAG contrast of the rim tones, computed:

| Tone | #1c1f24 (brief bg) | #252a31 (brief panel) | #040506 (real `--la-canvas`) | #07080a (companion card) | #0c0e12 (`.cq-stage`) |
|---|---|---|---|---|---|
| M2 rim | 3.45 | 3.01 | 4.25 | 4.18 | 4.03 |
| C2 rim | 4.30 | 3.76 | 5.31 | 5.22 | 5.03 |
| S2 skin | 6.03 | 5.27 | 7.45 | 7.31 | 7.05 |
| W1 tank | 12.92 | 11.29 | 15.95 | 15.67 | 15.11 |
| G1 gold | 6.83 | 5.97 | 8.43 | 8.28 | 7.98 |
| O outline | 1.20 | 1.37 | 1.03 | 1.01 | 1.02 |

Every rim tone is ≥3:1 (the WCAG 1.4.11 bar for graphics) on all five backgrounds. Note: at 8a2336b the companion screens don't use #1c1f24/#252a31. They use `--la-canvas #040506` (`app/companion-dark.css:8`), `--glass #07080a` (:6) and the stage `#0c0e12` (`app/style.css:1555`). All five were checked.

**`--izzy` token:** at 8a2336b no `--izzy` / `#B48CF2` exists anywhere in the repo (rg: 0 hits). The value I proposed earlier in TP-1, `#B48CF2`, is a pastel lavender and conflicts with "no pastel" (`docs/companion-style-track.md:5`). The sprite doesn't use it. **Proposal:** if the 💜 pill token is added, keep it UI-only and set it to the existing neon `#ff2bd6`. Its contrast is 5.17:1 on #1c1f24, 4.52:1 on #252a31 and 6.38:1 on #040506, so it passes AA for text. This needs CIO/GM sign-off.

## 4. Animations and timing

Frame counts follow **design pack v4 §4** (idle 6 frames × 140 ms, level-up 10 × 110 ms), which overrides the brief's 4 / 6–8 because the brief said to follow the repo spec when one exists.

**Idle**, tick = **140 ms**, played by index sequence rather than straight through:
- Loop = `[0,1,2,3,4,3,2,1]`: 8 ticks = **1120 ms**, breathing ping-pong. Frames 2–4 drop the upper body 1px (the bob). The front hair tips sway −1/0/+1px on frames 1, 2 and 4.
- Every **3rd loop**, tick 0 shows **frame 5 (blink, 140 ms)** instead of frame 0, so she blinks about every 3.4 s.
- Don't play 0–5 straight with CSS `steps(6)`: she'd blink every 840 ms.

**Level-up**, 10 frames × **110 ms = 1100 ms** (≤1.5 s), plays once, then returns to the idle loop:

| # | pose | FX |
|---|---|---|
| 0 | anticipation (body −1px) | none |
| 1 | deep crouch (−2px), eyes closed | gold sparks at the feet |
| 2 | spring up (+1px), arms up, open smile | cyan ring r13, 2 stars at the hands |
| 3 | arms up, happy eyes | cyan ring r19, large gold stars, magenta sparks |
| 4 | **peak flash** | ring r25 + r20, gold silhouette glow, 6 stars |
| 5 | arms up, hair sway | fading ring r29, dim gold glow, small stars |
| 6 | arms up | 1px sparks |
| 7 | arms down, smile | sparks rising above the head |
| 8 | settle bounce (−1px) | 1 spark |
| 9 | rest. **Pixel-identical to idle 0**, so the hand-off is seamless | none |

**`prefers-reduced-motion: reduce`:** show static idle frame 0 with no loop and no blink. On level-up, show **level-up frame 4 once for 600 ms**, then frame 0. That's one flash, no movement. This matches v4 :77 ("static idle … no loops").

## 5. Layer order (back → front), from `izzy-sprite.json → z_order`

Follows v4 :75's back-to-front list, adapted to the existing slots:

1. `cos_aura`: neon-aura
2. `fx_rear`: level-up rings and ground sparks
3. `cos_rear`: hooded-cloak (cape + lowered hood)
4. `base_rear`: back hair, exterior outline, ground shadow
5. `cos_hair_rear`: silver-neon-hair (back hair recolour)
6. `base_body`: skin, face, tank, arms, pants, boots
7. `fx_under`: gold silhouette glow (level-up 4 and 5)
8. `cos_bottom`: cargo-pants
9. `cos_boots`: combat-boots
10. `cos_top`: crop-top, armored-corset, obsidian-gown
11. `cos_tattoo`: wrist-tattoo, arm-sleeve-tattoo, neck-tattoo, hand-tattoos, back-tattoo
12. `cos_accessory`: neon-yoga-wrap
13. `cos_hip`: utility-belt
14. `cos_jacket`: leather-jacket, trench-coat, hooded-cloak (front collar)
15. `cos_back`: rune-lantern, shoulder-pauldron
16. `cos_gloves`: fingerless-gloves
17. `base_front`: bangs, face-framing strands, long front locks
18. `cos_hair`: neon-hair-streak, silver-neon-hair (front)
19. `cos_face`: nose-ring, cyber-visor
20. `cos_head`: silver-circlet, nightcat-headset
21. `cos_companion`: rune-drone, rune-cleaning-drone
22. `fx_over`: level-up stars and sparks

The server allows **one worn cosmetic per slot**: `companion_worn_cosmetics` has primary key `(owner_id, slot)` (`supabase/migrations/202611110001_companion_finish.sql:151`), and wearing upserts on it (:255). So two items never compete for the same z-layer, except for different slots that share a layer: top+tattoo+… never collide, and tattoo-slot items are mutually exclusive (one tattoo at a time). Inside a z-layer, draw in `PASS_TIERS` order.

## 6. Cosmetic ID → overlay file (IDs and unlock rules unchanged)

The unlock rules are untouched and live only on the server. `_companion_grant_unlocked` grants every `grant_kind='level'` row with `unlock_level <= companion_level_for_xp(lifetime xp)` and the activity rewards by count (`supabase/migrations/202611110002_companion_pass.sql:39-64`). Wearing requires ownership (`202611110001_companion_finish.sql:229-262`). Nothing auto-equips (`lib/companionPass.ts:2`). The sprite only reads the `worn` list that the `companion_wardrobe` RPC returns.

| ID | Slot / unlock | Catalog (server) | Client list | Overlay (rest) | Strip(s) | Moves with |
|---|---|---|---|---|---|---|
| fingerless-gloves | gloves · L2 | dark_catalog.sql:18 | companionPass.ts:35 | overlays/fingerless-gloves.svg | fingerless-gloves__cos_gloves | upper body + arm pose |
| nose-ring | face · L4 | :19 | :36 | nose-ring.svg | __cos_face | head |
| cargo-pants | bottom · L6 | :20 | :37 | cargo-pants.svg | __cos_bottom | static (legs) |
| crop-top | top · L8 | :21 | :38 | crop-top.svg | __cos_top | upper |
| leather-jacket | jacket · L10 | :22 | :39 | leather-jacket.svg | __cos_jacket | upper + arm pose |
| wrist-tattoo | tattoo · L12 | :23 | :40 | wrist-tattoo.svg | __cos_tattoo | upper + arm pose |
| combat-boots | boots · L14 | :24 | :41 | combat-boots.svg | __cos_boots | static |
| silver-circlet | head · L16 | :25 | :42 | silver-circlet.svg | __cos_head | head |
| neon-hair-streak | hair · L18 | :26 | :43 | neon-hair-streak.svg | __cos_hair | head + hair sway |
| arm-sleeve-tattoo | tattoo · L20 | :27 | :44 | arm-sleeve-tattoo.svg | __cos_tattoo | upper + arm pose |
| utility-belt | hip · L22 | :28 | :47 | utility-belt.svg | __cos_hip | static (waist) |
| cyber-visor | face · L24 | :29 | :48 | cyber-visor.svg | __cos_face | head |
| trench-coat | jacket · L26 | :30 | :49 | trench-coat.svg | __cos_jacket | upper + arm pose; skirts static |
| neck-tattoo | tattoo · L28 | :31 | :50 | neck-tattoo.svg | __cos_tattoo | head |
| nightcat-headset | head · L30 | `20261112014116_nightcat_headset.sql:15` | :51 | nightcat-headset.svg | __cos_head | head |
| rune-lantern | back · L32 | :32 | :52 | rune-lantern.svg | __cos_back | static (hip clip) |
| armored-corset | top · L34 | :33 | :53 | armored-corset.svg | __cos_top | upper |
| hand-tattoos | tattoo · L36 | :34 | :54 | hand-tattoos.svg | __cos_tattoo | hands + arm pose |
| hooded-cloak | jacket · L38 | :35 | :55 | hooded-cloak__cos_rear.svg + __cos_jacket.svg | 2 strips | upper |
| rune-drone | companion · L40 | :36 | :56 | rune-drone.svg | __cos_companion | own float |
| shoulder-pauldron | back · L42 | :37 | :59 | shoulder-pauldron.svg | __cos_back | upper |
| back-tattoo | tattoo · L44 | :38 | :60 | back-tattoo.svg | __cos_tattoo | upper (skin pixels only) |
| silver-neon-hair | hair · L46 | :39 | :61 | silver-neon-hair__cos_hair_rear.svg + __cos_hair.svg | 2 strips | head + hair sway |
| neon-aura | aura · L48 | :40 | :62 | neon-aura.svg | __cos_aura | static ring, dash pattern shimmers per frame |
| obsidian-gown | top · L50 | :41 | :63 | obsidian-gown.svg | __cos_top | bodice upper, skirt static |
| neon-yoga-wrap | accessory · activity: log `yoga` ×5 | :42; reward `:108-113` | :66 | neon-yoga-wrap.svg | __cos_accessory | static |
| rune-cleaning-drone | companion · activity: log `dishes` ×10 | :43; reward `:108-113` | :67 | rune-cleaning-drone.svg | __cos_companion | own float |

`dark_catalog.sql` = `supabase/migrations/20261112013453_companion_dark_catalog.sql`. All 27 IDs match `CompanionHero.tsx:26-54` (`SHOW`) exactly. Legacy pastel IDs (ribbon, black-shirt, lantern-pin, cat-ears, princess, …) were remapped by `dark_catalog.sql:62-77` and get no overlays. `components/companion/CompanionLook.tsx:5-11` still maps some of them over the old pastel `PixelAvatar`. That component is stale (see §10).

**Per-frame offsets (reference only, already baked into the strips).** "Upper dy" moves the head, torso, arms and every upper/head cosmetic. The legs, boots, belt, lantern, cargo and the skirts of the gown and trench never move.

| idx | frame | upper dy | arms | hair sway | eyes | mouth | drone dx,dy |
|---|---|---|---|---|---|---|---|
| 0 | idle 0 | 0 | down | 0 | open | soft | 0,0 |
| 1 | idle 1 | 0 | down | +1 | open | soft | 0,−1 |
| 2 | idle 2 | +1 | down | +1 | open | soft | 0,−1 |
| 3 | idle 3 | +1 | down | 0 | open | soft | 0,0 |
| 4 | idle 4 | +1 | down | −1 | open | soft | 0,0 |
| 5 | idle 5 | 0 | down | 0 | closed | soft | 0,0 |
| 6 | levelup 0 | +1 | down | 0 | open | soft | 0,0 |
| 7 | levelup 1 | +2 | down | 0 | closed | soft | 0,0 |
| 8 | levelup 2 | −1 | up | −1 | open | open | +2,−1 |
| 9 | levelup 3 | −1 | up | −1 | happy | open | +3,−2 |
| 10 | levelup 4 | −1 | up | 0 | happy | open | +3,−2 |
| 11 | levelup 5 | 0 | up | +1 | happy | smile | +3,−2 |
| 12 | levelup 6 | 0 | up | +1 | happy | smile | +2,−1 |
| 13 | levelup 7 | 0 | down | 0 | open | smile | +1,0 |
| 14 | levelup 8 | +1 | down | 0 | open | smile | 0,0 |
| 15 | levelup 9 | 0 | down | 0 | open | soft | 0,0 |

(+dy = down.) Arm-pose cosmetics (gloves, jackets, wrist/sleeve/hand tattoos) have separately drawn art on the arms-up frames 8–12. That art is in the strips, so the translate math alone would not reproduce it.

## 7. Repo placement and component

**Files go to:** `public/sprites/izzy/png/*.png` (runtime, 35 files) and `public/sprites/izzy/izzy-sprite.json`. Optionally add `public/sprites/izzy/strips/*.svg` as source, or keep the SVG strips plus `tools/` in a `design/` folder. The PNGs are the ones that ship.

**Proposed API** (keeps today's props, so the 3 call sites don't change: `CompanionWardrobe.tsx:102`, `app/(app)/companion/home/page.tsx:94`, `app/companion-gallery/[screen]/screen.tsx:54`):

```tsx
<CompanionHero
  worn={string[]}                 // unchanged: ids from companion_wardrobe (incl. wardrobe preview id)
  label?: string                  // unchanged: aria-label `${label}, a pixel adventurer`
  state?: 'idle' | 'levelup'      // new, default 'idle'
  onLevelUpEnd?: () => void       // new: fires after frame 15 (or after the 600 ms reduced-motion flash)
  scale?: 2 | 3 | 4               // new, default 2; integer only
/>
```

**Rendering (recommended):** a `div.companion-hero` sized `64*scale × 96*scale`, `position: relative`, holding one absolutely positioned `<span>` per layer in §5 order. Each span gets:
```
background-image: url(/sprites/izzy/png/<strip>.png);
background-size: calc(1024px * S) calc(96px * S);
background-position: calc(-64px * S * frame) 0;
image-rendering: pixelated; image-rendering: crisp-edges;
```
- Base and FX layers always render. Each worn cosmetic contributes the strips listed under `izzy-sprite.json → cosmetics[id]`.
- Unknown IDs are ignored, the same as today's `SHOW` filter at `CompanionHero.tsx:146`.
- **One React clock** (a `useSpriteFrame(state)` hook built on `setTimeout`) sets `frame` for every layer at once, so layers can never drift. Don't give each layer its own CSS animation.
- Idle uses the §4 sequence. Level-up plays indices 6–15 at 110 ms, then calls `onLevelUpEnd` and returns to idle.
- Pause the clock when `document.hidden`.
- Keep `role="img"` and the `aria-label` on the wrapper. Layer spans are `aria-hidden`.
- An inline `<svg>` with `<image>` per layer is an acceptable alternative, provided the same rules apply.

**Level-up trigger:** only on a **server-confirmed** level increase. Use the existing logic at `app/(app)/companion/home/page.tsx:61-78`: it compares `wardrobe.level` from the `companion_wardrobe` RPC with the last level in sessionStorage. Pass `state={levelUp ? 'levelup' : 'idle'}` at :94, and clear `levelUp` via `onLevelUpEnd` or the existing `CosmeticLevelUp` `onClose` (:128-135). Never trigger from client-side XP math, optimistic updates, a wardrobe preview, or a page load with no stored previous level.

**Replaced in `CompanionHero.tsx`:**
- the colour constants (:10-24)
- `Pixels` / `BASE` (:56-143)
- the 80×112 viewBox (:148)
- the SVG ellipses for the aura and shadow (:149-155)
- every `on.has(...)` block (:158-331)
- the header comment (:3-8), which says the 64×96 sheet "is not applied" and should be rewritten

**Stays:**
- the export name
- the `worn` / `label` props
- the `companion-hero` class
- the ID list, which becomes `id → strips` from the JSON
- ignoring unknown IDs
- the wardrobe preview behaviour (`CompanionWardrobe.tsx:90`)
- the `CosmeticLevelUp` modal

**CSS:**
- `app/style.css:1464`, `:1467`, `:1468` and `:1556`: change the widths to 128, 192, 256 and 192.
- `:1463`: set the grid column to 128 px.
- Keep `app/companion-dark.css:126-129` (`image-rendering: pixelated`, drop-shadow).

**Test that must change in the same PR:** `tests/companionCute.test.mjs:79-82` asserts that `CompanionHero.tsx` contains `nightcat-headset` and the literal `on.has('nightcat')`. Update it to assert that the ID→strip map contains `nightcat-headset` (and still not `cat-ear-headset`), or keep a `SHOW`-style set so the assertion holds.

## 8. Acceptance checklist (pass/fail; build agent + reviewer)

1. **Integer scale:** at every breakpoint the sprite box is exactly 128×192, 192×288 or 256×384 CSS px (DevTools computed size). FAIL on any other size, including today's 180 px.
2. **No blur:** a 400% browser zoom screenshot of the face shows hard square pixels and no smoothing at layer edges, on iOS Safari and on Chrome.
3. **Frame alignment:** with every cosmetic toggled one at a time, frames 0–15 show no overlay offset from the body. Compare against `qa/alignment_sheet_1..5.png` (fail on any 1px drift).
4. **All 27 IDs render:** each ID in §6 shows its overlay when worn. An unknown ID renders the base and logs nothing to the user.
5. **Slots respected:** wearing a second item in the same slot replaces the first (server upsert). The sprite never shows two tattoos or two tops.
6. **Z-order:** the hair locks sit over the jacket collars; the cloak and hood sit behind the body; the drone is above everything except the level-up stars. Match the §5 order.
7. **Level-up trigger:** the animation plays only after `companion_wardrobe` returns a higher `level` than the stored one. Wardrobe preview, reload at the same level, first visit and optimistic UI never play it.
8. **Level-up timing:** 10 frames, about 1.1 s (±100 ms), plays once, ends on a frame identical to idle 0, and has no extra loop.
9. **Idle:** the bob is 1px, the blink is about every 3.4 s, and it never blinks on consecutive loops. The clock pauses when the tab is hidden.
10. **Reduced motion:** with `prefers-reduced-motion: reduce`, the idle is static (no blink). Level-up shows only frame 10 (level-up 4) for 600 ms, once.
11. **No pastel:** the only colours on screen from the sprite are the 24 hexes in §3 (sample with a colour picker). No `#B48CF2`.
12. **Readability:** at 375 px width on `#040506` and `#1c1f24`, the silhouette edge is visible all the way round (rim light) and the eyes are distinguishable at 2×.
13. **Unlock rules unchanged:** the PR diff touches no `supabase/migrations/*`, `lib/companionPass.ts` tier data, `_companion_grant_unlocked` or `companion_wear_cosmetic`. Labels, slots and unlock levels are identical to §6.
14. **Assets:** 35 PNGs under `public/sprites/izzy/png/`, each 1024×96. Total sprite payload ≤ 200 KB, and no SVG strip is loaded at runtime.
15. **A11y:** the wrapper keeps `role="img"` and `aria-label="<name>, a pixel adventurer"`, and the layer spans are `aria-hidden`.
16. **Tests:** `tests/companionCute.test.mjs` is updated per §7, and the full `node --test` suite passes.

## 9. Evidence (what was actually checked here)

- **Every preview is rasterized from the delivered SVG files with cairosvg**, not from the generator's internal data (`tools/preview.py`).
- `tools/svg_consistency.py`: 45 checks. The 16 single-frame SVGs are pixel-identical to the composited strips, the 29 rest-frame overlays are identical to frame 0 of their strips, and alpha is only 0 or 255 everywhere. Result: 0 problems (`qa/svg_consistency.json`).
- `tools/qa_checks.py`: no floating tattoo, face or hair pixels on any of the 16 frames for any cosmetic (each must sit on base pixels); every cosmetic is non-empty on all 16 frames; base palette = 16 colours, total 24. Contrast table in §3 (`qa/qa_checks.json`).
- I looked at these previews with my own eyes and fixed what I found: stray tank "stain" pixels, a misplaced bang tip on Ghostsilver hair, back-tattoo pixels floating on arms-up frames, a gold glow line running between the legs, noisy dashed rings, and a too-dim magenta rim, which I raised to ≥3:1.
- Preview files:
  - `preview_base_4x.png`, `preview_idle_strip_4x.png`, `preview_levelup_strip_4x.png`
  - `preview_cosmetics_grid_4x.png`: base, all 27 cosmetics, plus two legal one-per-slot loadouts (L20, L50)
  - `preview_phone_2x_bg1c1f24.png` and `preview_phone_2x_app040506.png`: 2× in a 375 px column
  - `izzy_spritesheet_4x.png`
  - `qa/alignment_sheet_1..5.png`: every cosmetic on all 16 frames

## 10. Conflicts and open questions

1. **Canvas migration.** The `CompanionHero.tsx:3-5` comment says the 64×96 sheet "is not applied: this pipeline stays put". v4 :73 says "Existing sprite-pipeline dimensions take precedence; never silently migrate assets." GM's request makes this an explicit migration rather than a silent one, but GM or Connor should confirm it in the PR description.
2. **Connor's sprite stays 80×112** (`components/AdventurerCosmeticSprite.tsx:81`). Shown side by side at the same integer scale, Izzy's figure is 85 px tall (y4–88) against Connor's 96 px (y6–101 in `AdventurerCosmeticSprite.tsx:26,66`), about 89%. That reads as a natural height difference. If they must match, Connor needs a 64×96 pass too. Non-integer scaling is not allowed.
3. **Frame counts.** I followed v4 (idle 6 × 140 ms, level-up 10 × 110 ms) instead of the brief's 4 idle / 6–8 level-up.
4. **Level-1 outfit.** The bone tank and brown pants are kept because v4 :66 and `companionPass.ts:3` lock them. The dark palette shows up in the hair, the rim lights, the gold and every cosmetic. A magenta base outfit would mean changing v4.
5. **Legacy avatar mismatch.** `public/avatars/izzy.png` (used by `PixelAvatar` / `CompanionLook.tsx:17`) is the old pastel princess: brown braid, green eyes, tiara. It contradicts CompanionHero, which has long black hair, dark eyes with a cyan glint, a tank, pants and boots. This art follows CompanionHero. The avatar and `CompanionLook` should be retired or redrawn. That's out of scope here.
6. **back-tattoo** is a full-back piece. The front view can only show where it wraps over the shoulders and upper arms, so a back view would be needed to show it fully. Current behaviour is the same (a faint chest rect).
7. **`--izzy` token:** see §3. It's absent at 8a2336b, and the proposed `#B48CF2` is pastel. I suggest `#ff2bd6`, UI-only.
8. **Gown and trench skirts** don't move during the bob or crouch (only the legs are static). That's intended, but say if you want 1px cloth follow-through.

## 11. UNVERIFIED

- I didn't render any of this inside the app, a browser or an iPhone. The component in §7 hasn't been written or run.
- The CSS background-strip stacking approach, `image-rendering` on iOS Safari, and sharpness at 3×/4× on a real device are untested.
- Timings and the "feel" of the idle and level-up haven't been watched in motion. I only reviewed still strips.
- I didn't run the repo's test suite. The test impact in §7 comes from reading `tests/companionCute.test.mjs`.
- Contrast numbers are computed (WCAG formula), not measured on a screen.
- Likeness: Izzy is a real person and I had no photo. The look comes only from CompanionHero's implied features. Neither Connor nor Izzy has reviewed it.
- The server-confirmed trigger reasoning comes from reading `home/page.tsx:61-78` and the RPC names, not from a live run.
