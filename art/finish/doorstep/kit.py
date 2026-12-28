"""The parts of a house that are turned, carved or cast, for lib/fly/finish/doorstep/kit.js: columns, doors, garage doors, shutters, brackets, a lantern, vents, a letter box.
What is a profile along a line, a window or a gutter, the game makes to measure itself (joinery.js, shell.js). Our own, made to common measures.

  blender --background --factory-startup -t 8 --python art/finish/doorstep/kit.py -- [show]

Every part is built for a width W and a height H; built three times it tells how each corner moves with them, so a door of any size keeps its mouldings. Each is made at the
three levels of lib/fly/finish/doorstep/mesh.js: what is narrower than FINE metres is plainer there or gone. Rays tell how much of the light round it each corner sees. Writes public/finish/doorstep/kit.bin; with show also work/kit/<part>.png. x right, y up, z out of the wall, metres; the origin at the foot, in the middle."""
import json, math, os, struct, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..', '..'); WORK = os.path.join(HERE, 'work', 'kit'); os.makedirs(WORK, exist_ok=True); SHOW = 'show' in sys.argv
SLOT = dict(wall=0, second=1, gable=2, base=3, trim=4, roof=5, cap=6, gutter=7, soffit=8, metal=9, door=10, shutter=11, garage=12, frame=13, glass=14, floor=15, foot=16, ceiling=17, wood=18, dark=19, lamp=20, iron=21, sill=22, inner=23, brass=24, letter=25, porch=26, blind=27)
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
FINE, LEVEL = (0, .0115, .035), 0
said, again = [], None
def once(f):
    """what was decided at the first size holds for the others, or their corners would not be the same"""
    if again is not None: return next(again)
    said.append(f()); return said[-1]
def kept(p, by, i0, i1):
    a, b = np.asarray(p[i0], float), np.asarray(p[i1], float); d = b - a; l2 = d @ d; far, at = by, -1
    for i in range(i0 + 1, i1):
        e = np.asarray(p[i], float) - a; t = min(1, max(0, e @ d / l2)) if l2 > 1e-12 else 0; off = np.linalg.norm(e - d * t)
        if off > far: far, at = off, i
    return [i0, i1] if at < 0 else kept(p, by, i0, at)[:-1] + kept(p, by, at, i1)
def plainer(p, by):
    """the points of a line without those that lie within `by` of the line the others make"""
    return [p[i] for i in once(lambda: kept(p, by, 0, len(p) - 1))]


