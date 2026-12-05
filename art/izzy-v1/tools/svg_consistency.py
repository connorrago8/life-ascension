import sys, os, io, json; sys.path.insert(0, os.path.dirname(__file__))
from preview import *
def raster(p, w=W, h=H):
    return Image.open(io.BytesIO(cairosvg.svg2png(url=p, output_width=w, output_height=h))).convert('RGBA')
bad = []; checked = 0
for f in meta['frames']:
    single = raster(os.path.join(ROOT, f"izzy_{f['anim']}_{f['frame']}.svg"))
    comp = frame(f['index'])
    checked += 1
    if single.tobytes() != comp.tobytes(): bad.append(('frame', f['anim'], f['frame']))
    # alpha must be 0 or 255 only (no anti-aliasing)
    al = set(single.getchannel('A').getdata())
    if not al <= {0, 255}: bad.append(('alpha', f['anim'], f['frame'], sorted(al)[:5]))
for cid, zs in meta['cosmetics'].items():
    for z in zs:
        p = os.path.join(ROOT, 'overlays', f'{cid}.svg' if len(zs) == 1 else f'{cid}__{z}.svg')
        a = raster(p); b = strip(f'{cid}__{z}').crop((0, 0, W, H)); checked += 1
        if a.tobytes() != b.tobytes(): bad.append(('overlay', cid, z))
        for i in range(N):
            al = set(strip(f'{cid}__{z}').crop((i * W, 0, i * W + W, H)).getchannel('A').getdata())
            if not al <= {0, 255}: bad.append(('alpha-strip', cid, z, i))
print('checked', checked, 'mismatches/AA problems:', bad or 'none')
json.dump({'checked': checked, 'problems': bad}, open(os.path.join(ROOT, 'qa', 'svg_consistency.json'), 'w'), indent=1)
