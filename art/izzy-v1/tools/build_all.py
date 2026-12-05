import sys, os, io, json, math; sys.path.insert(0, os.path.dirname(__file__))
from gen import *
from cosmetics import *

Z_ORDER = ['cos_aura', 'fx_rear', 'cos_rear', 'base_rear', 'cos_hair_rear', 'base_body', 'fx_under',
           'cos_bottom', 'cos_boots', 'cos_top', 'cos_tattoo', 'cos_accessory', 'cos_hip', 'cos_jacket',
           'cos_neck', 'cos_back', 'cos_gloves', 'cos_held', 'base_front', 'cos_hair', 'cos_face', 'cos_head', 'cos_companion', 'fx_over']

def star(L, x, y, size, sil):
    pts = []
    if size == 1: pts = [(x, y, 'G1')]
    elif size == 2: pts = [(x, y, 'W1'), (x-1, y, 'G1'), (x+1, y, 'G1'), (x, y-1, 'G1'), (x, y+1, 'G1')]
    else: pts = [(x, y, 'W1'), (x-1, y, 'G1'), (x+1, y, 'G1'), (x, y-1, 'G1'), (x, y+1, 'G1'),
                 (x-2, y, 'G2'), (x+2, y, 'G2'), (x, y-2, 'G2'), (x, y+2, 'G2')]
    for px, py, c in pts:
        if (px, py) not in sil: L.put(px, py, c)

def ring(L, cx, cy, r, c, step, sil, dash=None):
    seen = []; n = int(2 * math.pi * r * 2) + 8
    for i in range(n):
        t = 2 * math.pi * i / n
        p = (int(round(cx + r * math.cos(t) - .5)), int(round(cy + r * math.sin(t) - .5)))
        if p not in seen: seen.append(p)
    for k, p in enumerate(seen):
        if dash and (k // dash) % 2: continue
        if not dash and k % step: continue
        if p not in sil: L.put(p[0], p[1], c)

def build_fx(k, f, base):
    rear, under, over = Layer(), Layer(), Layer()
    if k is None: return rear, under, over
    sil = base['body_sil']; dy = f['dy']; cx, cy = 31.5, 40 + dy
    dil = {(x + a, y + b) for (x, y) in sil for a in (-1, 0, 1) for b in (-1, 0, 1)}
    closed = {p for p in dil if all((p[0] + a, p[1] + b) in dil for a in (-1, 0, 1) for b in (-1, 0, 1))}
    outline = [p for p, c in base['rear'].px.items() if c == 'O' and p[1] < 89 and p not in closed]
    if k == 1:
        for x, y, c in ((16, 87, 'G2'), (18, 85, 'G1'), (46, 86, 'G1'), (48, 88, 'G2'), (12, 88, 'G2'), (52, 87, 'G1')): rear.put(x, y, c)
    if k == 2: ring(rear, cx, cy, 13, 'C1', 2, sil)
    if k == 3: ring(rear, cx, cy, 19, 'C1', 2, sil)
    if k == 4: ring(rear, cx, cy, 25, 'C1', 2, sil); ring(rear, cx, cy, 20, 'C2', 4, sil)
    if k == 5: ring(rear, cx, cy, 29, 'C2', 3, sil)
    if k in (4, 5):
        for p in outline: under.put(p[0], p[1], 'G1' if k == 4 else 'G2')
    S = lambda x, y, s: star(over, x, y, s, sil)
    P = lambda x, y, c: over.put(x, y, c) if (x, y) not in sil else None
    if k == 2: S(7, 4, 2); S(56, 3, 2); P(12, 16, 'C1'); P(51, 17, 'C1')
    if k == 3:
        S(5, 22, 3); S(58, 20, 3); S(9, 50, 2); S(54, 50, 2)
        for x, y in ((4, 36), (59, 38), (14, 3), (49, 2)): P(x, y, 'C1')
        P(8, 64, 'M1'); P(55, 66, 'M1')
    if k == 4:
        S(4, 13, 3); S(59, 11, 3); S(4, 58, 3); S(59, 60, 3); S(10, 34, 2); S(53, 32, 2)
        for x, y in ((2, 42), (61, 46), (17, 2), (46, 1)): P(x, y, 'C1')
        for x, y in ((9, 74), (54, 76), (20, 7), (43, 6)): P(x, y, 'M1')
    if k == 5:
        S(3, 7, 2); S(60, 5, 2); S(3, 50, 2); S(60, 53, 2); S(11, 27, 1); S(52, 25, 1)
        P(1, 33, 'C1'); P(62, 37, 'C1'); P(8, 68, 'M1'); P(55, 70, 'M1')
    if k == 6:
        for x, y in ((2, 3), (61, 1), (2, 44), (61, 47)): S(x, y, 1)
        P(1, 27, 'C2'); P(62, 29, 'C2'); P(7, 62, 'M2'); P(56, 64, 'M2')
    if k == 7: S(25, 1, 1); S(38, 0, 1); P(31, 0, 'C1'); P(19, 3, 'M2')
    if k == 8: over.put(33, 0, 'G2')
    return rear, under, over

def frame_layers(f, cosmetic_ids=()):
    base = build_base(f)
    k = f.get('fx')
    fr, fu, fo = build_fx(k, f, base)
    layers = {z: [] for z in Z_ORDER}
    layers['base_rear'].append(base['rear']); layers['base_body'].append(base['body']); layers['base_front'].append(base['front'])
    layers['fx_rear'].append(fr); layers['fx_under'].append(fu); layers['fx_over'].append(fo)
    fns = dict(COSMETICS)
    for cid in cosmetic_ids:
        for z, L in build_item(cid, fns[cid], f, base).items(): layers[z].append(L)
    return layers, base

# ---------------- SVG writing ----------------
def svg_rects(px, ox=0):
    out = []
    rows = {}
    for (x, y), c in px.items(): rows.setdefault(y, {})[x] = c
    for y in sorted(rows):
        r = rows[y]; xs = sorted(r); i = 0
        while i < len(xs):
            x0 = xs[i]; c = r[x0]; j = i
            while j + 1 < len(xs) and xs[j + 1] == xs[j] + 1 and r[xs[j + 1]] == c: j += 1
            out.append(f'<rect x="{x0 + ox}" y="{y}" width="{xs[j] - x0 + 1}" height="1" fill="{PAL[c]}"/>')
            i = j + 1
    return out

def svg_doc(body, w=W, h=H, title=None):
    t = f'<title>{title}</title>' if title else ''
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" '
            f'shape-rendering="crispEdges">{t}' + ''.join(body) + '</svg>\n')

