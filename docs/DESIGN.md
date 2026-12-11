# LIFE ASCENSION — DESIGN.md

Dark fantasy × cyberpunk, machined like a midnight tool. This file is the visual contract for TEST. Behavior, XP, schema, and routes stay where they are.

Sources, and only the parts we took:

- [Linear](https://styles.refero.design/style/90ce5883-bb24-4466-93f7-801cd617b0d1) — density, 0.5px hairlines (`#23252a`), Inter with weights capped near 590, tight tracking, 4/8px rhythm, mono for metadata.
- [Raycast](https://styles.refero.design/style/3b6a17f0-3bdf-418c-a95e-0b89e5a8b2f8) — void canvas (`#040506`), ink/recessed surfaces, glass-blur navigation, inset keyboard-key elevation, color used sparingly.
- [Warp](https://styles.refero.design/style/d4c51049-58eb-404a-9fcb-f195928b1c99) — optional reference for the terminal feel of mono metadata. Not a second theme.
- How to use this file: [DESIGN.md for Cursor](https://styles.refero.design/design-md/design-md-for-cursor).

Identity that does not move: neon magenta, cyan, and aged gold; 16-bit adult pixel art on characters only; no pastel, no chibi, no art on quest rows.

Tokens live in `app/design-tokens.css` as `--la-*` and are aliased onto the older `--bg`, `--panel`, `--border`, `--text`, `--muted`, `--magenta`, `--cyan`, `--gold`, and `--track` names. `app/refero.css` is the compliance layer for shared chrome.

## Conflicts and how they were resolved

Connor's product rules and the Refero pages disagree in a few places. The product wins on identity and touch; Refero wins on chrome craft.

| Tension | Resolution |
| --- | --- |
| Linear and Raycast each use one accent and neutral or single-color actions. LIFE ASCENSION has three accents with assigned jobs. | Keep magenta, cyan, and gold. They mark roles (row edge, section kicker, meta, the today ring). They do not fill buttons, paint body copy, or gradient across cards. |
| Linear canvas `#08090a` vs Raycast void `#040506`. | Canvas and surfaces follow Raycast. Hairlines follow Linear `#23252a` (strong separator `#383b3f`). |
| Linear radii (6px buttons, 12px cards) vs Raycast (8px controls, 16–20px cards). | Product chrome uses Linear: 6px buttons and inputs, 12px cards and sheets, 4px badges, pill radius only for chips and the status ring. |
| Marketing section gaps (80–120px) vs a phone quest log. | Inside the app, spacing snaps to 4/8/12/16/24. Rows are about 50px. Tap targets stay at least 44px. The marketing max-width of 1200px does not apply; the column stays the existing phone width. |
| Refero display type is 48–72px. Row titles here are 15–16px. | Page titles sit at 24px / weight 510. Row titles are 16px / 510 (15px only when a row is truly dense). Meta is 12px mono. |
| Weight 600–700 appears in Raycast display type and all over the old CSS. | UI weight stops at 590. Body and meta are 400. Titles, buttons, and current nav are 510. Nothing in chrome uses 700. |
| Cyan was the default link and active-tab color, and magenta filled primary buttons. | Default links and primary buttons are neutral (mist on iron, ghost hairline). Cyan is Together / partner. Magenta is Today / daily. Gold is weekly. Muted gold is misc. |
| Gradients, glows, and outer drop shadows were on buttons, XP bars, and cards. | Buttons, cards, rows, and tracks are flat. Elevation is the keyboard-key inset stack. A quiet stage behind a character sprite is the only atmosphere. |
| The status pill used to read as a text badge. | The face is a progress ring only. Magenta stroke, hairline track, glass key behind it. Extra lines (XP to next, reset, quests link) stay behind the expand control and use mono. Expand, hide, and the light haptic are unchanged. |
| Empty states were padded cards. | One line, 12px mono, ash, no card. |
| Companion chrome used a second typeface and a magenta glow button. | Connor and companion share this system. Pixel art stays on the character. |

Crypt and delve combat keep their existing frames, intent colors, and focus rings. This pass does not restyle the card battle.

## Color roles

| Token | Hex | Use | Do not use for |
| --- | --- | --- | --- |
| `--la-canvas` | `#040506` | Page background | Cards, buttons |
| `--la-ink` | `#07080a` | Cards, sheets, nav glass base | Body text |
| `--la-recessed` | `#111214` | Inputs, pressed wells | Page canvas |
| `--la-graphite` | `#1b1c1e` | Tracks, stat wells | Hairlines |
| `--la-hairline` | `#23252a` | Structural borders, 0.5px | Text |
| `--la-hairline-strong` | `#383b3f` | Section separators, ring track | Fills |
| `--la-paper` | `#ffffff` | Page titles, row titles, current nav | Long body copy |
| `--la-mist` | `#d0d6e0` | Body, neutral button fill, default links | Role accents |
| `--la-iron` | `#454647` | Text on mist buttons | Text on the void |
| `--la-fog` | `#8a8f98` | Secondary copy | Borders |
| `--la-ash` | `#62666d` | Meta, placeholders, empty lines | Titles |
| `--la-magenta` | `#ff2bd6` | Today, daily, the status ring | Buttons, backgrounds, body |
| `--la-cyan` | `#00f0ff` | Partner, Together, companionship | Default links, nav fill |
| `--la-gold` | `#c9a227` | Weekly, finance section kicker | Confetti, glows |
| `--la-gold-muted` | `#c4b48a` | Misc, pharmacy, personal, sent | Primary actions |

On the quest category board the five sections use those roles: Health magenta, Finance gold, Pharmacy muted gold, Companionship cyan, Personal muted gold. On the log board, Today is magenta, This Week is gold, partner/Together is cyan, and everything else is muted gold or ash.

Body copy stays in paper / mist / fog / ash. Role color belongs on a 2px row edge, a section kicker, or a mono meta fragment, not on a paragraph.

## Type

- UI: Inter (variable when the build can load it), then `ui-sans-serif`. Features: `"cv01" on, "ss03" on, "zero" on`.
- Meta, section kickers, `[ ]` / `[x]`, empty lines, version-like notes: JetBrains Mono, then `ui-monospace`. Weight 400. 12px, line-height about 1.4. Kickers are 11–12px, uppercase, tracking `0.06em`.
- Weights: 400 body, 510 titles and buttons, 590 the rare strong label. Never 700 or faux-bold.
- Page title: 24px / 510 / line-height 1.15 / tracking `-0.012em` / paper.
- Row title: 16px / 510 / line-height 1.25 / tracking `-0.011em` / paper. One line, ellipsis.
- Body: 16px / 400 / line-height 1.5 / mist.
- Nav labels: 11px on the phone bar, 400, fog; current page is paper.

## Spacing, radii, borders

- Base unit 4px. Use 4, 8, 12, 16, 24.
- Row min-height about 50px (the 48–52 band). Interactive controls min-height 44px, including chips, section headers, and icon buttons. Quest card actions that already require 48px stay 48px.
- Hairline is `0.5px solid var(--la-hairline)`. A 2px role edge on a row is the only thicker rule, and it is a color mark, not a shadow.
- Radii: 2px small, 4px badge, 6px button and input, 12px card and sheet, 9999px pill and ring. No 16px+ cards.

## Elevation and surfaces

| Level | Surface | Treatment |
| --- | --- | --- |
| 0 | Canvas `#040506` | Full-bleed page |
| 1 | Ink `#07080a` | Cards, sheets, grouped panels |
| 2 | Recessed `#111214` | Fields |
| Nav | Glass `rgba(4,5,6,0.72)` + `backdrop-filter: blur(48px)` | Top hairline on the phone bar, side hairline on the desktop rail |

Keyboard-key stack, used on cards, sheets, the nav, and the status ring:

```css
box-shadow:
  rgba(255, 255, 255, 0.05) 0 1px 0 0 inset,
  rgba(255, 255, 255, 0.25) 0 0 0 1px,
  rgba(0, 0, 0, 0.2) 0 -1px 0 0 inset;
```

Lists (quest rows, More links, category sections) separate with hairlines, not with a key on every row. The phone nav stays full-bleed so the safe-area padding and 44px targets do not move; the glass is the Raycast idea, not a floating marketing pill.

Neutral buttons may use the small mist lift (`--la-elevate-button`). They do not glow.

## Components

### Row

Hairline bottom, optional 2px role edge, transparent fill. Mark `[ ]` or `[x]` in mono, ash or fog. Title 16px / 510. Meta 12px mono in the role color when the row has a role, otherwise ash. No thumbnail, no pixel, no emoji art. Complete is a mist button, at least 44px (48px in the existing card action row).

### Section header

Full width, min-height 44px, transparent, 12px mono uppercase, tracking `0.06em`, weight 400. Color is the section role (Today magenta, week gold, partner cyan, misc muted gold or ash). Count sits in the same line. No filled bar.

### Chip

Pill, min-height 44px, hairline, mist text. The selected chip is a mist fill with iron text. Selection is not a cyan fill.

### Status pill

A 28px progress ring inside a 44px glass key. Track is the strong hairline. Progress is magenta. No streak count and no XP on the face. The expand control may reveal mono meta. Reduced motion kills the check-draw animation. A confirmed complete may vibrate for 10ms when the award is real and `prefers-reduced-motion` is not set. That behavior already lives in the quest actions; this file does not change it.

### Sheet

Ink surface, 12px radius, key elevation, scrim behind. Title 16–20px / 510. Actions are the same mist and ghost buttons. No 18px sheet radius and no mint primary.

### Nav

Glass, hairline, fog labels, paper on the current page. Current state is typographic plus a hairline inset, not a cyan pill and not a filled orb. Icons are 1.5–1.7px strokes. The Play mark is an icon, not a glowing disc.

### Buttons

- Primary: mist fill, iron text, 6px radius, weight 510, min-height 44px, small lift.
- Ghost: transparent, mist text, 0.5px hairline, no shadow.
- Armed confirm (the second tap): aged gold fill so the confirm is visible. Still weight 510. Not a new hue.
- Disabled: 50% opacity. Do not recolor it.

### Fields

Recessed well, 6px radius, hairline, paper text, ash placeholder. Focus ring is 2px mist, offset 2px.

### Empty state

One line. 12px mono, ash, no border, no fill. Example already in the product: "Nothing open for today." Do not add an illustration or a second sentence.

## Motion

Short and optional. The check mark may draw in about 0.4s. Reduced motion removes that animation, bar transitions, and the haptic. Do not add confetti, screen shake, or looping glow on chrome.

## Do

- Use the `--la-*` tokens. Add a token before adding a hex.
- Keep Connor and companion on the same canvas, type, and button rules.
- Leave pixel art on character sprites (companion hero, cosmetic track, crypt actors). Render it `pixelated` / `crispEdges` at integer scale.
- Keep quest rows as type, a mark, and a button.
- Cap weight at 590. Prefer 400 and 510.
- Respect 44px taps and ~50px rows.
- Keep empty copy to one line.
- Keep the status face a ring.

## Don't

- Don't introduce pastel, blush, lilac, cream, chibi, hearts, or sparkle chrome.
- Don't put art, glyphs-as-illustration, or photos on quest rows.
- Don't fill buttons, nav, or chips with magenta, cyan, or gold.
- Don't use those accents for body paragraphs.
- Don't use 700+ or faux bold.
- Don't use decorative gradients on buttons, cards, tracks, or text.
- Don't separate lists with drop shadows or 16px cards.
- Don't restyle Crypt combat frames in the name of this system.
- Don't change XP math, routes, or copy while applying this file.

## Compliance check

After a visual change, compare the result to this file:

- Canvas is `#040506`. Borders are hairlines, not 1px gray boxes stacked into cards.
- Page title weight is 510. Row title is 16px. Meta is mono.
- A primary button is mist, not magenta.
- Today/daily reads magenta, partner/Together cyan, weekly gold, misc muted gold.
- The status control is a ring.
- Empty states are one line.
- `prefers-reduced-motion: reduce` still kills chrome animation.
- Pixel sprites are unchanged and still crisp.