class Part:
    """corners with their normals, triangles, what each is made of"""
    def __init__(self): self.v, self.n, self.f, self.s, self.a, self.m = [], [], [], [], [], []   # m: the middle of the piece a corner belongs to
    def corner(self, p, n, slot, aux=(0, 0)): self.v.append(np.asarray(p, float)); self.n.append(np.asarray(n, float)); self.s.append(SLOT[slot]); self.a.append(aux); self.m.append(None); return len(self.v) - 1
    def poly(self, pts, normals, slot, aux=None):
        k = [self.corner(p, n, slot, aux[i] if aux else (0, 0)) for i, (p, n) in enumerate(zip(pts, normals))]; self.f += [(k[0], k[i], k[i + 1]) for i in range(1, len(k) - 1)]; c = np.mean([np.asarray(q, float) for q in pts], 0)
        for i in k: self.m[i] = c
    def flat(self, pts, slot, aux=None):
        p = np.array(pts, float); n = np.zeros(3)
        for i in range(1, len(p) - 1): n += np.cross(p[i] - p[0], p[i + 1] - p[0])
        self.poly(p, [unit(n)] * len(p), slot, aux)
    def box(self, x0, x1, y0, y1, z0, z1, slot, e=.003, hide=''):
        """edges broken by e and shaded round; hide: sides that nobody sees, of x X y Y z Z"""
        if LEVEL:
            def seen():
                d = (x1 - x0, y1 - y0, z1 - z0)
                if sum(v < FINE[LEVEL] * .6 for v in d) > 1: return None
                on = [a for a in range(3) if d[a] < FINE[LEVEL] and ('xyz'[a] in hide) != ('XYZ'[a] in hide)]   # of a board on something else only its face
                return ''.join('xyz'[k] + 'XYZ'[k] for k in range(3) if k != on[0]) + ('xyz'[on[0]] if 'xyz'[on[0]] in hide else 'XYZ'[on[0]]) if on else hide
            e, hide = 0, once(seen)
            if hide is None: return
        lo, hi = np.array([x0, y0, z0], float), np.array([x1, y1, z1], float); c, h = (lo + hi) / 2, (hi - lo) / 2; gone = lambda a, s: ('xyz'[a] if s < 0 else 'XYZ'[a]) in hide; by = lambda a, s: 0 if gone(a, s) else e; P = lambda s, inset: c + np.array(s) * (h - np.array(inset))
        for a in range(3):
            b, d = (a + 1) % 3, (a + 2) % 3
            for s in (-1, 1):
                if gone(a, s): continue
                q = []
                for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1)): w, i = [0, 0, 0], [0, 0, 0]; w[a], w[b], w[d] = s, u, v; i[b], i[d] = by(b, u), by(d, v); q.append(P(w, i))   # beside a neighbour it goes right up to it, or one looks through the joint
                n = np.zeros(3); n[a] = s; self.poly(q if s > 0 else q[::-1], [n] * 4, slot)
            if e <= 0: continue
            for u, v in ((1, 1), (-1, 1), (-1, -1), (1, -1)):
                if gone(b, u) or gone(d, v): continue
                n1, n2 = np.zeros(3), np.zeros(3); n1[b], n2[d] = u, v; q = []
                for l, o in ((-1, 0), (1, 0), (1, 1), (-1, 1)): w, i = [0, 0, 0], [0, 0, 0]; w[a], w[b], w[d] = l, u, v; i[a] = by(a, l); i[b if o else d] = e; q.append(P(w, i))
                k = [self.corner(p, n, slot) for p, n in zip(q, (n1, n1, n2, n2))]; self.f += [(k[0], k[1], k[2]), (k[0], k[2], k[3])] if u * v < 0 else [(k[0], k[2], k[1]), (k[0], k[3], k[2])]
        if e > 0:
            for x in (-1, 1):
                for y in (-1, 1):
                    for z in (-1, 1):
                        if gone(0, x) or gone(1, y) or gone(2, z): continue
                        k = []
                        for a in range(3): i = [e, e, e]; i[a] = 0; n = np.zeros(3); n[a] = (x, y, z)[a]; k.append(self.corner(P((x, y, z), i), n, slot))
                        self.f.append(tuple(k) if x * y * z > 0 else (k[0], k[2], k[1]))
    def raised(self, x0, x1, y0, y1, low, high, inset, slot, round_=True):
        """a panel in its frame: its edge at depth low, its field at high"""
        if LEVEL == 2: self.flat([(x0, y0, high), (x1, y0, high), (x1, y1, high), (x0, y1, high)], slot); return
        a = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]; b = [(x0 + inset, y0 + inset), (x1 - inset, y0 + inset), (x1 - inset, y1 - inset), (x0 + inset, y1 - inset)]
        for i in range(4): j = (i + 1) % 4; self.flat([(*a[i], low), (*a[j], low), (*b[j], high), (*b[i], high)], slot)
        self.flat([(*p, high) for p in b], slot)
    def lathe(self, profile, slot, n=20, cx=0., cz=0., squash=1., smooth=52, caps=(False, False)):
        """profile: (radius, height) from below; turned round the upright through cx, cz"""
        if LEVEL: profile = plainer(list(profile), FINE[LEVEL]); n = (n, max(8, n // 2), 6)[LEVEL]; smooth = (smooth, 60, 75)[LEVEL]
        p = np.array(profile, float); d = np.diff(p, axis=0); m = unit(np.stack([d[:, 1], -d[:, 0]], 1)); lim = math.cos(math.radians(smooth)); t = np.arange(n) * 2 * math.pi / n; C, S = np.cos(t), np.sin(t)
        at = lambda i, k: (cx + p[i, 0] * C[k % n], p[i, 1], cz + p[i, 0] * S[k % n] * squash)
        for i in range(len(d)):
            a = m[i] if i == 0 or m[i] @ m[i - 1] < lim else unit(m[i] + m[i - 1]); b = m[i] if i == len(d) - 1 or m[i] @ m[i + 1] < lim else unit(m[i] + m[i + 1]); N = lambda q, k: unit(np.array([q[0] * C[k % n], q[1], q[0] * S[k % n] / max(squash, .05)]))
            for k in range(n): self.poly([at(i, k + 1), at(i, k), at(i + 1, k), at(i + 1, k + 1)], [N(a, k + 1), N(a, k), N(b, k), N(b, k + 1)], slot)
        if caps[0]: self.flat([at(0, k) for k in range(n)], slot)
        if caps[1]: self.flat([at(len(p) - 1, k) for k in reversed(range(n))], slot)
    def run(self, line, profile, slot, up=(0, 0, 1), closed=False, caps=False):
        """a profile (along up, across) along a line that lies in the plane up stands on; across is way x up"""
        if LEVEL:
            profile = plainer(list(profile), FINE[LEVEL] * .6); line = plainer(list(line) + [line[0]], FINE[LEVEL] * .6)[:-1] if closed else plainer(list(line), FINE[LEVEL] * .6)
            if once(lambda: len(profile) == 2 and math.dist(profile[0], profile[1]) < FINE[LEVEL]): return
        q = np.array(line, float); up = np.array(up, float); N = len(q); segs = N if closed else N - 1; way = unit(np.array([q[(i + 1) % N] - q[i] for i in range(segs)])); side = np.cross(way, up); J = []
        for i in range(N): a = side[(i - 1) % segs if closed else max(0, i - 1)]; b = side[i % segs if closed else min(i, segs - 1)]; J.append((a + b) / max(1 + a @ b, .15))
        for i in range(segs):
            j = (i + 1) % N; round_ = lambda k: (closed or 0 < k < N - 1) and way[(k - 1) % segs] @ way[k % segs] > .86; xa, xb = unit(J[i]) if round_(i) else side[i], unit(J[j]) if round_(j) else side[i]
            for (s0, t0), (s1, t1) in zip(profile[:-1], profile[1:]): l = math.hypot(s1 - s0, t1 - t0) or 1; m = (-(t1 - t0) / l, (s1 - s0) / l); na, nb = unit(up * m[0] + xa * m[1]), unit(up * m[0] + xb * m[1]); self.poly([q[i] + up * s0 + J[i] * t0, q[j] + up * s0 + J[j] * t0, q[j] + up * s1 + J[j] * t1, q[i] + up * s1 + J[i] * t1], [na, nb, nb, na], slot)
        if caps and not closed and len(profile) > 2: self.flat([q[0] + up * s + J[0] * t for s, t in profile][::-1], slot); self.flat([q[-1] + up * s + J[-1] * t for s, t in profile], slot)


# ---------------------------------------------------------------- the parts
def taper(W, H):
    """a tapered square column on a pier of stone, as houses in the craftsman's manner have them"""
    p = Part(); a = .27; top = 1.0
    if LEVEL == 2:
        p.box(-a, a, 0, top, -a, a, 'base', 0, 'yY'); p.box(-a - .045, a + .045, top, top + .07, -a - .045, a + .045, 'sill', 0); b, c, y0, y1 = .20, .13, top + .07, H - .07
        for k in range(4): r = lambda x, z: [(x, z), (-z, x), (-x, -z), (z, -x)][k]; f = lambda s, y, w: (r(s * w, w)[0], y, r(s * w, w)[1]); p.flat([f(-1, y0, b), f(1, y0, b), f(1, y1, c), f(-1, y1, c)], 'trim')
        p.box(-c - .03, c + .03, y1, H, -c - .03, c + .03, 'trim', 0); return p
    p.box(-a, a, 0, top, -a, a, 'base', .004, 'yY'); p.box(-a - .045, a + .045, top, top + .07, -a - .045, a + .045, 'sill', .012)
    b, c, y0, y1 = .185, .125, top + .07, H; p.box(-b - .028, b + .028, y0, y0 + .10, -b - .028, b + .028, 'trim', .005, 'y'); p.box(-b - .012, b + .012, y0 + .10, y0 + .125, -b - .012, b + .012, 'trim', .005, 'y')
    lo, hi = y0 + .125, y1 - .16                                  # the shaft, its corners broken
    for k in range(4):
        r = lambda x, z: [(x, z), (-z, x), (-x, -z), (z, -x)][k]; e = .006; f = lambda s, y, w: (*[r(s * (w - e), w)[0]], y, r(s * (w - e), w)[1]); n = np.array([r(0, 1)[0], (b - c) / (hi - lo), r(0, 1)[1]]); m = np.array([r(1, 0)[0], (b - c) / (hi - lo), r(1, 0)[1]])
        p.poly([f(-1, lo, b), f(1, lo, b), f(1, hi, c), f(-1, hi, c)], [unit(n)] * 4, 'trim'); g = lambda y, w: (r(w, w - e)[0], y, r(w, w - e)[1]); p.poly([f(1, lo, b), g(lo, b), g(hi, c), f(1, hi, c)], [unit(n), unit(m), unit(m), unit(n)], 'trim')
    p.box(-c - .012, c + .012, hi, hi + .03, -c - .012, c + .012, 'trim', .004); p.box(-c - .004, c + .004, hi + .03, hi + .09, -c - .004, c + .004, 'trim', .003, 'yY'); p.box(-c - .034, c + .034, hi + .09, y1, -c - .034, c + .034, 'trim', .005); return p
def round_(W, H):
    """a round column of cast stone: plinth, torus, a shaft that swells a little, neck, echinus, abacus. W: across its foot"""
    p = Part(); r = W / 2; p.box(-r * 1.36, r * 1.36, 0, .085, -r * 1.36, r * 1.36, 'trim', .008, 'y'); t = np.linspace(-80, 80, 5) * math.pi / 180; tor = [(r * 1.13 + r * .20 * math.cos(a), .085 + .045 + .045 * math.sin(a)) for a in t]
    shaft = [(r * (1.0 - .16 * s ** 1.9), .20 + (H - .20 - .27) * s) for s in (0, .4, .72, 1)]; q = r * .84
    p.lathe(tor + [(r * 1.10, .175), (r * 1.10, .19), (r * 1.02, .20)] + shaft[1:] + [(q * 1.10, H - .262), (q * 1.13, H - .25), (q * 1.10, H - .238), (q * 1.0, H - .23), (q * 1.0, H - .165), (q * 1.09, H - .158), (q * 1.09, H - .145)] + [(q * (1.12 + .26 * math.sin(a)), H - .145 + .062 * (1 - math.cos(a))) for a in np.linspace(.2, math.pi / 2, 4)] + [(q * 1.38, H - .07)], 'trim', 20); p.box(-q * 1.46, q * 1.46, H - .07, H, -q * 1.46, q * 1.46, 'trim', .008); return p

def post(W, H):
    """a square porch post of white wood: a pedestal with panels, a slimmer shaft, mouldings below and above"""
    p = Part(); a, b, y1 = .125, .092, .98
    if LEVEL == 2: p.box(-a - .008, a + .008, 0, y1, -a - .008, a + .008, 'trim', 0, 'y'); p.box(-b, b, y1, H - .13, -b, b, 'trim', 0, 'yY'); p.box(-b - .03, b + .03, H - .13, H, -b - .03, b + .03, 'trim', 0); return p
    p.box(-a - .022, a + .022, 0, .11, -a - .022, a + .022, 'trim', .006, 'y'); p.box(-a - .010, a + .010, .11, .135, -a - .010, a + .010, 'trim', .005, 'yY')
    for k in range(4):                                           # four sides, a sunk panel in each
        r = lambda x, y, z: [(x, y, z), (-z, y, x), (-x, y, -z), (z, y, -x)][k]; q = lambda *c: p.flat([r(*v) for v in c], 'trim'); lo, hi, s = .135, y1 - .05, .034; e = .012
        q((-a, lo, a), (a, lo, a), (a, lo + .06, a), (-a, lo + .06, a)); q((-a, hi - .06, a), (a, hi - .06, a), (a, hi, a), (-a, hi, a)); q((-a, lo + .06, a), (-a + s, lo + .06, a), (-a + s, hi - .06, a), (-a, hi - .06, a)); q((a - s, lo + .06, a), (a, lo + .06, a), (a, hi - .06, a), (a - s, hi - .06, a))
        A = [(-a + s, lo + .06, a), (a - s, lo + .06, a), (a - s, hi - .06, a), (-a + s, hi - .06, a)]; B = [(-a + s + e, lo + .06 + e, a - .011), (a - s - e, lo + .06 + e, a - .011), (a - s - e, hi - .06 - e, a - .011), (-a + s + e, hi - .06 - e, a - .011)]
        for i in range(4): q(A[i], A[(i + 1) % 4], B[(i + 1) % 4], B[i])
        q(*B)
    p.box(-a - .010, a + .010, y1 - .05, y1 - .028, -a - .010, a + .010, 'trim', .005, 'yY'); p.box(-a - .026, a + .026, y1 - .028, y1, -a - .026, a + .026, 'trim', .007); p.box(-b - .014, b + .014, y1, y1 + .035, -b - .014, b + .014, 'trim', .006, 'y')
    p.box(-b, b, y1 + .035, H - .15, -b, b, 'trim', .007, 'yY'); p.box(-b - .012, b + .012, H - .15, H - .13, -b - .012, b + .012, 'trim', .005); p.box(-b - .004, b + .004, H - .13, H - .075, -b - .004, b + .004, 'trim', .003, 'yY'); p.box(-b - .020, b + .020, H - .075, H - .048, -b - .020, b + .020, 'trim', .006); p.box(-b - .048, b + .048, H - .048, H, -b - .048, b + .048, 'trim', .006); return p

def jambs(p, W, H, foot=.03):
    """the frame of a door, its stop, its threshold"""
    f = .045; p.box(-W / 2, -W / 2 + f, 0, H, -.09, 0, 'frame', .003, 'xyYz'); p.box(W / 2 - f, W / 2, 0, H, -.09, 0, 'frame', .003, 'XyYz'); p.box(-W / 2 + f, W / 2 - f, H - f, H, -.09, 0, 'frame', .003, 'xXYz'); p.box(-W / 2 + f, W / 2 - f, 0, foot, -.10, .035, 'metal', .006, 'xXyz'); return f, foot + .004
def leaf(p, x0, x1, y0, y1, z, style):
    """stiles, rails and what they hold; z: the face of the leaf"""
    if LEVEL == 2: p.flat([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], 'door'); h = y1 - y0; k = (x0 + x1) / 2; p.flat([(x0 + .115, y1 - .115 - h * .20, z + .003), (x1 - .115, y1 - .115 - h * .20, z + .003), (x1 - .115, y1 - .115, z + .003), (x0 + .115, y1 - .115, z + .003)], 'glass', [(x0 + .115, y1 - .115 - h * .20), (x1 - .115, y1 - .115 - h * .20), (x1 - .115, y1 - .115), (x0 + .115, y1 - .115)]) if style != 'six' else None; return
    s, t = .115, .044; p.flat([(x0, y0, z - .034), (x1, y0, z - .034), (x1, y1, z - .034), (x0, y1, z - .034)], 'door'); mid = (x0 + x1) / 2; L, R = x0 + s, x1 - s; hold = lambda a, b: p.box(L, R, a, b, z - t, z, 'door', .003, 'xXz')
    p.box(x0, L, y0, y1, z - t, z, 'door', .003, 'z'); p.box(R, x1, y0, y1, z - t, z, 'door', .003, 'z'); h = y1 - y0; low = z - .013; bead = lambda a, b, c, d: None if LEVEL else p.run([(a, c, z - .013), (b, c, z - .013), (b, d, z - .013), (a, d, z - .013)], [(.0125, 0), (.009, -.007), (0, -.012)], 'door', closed=True)
    if style == 'six':
        rails = [y0, y0 + .235, y0 + .235 + h * .27, y0 + .235 + h * .27 + .16, y1 - .115 - h * .11 - .115, y1 - .115 - h * .11, y1 - .115, y1]
        for i in (0, 2, 4, 6): hold(rails[i], rails[i + 1])
        for a, b in ((rails[1], rails[2]), (rails[3], rails[4]), (rails[5], rails[6])):
            p.box(mid - .05, mid + .05, a, b, z - t, z, 'door', .003, 'yYz')
            for c, d in ((L, mid - .05), (mid + .05, R)): p.raised(c, d, a, b, low, z - .003, .042, 'door'); bead(c, d, a, b)
    else:                                                         # the craftsman's door: lights above a shelf, two long panels
        a, b, c = y0 + .24, y1 - .115 - h * .20 - .13, y1 - .115 - h * .20; hold(y0, a); hold(b, c); hold(y1 - .115, y1); p.box(mid - .055, mid + .055, a, b, z - t, z, 'door', .003, 'yYz')
        for d, e in ((L, mid - .055), (mid + .055, R)): p.flat([(d, a, low), (e, a, low), (e, b, low), (d, b, low)], 'door'); bead(d, e, a, b)
        p.box(x0 + .03, x1 - .03, c - .035, c - .008, z, z + .032, 'door', .004, 'z')
        for i in range(7): u = L + (R - L) * (i + .5) / 7; p.box(u - .021, u + .021, c - .062, c - .035, z, z + .020, 'door', .002, 'zY')
        for i in (1, 2): u = L + (R - L) * i / 3; p.box(u - .014, u + .014, c, y1 - .115, z - .035, z - .004, 'door', .003, 'yYz')
        p.flat([(L, c, z - .022), (R, c, z - .022), (R, y1 - .115, z - .022), (L, y1 - .115, z - .022)], 'glass', [(L, c), (R, c), (R, y1 - .115), (L, y1 - .115)])
    k = x1 - .062; y = y0 + .95; p.box(k - .022, k + .022, y - .13, y + .11, z, z + .008, 'brass', .003, 'z'); p.lathe([(.014, 0), (.014, .03)], 'brass', 10, k, 0) if False else None
    p.run([(k, y + .05, z + .006), (k, y + .05, z + .046), (k, y + .035, z + .056), (k, y - .07, z + .056), (k, y - .085, z + .046), (k, y - .085, z + .006)], [(-.007, -.007), (-.007, .007), (.007, .007), (.007, -.007), (-.007, -.007)], 'brass', (1, 0, 0)); ring = [(k + .023 * math.cos(a), y + .17 + .023 * math.sin(a)) for a in np.arange(12) * math.pi / 6]; p.flat([(a, b, z + .016) for a, b in ring], 'brass'); p.run([(a, b, z) for a, b in ring], [(0, 0), (.016, 0)], 'brass', closed=True)
def door(W, H): p = Part(); f, y = jambs(p, W, H); leaf(p, -W / 2 + f + .003, W / 2 - f - .003, y, H - f - .003, -.035, 'craft'); return p
def door6(W, H): p = Part(); f, y = jambs(p, W, H); leaf(p, -W / 2 + f + .003, W / 2 - f - .003, y, H - f - .003, -.035, 'six'); return p
def entry(W, H):
    """a door between two side lights: panes above, a panel below"""
    p = Part(); f, y = jambs(p, W, H); w = .94 / 2; leaf(p, -w, w, y, H - f - .003, -.035, 'six')
    for s in (-1, 1):
        a, b = sorted((s * (w + .004), s * (w + .07))); p.box(a, b, y, H - f, -.09, -.004, 'frame', .003, 'yYz'); c, d = sorted((s * (w + .07), s * (W / 2 - f))); z = -.03; t = .062; p.box(c, c + t, y, H - f, z - .04, z, 'frame', .003, 'yYz'); p.box(d - t, d, y, H - f, z - .04, z, 'frame', .003, 'yYz')
        for u, v in ((y, y + .20), (y + .62, y + .75), (H - f - .10, H - f)): p.box(c + t, d - t, u, v, z - .04, z, 'frame', .003, 'xXz')
        p.flat([(c, y, z - .034), (d, y, z - .034), (d, H - f, z - .034), (c, H - f, z - .034)], 'frame'); p.raised(c + t, d - t, y + .20, y + .62, z - .012, z - .002, .035, 'frame'); u, v = y + .75, H - f - .10; p.flat([(c + t, u, z - .02), (d - t, u, z - .02), (d - t, v, z - .02), (c + t, v, z - .02)], 'glass', [(c + t, u), (d - t, u), (d - t, v), (c + t, v)])
        for i in (1, 2, 3): k = u + (v - u) * i / 4; p.box(c + t, d - t, k - .010, k + .010, z - .022, z - .006, 'frame', .003, 'xXz')
    return p
def garage_(n, lights=False):
    """a door of four sections with raised panels; the joints between them are open to the shade"""
    def make(W, H):
        p = Part(); g = .006; h = H / 4; s = .055; c = (W - s * 2 - .05 * (n - 1)) / n
        if LEVEL:                                                 # its joints and panels are drawn by rule (dRule): only its surface, with corners enough for the shade
            m = (0, 4, 2)[LEVEL]
            for r in range(m):
                for i in range(m): q = [(-W / 2 + W * (i + a) / m, H * (r + b) / m) for a, b in ((0, 0), (1, 0), (1, 1), (0, 1))]; p.flat([(*v, -.004) for v in q], 'garage', q)
            return p
        for r in range(4):
            a, b = r * h + (g / 2 if r else .012), (r + 1) * h - g / 2; z = -.004; p.flat([(-W / 2, r * h, z - .02), (W / 2, r * h, z - .02), (W / 2, (r + 1) * h, z - .02), (-W / 2, (r + 1) * h, z - .02)], 'dark'); rails = ((a, a + .06), (b - .06, b)); xs = [-W / 2 + s + i * (c + .05) for i in range(n)]
            for u, v in rails: p.box(-W / 2, W / 2, u, v, z - .04, z, 'garage', .004, 'xXz')
            for x0, x1 in [(-W / 2, xs[0])] + [(xs[i] + c, xs[i + 1]) for i in range(n - 1)] + [(xs[-1] + c, W / 2)]: p.box(x0, x1, a + .06, b - .06, z - .04, z, 'garage', .003, 'yYz')
            for x in xs:
                if lights and r == 3: y0, y1 = a + .075, b - .075; p.run([(x, a + .06, z - .004), (x + c, a + .06, z - .004), (x + c, b - .06, z - .004), (x, b - .06, z - .004)], [(.002, 0), (.002, -.022), (-.012, -.024)], 'garage', closed=True); p.flat([(x, a + .06, z - .014), (x + c, a + .06, z - .014), (x + c, b - .06, z - .014), (x, b - .06, z - .014)], 'glass', [(x, y0), (x + c, y0), (x + c, y1), (x, y1)])
                else: p.raised(x, x + c, a + .06, b - .06, z - .011, z - .002, .030, 'garage')
        k = H * .42; p.box(-.055, .055, k, k + .02, .0, .03, 'iron', .004) ; p.box(-W / 2, W / 2, 0, .012, -.045, .002, 'dark', 0, 'xXy'); return p
    return make
def shutter(W, H):
    p = Part(); a, t = W / 2, .035; s = .05; p.box(-a, -a + s, 0, H, 0, t, 'shutter', .004, 'z'); p.box(a - s, a, 0, H, 0, t, 'shutter', .004, 'z'); y = [0, .09, H * .5 - .035, H * .5 + .035, H - .07, H]
    for i in (0, 2, 4): p.box(-a + s, a - s, y[i], y[i + 1], 0, t, 'shutter', .003, 'xXz')
    for u, v in ((y[1], y[2]), (y[3], y[4])): p.raised(-a + s, a - s, u, v, t - .016, t - .004, .032, 'shutter')
    return p
def louver(W, H):
    p = Part(); a, t = W / 2, .035; s = .045; p.box(-a, -a + s, 0, H, 0, t, 'shutter', .004, 'z'); p.box(a - s, a, 0, H, 0, t, 'shutter', .004, 'z'); y = [0, .08, H * .5 - .03, H * .5 + .03, H - .06, H]
    for i in (0, 2, 4): p.box(-a + s, a - s, y[i], y[i + 1], 0, t, 'shutter', .003, 'xXz')
    for u, v in ((y[1], y[2]), (y[3], y[4])):
        n = 13
        if LEVEL == 2: m = unit(np.array([0, .02, (v - u) / n])); p.poly([(-a + s, u, t - .014), (a - s, u, t - .014), (a - s, v, t - .014), (-a + s, v, t - .014)], [m] * 4, 'shutter'); continue
        for i in range(n):
            q = u + (v - u) * i / n; d = (v - u) / n; p.flat([(-a + s, q, t - .004), (a - s, q, t - .004), (a - s, q + d, t - .024), (-a + s, q + d, t - .024)], 'shutter')
            if not LEVEL: p.flat([(-a + s, q, t - .024), (a - s, q, t - .024), (a - s, q, t - .004), (-a + s, q, t - .004)], 'shutter')
    return p
def batten(W, H):
    p = Part(); n = 3; w = W / n
    for i in range(n): p.box(-W / 2 + i * w + .002, -W / 2 + (i + 1) * w - .002, 0, H, 0, .022, 'shutter', .004, 'z')
    for y in (H * .14, H * .86): p.box(-W / 2 + .015, W / 2 - .015, y - .045, y + .045, .022, .042, 'shutter', .004, 'z')
    return p
def bracket(W, H):
    """the end of a beam under a gable's edge"""
    p = Part(); w = .05; line = [(0, 0), (.30, .055), (.30, .15), (0, .15)]; e = .004
    for s in (-1, 1): p.flat([(s * w, y, z) for z, y in (line if s < 0 else line[::-1])][::-1], 'trim')
    for (z0, y0), (z1, y1) in zip(line[:-1], line[1:]): p.flat([(w, y0, z0), (-w, y0, z0), (-w, y1, z1), (w, y1, z1)][::-1], 'trim')
    return p
def knee(W, H):
    """a brace: a leg on the wall, an arm under the eave, a curved strut between"""
    p = Part(); w = .045; p.box(-w, w, 0, .62, 0, .09, 'trim', .004, 'z'); p.box(-w, w, .53, .62, .09, .56, 'trim', .004, 'z'); q = [(0, .07 + .0, .06)]; t = np.linspace(0, 1, 8); c = [(0, .10 + .43 * s - .05 * math.sin(s * math.pi), .09 + .40 * s + .05 * math.sin(s * math.pi)) for s in t]; p.run(c, [(-w * .8, -.035), (-w * .8, .035), (w * .8, .035), (w * .8, -.035), (-w * .8, -.035)], 'trim', (1, 0, 0)); return p
def lantern(W, H):
    """a coach lantern on its arm; the middle of its body at the origin"""
    p = Part(); p.box(-.055, .055, -.16, .13, 0, .018, 'iron', .005, 'z'); z = .135; p.run([(0, .08, .018), (0, .115, .05), (0, .135, .095), (0, .13, z)], [(-.009, -.009), (-.009, .009), (.009, .009), (.009, -.009), (-.009, -.009)], 'iron', (1, 0, 0)); a, b, y0, y1 = .052, .078, -.145, .075
    for x, d in ((-1, -1), (1, -1), (1, 1), (-1, 1)): p.run([(x * a, y0, z + d * a), (x * b, y1, z + d * b)], [(-.006, -.006), (-.006, .006), (.006, .006), (.006, -.006), (-.006, -.006)], 'iron', (x * d, 0, 0) if False else (1, 0, 0))
    q = lambda r, y: [(-r, y, z + r), (r, y, z + r), (r, y, z - r), (-r, y, z - r)]; lo, hi = q(a * .94, y0), q(b * .94, y1)
    for i in range(4): j = (i + 1) % 4; p.flat([lo[i], lo[j], hi[j], hi[i]], 'lamp')
    p.box(-a - .01, a + .01, y0 - .018, y0, z - a - .01, z + a + .01, 'iron', .004); p.box(-b - .012, b + .012, y1, y1 + .012, z - b - .012, z + b + .012, 'iron', .003); top, up = q(b + .008, y1 + .012), q(.018, y1 + .085)
    for i in range(4): j = (i + 1) % 4; p.flat([top[i], top[j], up[j], up[i]], 'iron')
    p.lathe([(.018, y1 + .085), (.014, y1 + .10), (.020, y1 + .112), (.012, y1 + .128), (.001, y1 + .135)], 'iron', 10, 0, z); p.lathe([(.001, y0 - .05), (.012, y0 - .04), (.012, y0 - .03), (.022, y0 - .018)], 'iron', 10, 0, z); return p
def letter(W, H):
    """the letter box at the kerb: a barrel of sheet on a post; its door looks along z, the flag on its right"""
    p = Part(); p.box(-.05, .05, 0, 1.03, -.05, .05, 'letter', .006, 'y'); p.box(-.075, .075, 1.03, 1.055, -.21, .20, 'letter', .004); a, l, y = .085, .24, 1.055; n = 14; arc = [(a, y), (a, y + .115)] + [(a * math.cos(t), y + .115 + a * math.sin(t)) for t in np.linspace(0, math.pi, n)[1:-1]] + [(-a, y + .115), (-a, y)]
    p.run([(x, h, -l) for x, h in arc], [(0, 0), (2 * l, 0)], 'letter'); p.flat([(x, h, -l) for x, h in arc][::-1], 'letter'); grown = [((abs(x) + .006) * np.sign(x) if abs(x) > .01 else x, h + (.006 if h > y + .1 else 0)) for x, h in arc]; p.flat([(x, h, l + .012) for x, h in grown], 'letter'); p.run([(x, h, l - .012) for x, h in grown], [(0, 0), (.024, 0)], 'letter'); p.box(-.018, .018, y + .13, y + .145, l + .012, l + .032, 'letter', .003, 'z')
    p.box(a + .004, a + .010, y + .06, y + .235, .06, .085, 'door', .001); p.box(a + .004, a + .010, y + .175, y + .235, .085, .15, 'door', .001); return p
def vent(W, H):
    """a pipe through the roof with its lead"""
    p = Part(); p.lathe([(.10, -.12), (.085, .0), (.058, .05), (.05, .055), (.05, .36), (.041, .36), (.041, .30)], 'metal', 12); p.lathe([(.040, .33), (.001, .33)], 'dark', 12); return p
def flue(W, H):
    p = Part(); p.lathe([(.30, -.30), (.21, .02), (.155, .10), (.15, .12), (.15, .62), (.18, .63), (.18, .70), (.15, .71)], 'metal', 16); p.lathe([(.148, .70), (.10, .72), (.10, .76)], 'dark', 16); p.lathe([(.10, .76), (.215, .77), (.215, .79), (.06, .86), (.001, .865)], 'metal', 16); return p
def boxvent(W, H): p = Part(); p.box(-.22, .22, -.08, .10, -.22, .22, 'iron', .012, 'y'); p.box(-.27, .27, -.10, -.03, -.27, .27, 'iron', .006, 'y'); return p
def gablevent(W, H):
    p = Part(); a = W / 2; s = .06; p.run([(-a, 0, 0), (a, 0, 0), (a, H, 0), (-a, H, 0)], [(0, 0), (.03, 0), (.03, -s), (.0, -s)], 'trim', closed=True); n = 9
    if LEVEL == 2: m = unit(np.array([0, .036, .07])); p.poly([(-a + s, s, .006), (a - s, s, .006), (a - s, H - s, .006), (-a + s, H - s, .006)], [m] * 4, 'trim'); return p
    for i in range(n): q = s + (H - 2 * s) * i / n; d = (H - 2 * s) / n; p.flat([(-a + s, q, .024), (a - s, q, .024), (a - s, q + d, -.012), (-a + s, q + d, -.012)], 'trim'); p.flat([(-a + s, q, -.012), (a - s, q, -.012), (a - s, q, .024), (-a + s, q, .024)], 'dark')
    return p

PARTS = dict(post=(post, .25, 2.4, 0), taper=(taper, .6, 2.9, 0), round=(round_, .36, 4.0, 0), door=(door, .96, 2.06, 0), door6=(door6, .96, 2.06, 0), entry=(entry, 1.86, 2.12, 0), garage=(garage_(4), 2.6, 2.13, 0), garage8=(garage_(8), 4.88, 2.13, 0), garagelit=(garage_(4, True), 2.6, 2.13, 0), shutter=(shutter, .38, 1.5, 1), louver=(louver, .38, 1.5, 1), batten=(batten, .38, 1.5, 1), bracket=(bracket, .1, .15, 1), knee=(knee, .1, .62, 1), lantern=(lantern, .16, .3, 1), letter=(letter, .2, 1.3, 2), vent=(vent, .1, .36, 0), flue=(flue, .3, .86, 0), boxvent=(boxvent, .5, .2, 0), gablevent=(gablevent, .45, .75, 1))


def openness(V, N, M, F, wall):
    """how much of the light round it each corner sees, asked a little way in from the corner itself: a corner of a sunk panel sees a quarter of the sky, its panel nearly all of it"""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    tree = BVHTree.FromPolygons(V.tolist(), F.tolist()); k = 56; i = np.arange(k); a, r = i * 2.39996323, np.sqrt((i + .5) / k); fan = np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1); far = .7; d = M - V; l = np.linalg.norm(d, axis=1, keepdims=True); P = V + d * np.minimum(.4, .03 / np.maximum(l, 1e-6)) + N * .0015; out = np.empty(len(V)); kept = {}
    for j in range(len(V)):
        n = N[j]; key = tuple(np.round(np.concatenate([P[j] * 500, n * 20])).astype(int)); got = kept.get(key)
        if got is None:
            t = np.cross([0, 1., 0] if abs(n[1]) < .9 else [1., 0, 0], n); t /= np.linalg.norm(t); b = np.cross(n, t); lost = 0.; o = Vector(P[j])
            for q in fan @ np.stack([t, b, n]):
                hit = tree.ray_cast(o, Vector(q), far); s = hit[3] if hit[0] is not None else None; z = None if not wall else (-(P[j][2] + .002) / q[2] if wall == 1 and q[2] < -1e-3 else -P[j][1] / q[1] if wall == 2 and q[1] < -1e-3 else None)
                lost += (1 - s / far) ** .8 if s is not None and (z is None or s < z) else .55 * max(0, 1 - z / far) if z is not None and z > 0 else 0
            got = kept[key] = 1 - lost / k
        out[j] = got
    return out.clip(.12, 1)


head, blob = {}, []; size = 0
for name, (make, W, H, wall) in PARTS.items():
  for LEVEL in (0, 1, 2):
    said, again = [], None; p = make(W, H); again = iter(said); pw = make(W + .5, H); again = iter(said); ph = make(W, H + .5); again = None; V, VW, VH = (np.array(q.v) for q in (p, pw, ph)); assert len(V) == len(VW) == len(VH), name; dW, dH = (VW - V) / .5, (VH - V) / .5; N = unit(np.array(p.n)); F = np.array(p.f, np.int64); slot = np.array(p.s); aux = np.array(p.a, float); auxW, auxH = (np.array(pw.a, float) - aux) / .5, (np.array(ph.a, float) - aux) / .5
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); wrong = (n * N[F].sum(1)).sum(1) < -1e-12; F[wrong] = F[wrong][:, ::-1]; F = F[np.linalg.norm(n, axis=1) > 1e-10]   # whatever way it was written, it looks the way its normal says
    mid = np.array([m if m is not None else v for m, v in zip(p.m, p.v)], float); seen = openness(V, N, mid, F, wall); key = np.concatenate([np.round(V * 1e4), np.round(dW * 4096), np.round(dH * 4096), np.round(N * 100), slot[:, None], np.round(aux * 1e3)], 1); _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True); back = back.ravel(); sees = np.zeros(len(first)); np.add.at(sees, back, seen); sees /= np.bincount(back); F = back[F]
    q = lambda a, k: np.round(a[first] * k).astype(np.int16); cols = np.concatenate([q(V, 5e3), q(dW, 16384), q(dH, 16384), np.round(N[first] * 32767).astype(np.int16), slot[first][:, None].astype(np.int16), np.round(sees * 255).astype(np.int16)[:, None], q(aux, 5e3), q(auxW, 16384), q(auxH, 16384)], 1)
    if not LEVEL: head[name] = dict(W=W, H=H, lo=V.min(0).round(4).tolist(), hi=V.max(0).round(4).tolist(), levels=[])
    head[name]['levels'].append(dict(at=size, corners=len(first), triangles=len(F))); raw = cols.astype('<i2').tobytes() + F.astype('<u2').tobytes(); raw += b'\0' * (-len(raw) % 4); blob.append(raw); size += len(raw); print('LOG', name, LEVEL, len(first), 'corners', len(F), 'triangles, turned', int(wrong.sum()), 'open', round(float(sees.mean()), 2), flush=True)
    if SHOW and not LEVEL:
        import bpy, mathutils
        bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = 8; sc.world = bpy.data.worlds.new('w'); turn = lambda q: np.stack([q[:, 0], -q[:, 2], q[:, 1]], 1); V, N = turn(V), turn(N); me = bpy.data.meshes.new(name); me.from_pydata(V.tolist(), [], np.array(p.f).tolist()); me.update(); sc.collection.objects.link(bpy.data.objects.new(name, me)); colours = {'glass': (.05, .06, .07), 'dark': (.01, .01, .01), 'iron': (.02, .02, .02), 'letter': (.015, .015, .016), 'brass': (.5, .35, .14), 'metal': (.4, .4, .41), 'door': (.10, .014, .012), 'base': (.20, .17, .16), 'shutter': (.03, .032, .036), 'lamp': (.8, .7, .5)}; names = list(SLOT); me.materials.clear()
        for s in names: m = bpy.data.materials.new(s); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*colours.get(s, (.72, .70, .64)), 1); b.inputs['Roughness'].default_value = .4; me.materials.append(m)
        F0 = np.array([t.vertices[:] for t in me.polygons]); me.polygons.foreach_set('material_index', slot[F0[:, 0]].astype(np.int32)); me.polygons.foreach_set('use_smooth', np.ones(len(F0), bool)); me.normals_split_custom_set_from_vertices(N.tolist())
        lo, hi = V.min(0), V.max(0); c = mathutils.Vector((lo + hi) / 2); r = float(np.linalg.norm(hi - lo)) * .62; w = sc.world; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .68, .9, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .55
        s = bpy.data.lights.new('s', 'SUN'); s.energy = 4.; s.angle = .01; so = bpy.data.objects.new('s', s); so.rotation_euler = mathutils.Vector((-.62, -.55, .62)).to_track_quat('Z', 'Y').to_euler(); sc.collection.objects.link(so); cam = bpy.data.cameras.new('c'); cam.angle = math.radians(26); co = bpy.data.objects.new('c', cam); d = mathutils.Vector((.52, -.92, .30)).normalized(); co.location = c + d * r / math.tan(math.radians(13)); co.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); sc.collection.objects.link(co); sc.camera = co
        sc.render.resolution_x = sc.render.resolution_y = 560; sc.cycles.samples = 40; sc.cycles.use_denoising = True; sc.view_settings.view_transform = 'Standard'; sc.render.filepath = os.path.join(WORK, name + '.png'); sc.render.image_settings.file_format = 'PNG'; bpy.ops.render.render(write_still=True)
text = json.dumps(dict(v=2, stride=20, parts=head), separators=(',', ':')).encode(); text += b' ' * (-(len(text) + 4) % 4); out = os.path.join(ROOT, 'public', 'finish', 'doorstep', 'kit.bin'); os.makedirs(os.path.dirname(out), exist_ok=True); open(out, 'wb').write(struct.pack('<I', len(text)) + text + b''.join(blob)); print('LOG kit.bin', os.path.getsize(out), 'bytes', len(head), 'parts', sum(h['levels'][0]['triangles'] for h in head.values()), 'triangles', flush=True)