def merged(layer_list):
    px = {}
    for L in layer_list: px.update(L.px)
    return px

def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'w').write(text)

def main():
    root = OUT
    sprites = os.path.join(root, 'sprites', 'izzy')
    meta = {'frames': [], 'cosmetics': {}}
    # per-frame full composites (base + fx, no cosmetics)
    strip_layers = {z: [] for z in Z_ORDER}
    cos_strips = {}  # (cid, z) -> list of px per frame
    for idx, (name, i, f) in enumerate(FRAMES):
        layers, base = frame_layers(f, [c for c, _ in COSMETICS])
        # base composite
        comp = merged([L for z in Z_ORDER if z.startswith(('base', 'fx')) for L in layers[z]])
        write(os.path.join(root, f'izzy_{name}_{i}.svg'), svg_doc(svg_rects(comp), title=f'Izzy {name} {i}'))
        if name == 'idle' and i == 0:
            write(os.path.join(root, 'izzy_base.svg'), svg_doc(svg_rects(comp), title='Izzy base'))
        for z in Z_ORDER:
            if z.startswith(('base', 'fx')): strip_layers[z].append(merged(layers[z]))
        # cosmetics separately
        for cid, fn in COSMETICS:
            for z, L in build_item(cid, fn, f, base).items():
                cos_strips.setdefault((cid, z), [{} for _ in FRAMES])[idx] = L.px
        meta['frames'].append({'index': idx, 'anim': name, 'frame': i, **{k: v for k, v in f.items()}})
    n = len(FRAMES)
    def write_strip(path, frames_px, title):
        body = []
        for k, px in enumerate(frames_px): body += svg_rects(px, ox=k * W)
        write(path, svg_doc(body, w=W * n, h=H, title=title))
    for z, fr in strip_layers.items():
        if not z.startswith(('base', 'fx')): continue
        write_strip(os.path.join(sprites, 'strips', f'{z}.svg'), fr, f'Izzy {z} strip ({n} frames)')
    for (cid, z), fr in cos_strips.items():
        write_strip(os.path.join(sprites, 'strips', f'{cid}__{z}.svg'), fr, f'{cid} {z} strip')
        entry = meta['cosmetics'].setdefault(cid, {'layers': [], 'wear_slot': None, 'layer_role': 'item'})
        if z not in entry['layers']:
            entry['layers'].append(z)
        # rest-frame single overlay
        single = os.path.join(root, 'overlays', f'{cid}.svg' if len([1 for (c2, _) in cos_strips if c2 == cid]) == 1 else f'{cid}__{z}.svg')
        write(single, svg_doc(svg_rects(fr[0]), title=f'{cid} ({z}) rest frame'))
    from wear_map import WEAR
    for cid, entry in meta['cosmetics'].items():
        entry['wear_slot'], entry['layer_role'] = WEAR[cid]
    meta['z_order'] = Z_ORDER
    meta['frame_ms'] = {'idle': IDLE_MS, 'levelup': LEVELUP_MS}
    meta['palette'] = {k: {'hex': v[0], 'role': v[1], 'set': 'base'} for k, v in BASE_PAL.items()}
    meta['palette'].update({k: {'hex': v[0], 'role': v[1], 'set': 'fx/cosmetic'} for k, v in EXTRA_PAL.items()})
    write(os.path.join(sprites, 'izzy-sprite.json'), json.dumps(meta, indent=1))

if __name__ == '__main__':
    main()

def spritesheet():
    body = []
    for idx, (name, i, f) in enumerate(FRAMES):
        layers, base = frame_layers(f)
        comp = merged([L for z in Z_ORDER if z.startswith(('base', 'fx')) for L in layers[z]])
        row = 0 if name == 'idle' else 1
        body.append(f'<g transform="translate({i * W} {row * H})">' + ''.join(svg_rects(comp)) + '</g>')
    write(os.path.join(OUT, 'izzy_spritesheet.svg'), svg_doc(body, w=W * len(LEVELUP), h=H * 2, title='Izzy base: row 0 idle 0-5, row 1 levelup 0-9'))

if __name__ == '__main__':
    spritesheet()
