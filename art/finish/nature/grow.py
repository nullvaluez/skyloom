"""NATURE: how a tree grows. Plain numpy, metres, y up, the foot at the origin.

A tree is limbs (paths with a radius) and sprays (sprays.py) that sit on real twigs, inside an
outline with shoulders and hollows. Nothing here is a ball of leaves.
"""
import numpy as np

GA = np.pi * (3 - np.sqrt(5))


def unit(v):
    return v / max(1e-9, np.linalg.norm(v))


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Tree:
    def __init__(self, seed, H, R, base):
        self.rng = np.random.default_rng(seed)
        self.H, self.R, self.base = H, R, base
        self.limbs, self.sprays = [], []
        k = self.rng.uniform(0, 2 * np.pi, 8)
        a = self.rng.uniform(.5, 1, 8)
        self.noise = lambda az, h: (a[0] * np.sin(2 * az + k[0] + 3 * h) + a[1] * np.sin(3 * az + k[1] - 4 * h) + a[2] * np.sin(5 * az + k[2] + 7 * h) * .7 + a[3] * np.sin(az + k[3] + 9 * h) * .8) / 2.6

    def r(self, a, b):
        return self.rng.uniform(a, b)

    def side(self, az):
        return np.array([np.cos(az), 0, np.sin(az)])

    # ------------------------------------------------------------ outline
    profile = staticmethod(lambda h: np.sin(np.pi * np.clip(h, 0, 1) ** .7) ** .6)
    rag = .16

    def outline(self, p):
        """Radius of the crown at the height and bearing of p."""
        h = (p[1] / self.H - self.base) / (1 - self.base)
        if h <= 0 or h >= 1:
            return 0.
        return self.R * float(self.profile(h)) * (1 + self.rag * self.noise(np.arctan2(p[2], p[0]), h))

    def inside(self, p, k=1.):
        return np.hypot(p[0], p[2]) < self.outline(p) * k

    def reach(self, p, d, k=1., most=30.):
        """How far one can go from p along d before leaving the crown; p may still be under it."""
        been = False
        for t in np.arange(.25, most, .25):
            if self.inside(p + d * t, k):
                been = True
            elif been or t > self.H * .4:
                return t if been and t > .3 else 0.
        return most

    # ------------------------------------------------------------ wood
    def limb(self, p, d, length, r0, r1, level, up=0., wander=.08, n=None, sag=0.):
        n = n or max(3, int(length / (1.1 if level else 1.6)) + 2)
        d = unit(d)
        pts = [np.asarray(p, float)]
        for i in range(n - 1):
            d = unit(d + self.rng.normal(0, wander, 3) + np.array([0, (up - sag * (1 - i / n)) / n, 0]))
            pts.append(pts[-1] + d * length / (n - 1))
        pts = np.array(pts)
        rad = r0 + (r1 - r0) * np.linspace(0, 1, n) ** .8
        self.limbs.append((pts, rad, level))
        return pts, rad

    @staticmethod
    def on(path, t):
        pts, rad = path
        x = t * (len(pts) - 1)
        i = min(len(pts) - 2, int(x))
        return pts[i] + (pts[i + 1] - pts[i]) * (x - i), unit(pts[i + 1] - pts[i]), rad[i] + (rad[i + 1] - rad[i]) * (x - i)

    def spray(self, p, d, face, size, cell, droop=.12, wide=1., inner=0):
        self.sprays.append(dict(p=np.asarray(p, float), d=unit(d), f=unit(face), s=size, cell=cell, droop=droop, wide=wide, inner=inner))

    def leaves(self, p, d, size, cell, droop=.12, lift=.30, out=.35, wide=1.):
        """A spray off a twig: on its way out, turned to the light, no two alike."""
        o = np.array([p[0], (p[1] - self.H * (self.base + .35 * (1 - self.base))) * .8, p[2]])
        o = unit(o) if np.linalg.norm(o) > .3 else np.array([0, 1., 0])
        g = unit(d + o * out + np.array([0, lift, 0]) + self.rng.normal(0, .30, 3))
        f = unit(o * .75 + np.array([0, .75, 0]) + self.rng.normal(0, .42, 3))
        f = f - g * (f @ g)
        if np.linalg.norm(f) < .1:
            f = np.cross(g, [1, 0, 0.1])
        s = size * self.r(.80, 1.18)
        self.spray(p - g * s * .30, g, f, s, cell, droop, wide)


