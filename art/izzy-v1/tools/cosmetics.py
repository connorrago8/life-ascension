"""Cosmetic overlays drawn on the same rig as the base. One function per existing cosmetic ID."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from gen import *

class Item:
    def __init__(self, f, base):
        self.f, self.b, self.dy = f, base, f['dy']
        self.layers = {}
    def L(self, z):
        return self.layers.setdefault(z, Layer())

def up_arm_pixels(a):
    """Pixel sets for a raised arm: upper, fore, hand."""
    up, fo, hd = Layer(), Layer(), Layer()
    mu, mf = set(), set()
    thick_line(up, a['shoulder'], a['elbow'], 2.1, 'x', mu)
    thick_line(fo, a['elbow'], a['wrist'], 1.9, 'x', mf)
    hx, hy = a['hand_c']
    hand = {(xx, yy) for yy in range(int(hy) - 2, int(hy) + 2) for xx in range(int(hx) - 2, int(hx) + 2)}
    return mu, mf - mu, hand

def down_arm_pixels(a, side, dy):
    x = a['x']; fx = x if side == 'L' else x + 1
    upper = {(xx, yy) for xx in range(x, x + 4) for yy in range(27 + dy, 39 + dy)}
    fore = {(xx, yy) for xx in range(fx, fx + 3) for yy in range(39 + dy, 49 + dy)}
    hand = {(xx, yy) for xx in range(x, x + 4) for yy in range(49 + dy, 53 + dy)}
    return upper, fore, hand

def arm_sets(it):
    out = {}
    for side, a in it.b['arms'].items():
        out[side] = up_arm_pixels(a) if a['kind'] == 'up' else down_arm_pixels(a, side, it.dy)
    return out

def mirror(x): return 63 - x

# ---------- individual cosmetics ----------
def fingerless_gloves(it):
    L = it.L('cos_gloves')
    for side, (u, fo, hand) in arm_sets(it).items():
        a = it.b['arms'][side]
        hs = sorted(hand)
        ys = sorted({y for _, y in hand}); xs = sorted({x for x, _ in hand})
        if a['kind'] == 'down':
            for (x, y) in hand:
                if y <= ys[2]: L.put(x, y, 'K1')
            for (x, y) in fo:
                if y == max(yy for _, yy in fo): L.put(x, y, 'K2')
            L.put(xs[0] if side == 'L' else xs[-1], ys[0], 'K2')
        else:
            for (x, y) in hand:
                if y >= ys[1]: L.put(x, y, 'K1')
            top_fore = sorted(fo, key=lambda p: p[1])[:3]
            for (x, y) in top_fore: L.put(x, y, 'K2')

def nose_ring(it):
    it.L('cos_face').put(33, 18 + it.dy, 'V1')

def cargo_pants(it):
    L = it.L('cos_bottom'); tmp = Layer(); pants(tmp)
    m = {'P1': 'K1', 'P2': 'O'}
    for (x, y), c in tmp.px.items(): L.put(x, y, m[c])
    L.rect(22, 61, 4, 6, 'K2'); L.row(61, 22, 25, 'O'); L.rect(38, 61, 4, 6, 'K2'); L.row(61, 38, 41, 'O')
    for y in range(49, 57): L.put(24, y, 'K2')
    L.put(40, 63, 'C1'); L.put(23, 63, 'C2')
    L.row(76, 22, 30, 'K2'); L.row(76, 33, 41, 'K2')

def crop_top(it):
    L = it.L('cos_top'); d = it.dy
    L.rect(25, 25 + d, 2, 3, 'K1'); L.rect(37, 25 + d, 2, 3, 'K1')
    L.row(28 + d, 23, 27, 'K1'); L.row(28 + d, 36, 40, 'K1')
    L.row(29 + d, 23, 28, 'K1'); L.row(29 + d, 35, 40, 'K1')
    for y in range(30, 40):
        a, b = (24, 39) if y >= 37 else (23, 40)
        L.row(y + d, a, b, 'K1')
    L.put(28, 28 + d, 'G1'); L.put(29, 29 + d, 'G1'); L.row(30 + d, 30, 33, 'G1'); L.put(34, 29 + d, 'G1'); L.put(35, 28 + d, 'G1')
    for y in range(31, 39): L.put(24, y + d, 'K2')
    L.row(39 + d, 24, 39, 'O')
    for y in range(40, 46):
        a, b = (24, 39) if y <= 41 else (23, 40)
        L.row(y + d, a, b, 'S2'); L.put(a, y + d, 'S1'); L.put(b, y + d, 'S3')
    L.put(31, 43 + d, 'S3')
    L.row(46 + d, 23, 40, 'P2')

def leather_jacket(it):
    L = it.L('cos_jacket'); d = it.dy
    for side, (u, fo, hand) in arm_sets(it).items():
        a = it.b['arms'][side]
        if a['kind'] == 'down':
            out = a['x'] - 1 if side == 'L' else a['x'] + 4
            for (x, y) in u | fo:
                if y <= 46 + d: L.put(x, y, 'K1')
            for y in range(28 + d, 46 + d): L.put(out, y, 'K1')
            for (x, y) in fo:
                if y == 46 + d: L.put(x, y, 'K2')
            L.put(out, 46 + d, 'K2')
            for y in range(30 + d, 44 + d, 1): L.put(a['x'] + (0 if side == 'L' else 3), y, 'K2' if side == 'L' else 'O')
        else:
            for (x, y) in u: L.put(x, y, 'K1')
            near = sorted(fo, key=lambda p: -p[1])[:max(1, len(fo) * 2 // 3)]
            for (x, y) in near: L.put(x, y, 'K1')
    for x0, x1 in ((19, 26), (37, 44)):
        L.row(26 + d, max(x0, 21), min(x1, 42), 'K1'); L.row(27 + d, x0, x1, 'K1'); L.row(28 + d, x0, x1, 'K1')
    L.row(26 + d, 21, 24, 'G1'); L.row(26 + d, 39, 42, 'G1')
    for y in range(28, 41):
        L.row(y + d, 23, 26 if y < 37 else 25, 'K1'); L.row(y + d, 37 if y < 37 else 38, 40, 'K1')
    for y in range(29, 40): L.put(26 if y < 37 else 25, y + d, 'V2'); L.put(23, y + d, 'K2')
    L.row(40 + d, 23, 25, 'K2'); L.row(40 + d, 38, 40, 'O')

def wrist_tattoo(it):
    L = it.L('cos_tattoo')
    for side, (u, fo, hand) in arm_sets(it).items():
        a = it.b['arms'][side]
        if a['kind'] == 'down':
            y = 47 + it.dy; xs = sorted({x for x, _ in fo})
            L.put(xs[0], y, 'C2'); L.put(xs[1], y, 'C1'); L.put(xs[2], y, 'C2')
        else:
            pts = sorted(fo, key=lambda p: p[1])
            ytop = pts[0][1] + 1
            row = sorted(x for x, y in fo if y == ytop)
            for x in row: L.put(x, ytop, 'C1')

def combat_boots(it):
    L = it.L('cos_boots')
    for x0 in (22, 33):
        L.rect(x0, 75, 9, 11, 'K1'); L.rect(x0 - (1 if x0 == 22 else 0), 86, 10, 2, 'K1')
        L.row(88, x0 - (1 if x0 == 22 else 0), x0 + 9 - (1 if x0 == 22 else 0), 'O')
        L.row(75, x0, x0 + 8, 'K2')
        for y in (78, 83): L.row(y, x0, x0 + 8, 'V3'); L.put(x0 + 2, y, 'V1'); L.put(x0 + 3, y, 'V1')
        for y in range(76, 86, 2): L.put(x0 + 5, y, 'K2')
        L.put(x0 + 8, 85, 'O')

def silver_circlet(it):
    L = it.L('cos_head'); d = it.dy
    L.row(9 + d, 23, 40, 'V2'); L.row(9 + d, 24, 28, 'V1'); L.put(22, 10 + d, 'V3'); L.put(41, 10 + d, 'V3')
    L.row(8 + d, 30, 33, 'V2'); L.put(31, 7 + d, 'V1'); L.put(32, 7 + d, 'V2')
    L.put(31, 8 + d, 'M1'); L.put(32, 8 + d, 'M2')

def hair_recolor(it, mapping, tips=None):
    for zsrc, zdst in (('rear', 'cos_hair_rear'), ('front', 'cos_hair')):
        lay = it.b[zsrc]
        for (x, y), c in lay.px.items():
            if c == 'O' or y >= 89: continue
            nc = mapping(x, y, c, zsrc)
            if nc: it.L(zdst).put(x, y, nc)

def neon_hair_streak(it):
    d = it.dy; sw = it.f['sway']
    def m(x, y, c, z):
        if z != 'front': return None
        o = sw if y - d >= 35 else 0
        if x == 40 + o and 7 <= y - d <= 38: return 'C1'
        if x == 39 + o and 9 <= y - d <= 38 and (y - d) % 2 == 0: return 'C2'
        if (x, y - d) in ((37, 7), (38, 7), (38, 8)): return 'C1'
        return None
    hair_recolor(it, m)

def silver_neon_hair(it):
    d = it.dy
    base = {'H1': 'V2', 'H2': 'V1', 'M3': 'V3', 'M2': 'M1', 'C2': 'C2'}
    def m(x, y, c, z):
        yy = y - d
        if z == 'front' and ((x < 32 and yy >= 33) or (x >= 32 and yy >= 36)): return 'M1' if c != 'C2' else 'C2'
        return base.get(c, 'V2')
    hair_recolor(it, m)

def arm_sleeve_tattoo(it):
    L = it.L('cos_tattoo'); a = it.b['arms']['R']
    u, fo, hand = arm_sets(it)['R']
    if a['kind'] == 'down':
        x = a['x']; d = it.dy
        wave = [1, 2, 2, 1, 0, 0]
        for i, y in enumerate(range(29, 47)):
            xx = x + wave[i % 6] + (1 if y >= 39 else 0)
            xx = min(xx, x + 3)
            L.put(xx, y + d, 'C1' if i % 6 in (1, 4) else 'C2')
        L.put(x + 1, 28 + d, 'C1'); L.put(x + 2, 28 + d, 'C1')
    else:
        pts = sorted(u | fo, key=lambda p: -p[1])
        ys = sorted({y for _, y in pts}, reverse=True)
        for i, y in enumerate(ys[1:-2]):
            row = sorted(x for x, yy in pts if yy == y)
            if not row: continue
            xx = row[min(len(row) - 1, [1, 2, 2, 1, 0, 0][i % 6])]
            L.put(xx, y, 'C1' if i % 6 in (1, 4) else 'C2')

def utility_belt(it):
    L = it.L('cos_hip')
    L.row(46, 23, 40, 'B1'); L.row(47, 23, 40, 'B1'); L.row(48, 23, 40, 'B2')
    L.rect(30, 46, 4, 3, 'G1'); L.rect(31, 47, 2, 1, 'O'); L.put(33, 48, 'G2')
    for x0 in (23, 38):
        L.rect(x0, 48, 3, 4, 'B2'); L.row(48, x0, x0 + 2, 'B1'); L.put(x0 + 1, 49, 'V1')
    L.put(27, 47, 'V2'); L.put(36, 47, 'V2')

def cyber_visor(it):
    L = it.L('cos_face'); d = it.dy
    L.row(14 + d, 25, 38, 'K1'); L.row(15 + d, 25, 38, 'K1'); L.row(16 + d, 26, 37, 'K1')
    L.row(14 + d, 26, 37, 'C2'); L.row(15 + d, 27, 30, 'C1'); L.row(15 + d, 33, 36, 'C1'); L.put(38, 15 + d, 'C1')

def trench_coat(it):
    L = it.L('cos_jacket'); d = it.dy
    for side, (u, fo, hand) in arm_sets(it).items():
        a = it.b['arms'][side]
        if a['kind'] == 'down':
            out = a['x'] - 1 if side == 'L' else a['x'] + 4
            for (x, y) in u | fo: L.put(x, y, 'K1')
            for y in range(28 + d, 49 + d): L.put(out, y, 'K1')
            for (x, y) in fo:
                if y >= 47 + d: L.put(x, y, 'K2')
            L.put(out, 47 + d, 'K2'); L.put(out, 48 + d, 'K2')
            for y in range(29 + d, 46 + d): L.put(a['x'] + 3 if side == 'L' else a['x'], y, 'O')
        else:
            for (x, y) in u | fo: L.put(x, y, 'K1')
            for (x, y) in sorted(fo, key=lambda p: p[1])[:4]: L.put(x, y, 'K2')
    for x0, x1 in ((18, 26), (37, 45)):
        L.row(26 + d, max(x0, 21), min(x1, 42), 'K1'); L.row(27 + d, x0, x1, 'K1'); L.row(28 + d, x0, x1, 'K1')
    for x in (27, 28, 35, 36):
        for y in (23, 24, 25): L.put(x, y + d, 'K2' if x in (27, 36) else 'K1')
    for y in range(28, 47):
        L.row(y + d, 23, 26, 'K1'); L.row(y + d, 37, 40, 'K1')
        L.put(26, y + d, 'K2'); L.put(37, y + d, 'O')
    L.put(25, 34 + d, 'G2'); L.put(25, 40 + d, 'G2'); L.put(38, 34 + d, 'G2'); L.put(38, 40 + d, 'G2')
    # skirts (lower, static) - behind the arms
    arm = it.b['arm_mask']
    for y in range(45, 78):
        sp = 0 if y < 56 else (1 if y < 66 else 2)
        for x in range(23 - sp, 27):
            if (x, y) not in arm: L.put(x, y, 'K1')
        for x in range(37, 41 + sp):
            if (x, y) not in arm: L.put(x, y, 'K1')
        L.put(26, y, 'K2'); L.put(37, y, 'O')
    L.row(77, 21, 26, 'K2'); L.row(77, 37, 42, 'O')

def neck_tattoo(it):
    L = it.L('cos_tattoo'); d = it.dy
    for x, y in ((30, 24), (31, 25), (32, 24), (33, 25)): L.put(x, y + d, 'M1')

def nightcat_headset(it):
    L = it.L('cos_head'); d = it.dy
    ear = [(25, 1), (25, 2), (26, 2), (24, 3), (25, 3), (26, 3), (27, 3), (24, 4), (25, 4), (26, 4), (27, 4), (28, 4)]
    for x, y in ear:
        L.put(x, y + d, 'K1'); L.put(mirror(x), y + d, 'K1')
    for x, y in ((25, 3), (26, 3)):
        L.put(x, y + d, 'C2'); L.put(mirror(x), y + d, 'C2')
    L.put(25, 1 + d, 'C1'); L.put(mirror(25), 1 + d, 'C1')
    L.row(5 + d, 26, 37, 'K1'); L.row(4 + d, 29, 34, 'K1'); L.row(4 + d, 30, 33, 'K2')
    for x0 in (20, 41):
        L.rect(x0, 13 + d, 3, 6, 'K1'); L.put(x0 + 1, 15 + d, 'C1'); L.put(x0 + 1, 16 + d, 'C2')
    for y in range(6, 13): L.put(22, y + d, 'K1'); L.put(41, y + d, 'K1')

def rune_lantern(it):
    L = it.L('cos_back')
    L.put(41, 45, 'G2'); L.put(42, 45, 'G2'); L.put(43, 46, 'G2'); L.put(44, 46, 'G2'); L.put(45, 46, 'G2')
    L.rect(46, 46, 4, 1, 'G2'); L.put(47, 45, 'G1'); L.put(48, 45, 'G1')
    L.rect(46, 47, 4, 1, 'G1'); L.rect(46, 54, 4, 1, 'G1'); L.row(55, 47, 48, 'G2')
    for y in range(48, 54):
        L.put(46, y, 'G1'); L.put(49, y, 'G2')
        L.put(47, y, 'M2'); L.put(48, y, 'M2')
    L.put(47, 50, 'M1'); L.put(48, 50, 'M1'); L.put(47, 51, 'M1'); L.put(48, 51, 'W1'); L.put(47, 52, 'M1')

def armored_corset(it):
    L = it.L('cos_top'); d = it.dy
    for y in range(33, 47):
        a, b = (24, 39) if 37 <= y <= 41 else (23, 40)
        L.row(y + d, a, b, 'K1'); L.put(a, y + d, 'G1'); L.put(b, y + d, 'G2')
    L.row(33 + d, 23, 40, 'G1'); L.row(46 + d, 23, 40, 'G2')
    for y in range(34, 46):
        L.put(31 if y % 2 else 32, y + d, 'M1'); L.put(32 if y % 2 else 31, y + d, 'M3')
        L.put(27, y + d, 'K2'); L.put(36, y + d, 'K2')
    L.put(31, 33 + d, 'W1')

def hand_tattoos(it):
    L = it.L('cos_tattoo')
    for side, (u, fo, hand) in arm_sets(it).items():
        xs = sorted({x for x, _ in hand}); ys = sorted({y for _, y in hand})
        L.put(xs[1], ys[1], 'M1'); L.put(xs[2], ys[1], 'M2'); L.put(xs[1] if side == 'L' else xs[2], ys[0], 'M2')

def hooded_cloak(it):
    R = it.L('cos_rear'); F = it.L('cos_jacket'); d = it.dy
    for y in range(25, 85):
        t = (y - 25) / 60
        a = round(19 - 4 * t); b = round(44 + 4 * t)
        R.row(y + d, a, b, 'K1')
        R.put(a + 2, y + d, 'K2') if y % 5 else None
        R.put(b - 2, y + d, 'O')
        R.put(a, y + d, 'M2'); R.put(b, y + d, 'C2')
    R.row(84 + d, 15, 48, 'M2')
    # hood lowered behind the head: a dark halo framing the hair
    hood = {2: (26, 37), 3: (23, 40), 4: (21, 42), 5: (20, 43)}
    for y in range(6, 26): hood[y] = (19, 44)
    for y, (a, b) in hood.items():
        R.row(y + d, a, b, 'K1'); R.put(a, y + d, 'M2'); R.put(b, y + d, 'C2')
    R.row(2 + d, 26, 37, 'M2')
    for x in range(15, 49, 2): R.put(x, 84 + d, 'M1')
    shape = {24: [(25, 28), (35, 38)], 25: [(23, 29), (34, 40)], 26: [(21, 28), (35, 42)], 27: [(20, 26), (37, 43)]}
    for y, segs in shape.items():
        for a, b in segs: F.row(y + d, a, b, 'K1')
    F.row(27 + d, 20, 26, 'M2'); F.row(27 + d, 37, 43, 'M2')
    F.row(24 + d, 25, 27, 'K2'); F.put(29, 26 + d, 'G1'); F.put(34, 26 + d, 'G1')
    F.put(30, 27 + d, 'G2'); F.put(31, 27 + d, 'G2'); F.put(32, 27 + d, 'G2'); F.put(33, 27 + d, 'G2')

DRONE_IDLE = [(0, 0), (0, -1), (0, -1), (0, 0), (0, 0), (0, 0)]
DRONE_LVL = [(0, 0), (0, 0), (2, -1), (3, -2), (3, -2), (3, -2), (2, -1), (1, 0), (0, 0), (0, 0)]
def drone_off(it):
    tbl = DRONE_IDLE if it.f in IDLE else DRONE_LVL
    lst = IDLE if it.f in IDLE else LEVELUP
    return tbl[[id(x) for x in lst].index(id(it.f))]

def rune_drone(it):
    L = it.L('cos_companion'); ox, oy = drone_off(it)
    rows = {4: (52, 56), 5: (51, 57), 6: (50, 58), 7: (51, 57), 8: (52, 56)}
    for y, (a, b) in rows.items(): L.row(y + oy, a + ox, b + ox, 'K1')
    L.row(5 + oy, 52 + ox, 54 + ox, 'K2')
    L.row(6 + oy, 53 + ox, 55 + ox, 'M1'); L.put(54 + ox, 6 + oy, 'W1')
    L.put(54 + ox, 3 + oy, 'G1'); L.put(50 + ox, 6 + oy, 'G2'); L.put(58 + ox, 6 + oy, 'G2')
    L.row(9 + oy, 53 + ox, 55 + ox, 'C1'); L.put(54 + ox, 10 + oy, 'C2')

def shoulder_pauldron(it):
    L = it.L('cos_back'); d = it.dy
    shape = {23: (18, 22), 24: (16, 23), 25: (15, 24), 26: (15, 24), 27: (15, 24), 28: (15, 24), 29: (16, 23), 30: (17, 22)}
    for y, (a, b) in shape.items(): L.row(y + d, a, b, 'K1')
    L.row(23 + d, 18, 22, 'G1'); L.row(26 + d, 16, 23, 'G2'); L.row(30 + d, 17, 22, 'K2')
    L.put(17, 24 + d, 'K2'); L.put(16, 25 + d, 'K2'); L.put(19, 27 + d, 'G1'); L.put(21, 28 + d, 'G1'); L.put(20, 28 + d, 'G2')

def back_tattoo(it):
    L = it.L('cos_tattoo'); d = it.dy
    # front view only shows where the back piece wraps over the shoulders onto the upper arms
    for x, y, c in ((20, 27, 'C2'), (19, 28, 'C2'), (19, 29, 'C1'), (20, 30, 'C2'), (20, 31, 'C2'), (19, 32, 'C1'), (26, 25, 'C2'), (27, 25, 'C1')):
        for px in (x, mirror(x)):
            if (px, y + d) in it.b['body_sil'] and it.b['body'].get(px, y + d) in ('S1', 'S2', 'S3'): L.put(px, y + d, c)

AURA_RX, AURA_RY, AURA_C = 28.5, 46, (31.5, 46.5)
def neon_aura(it):
    L = it.L('cos_aura')
    k = FRAMES_INDEX(it.f)
    n = 220
    seen = set()
    for i in range(n):
        t = 2 * math.pi * i / n
        x = int(round(AURA_C[0] + AURA_RX * math.cos(t) - 0.5)); y = int(round(AURA_C[1] + AURA_RY * math.sin(t) - 0.5))
        if (x, y) in seen: continue
        seen.add((x, y))
        seg = (len(seen) + k) % 8
        if seg in (0, 1, 2): L.put(x, y, 'M2')
        elif seg in (4, 5, 6): L.put(x, y, 'C2')
    for i in range(0, 48):
        t = 2 * math.pi * (i + k * 0.5) / 48
        x = int(round(AURA_C[0] + (AURA_RX - 4) * math.cos(t) - 0.5)); y = int(round(AURA_C[1] + (AURA_RY - 5) * math.sin(t) - 0.5))
        if i % 3 == 0: L.put(x, y, 'M3')

def FRAMES_INDEX(f):
    for k, (_, _, ff) in enumerate(FRAMES):
        if ff is f: return k
    return 0

def obsidian_gown(it):
    L = it.L('cos_top'); d = it.dy
    L.rect(25, 25 + d, 2, 3, 'K1'); L.rect(37, 25 + d, 2, 3, 'K1')
    L.row(28 + d, 23, 27, 'K1'); L.row(28 + d, 36, 40, 'K1'); L.row(29 + d, 23, 28, 'K1'); L.row(29 + d, 35, 40, 'K1')
    for y in range(30, 47):
        a, b = (24, 39) if 37 <= y <= 41 else (23, 40)
        L.row(y + d, a, b, 'K1')
    L.put(28, 28 + d, 'G1'); L.put(29, 29 + d, 'G1'); L.row(30 + d, 30, 33, 'G1'); L.put(34, 29 + d, 'G1'); L.put(35, 28 + d, 'G1')
    L.row(43 + d, 24, 39, 'G2'); L.row(44 + d, 30, 33, 'G1')
    for y in range(32, 43): L.put(24, y + d, 'K2')
    arm = it.b['arm_mask']
    for y in range(45, 86):
        t = (y - 45) / 40
        a = round(23 - 5 * t); b = round(40 + 5 * t)
        for x in range(a, b + 1):
            if (x, y) not in arm: L.put(x, y, 'K1')
        if (a + 1, y) not in arm: L.put(a + 1, y, 'K2')
        L.put(b - 1, y, 'O')
        if y >= 60:
            L.put(31 if y % 4 < 2 else 32, y, 'O')
    for y in range(66, 84):
        if y % 2 == 0: L.put(21, y, 'G1'); L.put(42, y, 'G1')
        elif y % 4 == 1: L.put(22, y, 'G2'); L.put(41, y, 'G2')
    L.row(85, 18, 45, 'G2')
    for x in range(19, 45, 3): L.put(x, 84, 'G1')
    L.put(36, 70, 'M2'); L.put(36, 71, 'M2'); L.put(36, 72, 'M1')

def neon_yoga_wrap(it):
    L = it.L('cos_accessory')
    L.row(48, 23, 40, 'C2'); L.row(49, 23, 40, 'C2'); L.row(48, 24, 35, 'C1')
    L.rect(35, 47, 3, 3, 'C1'); L.put(36, 48, 'C2')
    for y in range(50, 56): L.put(36, y, 'C2'); L.put(37, y + (1 if y < 55 else 0), 'C1') if y < 54 else None
    L.put(35, 55, 'C1')

def rune_cleaning_drone(it):
    L = it.L('cos_companion'); ox, oy = drone_off(it)
    rows = {32: (52, 57), 33: (51, 58), 34: (50, 59), 35: (51, 58)}
    for y, (a, b) in rows.items(): L.row(y + oy, a + ox, b + ox, 'K1')
    L.row(33 + oy, 51 + ox, 58 + ox, 'G2'); L.row(32 + oy, 53 + ox, 56 + ox, 'K2')
    for x in (52, 55, 58 - 1): L.put(x + ox, 34 + oy, 'C1')
    L.put(55 + ox, 31 + oy, 'G1')
    L.row(36 + oy, 53 + ox, 56 + ox, 'C2'); L.put(54 + ox, 37 + oy, 'C1'); L.put(55 + ox, 37 + oy, 'C1')

# id -> (function, region note, slot) ; ids exactly as lib/companionPass.ts
COSMETICS = [
 ('fingerless-gloves', fingerless_gloves), ('nose-ring', nose_ring), ('cargo-pants', cargo_pants),
 ('crop-top', crop_top), ('leather-jacket', leather_jacket), ('wrist-tattoo', wrist_tattoo),
 ('combat-boots', combat_boots), ('silver-circlet', silver_circlet), ('neon-hair-streak', neon_hair_streak),
 ('arm-sleeve-tattoo', arm_sleeve_tattoo), ('utility-belt', utility_belt), ('cyber-visor', cyber_visor),
 ('trench-coat', trench_coat), ('neck-tattoo', neck_tattoo), ('nightcat-headset', nightcat_headset),
 ('rune-lantern', rune_lantern), ('armored-corset', armored_corset), ('hand-tattoos', hand_tattoos),
 ('hooded-cloak', hooded_cloak), ('rune-drone', rune_drone), ('shoulder-pauldron', shoulder_pauldron),
 ('back-tattoo', back_tattoo), ('silver-neon-hair', silver_neon_hair), ('neon-aura', neon_aura),
 ('obsidian-gown', obsidian_gown), ('neon-yoga-wrap', neon_yoga_wrap), ('rune-cleaning-drone', rune_cleaning_drone),
]
NO_OUTLINE_Z = {'cos_hair', 'cos_hair_rear', 'cos_aura', 'cos_tattoo', 'cos_face'}

def build_item(cid, fn, f, base):
    it = Item(f, base); fn(it)
    sil = base['body_sil']
    allpx = set()
    for L in it.layers.values(): allpx |= L.keys()
    for z, L in it.layers.items():
        if z in NO_OUTLINE_Z: continue
        own = L.keys()
        outl = set()
        for (x, y) in own:
            for n in neighbors4(x, y):
                if n not in sil and n not in allpx and 0 <= n[0] < W and 0 <= n[1] < H: outl.add(n)
        # rim light on dark item pixels at the silhouette edge
        full = sil | allpx
        for (x, y), c in list(L.px.items()):
            if c in ('K1', 'K2', 'B1', 'B2'):
                if x >= 32 and (x + 1, y) not in full: L.px[(x, y)] = 'C2'
                elif x < 32 and (x - 1, y) not in full: L.px[(x, y)] = 'M2'
        for p in outl: L.put(p[0], p[1], 'O')
    return it.layers
