"""LIFE: rocks that say where one is. The tuff of Cappadocia: cones that crowd in the gullies and grow
together at their feet, walls that fall in folds like cloth, chimneys under a dark cap, and the great
honeycombed rocks people still live in. Rain cuts the gullies; the beds are drawn by the material."""
from sculpt import *

def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


class Tuff(Body):
    """cones: [(x, z, foot radius, height, ribs, turn, lean x, lean z, cap)], fins: [(x, height, depth, steepness, sway)] of a wall that falls toward -z."""
    def __init__(self, cones=(), fins=(), blend=1.4, back=6.):
        super().__init__(blend); self.cones, self.fins, self.back = list(cones), list(fins), back; xs = [abs(c[0]) + c[2] * 1.45 for c in self.cones] + [abs(f[0]) + 8 for f in self.fins]
        zlo = min([c[1] - c[2] * 1.45 for c in self.cones] + [-f[2] - 1.5 for f in self.fins]); zhi = max([c[1] + c[2] * 1.45 for c in self.cones] + [back + 3 for _ in self.fins]); high = max([c[3] * 1.13 + 1.2 for c in self.cones] + [f[1] * 1.08 + 1 for f in self.fins])
        self.box = (V(-max(xs), -2.5, zlo), V(max(xs), high, zhi))

    def cone(self, c, p):
        """cap: 0 a point, 1 under a dark hat, 2 its top has broken off."""
        x, z, w, h, ribs, turn, lx, lz, cap = c; y = p[..., 1]; t = np.clip(y / h, -.3, 1); a = p[..., 0] - x - lx * t * h; b = p[..., 2] - z - lz * t * h; rho = np.sqrt(a * a + b * b); th = np.arctan2(b, a) + turn
        s = 1 - np.clip(t, 0, 1); tip = w * (.06, .19, .27)[cap]; R = tip + (w - tip) * (.64 * s + .36 * s ** 3.4) + w * .75 * np.clip(1 - y / (1.6 + .10 * h), 0, 1) ** 2 + w * .5 * np.clip(-t, 0, 1)  # its foot runs out into the slope
        wander = .55 * np.sin(5.1 * t + turn * 3) + .3 * np.sin(11.3 * t + turn * 7); q = ribs * th / 6.2831853 + wander * s; rib = np.sqrt(np.clip(np.sin(math.pi * (q - np.floor(q))), 0, 1)); q2 = ribs * 3 * th / 6.2831853 + 2.1 * wander; rib2 = np.sqrt(np.clip(np.sin(math.pi * (q2 - np.floor(q2))), 0, 1))
        R = R * (1 + (.36 * (rib - .72) + .11 * (rib2 - .72)) * (.30 + .70 * s) * smooth(1.02, .86, t)) * (1 + .10 * np.sin(2 * th + turn * 5 + 2.2 * t) + .05 * np.sin(7 * t * h / 6 + turn))
        d = (rho - R) * .88; top = np.sqrt(np.maximum(rho - tip * .6, 0) ** 2 + np.maximum(y - h, 0) ** 2) - tip * .4; d = np.where(y > h, np.maximum(d, top), d)
        if cap == 1:
            e = np.stack([a / (w * .50), (y - h * 1.02 - .10 * a) / (h * .050 + .42), b / (w * .42)], -1); d = np.minimum(d, (np.linalg.norm(e, axis=-1) - 1 - .13 * np.sin(4 * th + 1)) * (h * .05 + .42))
        if cap == 2: d = np.maximum(d, (y - h * (.80 + .07 * np.sin(2 * th + 1) + .04 * np.sin(5 * th)) - .30 * a) * .8)
        return d

    def wall(self, p):
        x, y, z = p[..., 0], p[..., 1], p[..., 2]; best = np.full(x.shape, -9.)
        for fx, h, deep, steep, sway in self.fins:
            u = np.clip(-z / deep, 0, 1.3); crest = h * (1 - u ** 1.25 * (.80 + .20 * u)); e = np.sqrt((x - fx - sway * np.sin(u * 3.1)) ** 2 + .35) - .59
            crest = crest * (1 + .07 * np.sin(z * .55 + fx * 2.1) + .04 * np.sin(z * 1.27 + fx)); best = np.maximum(best, crest - steep * (1 + .35 * np.sin(u * 7 + fx)) * e * (1 - .12 * np.sin(e * 2.2 + fx)))
        return (y - best) * .42 + np.clip((z - self.back) / 1.5, 0, 9)

    def field(self, p):
        out = None
        for c in self.cones:
            d = self.cone(c, p)
            if out is None: out = d; continue
            m = self.soft * np.clip(1.25 - p[..., 1] / 9., .12, 1.25); h = np.maximum(m - np.abs(out - d), 0) / m; out = np.minimum(out, d) - h * h * h * m / 6
        if self.fins: w = self.wall(p); out = w if out is None else np.minimum(out, w)
        return out

    def dress(self, p, t, step):
        n = self.normal(p, step * .45); ao = np.ones(len(p))
        for h in (.8, 2.2, 5.): ao *= np.clip(.30 + .70 * self.field(p + n * h) / h, .28, 1)
        y = p[:, 1] + .9 * np.sin(p[:, 0] * .13 + 1.3) + .7 * np.sin(p[:, 2] * .17); a = smooth(.5, 7, y)[:, None]; b = smooth(10, 20, y)[:, None]; c = np.array([[.49, .485, .475]]) * (1 - a) + np.array([[.545, .53, .51]]) * a; c = c * (1 - b) + np.array([[.60, .595, .585]]) * b  # half its share of the ground's colour: paler toward the top
        for q in self.cones:
            if q[8] == 1: c[(np.hypot(p[:, 0] - q[0] - q[6] * q[3], p[:, 2] - q[1] - q[7] * q[3]) < q[2] * .62) & (p[:, 1] > q[3] * .965)] = (.20, .175, .16)
        return dict(p=p, n=n, t=t, c=c, ao=np.clip(ao, .22, 1), b=np.zeros((len(p), 2), int), w=np.ones(len(p)), f=np.full(len(p), FLAGS['tuff']))