def broad(seed, H, R, base=.2, fork=.42, leaders=4, limbs=9, laterals=1.25, size=2.0, cell='oak', every=.95, trunk=.021, rise=.55, up=.55,
          rag=.16, profile=None, droop=.12, lean=.03, hang=0., lift=.30, wide=1., short=.46, bark='oak'):
    """A trunk that dissolves into limbs: oak, maple, beech, birch, plane, gum."""
    t = Tree(seed, H, R, base)
    t.bark = bark
    t.rag = rag
    if profile:
        t.profile = profile
    r0 = H * trunk
    foot = t.limb([0, -.4, 0], [t.r(-lean, lean), 1, t.r(-lean, lean)], H * fork + .4, r0 * 1.12, r0 * .74, 0, wander=.035, n=6)
    top, d, _ = t.on(foot, 1.)
    main = []
    for i in range(leaders):
        az = i * 2 * np.pi / leaders + t.r(-.5, .5)
        e = t.r(.9, 1.35) if i else 1.45
        g = unit(t.side(az) * np.cos(e) + [0, np.sin(e), 0])
        L = min(t.reach(top, g, .93), H * .7)
        if L > 1.:
            main.append((t.limb(top, g, L, r0 * .56, r0 * .13, 1, up=.35, wander=.075), 1.))
    for i in range(limbs):
        q = (i + t.r(0, .8)) / limbs
        host = foot if q < .45 else main[int(t.r(0, len(main)))][0]
        at = np.clip(base / fork + (1 - base / fork) * q / .45, .3, .97) if q < .45 else t.r(.10, .60)
        p, d, r = t.on(host, at)
        az = i * GA + t.r(-.35, .35)
        e = rise * t.r(.55, 1.35) * (.75 + .5 * q)
        g = unit(t.side(az) * np.cos(e) + [0, np.sin(e), 0] + d * .25)
        L = t.reach(p, g, .97)
        if L > 1.2:
            main.append((t.limb(p, g, L, min(r * .62, r0 * .34), r0 * .07, 1, up=up, wander=.10, sag=hang * .4), .8))
    twigs = []
    for path, k in main:
        L = np.linalg.norm(np.diff(path[0], axis=0), axis=1).sum()
        s, side = t.r(.18, .30) * L, t.rng.choice([-1, 1])
        while s < L * .97:
            p, d, r = t.on(path, s / L)
            s += laterals * t.r(.7, 1.35)
            side = -side
            a = unit(np.cross(d, [0, 1, 0]) + 1e-6) * side
            g = unit(d * t.r(.35, .8) + a * t.r(.6, 1.) + [0, t.r(-.15, .55), 0])
            l = min(t.reach(p, g, 1.02), L * short * t.r(.6, 1.2) * (1.15 - .5 * s / L) + .7)
            if l < .6:
                continue
            twigs.append((t.limb(p, g, l, max(.02, r * .45), .012, 2, up=.35 - hang, wander=.12), l))
        twigs.append(((path[0][-3:], path[1][-3:]), L * .28))
    for path, l in twigs:
        n = max(1, int(round(l / every + .35)))
        for j in range(n):
            p, d, _ = t.on(path, 1. if j == n - 1 else .25 + .75 * (j + t.r(.1, .9)) / n)
            t.leaves(p, d, size, cell, droop, lift - hang, wide=wide)
    return t


