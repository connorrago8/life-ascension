"""Izzy final sprite generator (LIFE ASCENSION Item Design, PROPOSED).
Single source of truth: every SVG/PNG in /workspace/izzy-art-v1 is produced from this file.
Grid 64x96, one SVG unit = one pixel. Feet baseline y=88, centerline between x31|x32 (design pack v4 anchors).
"""
import math, os, json

W, H = 64, 96
OUT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# ---------------- palette ----------------
BASE_PAL = {
 'O':  ('#0b0910', 'outline / lashes / soles'),
 'S1': ('#dba47c', 'skin light'),
 'S2': ('#c4926a', 'skin base (kept from CompanionHero SKIN)'),
 'S3': ('#8d5e42', 'skin shadow (kept from CompanionHero SKIN_D)'),
 'H1': ('#101218', 'hair base (kept from CompanionHero HAIR) / boots'),
 'H2': ('#2e3446', 'hair highlight / boot scuff'),
 'W1': ('#e9e3d6', 'tank top (bone white, Level-1 outfit per design pack v4)'),
 'W2': ('#a69d8e', 'tank shadow'),
 'P1': ('#4a3628', 'pants brown'),
 'P2': ('#2b1f17', 'pants shadow / waistband'),
 'M2': ('#d01aa6', 'magenta: left rim light (>=3:1 on every app bg), stitch'),
 'M3': ('#5e0a4c', 'darkest magenta: hair underlight, lip'),
 'C1': ('#00f0ff', 'cyan: eye glint (kept --cyan)'),
 'C2': ('#0a8fa3', 'deep cyan: right rim light'),
 'G1': ('#c9a227', 'aged gold: collar trim, buckles (kept --gold)'),
 'G2': ('#7a5e14', 'aged gold shadow'),
}
EXTRA_PAL = {
 'M1': ('#ff2bd6', 'neon magenta (kept --neon): FX + cosmetics only'),
 'V1': ('#d0d4dc', 'silver light (cosmetics)'),
 'V2': ('#8c94a3', 'silver mid (cosmetics)'),
 'V3': ('#565d6b', 'silver dark (cosmetics)'),
 'K1': ('#151920', 'black leather/cloth (cosmetics)'),
 'K2': ('#272e3b', 'black cloth highlight (cosmetics)'),
 'B1': ('#3e2e1f', 'belt leather (cosmetics)'),
 'B2': ('#241a12', 'belt leather dark (cosmetics)'),
}
PAL = {k: v[0] for k, v in {**BASE_PAL, **EXTRA_PAL}.items()}
DARK = {'O', 'H1', 'H2', 'P1', 'P2', 'K1', 'K2', 'B1', 'B2', 'M3'}

# ---------------- frames ----------------
# idle: 6 frames (design pack v4 count). levelup: 10 frames x 110ms (design pack v4).
IDLE = [
 dict(dy=0, sway=0,  eyes='open',   mouth='soft'),
 dict(dy=0, sway=1,  eyes='open',   mouth='soft'),
 dict(dy=1, sway=1,  eyes='open',   mouth='soft'),
 dict(dy=1, sway=0,  eyes='open',   mouth='soft'),
 dict(dy=1, sway=-1, eyes='open',   mouth='soft'),
 dict(dy=0, sway=0,  eyes='closed', mouth='soft'),   # blink frame (same pose as frame 0)
]
LEVELUP = [
 dict(dy=1,  sway=0,  arms='down', eyes='open',   mouth='soft',  fx=0),
 dict(dy=2,  sway=0,  arms='down', eyes='closed', mouth='soft',  fx=1),
 dict(dy=-1, sway=-1, arms='up',   eyes='open',   mouth='open',  fx=2),
 dict(dy=-1, sway=-1, arms='up',   eyes='happy',  mouth='open',  fx=3),
 dict(dy=-1, sway=0,  arms='up',   eyes='happy',  mouth='open',  fx=4),  # flash peak (reduced-motion frame)
 dict(dy=0,  sway=1,  arms='up',   eyes='happy',  mouth='smile', fx=5),
 dict(dy=0,  sway=1,  arms='up',   eyes='happy',  mouth='smile', fx=6),
 dict(dy=0,  sway=0,  arms='down', eyes='open',   mouth='smile', fx=7),
 dict(dy=1,  sway=0,  arms='down', eyes='open',   mouth='smile', fx=8),
 dict(dy=0,  sway=0,  arms='down', eyes='open',   mouth='soft',  fx=9),
]
for f in IDLE: f.setdefault('arms', 'down'); f.setdefault('fx', None)
FRAMES = [('idle', i, f) for i, f in enumerate(IDLE)] + [('levelup', i, f) for i, f in enumerate(LEVELUP)]
IDLE_MS = 140
LEVELUP_MS = 110

