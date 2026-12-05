"""Builds previews by rasterizing the delivered SVG files (cairosvg), not the generator's internal data."""
import sys, os, io, json; sys.path.insert(0, os.path.dirname(__file__))
import cairosvg
from PIL import Image, ImageDraw, ImageFont
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SP = os.path.join(ROOT, 'sprites', 'izzy')
meta = json.load(open(os.path.join(SP, 'izzy-sprite.json')))
Z = meta['z_order']; N = len(meta['frames']); W, H = 64, 96
_cache = {}
def strip(name):
    if name not in _cache:
        p = os.path.join(SP, 'strips', name + '.svg')
        png = cairosvg.svg2png(url=p, output_width=W * N, output_height=H)
        _cache[name] = Image.open(io.BytesIO(png)).convert('RGBA')
    return _cache[name]
def frame(idx, worn=(), bg=None):
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0) if bg is None else bg)
    zmap = {}
    for cid in worn:
        entry = meta['cosmetics'][cid]
        layers = entry['layers'] if isinstance(entry, dict) else entry
        for z in layers: zmap.setdefault(z, []).append(cid)
    for z in Z:
        names = [z] if z.startswith(('base', 'fx')) else [f'{c}__{z}' for c in zmap.get(z, [])]
        for nm in names:
            s = strip(nm).crop((idx * W, 0, idx * W + W, H))
            im.alpha_composite(s)
    return im
def up(im, s): return im.resize((im.width * s, im.height * s), Image.NEAREST)
def hexc(h): return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) + (255,)
BG = hexc('#1c1f24'); PANEL = hexc('#252a31'); APP = hexc('#040506'); STAGE = hexc('#0c0e12')
try: FONT = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 13)
except Exception: FONT = ImageFont.load_default()

def strip_img(idxs, worn=(), scale=4, bg=BG, gap=8):
    w = len(idxs) * (W * scale + gap) + gap
    out = Image.new('RGBA', (w, H * scale + 2 * gap + 18), bg)
    d = ImageDraw.Draw(out)
    for k, i in enumerate(idxs):
        out.alpha_composite(up(frame(i, worn), scale), (gap + k * (W * scale + gap), gap))
        f = meta['frames'][i]
        d.text((gap + k * (W * scale + gap), H * scale + gap + 2), f"{f['anim']} {f['frame']}", fill=(200, 200, 200), font=FONT)
    return out

LOADOUTS = {
 'Streetborn L20 (one per slot)': ['fingerless-gloves', 'nose-ring', 'cargo-pants', 'crop-top', 'leather-jacket', 'arm-sleeve-tattoo', 'combat-boots', 'silver-circlet', 'neon-hair-streak'],
 'Sovereign L50 (one per slot)': ['fingerless-gloves', 'cyber-visor', 'cargo-pants', 'obsidian-gown', 'hooded-cloak', 'hand-tattoos', 'combat-boots', 'nightcat-headset', 'silver-neon-hair', 'utility-belt', 'shoulder-pauldron', 'rune-drone', 'neon-aura', 'neon-yoga-wrap'],
}

def main():
    out = ROOT
    up(frame(0, bg=BG), 4).save(os.path.join(out, 'preview_base_4x.png'))
    strip_img(range(0, 6)).save(os.path.join(out, 'preview_idle_strip_4x.png'))
    strip_img(range(6, 16)).save(os.path.join(out, 'preview_levelup_strip_4x.png'))
    # cosmetics grid
    cells = [('base', [])] + [(c, [c]) for c in meta['cosmetics']] + [(k, v) for k, v in LOADOUTS.items()]
    cols = 6; s = 4; cw = W * s + 12; chh = H * s + 40
    rows = (len(cells) + cols - 1) // cols
    g = Image.new('RGBA', (cols * cw + 12, rows * chh + 12), BG); d = ImageDraw.Draw(g)
    for k, (label, worn) in enumerate(cells):
        x = 12 + (k % cols) * cw; y = 12 + (k // cols) * chh
        g.alpha_composite(up(frame(0, worn), s), (x, y))
        d.text((x, y + H * s + 4), label[:34], fill=(220, 220, 220), font=FONT)
    g.save(os.path.join(out, 'preview_cosmetics_grid_4x.png'))
    # every cosmetic on every frame (alignment sheet), 2x
    os.makedirs(os.path.join(out, 'qa'), exist_ok=True)
    allc = list(meta['cosmetics']) + list(LOADOUTS)
    for part in range(0, len(allc), 6):
        chunk = allc[part:part + 6]
        sheet = Image.new('RGBA', (16 * (W * 2 + 4) + 200, len(chunk) * (H * 2 + 6) + 6), BG); d = ImageDraw.Draw(sheet)
        for r, c in enumerate(chunk):
            worn = LOADOUTS.get(c, [c])
            d.text((4, 6 + r * (H * 2 + 6) + 80), c[:28], fill=(220, 220, 220), font=FONT)
            for i in range(16):
                sheet.alpha_composite(up(frame(i, worn), 2), (200 + i * (W * 2 + 4), 6 + r * (H * 2 + 6)))
        sheet.save(os.path.join(out, 'qa', f'alignment_sheet_{part // 6 + 1}.png'))
    # phone-scale previews: 2x (128x192 CSS px) inside a 375px-wide column, on brief bg and on the app's real canvas
    for name, bgc in (('preview_phone_2x_bg1c1f24.png', BG), ('preview_phone_2x_app040506.png', APP)):
        ph = Image.new('RGBA', (375, 300), bgc); d = ImageDraw.Draw(ph)
        d.rounded_rectangle((12, 12, 363, 288), 12, fill=PANEL if bgc == BG else hexc('#07080a'), outline=hexc('#23252a'))
        ph.alpha_composite(up(frame(0), 2), (24, 40))
        ph.alpha_composite(up(frame(0, LOADOUTS['Sovereign L50 (one per slot)']), 2), (170, 40))
        d.text((24, 18), 'Izzy  ·  2x = 128x192 CSS px (375px wide column)', fill=(230, 230, 230), font=FONT)
        ph.save(os.path.join(out, name))
    ph = Image.new('RGBA', (375, 300), BG)
    ph.alpha_composite(up(frame(0), 2), (20, 40)); ph.alpha_composite(up(frame(0), 3), (170, 4))
    # contact sheet / spritesheet png (base, 16 frames, 1x and 4x)
    ss = Image.new('RGBA', (W * N, H), (0, 0, 0, 0))
    for i in range(N): ss.alpha_composite(frame(i), (i * W, 0))
    ss.save(os.path.join(SP, 'izzy_base_composite_strip_1x.png'))
    up(ss, 4).save(os.path.join(out, 'izzy_spritesheet_4x.png'))

def png_strips():
    d = os.path.join(SP, 'png'); os.makedirs(d, exist_ok=True)
    for fn in sorted(os.listdir(os.path.join(SP, 'strips'))):
        strip(fn[:-4]).save(os.path.join(d, fn[:-4] + '.png'), optimize=True)

if __name__ == '__main__':
    main()
    png_strips()