def spired(seed, H, R, base=.08, whorl=.62, each=5.4, cell='spruce', trunk=.0125, pitch=(-.42, .55), tips=.35, size=2.1, rag=.12, power=.86, droop=.16, gaps=.04, wide=.92, bark='oak'):
    """One stem to the top, branches in whorls: spruce, fir, Douglas fir."""
    t = Tree(seed, H, R, base)
    t.bark = bark
    r0 = H * trunk
    stem = t.limb([0, -.4, 0], [t.r(-.01, .01), 1, t.r(-.01, .01)], H * .985 + .4, r0 * 1.15, .02, 0, wander=.006, n=11)
    y, i = H * base + .4, 0
    while y < H * .975:
        h = (y / H - base) / (1 - base)
        full = R * ((1 - h) ** power * .97 + .05) * ss(-.12, .16, h)
        n = max(3, int(round(each * (1.05 - .35 * h) + t.r(-.6, .6))))
        ph = i * 1.1 + t.r(0, .5)
        for j in range(n):
            if t.rng.random() < gaps:
                continue
            az = ph + (j + t.r(-.22, .22)) / n * 2 * np.pi
            L = full * t.r(1 - rag * 1.7, 1 + rag) * (1 + rag * t.noise(az, h) * .8)
            e = pitch[0] + (pitch[1] - pitch[0]) * h ** .8 + t.r(-.08, .08)
            o = t.side(az)
            g = o * np.cos(e) + np.array([0, np.sin(e), 0])
            p = np.array([o[0] * r0 * (1 - h) * .6, y + t.r(-.5, .5) * whorl * .7, o[2] * r0 * (1 - h) * .6])
            up = np.array([0, 1., 0])
            if L > size * 1.25:  # a long branch: bare wood inside, fronds along its outer half
                path = t.limb(p, g, L * .72, .035 + .012 * L, .012, 2, up=tips, wander=.03, n=4)
                q, d, _ = t.on(path, 1.)
                a = unit(np.cross(d, up))
                t.spray(q - d * size * .42, d + up * .10, up + a * t.r(-.3, .3), size * t.r(.9, 1.1), cell, droop, wide)
                t.spray(q - d * size * .50, d - up * .16, a + up * t.r(-.2, .2), size * t.r(.9, 1.1), cell, droop, wide * .74, 1)
                for side in (-1, 1):
                    q, d, _ = t.on(path, t.r(.38, .62))
                    s = min(size, L * .55) * t.r(.85, 1.1)
                    t.spray(q - d * .1, d * .8 + a * side * .75 - up * .06, up + a * side * t.r(-.1, .45), s, cell, droop, wide)
                    t.spray(q - d * .1, d * .8 + a * side * .75 - up * .25, a * side * .7 - d * .6, s, cell, droop, wide * .7, 1)
            else:
                a = np.array([-o[2], 0, o[0]])
                t.spray(p, g, up * np.cos(e) - o * np.sin(e) + a * t.r(-.40, .40), max(.55, L * 1.06), cell, droop, wide * (1.1 if L < 1. else 1.))
                t.spray(p, g - up * .14, a + up * t.r(-.2, .2), max(.55, L * 1.02), cell, droop, wide * .72, 1)
        y += whorl * (1.12 - .50 * h) * t.r(.85, 1.15)
        i += 1
    for j in range(3):
        a = j * 2.1
        t.spray([0, H * .945, 0], [0, 1, 0], [np.cos(a), .1, np.sin(a)], H * .062, cell, 0, .55)
    return t


def pine(seed, H, R, base=.42, limbs=17, cell='pine', size=1.55, trunk=.0145, flat=.35, bark='pine', rag=.22):
    """A bare warm trunk, a few crooked limbs, needles in clouds at their ends."""
    t = Tree(seed, H, R, base)
    t.bark = bark
    t.rag = rag
    t.profile = lambda h: (np.clip(h / .22, 0, 1) ** .6) * (1 - np.clip(h, 0, 1) ** (2.2 + 2 * flat)) ** .62
    r0 = H * trunk
    stem = t.limb([0, -.4, 0], [t.r(-.02, .02), 1, t.r(-.02, .02)], H * .95 + .4, r0 * 1.1, r0 * .16, 0, wander=.03, n=11)
    twigs = []
    for i in range(limbs):
        h = (i + .5) / limbs
        p, d, r = t.on(stem, np.clip(base + (1 - base) * h * .98, 0, .985))
        o = t.side(i * GA + t.r(-.3, .3))
        e = -.10 + .95 * h ** 1.4 + t.r(-.12, .16)
        g = o * np.cos(e) + np.array([0, np.sin(e), 0])
        L = max(.8, t.reach(p + g * .1, g, 1.) * t.r(.82, 1.05))
        path = t.limb(p, g, L, max(.03, r * .42), .025, 1, up=.55, wander=.10)
        twigs.append((path, L, h))
        for j in range(int(L / .95)):
            q, dd, rr = t.on(path, .32 + .62 * (j + t.r(0, .6)) / max(1, int(L / .95)))
            a = unit(np.cross(dd, [0, 1, 0])) * (1 if j % 2 else -1)
            l = L * t.r(.22, .40) + .3
            twigs.append((t.limb(q, dd * .6 + a * .8 + [0, .25, 0], l, rr * .5, .012, 2, up=.6, wander=.10), l, h))
    for path, L, h in twigs:
        for j in range(max(2, int(round(L / .75)))):
            p, d, _ = t.on(path, 1. if j == 0 else t.r(.58, .98))
            g = unit(d * .7 + [0, .62, 0] + t.rng.normal(0, .34, 3))
            f = unit(np.array([0, 1., 0]) * .8 + t.side(t.r(0, 6.28)) * .8)
            s = size * t.r(.82, 1.15)
            t.spray(p - g * s * .30, g, f, s, cell, -.05)
    return t