# ---------------- canvas helpers ----------------
class Layer:
    def __init__(self): self.px = {}
    def put(self, x, y, c):
        if 0 <= x < W and 0 <= y < H: self.px[(x, y)] = c
    def rect(self, x, y, w, h, c):
        for yy in range(y, y + h):
            for xx in range(x, x + w): self.put(xx, yy, c)
    def row(self, y, x0, x1, c):
        for xx in range(x0, x1 + 1): self.put(xx, y, c)
    def get(self, x, y): return self.px.get((x, y))
    def keys(self): return set(self.px)

def thick_line(layer, p0, p1, r, c, mask=None):
    (x0, y0), (x1, y1) = p0, p1
    n = int(max(abs(x1 - x0), abs(y1 - y0)) * 3) + 1
    for i in range(n + 1):
        t = i / n; cx = x0 + (x1 - x0) * t; cy = y0 + (y1 - y0) * t
        for yy in range(int(cy - r - 1), int(cy + r + 2)):
            for xx in range(int(cx - r - 1), int(cx + r + 2)):
                if (xx + 0.5 - cx) ** 2 + (yy + 0.5 - cy) ** 2 <= r * r:
                    layer.put(xx, yy, c)
                    if mask is not None: mask.add((xx, yy))

# ---------------- arm rig ----------------
def arm_geom(f):
    """Returns per-side arm description used by base and arm cosmetics."""
    dy = f['dy']
    out = {}
    for side in ('L', 'R'):  # L = viewer's left
        if f['arms'] == 'down':
            x0 = 18 if side == 'L' else 42
            out[side] = dict(kind='down', x=x0, upper=(27 + dy, 38 + dy), fore=(39 + dy, 49 + dy),
                             wrist=48 + dy, hand=(x0, 50 + dy, 4, 4))
        else:
            s = -1 if side == 'L' else 1
            sh = (31.5 + s * 11.5, 28.5 + dy)
            el = (31.5 + s * 16.5, 19.5 + dy)
            hd = (31.5 + s * 18.0, 10.5 + dy)
            out[side] = dict(kind='up', shoulder=sh, elbow=el, hand_c=hd,
                             wrist=(hd[0], hd[1] + 3), s=s)
    return out

def draw_arm_up(layer, a, mask):
    thick_line(layer, a['shoulder'], a['elbow'], 2.1, 'S2', mask)
    thick_line(layer, a['elbow'], a['wrist'], 1.9, 'S2', mask)
    hx, hy = a['hand_c']
    for yy in range(int(hy) - 2, int(hy) + 2):
        for xx in range(int(hx) - 2, int(hx) + 2):
            layer.put(xx, yy, 'S2'); mask.add((xx, yy))

# ---------------- base character ----------------
def hair_rear(L, f, dy):
    # back hair mass behind head/neck (shows between face strands and neck)
    L.row(6 + dy, 27, 36, 'H1')
    L.rect(22, 7 + dy, 20, 21, 'H1')
    for y in range(18, 27): L.put(27, y + dy, 'M3'); L.put(36, y + dy, 'M3')

