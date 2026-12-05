import sys; sys.path.insert(0, __import__('os').path.dirname(__file__))
from gen import *
from PIL import Image
def hex2rgb(h): return tuple(int(h[i:i+2], 16) for i in (1, 3, 5))
def to_img(layers, bg=None, scale=1):
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0) if bg is None else hex2rgb(bg) + (255,))
    pix = im.load()
    for L in layers:
        for (x, y), c in L.px.items(): pix[x, y] = hex2rgb(PAL[c]) + (255,)
    return im.resize((W * scale, H * scale), Image.NEAREST) if scale != 1 else im