def plume(seed, H, R, base=.03, cell='juniper', size=1.5, count=150, profile=None, rag=.12, stems=1, splay=.42, trunk=.02, bark='oak', crown=.9):
    """Upright sprays close to the stem: cypress, poplar in leaf, juniper, bushes."""
    t = Tree(seed, H, R, base)
    t.bark = bark
    t.rag = rag
    if profile:
        t.profile = profile
    r0 = H * trunk
    for i in range(stems):
        o = t.side(i * GA + 1)
        t.limb([0, -.2, 0], o * (.25 if stems > 1 else .01) + [0, 1, 0], H * crown, r0 / stems ** .4, r0 * .15, 0, wander=.03, n=7)
    for i in range(count):
        h = (i + .5) / count
        y = H * (base + (1 - base) * (h ** .92) * .97)
        az = i * GA + t.r(-.3, .3)
        o = t.side(az)
        edge = t.outline(np.array([o[0], y, o[2]]))
        d = edge * np.sqrt(t.r(.25, 1.))
        s = min(size, H * .34) * t.r(.8, 1.2) * (1 - .25 * h)
        g = unit(o * splay * t.r(.5, 1.4) * (1.2 - .7 * h) + [0, 1, 0] + t.rng.normal(0, .12, 3))
        p = o * max(0., d - splay * s * .4) + [0, y - s * .45, 0]
        p[1] = max(p[1], .02)
        t.spray(p, g, o + t.rng.normal(0, .35, 3), s, cell, 0.)
    return t


def palm(seed, H, R, fronds=40, trunk=.0125, lean=.10, arch=.52, wide=.40, stem=.80, high=78, low=-52, bark='smooth', heart=.35):
    """A coconut palm: a slender stem in a long bend and a loose mop of arching fronds. With a thick straight stem and
    many short stiff ones it is the date palm of the oases."""
    t = Tree(seed, H, R, .5)
    t.bark = bark
    r0 = H * trunk
    foot = t.limb([0, -.4, 0], [lean * 1.9, 1, lean * .3], H * stem + .4, r0 * 1.35, r0 * .82, 0, wander=.010, n=10, up=lean * 2.6)
    top = foot[0][-1]
    for i in range(fronds):
        q = i / (fronds - 1)
        e = np.radians(high + (low - high) * q ** .82) + t.r(-.10, .10)
        o = t.side(i * GA + t.r(-.15, .15))
        g = o * np.cos(e) + np.array([0, np.sin(e), 0])
        f = np.array([0, 1., 0]) - g * g[1] + t.rng.normal(0, .22, 3)
        t.spray(top + g * heart + [0, .15 * (1 - q), 0], g, f, R * 1.12 * t.r(.86, 1.08) * (1 - .16 * q), 'palm', arch * (.45 + .75 * np.cos(e)) * t.r(.8, 1.2), wide * t.r(.85, 1.1))
    return t