def hair_front(L, f, dy):
    sw = f['sway']
    rows = {4: (28, 35), 5: (26, 37), 6: (24, 39), 7: (23, 40), 8: (22, 41), 9: (22, 41)}
    for y, (a, b) in rows.items(): L.row(y + dy, a, b, 'H1')
    # side-swept bangs, part at x35-36 (viewer-right)
    L.row(10 + dy, 22, 34, 'H1'); L.row(10 + dy, 37, 41, 'H1')
    L.row(11 + dy, 22, 32, 'H1'); L.row(11 + dy, 38, 41, 'H1')
    L.row(12 + dy, 22, 29, 'H1'); L.row(12 + dy, 38, 41, 'H1')
    L.row(13 + dy, 22, 26, 'H1'); L.row(13 + dy, 38, 41, 'H1')
    # face-framing strands, then long front locks over the shoulders
    for y in range(14, 25): L.row(y + dy, 22, 25, 'H1'); L.row(y + dy, 38, 41, 'H1')
    for y in range(25, 37):
        o = sw if y >= 33 else 0
        a, b = (21, 24) if y < 33 else (22, 24)
        if y == 36: a, b = 23, 24
        L.row(y + dy, a + o, b + o, 'H1')
    for y in range(25, 40):
        o = sw if y >= 35 else 0
        a, b = (39, 42) if y < 35 else (39, 41)
        if y == 39: a, b = 39, 40
        L.row(y + dy, a + o, b + o, 'H1')
    # shine (light from top-left) + magenta underlight in shadowed strands
    L.row(5 + dy, 29, 32, 'H2'); L.row(6 + dy, 27, 30, 'H2'); L.row(7 + dy, 25, 28, 'H2'); L.put(24, 8 + dy, 'H2')
    L.row(10 + dy, 27, 30, 'H2'); L.row(11 + dy, 26, 27, 'H2')
    for y in range(14, 31): L.put(23, y + dy, 'H2')
    for y in range(16, 37): L.put(40, y + dy, 'M3')

def face(L, f, dy):
    for y in range(10, 20): L.row(y + dy, 26, 37, 'S2')
    L.row(20 + dy, 27, 36, 'S2'); L.row(21 + dy, 28, 35, 'S2'); L.row(22 + dy, 30, 33, 'S2')
    # light/shadow
    for y in range(12, 20): L.put(26, y + dy, 'S1')
    for y in range(12, 20): L.put(37, y + dy, 'S3')
    L.put(36, 20 + dy, 'S3'); L.put(35, 21 + dy, 'S3'); L.put(33, 22 + dy, 'S3')
    # brows
    L.row(13 + dy, 27, 29, 'H1'); L.row(13 + dy, 34, 36, 'H1')
    e = f['eyes']
    if e == 'open':
        L.row(15 + dy, 27, 29, 'O'); L.row(15 + dy, 34, 36, 'O')
        L.put(27, 16 + dy, 'W1'); L.put(28, 16 + dy, 'O'); L.put(29, 16 + dy, 'C1')
        L.put(34, 16 + dy, 'C1'); L.put(35, 16 + dy, 'O'); L.put(36, 16 + dy, 'W1')
        L.put(26, 15 + dy, 'O')  # outer lash flick
        L.put(37, 15 + dy, 'O')
    elif e == 'closed':
        L.row(16 + dy, 27, 29, 'O'); L.row(16 + dy, 34, 36, 'O')
    else:  # happy ^ ^
        L.put(27, 16 + dy, 'O'); L.put(28, 15 + dy, 'O'); L.put(29, 16 + dy, 'O')
        L.put(34, 16 + dy, 'O'); L.put(35, 15 + dy, 'O'); L.put(36, 16 + dy, 'O')
    # nose
    L.put(32, 18 + dy, 'S3'); L.put(31, 17 + dy, 'S1')
    m = f['mouth']
    if m == 'soft':
        L.row(20 + dy, 31, 32, 'M3')
    elif m == 'smile':
        L.row(20 + dy, 31, 32, 'M3'); L.put(30, 19 + dy, 'S3'); L.put(33, 19 + dy, 'S3')
    else:  # open happy mouth
        L.row(20 + dy, 30, 33, 'M3'); L.row(21 + dy, 31, 32, 'M3'); L.put(29, 19 + dy, 'S3'); L.put(34, 19 + dy, 'S3')
    # blush-free, cheek shade
    L.put(27, 19 + dy, 'S3') if False else None