def openings(body, places):
    """Doors and windows: a dark hole in a pale frame, on the face that looks along the angle. places: [(x, z, angle, y, wide, high)]."""
    m = Parts(); arch = [(-.5, -.5), (.5, -.5), (.5, .22), (.32, .42), (0, .5), (-.32, .42), (-.5, .22)]; f = [(0, i, i + 1) for i in range(1, 6)]
    for x, z, a, y, w, h in places:
        c, s = math.cos(a), math.sin(a); r = 60.
        while r > .3 and body.field(V(x + c * r, y, z + s * r)[None])[0] > 0: r -= .12
        out = lambda v: max((q for q in np.arange(r - 1.5, r + 1.6, .1) if body.field(V(x + c * q, y + v * h, z + s * q)[None])[0] < 0), default=r)
        slope = (out(.5) - out(-.5)); mid = out(0); t = V(-s, 0, c)
        for k, o, col in ((1.36, .12, '#e6d8bd'), (1., .24, '#17110d')):
            m.raw([V(x + c * (mid + slope * v * k + o), y + v * h * k, z + s * (mid + slope * v * k + o)) + t * u * w * k for u, v in arch], f + [q[::-1] for q in f], 0, col)
    return m.done()


def store(folder, name, body, tris, step, doors=(), **more):
    lv = body.levels(tris, step); hand = [openings(body, doors)] if len(doors) else []; save(folder, name, [[lv[0]] + hand, [lv[1]] + hand, [lv[2]]], [(-1, (0, 0, 0))], {'still': (1, lambda p: {})}, pixels=1.2, hang=2, **more)


def crowd(seed, n, wide, deep, tall, small=.45, lean=.11):
    """Cones as rain leaves them: a tall one beside three small ones, none upright, every third under a hat or broken off."""
    rng = np.random.default_rng(seed); out = []
    for _ in range(9000):
        if len(out) >= n: break
        a = rng.uniform(0, 6.283); r = math.sqrt(rng.uniform(0, 1)); x, z = r * wide / 2 * math.cos(a), r * deep / 2 * math.sin(a); big = rng.uniform(); h = tall * ((rng.uniform(.78, 1.) if big > .86 else rng.uniform(.42, .70) if big > small else rng.uniform(.16, .36)) * (1 - .35 * r)); w = 1.1 + h * rng.uniform(.20, .31)
        if all(math.hypot(x - o[0], z - o[1]) >= .58 * (w + o[2]) for o in out): k = rng.uniform(); out.append((x, z, w, h, int(rng.integers(6, 12)), rng.uniform(0, 6.28), rng.uniform(-lean, lean), rng.uniform(-lean, lean), 1 if k < .14 and h > 6 else 2 if k < .36 and h > 5 else 0))
    return out


def doors(c, seed, many):
    """Doors at the foot, windows over them: of the thickest cones, on their sunny side."""
    rng = np.random.default_rng(seed); out = []
    for q in sorted(c, key=lambda q: -q[2] * q[3])[:3]:
        for i in range(many): a = -1.57 + rng.uniform(-1.1, 1.1); up = i > 0; out.append((q[0], q[1], a, 1.5 if not up else rng.uniform(2.6, min(8., .42 * q[3])), .95 if up else 1.25, 1.2 if up else 2.1))
    return out


def tuffcrowd(f): c = crowd(5, 21, 64, 46, 27); store(f, 'tuffcrowd', Tuff(c, blend=4.6), (8600, 2300, 560), .60, doors(c, 1, 3), bands=[0, 7, 22])
def tuffrow(f): c = crowd(31, 19, 92, 30, 19, .5); store(f, 'tuffrow', Tuff(c, blend=4.2), (7600, 2000, 520), .60, doors(c, 2, 2), bands=[0, 7, 22])  # down a gully
def tuffstep(f): c = crowd(77, 9, 34, 28, 13, .5, .14); store(f, 'tuffstep', Tuff(c, blend=3.6), (4200, 1100, 300), .44, doors(c, 3, 1), bands=[0, 9, 30])  # a few small ones