def umbrella(seed, H, R, base, fork, stems, pads, cell, size, thick, dome, trunk, bark, per=9, flat=1.):
    """A tree under one roof: stems that spread from a low fork and carry pads of leaves, side by side at one height. Thin and flat over
    the savanna (umbrella thorn), a deep dome by the Mediterranean (umbrella pine)."""
    t = Tree(seed, H, R, base)
    t.bark = bark
    r0 = H * trunk
    foot = t.limb([0, -.4, 0], [t.r(-.07, .07), 1, t.r(-.07, .07)], H * fork + .4, r0 * 1.2, r0 * .8, 0, wander=.05, n=6)
    roof = lambda q: H * (1 - thick * .5) - dome * H * q ** 2.2
    spots = []
    for i in range(pads):
        q = np.sqrt((i + .35) / pads)
        az = i * GA + t.r(-.22, .22)
        spots.append((np.array([np.cos(az) * R * q * t.r(.9, 1.05), 0, np.sin(az) * R * q * t.r(.9, 1.05)]), q))
    mains = []
    for i in range(stems):
        az = i * 2 * np.pi / stems + t.r(-.35, .35)
        p, d, r = t.on(foot, t.r(.82, 1.))
        out = R * t.r(.50, .66)
        end = np.array([np.cos(az) * out, roof(out / R) - thick * H * .55, np.sin(az) * out])
        g = end - p
        mains.append(t.limb(p, g + [0, -.10 * np.linalg.norm(g), 0], np.linalg.norm(g) * 1.02, r * .60, r * .24, 1, up=.16, wander=.05, n=6))
    for c, q in spots:
        c[1] = roof(q) + t.r(-.10, .10) * thick * H
        host = min(mains, key=lambda m: np.linalg.norm(m[0][-2] - c))
        p, d, r = t.on(host, t.r(.62, .95) if q > .35 else t.r(.45, .7))
        g = c - p - [0, thick * H * .4, 0]
        if np.linalg.norm(g) > .4:
            t.limb(p, g, np.linalg.norm(g), max(.025, r * .5), .018, 2, up=.05, wander=.06, n=4)
        pad = R * .92 / np.sqrt(pads) * 1.35
        for k in range(per):
            az, w = k * GA + t.r(-.3, .3), np.sqrt((k + .4) / per)
            o = t.side(az)
            at = c + o * pad * w * .55 + [0, thick * H * (.42 * (1 - w * w) - .14) * t.r(.6, 1.2), 0]
            g = unit(o * (.55 + .6 * w) + [0, (.62 - .62 * w) / flat, 0] + t.rng.normal(0, .16, 3))
            f = unit(np.array([0, 1., 0]) + o * .30 * w + t.rng.normal(0, .20, 3))
            f = f - g * (f @ g)
            t.spray(at - g * size * .25, g, f, size * t.r(.85, 1.15), cell, .06, 1.)
    return t


def cane(seed, H, R):
    """A block of sugar cane: stems side by side, their leaves arching out of a flat top; the same block stands beside itself a hundred times."""
    t = Tree(seed, H, R, .05)
    t.bark = 'smooth'
    for n, low, tall, e0, e1, size in ((46, .16, .36, 58, 88, .74), (118, .62, .90, 14, 58, .60)):  # stems with their blades; the roof their leaves make
        for i in range(n):
            q = np.sqrt((i + .5) / n)
            o = t.side(i * GA + size * 9)
            e = np.radians(t.r(e0, e1))
            g = t.side(t.r(0, 6.283)) * np.cos(e) + np.array([0, np.sin(e), 0])
            f = np.array([0, 1., 0]) - g * g[1] + t.rng.normal(0, .35, 3) if e0 < 40 else t.rng.normal(0, 1, 3) * [1, .2, 1] + g * .01
            t.spray(o * R * q * .97 + [0, H * t.r(low, tall), 0], g, f, H * size * t.r(.86, 1.12), 'palm', t.r(.16, .42) * (1.6 if e0 < 40 else 1), .36 if e0 > 40 else .34)
    return t


def snag(seed, H, R):
    """Dead: a grey stem with broken stubs, a few bare twigs."""
    t = Tree(seed, H, R, .1)
    t.bark = 'smooth'
    r0 = H * .017
    stem = t.limb([0, -.4, 0], [t.r(-.05, .05), 1, t.r(-.05, .05)], H + .4, r0 * 1.15, r0 * .3, 0, wander=.03, n=8)
    for i in range(15):
        p, d, r = t.on(stem, .25 + .72 * i / 15)
        o = t.side(i * GA + t.r(-.4, .4))
        L = R * t.r(.4, 1.15) * (1.2 - .7 * i / 15)
        path = t.limb(p, o + [0, t.r(-.25, .35), 0], L, r * .45, .015, 1, wander=.10, n=4)
        if i % 3 == 0:
            q, dd, _ = t.on(path, .7)
            t.leaves(q, dd, 1.3, 'twigs')
    return t