def torso(L, f, dy):
    # neck
    L.rect(29, 23 + dy, 6, 3, 'S2'); L.row(23 + dy, 31, 33, 'S3'); L.put(34, 23 + dy, 'S3'); L.put(34, 24 + dy, 'S3')
    # shoulders (skin)
    L.row(25 + dy, 24, 39, 'S2'); L.row(26 + dy, 21, 42, 'S2'); L.row(27 + dy, 19, 44, 'S2'); L.row(28 + dy, 19, 44, 'S2')
    L.row(26 + dy, 22, 26, 'S1')
    # tank
    L.rect(25, 25 + dy, 2, 3, 'W1'); L.rect(37, 25 + dy, 2, 3, 'W1')    # straps
    L.row(28 + dy, 23, 27, 'W1'); L.row(28 + dy, 36, 40, 'W1')
    L.row(29 + dy, 23, 28, 'W1'); L.row(29 + dy, 35, 40, 'W1')
    for y in range(30, 47):
        a, b = (23, 40)
        if 37 <= y <= 41: a, b = 24, 39
        L.row(y + dy, a, b, 'W1')
    # gold scoop trim
    L.put(28, 28 + dy, 'G1'); L.put(29, 29 + dy, 'G1'); L.row(30 + dy, 30, 33, 'G1'); L.put(34, 29 + dy, 'G1'); L.put(35, 28 + dy, 'G1')
    L.row(29 + dy, 30, 33, 'S2'); L.row(28 + dy, 29, 34, 'S2'); L.put(31, 29 + dy, 'S3'); L.put(32, 29 + dy, 'S3')
    # tank shading (right side shadow, folds)
    for y in range(30, 47): L.put(39 if 37 <= y <= 41 else 40, y + dy, 'W2')
    for y in range(31, 37): L.put(39, y + dy, 'W2')
    for y in range(42, 46): L.put(39, y + dy, 'W2')
    L.row(46 + dy, 24, 39, 'W2')
    # magenta stitch
    L.row(45 + dy, 25, 26, 'M2')

def arms(L, f, dy, mask):
    g = arm_geom(f)
    for side, a in g.items():
        if a['kind'] == 'down':
            x = a['x']
            fx = x if side == 'L' else x + 1          # forearm 3px, tapering toward the body
            L.rect(x, 27 + dy, 4, 12, 'S2')
            L.rect(fx, 39 + dy, 3, 10, 'S2')
            hx, hy = x, 49 + dy
            L.rect(hx, hy, 4, 3, 'S2')
            if side == 'L':
                L.put(hx, hy + 3, 'S2'); L.put(hx + 2, hy + 3, 'S2'); L.put(hx + 1, hy + 3, 'S3')
                for y in range(29, 48): L.put(x, y + dy, 'S1')
                for y in range(30, 38): L.put(x + 3, y + dy, 'S3')
                for y in range(40, 48): L.put(fx + 2, y + dy, 'S3')
                L.put(hx + 3, hy + 2, 'S3')
            else:
                L.put(hx + 1, hy + 3, 'S2'); L.put(hx + 3, hy + 3, 'S2'); L.put(hx + 2, hy + 3, 'S3')
                for y in range(29, 38): L.put(x + 3, y + dy, 'S3')
                for y in range(40, 48): L.put(fx + 2, y + dy, 'S3')
                L.put(hx, hy + 2, 'S3')
            L.put(x + 1, 38 + dy, 'S3')
            for xx in range(x, x + 4):
                for yy in range(27 + dy, 53 + dy): mask.add((xx, yy))
            a['hand_px'] = [(hx + i, hy + j) for i in range(4) for j in range(4)]
        else:
            draw_arm_up(L, a, mask)
            s_ = a['s']
            for (xx, yy) in mask:
                if (s_ < 0 and xx < 32) or (s_ > 0 and xx >= 32):
                    if L.get(xx + s_, yy) is None and L.get(xx, yy) == 'S2': L.put(xx, yy, 'S3' if s_ > 0 else 'S1')

