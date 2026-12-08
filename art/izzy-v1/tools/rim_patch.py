#!/usr/bin/env python3
"""Rim-light cleanup patches for Izzy's runtime sprite strips.

The generator paints a 1px magenta (left) / cyan (right) rim on dark silhouette
edges. In the app those rims read as stray lines (the cyan one runs down past the
boots). The runtime PNGs are binary and can't be pushed through the text-only
pipeline, so this writes a text SVG patch per strip that repaints each rim pixel
with the material it replaced (its inward neighbour). CompanionHero draws the
patch right above its strip; an even CSS glow separates her from dark screens.

Usage (repo root): python3 art/izzy-v1/tools/rim_patch.py
"""
import json
import os
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', '..', '..')
SRC = os.path.join(ROOT, 'public', 'sprites', 'izzy', 'png')
OUT = os.path.join(ROOT, 'public', 'sprites', 'izzy', 'rimfix')
RIM = {(0xd0, 0x1a, 0xa6), (0x0a, 0x8f, 0xa3)}
OUTLINE = (0x0b, 0x09, 0x10)
NEON = RIM | {(0x5e, 0x0a, 0x4c), (0x00, 0xf0, 0xff)}
FALLBACK = (0x10, 0x12, 0x18)
# Strips whose rim is generator lighting. Neon items (aura, neon hair, visor,
# tattoos, drones, headset, wraps) keep their colour on purpose.
TARGETS = [
    'base_rear', 'base_body', 'base_front',
    'cargo-pants__cos_bottom', 'combat-boots__cos_boots', 'crop-top__cos_top',
    'fingerless-gloves__cos_gloves', 'hooded-cloak__cos_jacket', 'hooded-cloak__cos_rear',
    'leather-jacket__cos_jacket', 'obsidian-gown__cos_top', 'shoulder-pauldron__cos_back',
    'trench-coat__cos_jacket', 'utility-belt__cos_hip',
]
FW, FH, FRAMES = 64, 96, 16


def patch(name):
    im = Image.open(os.path.join(SRC, name + '.png')).convert('RGBA')
    px = im.load()
    rects = []
    for fr in range(FRAMES):
        x0 = fr * FW
        for y in range(FH):
            for lx in range(FW):
                r, g, b, a = px[x0 + lx, y]
                if a == 0 or (r, g, b) not in RIM:
                    continue
                side = 1 if lx >= FW // 2 else -1

                def at(dx, dy):
                    xx, yy = lx + dx, y + dy
                    if not (0 <= xx < FW and 0 <= yy < FH):
                        return (0, 0, 0, 0)
                    return px[x0 + xx, yy]

                def is_out(c):
                    return c[3] == 0 or c[:3] == OUTLINE

                dirs = [(side, 0), (0, -1), (0, 1), (-side, 0)]
                outward = next((d for d in dirs if is_out(at(*d))), None)
                if outward is None:
                    continue  # interior detail (stitch, trim), not rim
                fill = FALLBACK
                for step in range(1, 4):
                    c = at(-outward[0] * step, -outward[1] * step)
                    if c[3] and c[:3] not in NEON and c[:3] != OUTLINE:
                        fill = c[:3]
                        break
                rects.append((x0 + lx, y, '#%02x%02x%02x' % fill))
    return rects


def main():
    os.makedirs(OUT, exist_ok=True)
    manifest = {}
    for name in TARGETS:
        rects = patch(name)
        if not rects:
            continue
        by_fill = {}
        for x, y, fill in rects:
            by_fill.setdefault(fill, []).append(f'M{x} {y}h1v1h-1z')
        paths = ''.join(f'<path fill="{fill}" d="{"".join(d)}"/>' for fill, d in sorted(by_fill.items()))
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{FW * FRAMES}" height="{FH}" '
               f'viewBox="0 0 {FW * FRAMES} {FH}" shape-rendering="crispEdges">{paths}</svg>\n')
        with open(os.path.join(OUT, name + '.svg'), 'w') as fh:
            fh.write(svg)
        manifest[name] = len(rects)
    with open(os.path.join(OUT, 'manifest.json'), 'w') as fh:
        json.dump({'strips': sorted(manifest)}, fh, indent=1)
        fh.write('\n')
    print(json.dumps(manifest, indent=1))


if __name__ == '__main__':
    main()
