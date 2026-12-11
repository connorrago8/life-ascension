# Izzy sprite package, v1

Final companion art for LIFE ASCENSION. Source of truth is `SPEC.md`.

This branch only adds files under `art/izzy-v1/`. It does not change app code, `main`, or `grok/consolidated-20261128`.

## Layout

- `SPEC.md` — canvas, palette, layer order, component notes, acceptance checks
- `izzy-sprite.json` — frame table, z-order, cosmetic layers, timings
- `strips/` — 35 vector source strips (16 frames × 64, 1024×96)
- `overlays/` — rest-frame overlay SVGs, one (or two) per cosmetic ID
- `png-base64/` — runtime PNGs stored as base64 text (GitHub push is text-only)
- `scripts/decode-pngs.mjs` — decode those into binary PNGs
- `tools/` — Python generator; edit here and regenerate, never hand-edit outputs

## Decode PNGs

From the repo root:

```bash
node art/izzy-v1/scripts/decode-pngs.mjs
# or, for the app:
node art/izzy-v1/scripts/decode-pngs.mjs public/sprites/izzy
```

Runtime PNGs belong in `public/sprites/izzy/` along with `izzy-sprite.json`. Native frame is 64×96 (was 80×112).