def pants(L):
    L.rect(23, 45, 18, 3, 'P2')
    L.rect(23, 47, 18, 10, 'P1')
    L.rect(22, 57, 9, 24, 'P1'); L.rect(33, 57, 9, 24, 'P1')
    L.row(57, 31, 32, 'P1')
    for y in range(57, 81): L.put(30, y, 'P2'); L.put(41, y, 'P2')
    for y in range(49, 57): L.put(40, y, 'P2')
    L.row(68, 25, 27, 'P2'); L.row(70, 35, 37, 'P2'); L.row(74, 24, 26, 'P2'); L.row(76, 36, 38, 'P2')
    L.row(79, 22, 30, 'P2'); L.row(79, 33, 41, 'P2')
    L.put(31, 50, 'P2'); L.put(32, 51, 'P2'); L.put(32, 52, 'P2')

def boots(L):
    L.rect(22, 80, 9, 6, 'H1'); L.rect(33, 80, 9, 6, 'H1')
    L.rect(21, 86, 10, 2, 'H1'); L.rect(33, 86, 10, 2, 'H1')
    L.row(88, 21, 30, 'O'); L.row(88, 33, 42, 'O')
    L.row(81, 22, 30, 'H2'); L.row(81, 33, 41, 'H2')
    L.rect(24, 83, 2, 2, 'G1'); L.rect(35, 83, 2, 2, 'G1'); L.put(25, 84, 'G2'); L.put(36, 84, 'G2')
    L.put(28, 86, 'H2'); L.put(39, 86, 'H2'); L.put(22, 86, 'H2'); L.put(34, 86, 'H2')

def neighbors4(x, y): return ((x-1, y), (x+1, y), (x, y-1), (x, y+1))

def build_base(f):
    dy = f['dy']
    rear, body, front = Layer(), Layer(), Layer()
    hair_rear(rear, f, dy)
    pants(body); boots(body)
    arm_mask = set()
    torso(body, f, dy)
    face(body, f, dy)
    arms(body, f, dy, arm_mask)
    hair_front(front, f, dy)
    # arms-up: re-assert arms over hair falls (hands near head are in front of hair)
    sil = rear.keys() | body.keys() | front.keys()
    # rim light (before outline): right edge cyan, left edge magenta, dark/skin materials
    for lay in (rear, body, front):
        for (x, y), c in list(lay.px.items()):
            if c in ('H1', 'H2', 'P1', 'P2', 'M3'):
                if x >= 32 and (x + 1, y) not in sil and y < 88: lay.px[(x, y)] = 'C2'
                elif x < 32 and (x - 1, y) not in sil and c in ('H1', 'H2', 'M3') and y < 80: lay.px[(x, y)] = 'M2'
    # exterior outline -> rear layer (always behind everything, outside the silhouette)
    for (x, y) in sil:
        for n in neighbors4(x, y):
            if n not in sil and 0 <= n[0] < W and 0 <= n[1] < H:
                rear.put(n[0], n[1], 'O')
    # internal separation lines: arm/torso gap, leg gap
    if f['arms'] == 'down':
        for y in range(29 + dy, 54 + dy):
            for x in (22, 41):
                if (x, y) not in sil or body.get(x, y) in (None,):
                    pass
    # ground shadow (rear)
    for x in range(19, 45):
        if (x, 89) not in sil: rear.put(x, 89, 'O')
    for x in range(23, 41): rear.put(x, 90, 'O')
    return dict(rear=rear, body=body, front=front, sil=sil | rear.keys(), body_sil=sil, arms=arm_geom(f), arm_mask=arm_mask)

