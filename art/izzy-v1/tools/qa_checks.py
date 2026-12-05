"""Automated checks on generator output: floating pixels, palette count, contrast."""
import sys, os, json; sys.path.insert(0, os.path.dirname(__file__))
from build_all import *
res = {'floating': [], 'per_cosmetic_frames_nonempty': {}}
for idx, (name, i, f) in enumerate(FRAMES):
    base = build_base(f)
    for cid, fn in COSMETICS:
        lay = build_item(cid, fn, f, base)
        n = sum(len(L.px) for L in lay.values())
        res['per_cosmetic_frames_nonempty'].setdefault(cid, []).append(n > 0)
        for z in ('cos_tattoo', 'cos_face', 'cos_hair', 'cos_hair_rear'):
            if z in lay:
                bad = [p for p in lay[z].px if p not in base['body_sil']]
                if bad: res['floating'].append((cid, z, name, i, bad[:5], len(bad)))
used = set()
for name, i, f in FRAMES:
    layers, base = frame_layers(f, [c for c, _ in COSMETICS])
    for z, Ls in layers.items():
        for L in Ls: used |= set(L.px.values())
base_used = set()
for name, i, f in FRAMES:
    b = build_base(f)
    for L in (b['rear'], b['body'], b['front']): base_used |= set(L.px.values())
def lum(h):
    r, g, b = [int(h[k:k+2], 16) / 255 for k in (1, 3, 5)]
    f = lambda c: c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
def cr(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True); return (la + 0.05) / (lb + 0.05)
bgs = {'#1c1f24 (brief bg)': '#1c1f24', '#252a31 (brief panel)': '#252a31', '#040506 (app --la-canvas)': '#040506', '#07080a (companion card --glass)': '#07080a', '#0c0e12 (cq-stage)': '#0c0e12'}
keys = ['O', 'H1', 'M2', 'C2', 'S2', 'W1', 'P1', 'K1', 'C1', 'G1', 'V2', 'M1']
print('floating pixels:', res['floating'] if res['floating'] else 'none')
empty = {c: [k for k, v in enumerate(fl) if not v] for c, fl in res['per_cosmetic_frames_nonempty'].items()}
print('cosmetics with an empty frame:', {c: v for c, v in empty.items() if v} or 'none')
print('base palette used:', len(base_used), sorted(base_used))
print('all colours used (base+fx+cosmetics):', len(used), sorted(used))
print('contrast ratios (WCAG):')
hdr = 'key  hex      ' + ' | '.join(bgs)
print(hdr)
for k in keys:
    print(f"{k:4} {PAL[k]}  " + ' | '.join(f"{cr(PAL[k], v):5.2f}" for v in bgs.values()))
json.dump({'floating': res['floating'], 'contrast': {k: {n: round(cr(PAL[k], v), 2) for n, v in bgs.items()} for k in keys}}, open(os.path.join(OUT, 'qa', 'qa_checks.json'), 'w'), indent=1)