def stripped(t, cell, keep=.86, size=1.):
    """The same tree without its leaves."""
    b = Tree(1, t.H, t.R, t.base)
    b.bark, b.limbs = t.bark, t.limbs
    rng = np.random.default_rng(5)
    b.sprays = [{**s, 'cell': cell, 's': s['s'] * size, 'droop': 0., 'wide': 1.} for s in t.sprays if rng.random() < keep]
    return b


def clump(seed, trees, spread):
    """Young trees that came up together: one model, several stems."""
    H = max(t.H for t in trees)
    c = Tree(seed, H, spread + max(t.R for t in trees), min(t.base for t in trees))
    c.bark = trees[0].bark
    for i, t in enumerate(trees):
        at = c.side(i * GA + c.r(-.4, .4)) * spread * np.sqrt((i + .35) / len(trees))
        c.limbs += [(p + at, r, k) for p, r, k in t.limbs]
        c.sprays += [{**s, 'p': s['p'] + at} for s in t.sprays]
    return c


def hedge(seed, L=2.3, W=.75, H=1.35):
    """A clipped piece of hedge, L long: sprays on the faces of a box. Set end to end, its heading along the row."""
    t = Tree(seed, H, L / 2, .0)
    t.bark = 'oak'
    t.limb([0, -.1, 0], [0, 1, 0], H * .5, .03, .015, 0, n=3)
    for i in range(64):
        a, b = t.r(-1, 1), t.r(.12, .92)
        top = i % 3 == 0
        side = 1 if i % 2 else -1
        p = np.array([a * L * .46, H * .80, t.r(-.4, .4) * W]) if top else np.array([a * L * .47, H * b * .85, side * W * .32])
        out = np.array([0, 1., 0]) if top else np.array([0, .55, side])
        g = unit(out + t.rng.normal(0, .25, 3))
        f = unit(np.array([0, 1., 0]) * (.2 if top else .5) + np.array([0, 0, side]) + t.rng.normal(0, .4, 3))
        t.spray(p - g * .18, g, f - g * (f @ g), t.r(.42, .60), 'juniper' if i % 4 else 'beech', 0.)
    return t


def log(seed, L=11., R=.30):
    """A trunk that lies where it fell, its roots in the air at one end."""
    t = Tree(seed, 1.5, L / 2, 0)
    t.bark = 'oak'
    add = lambda pts, rad: t.limbs.append((np.array(pts, float), np.array(rad, float), 0))
    x = np.linspace(-L / 2, L / 2, 6)
    add([[a, .22 + .10 * np.sin(i * 1.7), .22 * np.sin(i * 1.1)] for i, a in enumerate(x)], np.linspace(R * 1.15, R * .35, 6))
    for i in range(7):  # the root plate
        a = i * 2 * np.pi / 7
        add([[-L / 2 + .1, .30, 0], [-L / 2 - .25, .30 + .55 * np.sin(a), .55 * np.cos(a)], [-L / 2 - .15, .35 + 1.0 * np.sin(a), 1.05 * np.cos(a)]], [.16, .10, .03])
    for i in range(6):
        b, a = L * t.r(.0, .42), t.r(.2, 2.9)
        add([[b, .3, 0], [b + .5, .3 + .5 * np.sin(a), .7 * np.cos(a)], [b + 1.1, .3 + .9 * np.sin(a), 1.4 * np.cos(a)]], [.07, .045, .015])
    return t


def cow(seed):
    """A grazing cow, by its limbs: barrel, neck, head, legs, tail. It is planted like a bush and lives in the same draws."""
    t = Tree(seed, 1.45, 1.3, 0)
    t.bark = 'birch'
    add = lambda pts, rad: t.limbs.append((np.array(pts, float), np.array(rad, float), 0))
    add([[0, .98, -.86], [0, 1.02, -.55], [0, .98, 0], [0, 1.0, .5], [0, 1.02, .74]], [.13, .30, .35, .31, .16])
    add([[0, 1.05, .66], [0, .82, 1.0], [0, .52, 1.18]], [.19, .13, .11])
    add([[0, .58, 1.12], [0, .34, 1.30], [0, .20, 1.38]], [.12, .10, .065])
    for x, z in ((-.18, -.62), (.18, -.55), (-.17, .52), (.17, .60)):
        add([[x, .80, z], [x, .42, z + .02], [x, -.05, z]], [.11, .055, .045])
    add([[0, 1.10, -.86], [0, .80, -.98], [0, .45, -.97]], [.035, .02, .035])
    return t


