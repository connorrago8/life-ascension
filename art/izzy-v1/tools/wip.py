import sys, time; sys.path.insert(0, 'tools')
from render import *
from PIL import Image
tag = sys.argv[1]
ims = []
for name, i, f in FRAMES:
    b = build_base(f); ims.append(to_img([b['rear'], b['body'], b['front']], bg='#1c1f24', scale=4))
strip = Image.new('RGBA', (len(ims) * W * 4, H * 4))
for k, im in enumerate(ims): strip.paste(im, (k * W * 4, 0))
strip.save(f'wip/strip_{tag}.png'); ims[0].resize((W * 6, H * 6), Image.NEAREST).save(f'wip/base_{tag}.png')
sel = [int(a) for a in sys.argv[2].split(',')] if len(sys.argv) > 2 else []
if sel:
    row = Image.new('RGBA', (len(sel) * W * 4, H * 4))
    for k, idx in enumerate(sel): row.paste(ims[idx], (k * W * 4, 0))
    row.save(f'wip/sel_{tag}.png')