def tuffcaps(f):  # Pasabag: stems under dark hats
    c = [(0, 0, 4.2, 17.5, 9, .4, .03, .01, 1), (4.9, 1.8, 3.4, 13.6, 8, 2.1, .05, .02, 1), (-4.1, 2.8, 3.2, 11.0, 8, 4.0, -.06, .02, 1), (.6, -5.4, 2.7, 8.0, 7, 1.0, .02, -.07, 1), (-9.4, -1.5, 3.0, 6.6, 7, 5.0, -.05, 0, 2), (10.4, -2.4, 3.2, 9.9, 8, 3.0, .07, 0, 1), (-13.5, 4.6, 3.4, 12.4, 8, 3.7, -.04, .04, 0), (14.5, 5.6, 2.6, 5.2, 7, .9, .04, .04, 0), (5.2, 8.8, 2.8, 7.4, 8, 5.2, 0, .06, 2)]
    store(f, 'tuffcaps', Tuff(c, blend=3.6), (6400, 1700, 420), .44, doors(c, 4, 2), bands=[0, 9, 30])


def fold(seed, half, h, thin, step, sway):
    rng = np.random.default_rng(seed); fins, x = [], -half
    while x < half:  # tall folds, and lower ones that stand out between them
        low = rng.uniform() < .45; t = h * (1 - .36 * (abs(x) / half) ** 2) * (rng.uniform(.48, .74) if low else rng.uniform(.78, 1.12)); fins.append((x, t, t * (rng.uniform(1.5, 2.1) if low else rng.uniform(.9, 1.35)), rng.uniform(*thin) * (.85 if low else 1.1), rng.uniform(-sway, sway) * 1.5)); x += rng.uniform(*step)
    return rng, fins


def tuffwall(f):  # Rose Valley: where the plateau breaks off the slope falls in folds, broken cones at its foot
    rng, fins = fold(12, 44, 21, (2.2, 3.6), (3.2, 7.6), 2.2); c = []
    for q in fins[1:-1:2]: h = rng.uniform(4, 13); c.append((q[0] + rng.uniform(-2, 2), -q[2] * rng.uniform(.62, 1.05), 1.2 + .25 * h, h, 8, rng.uniform(0, 6), rng.uniform(-.1, .1), rng.uniform(-.12, .02), 2 if rng.uniform() < .4 else 0))
    store(f, 'tuffwall', Tuff(c, fins, blend=3.4, back=7), (8600, 2300, 560), .64, bands=[0, 7, 22])


def tuffhouse(f):  # the ones somebody lives in
    c = [(0, 0, 6.8, 18, 10, .8, .04, .02, 0), (8.6, 2.6, 4.2, 9.5, 8, 2.4, .07, 0, 2), (-7.4, 3.6, 3.8, 7.6, 8, 4.4, -.06, .04, 0), (2.4, 9.4, 3.8, 12.5, 8, 1.4, .02, .07, 2), (-3.6, -8.4, 2.6, 4.6, 7, 2.9, 0, -.06, 0)]
    store(f, 'tuffhouse', Tuff(c, blend=4.), (6000, 1700, 420), .46, [(0, 0, a, y, w, h) for a, y, w, h in ((-1.57, 1.5, 1.4, 2.4), (-1.15, 4.8, .95, 1.25), (-1.95, 4.8, .95, 1.25), (-1.55, 7.8, .85, 1.1), (-.4, 4.4, .95, 1.2), (-2.7, 5.4, .85, 1.1))] + [(8.6, 2.6, -1.3, 1.5, 1.2, 2.1), (2.4, 9.4, .6, 1.6, 1.2, 2.1)], bands=[0, 9, 30])


def castle(f, name, seed, high, wide):  # Uchisar, Ortahisar: a town's worth of rooms in one rock
    rng = np.random.default_rng(seed); c = [(0, 0, wide * .56, high, 9, .5, .02, 0, 2)]
    for i in range(12): a = i * 2.39996; r = wide * (.22 + .30 * (i / 12)); c.append((r * math.cos(a), r * .8 * math.sin(a), wide * rng.uniform(.15, .27) + 2, high * rng.uniform(.42, .88) * (1 - .45 * i / 12), int(rng.integers(8, 13)), rng.uniform(0, 6.28), rng.uniform(-.06, .06), rng.uniform(-.06, .06), 2 if rng.uniform() < .45 else 0))
    holes = [(0, 0, rng.uniform(0, 6.28), rng.uniform(.12, .70) * high, 1.9, 2.8) for _ in range(44)]; store(f, name, Tuff(c, blend=6.), (9000, 2600, 700), high / 46, holes, bands=[0, 14, 46])


KINDS = {'tuffcrowd': tuffcrowd, 'tuffrow': tuffrow, 'tuffcaps': tuffcaps, 'tuffwall': tuffwall, 'tuffstep': tuffstep, 'tuffhouse': tuffhouse, 'uchisar': lambda f: castle(f, 'uchisar', 4, 58, 92), 'ortahisar': lambda f: castle(f, 'ortahisar', 9, 52, 54)}