# ---------------------------------------------------------------- species
def round_top(at, k=.62):
    """Widest at `at` of the crown's height."""
    e = np.log(.5) / np.log(at)
    return lambda h: np.sin(np.pi * np.clip(h, 0, 1) ** e) ** k


def saguaro(seed, H, R):
    """A green column with a few arms that leave it level and turn up."""
    t = Tree(seed, H, R, .02)
    t.bark = 'pine'
    stem = t.limb([0, -.4, 0], [.01, 1, 0], H + .4, H * .036, H * .026, 0, wander=.004, n=7)
    for i, (at, long) in enumerate(((.34, .40), (.44, .34), (.50, .24), (.40, .16))):
        p, d, r = t.on(stem, at)
        o = t.side(i * GA)
        out = t.limb(p, o + [0, .16, 0], R * .55, H * .022, H * .022, 0, wander=.0, n=3)
        q, dd, _ = t.on(out, .98)
        up = t.limb(q, [o[0] * .10, 1, o[2] * .10], H * long, H * .022, H * .016, 0, wander=.004, n=5)
        e, ed_, _ = t.on(up, .97)
        t.leaves(e, ed_, .35, 'juniper')
    return t


def mangrove(seed, H, R):
    """A low dark crown on legs that arch out of the trunk into the mud."""
    t = broad(seed, H, R, .34, .40, 6, 8, 1.15, 1.7, 'tropic', .92, .020, .50, .35, .22, round_top(.52, .52), bark='smooth')
    for i in range(11):
        o = t.side(i * GA + t.r(-.3, .3))
        a, r0 = H * t.r(.16, .34), t.r(.9, 1.9)
        mid = o * r0 * .62 + np.array([0, a * .72, 0])
        t.limb([0, a, 0], mid - np.array([0, a, 0]), float(np.linalg.norm(mid - np.array([0, a, 0]))), .055, .045, 1, wander=.02, n=3)
        t.limb(mid, o * r0 - mid - np.array([0, .4, 0]), float(np.linalg.norm(o * r0 - mid)) + .4, .045, .035, 1, wander=.02, n=3)
    return t


def species():
    oak = broad(11, 19, 6.6, .17, .36, 4, 12, 1.25, 2.05, 'oak', .98, .0195, .42, .55, .20, round_top(.42, .52), short=.50)
    maple = broad(12, 21, 5.6, .18, .40, 4, 11, 1.20, 2.0, 'maple', .95, .0165, .62, .6, .14, round_top(.45, .60), bark='smooth')
    beech = broad(13, 25, 5.4, .20, .46, 5, 13, 1.15, 2.1, 'beech', .95, .0155, .70, .65, .13, round_top(.52, .56), bark='smooth')
    birch = broad(14, 18, 3.5, .22, .62, 2, 14, .95, 1.75, 'birch', .85, .0115, .85, .25, .16, round_top(.44, .75), hang=.55, lift=.05, droop=.30, bark='birch')
    plane = broad(15, 15, 5.0, .30, .40, 5, 9, 1.15, 1.9, 'maple', .95, .0195, .60, .5, .12, round_top(.48, .50), bark='smooth')
    poplar = broad(16, 23, 2.6, .12, .70, 2, 19, .95, 1.8, 'birch', .85, .0145, 1.12, .9, .10, lambda h: np.clip(h / .12, 0, 1) ** .6 * np.clip(1 - h ** 3.2, 0, 1) ** .55, bark='smooth')
    gum = broad(17, 25, 5.8, .34, .48, 4, 9, 1.35, 1.9, 'gum', .95, .0165, .75, .75, .30, round_top(.62, .5), hang=.35, lift=.10, droop=.25, short=.42, bark='smooth')
    acacia = umbrella(18, 7.4, 6.1, .70, .34, 6, 17, 'acacia', 1.55, .20, .05, .028, 'oak', 10, 1.5)
    rain = broad(19, 25, 6.0, .28, .52, 5, 12, 1.30, 2.3, 'tropic', 1.02, .015, .60, .5, .22, round_top(.52, .5), bark='smooth')
    emergent = broad(20, 36, 8.6, .60, .62, 6, 11, 1.55, 2.5, 'tropic', 1.15, .0145, .42, .35, .22, round_top(.55, .42), bark='smooth')
    spruce = spired(21, 26, 3.5, .06, .66, 5.6)
    fir = spired(22, 31, 4.3, .13, .80, 5.4, 'fir', .0125, (-.20, .62), .30, 2.5, .18, .74, .12, .07, 1.)
    pines = pine(23, 24, 4.4)
    stone = umbrella(24, 15.5, 5.9, .60, .52, 8, 24, 'pine', 1.75, .27, .11, .021, 'pine', 12, .8)
    cypress = plume(25, 15, 1.35, .04, 'juniper', 1.9, 130, lambda h: np.clip(h / .10, 0, 1) ** .5 * np.clip(1 - h ** 2.4, 0, 1) ** .7, .08, splay=.16, trunk=.014)
    juniper = plume(26, 5.2, 2.2, .02, 'juniper', 1.5, 78, round_top(.36, .55), .26, 3, .55, .035)
    shrub = plume(27, 2.4, 1.7, .0, 'beech', 1.35, 26, round_top(.42, .5), .26, 3, .75, .02, crown=.6)
    scrub = plume(28, 1.3, 1.1, .0, 'juniper', .85, 16, round_top(.40, .45), .26, 3, .85, .02, crown=.5)
    def pole(i, H, R):
        return broad(40 + i, H, R, .14, .55, 2, 7, 1.1, 1.55, ('maple', 'beech', 'birch')[i % 3], 1.05, .011, .85, .45, .16, round_top(.46, .65), short=.42, bark='smooth')
    thicket = clump(31, [pole(i, h, r) for i, (h, r) in enumerate([(9.4, 2.0), (7.6, 1.8), (10.2, 1.9), (6.4, 1.7), (8.6, 2.1), (7.0, 1.6), (5.4, 1.5)])], 3.5)
    young = clump(32, [spired(60 + i, h, h * .19, .02, .60, 5., size=1.5) for i, h in enumerate([9.6, 7.2, 11., 5.8, 8.4, 6.6])], 2.9)
    return {
        'oak': oak, 'maple': maple, 'beech': beech, 'birch': birch, 'spruce': spruce, 'fir': fir, 'pine': pines, 'cypress': cypress,
        'emergent': emergent, 'rain': rain, 'palm': palm(29, 15.5, 4.7), 'gum': gum,
        'oak-bare': stripped(oak, 'twigs'), 'snag': snag(30, 15, 2.2), 'shrub': shrub, 'scrub': scrub,
        'poplar': poplar, 'plane': plane, 'juniper': juniper, 'acacia': acacia, 'stone-pine': stone,
        'beech-bare': stripped(beech, 'whips'), 'birch-bare': stripped(birch, 'whips', .8),
        'thicket': thicket, 'thicket-bare': stripped(thicket, 'whips'), 'young': young, 'hedge': hedge(33), 'cow': cow(34), 'log': log(35),
        'olive': broad(36, 5.8, 3.1, .22, .34, 5, 7, 1.1, 1.35, 'gum', .92, .042, .50, .40, .26, round_top(.46, .55), short=.5),
        'baobab': broad(37, 17, 7.6, .52, .52, 7, 6, .95, 1.5, 'acacia', 1.1, .078, .50, .35, .34, round_top(.68, .42), lift=.10, short=.5, bark='smooth'),
        'bamboo': clump(38, [broad(50 + i, h, 1.7, .22, .80, 1, 9, .95, 1.45, 'birch', .8, .0052, 1.2, .5, .10, round_top(.62, .7), hang=.5, droop=.35, bark='smooth') for i, h in enumerate([13., 11.5, 12.4, 9.8, 14., 10.6])], 1.9),
        'saguaro': saguaro(39, 8.6, 1.7), 'mangrove': mangrove(41, 6.8, 3.9),
        'date': palm(42, 11.5, 3.5, 78, .023, .025, .24, .36, .76, 86, -66, 'pine', .25), 'cane': cane(43, 3.3, 4.6),
    }
