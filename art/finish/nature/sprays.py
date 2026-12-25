"""NATURE: the twigs that every crown is hung with, modelled leaf by leaf in plain numpy.

A spray stands in a cell two metres wide, growing up from the middle of its lower edge
(needle sprays are drawn a little coarse: a real spruce needle is a third of a texel).
Each vertex carries a colour relative to the leaf's own pigment and a number: 0 for wood,
.12 to 1 for a leaf, the same over the whole leaf, so that leaves can turn and fall one by one.
"""
import numpy as np

UP = np.array([0., 1., 0.])


class Spray:
    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        self.v, self.f, self.c, self.id, self.n = [], [], [], [], 0

    def r(self, a, b):
        return self.rng.uniform(a, b)

    def add(self, verts, faces, colour, number):
        verts = np.asarray(verts, float)
        self.v.append(verts)
        self.f.append(np.asarray(faces, int) + self.n)
        self.c.append(np.broadcast_to(np.asarray(colour, float), (len(verts), 3)) if np.ndim(colour) < 2 else np.asarray(colour, float))
        self.id.append(np.full(len(verts), number))
        self.n += len(verts)

    # ------------------------------------------------------------ parts
    def frame(self, at, along, facing):
        """Columns: across, along, face."""
        y = along / np.linalg.norm(along)
        x = np.cross(y, facing)
        n = np.linalg.norm(x)
        x = x / n if n > 1e-6 else np.array([1., 0., 0.])
        return np.stack([x, y, np.cross(x, y)], 1), np.asarray(at, float)

    def leaf(self, at, along, facing, length, width, outline, fold=.25, curl=.18, value=None, hue=None, number=None):
        """outline(t) -> half width 0..1 at t along the blade. Two strips folded on the midrib."""
        m, o = self.frame(at, along, facing)
        t = np.linspace(0, 1, len(outline))
        w = np.asarray(outline) * width / 2
        z = -curl * length * t ** 2
        mid = np.stack([0 * t, t * length, z], 1)
        left = np.stack([-w, t * length, z - fold * w], 1)
        right = np.stack([w, t * length, z - fold * w], 1)
        v = np.concatenate([mid, left, right]) @ m.T + o
        k = len(t)
        q = []
        for i in range(k - 1):
            q += [(i, i + 1, k + i + 1), (i, k + i + 1, k + i), (i, 2 * k + i, 2 * k + i + 1), (i, 2 * k + i + 1, i + 1)]
        value = self.r(.80, 1.16) if value is None else value
        hue = self.rng.normal(0, .05) if hue is None else hue
        base = np.array([1 + hue, 1., 1 - hue * .8]) * value
        col = np.concatenate([np.tile(base * 1.10, (k, 1)), np.tile(base * .97, (2 * k, 1))])
        self.add(v, q, col, self.r(.12, 1.) if number is None else number)

    def twig(self, points, r0, r1, colour=(1.05, .92, .78), sides=4):
        p = np.asarray(points, float)
        d = np.gradient(p, axis=0)
        d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9
        a = np.cross(d, [0, 0, 1.])
        a /= np.linalg.norm(a, axis=1, keepdims=True) + 1e-9
        b = np.cross(d, a)
        r = np.linspace(r0, r1, len(p))[:, None]
        ring = [p + r * (np.cos(t) * a + np.sin(t) * b) for t in np.arange(sides) * 2 * np.pi / sides]
        v = np.stack(ring, 1).reshape(-1, 3)
        q = [(i * sides + j, i * sides + (j + 1) % sides, (i + 1) * sides + (j + 1) % sides, (i + 1) * sides + j) for i in range(len(p) - 1) for j in range(sides)]
        q = [t for a_, b_, c_, d_ in q for t in ((a_, b_, c_), (a_, c_, d_))]
        self.add(v, q, colour, 0.)

    def path(self, at, along, length, wobble=.06, up=0., n=9, flat=.35):
        """A wandering twig; up bends it toward the light, flat keeps it near the plane of the spray."""
        d = np.asarray(along, float) / np.linalg.norm(along)
        p = [np.asarray(at, float)]
        for _ in range(n - 1):
            d = d + self.rng.normal(0, wobble, 3) * [1, 1, flat] + UP * up / n
            d /= np.linalg.norm(d)
            p.append(p[-1] + d * length / (n - 1))
        return np.array(p)

    def out(self):
        return np.concatenate(self.v), np.concatenate(self.f), np.concatenate(self.c), np.concatenate(self.id)


def at(p, t):
    x = t * (len(p) - 1)
    i = min(len(p) - 2, int(x))
    d = p[i + 1] - p[i]
    return p[i] + d * (x - i), d / np.linalg.norm(d)


def turn(d, a, tilt=0.):
    """Turn a direction in the plane of the spray, and lift it out of the plane."""
    c, s = np.cos(a), np.sin(a)
    v = np.array([d[0] * c - d[1] * s, d[0] * s + d[1] * c, d[2]])
    v[2] += tilt
    return v / np.linalg.norm(v)


T = np.linspace(0, 1, 9)
OVATE = np.sin(np.pi * T ** .72) ** .85
OVATE[0] = .05
LANCE = np.sin(np.pi * T ** .6) ** 1.1
LANCE[0] = .06
T2 = np.linspace(0, 1, 14)
OAK = np.clip(np.sin(np.pi * T2 ** 1.15) ** .7, 0, 1) * (.66 + .34 * np.cos(T2 * 5.2 * 2 * np.pi + .6))
OAK[0] = .05
MAPLE = np.array([.05, .30, .95, .52, .62, 1.0, .46, .40, .62, .20, .02])
NEEDLE = np.array([.5, 1., .9, .25])


def broad(s, leaf, main=1.76, sides=17, angle=.95, reach=.92, spread=.34, sub=5, per=7, drop=.08, hang=0.):
    """Alternate twigs on a stem, leaves gathered toward the tips; some twigs are missing, so light comes through."""
    stem = s.path([0, 0, 0], [s.r(-.08, .08), 1, 0], main, .05)
    s.twig(stem, .017, .005)
    side = s.rng.choice([-1, 1])
    for i in range(sides):
        t = .03 + .93 * (i + s.r(-.25, .25)) / sides
        side = -side
        if s.rng.random() < drop:
            continue
        p, d = at(stem, max(.02, t))
        long = reach * (np.sin(np.pi * (.30 + .70 * t) ** .85) * .74 + .26) * s.r(.76, 1.16)
        b = s.path(p, turn(d, side * angle * s.r(.72, 1.22), s.r(-spread, spread)), long, .10, .30 - hang)
        s.twig(b, .008, .003)
        for j in range(sub + 1):
            u = 1. if j == sub else .22 + .70 * (j + s.r(0, .7)) / sub
            q, e = at(b, min(.999, u))
            c = b[-3:] if j == sub else s.path(q, turn(e, (1 if j % 2 else -1) * s.r(.5, 1.0), s.r(-.35, .35)), long * s.r(.24, .42), .12, .2 - hang, 5)
            if j < sub:
                s.twig(c, .004, .002)
            leaf(s, c, per)
    leaf(s, stem[-4:], per + 2)


def rosette(outline, L, W, spread=1.0, face=.55, fold=.25, curl=.18, petiole=.35):
    """Leaves round the last stretch of a twig, turned to the light."""
    def grow(s, c, per):
        for k in range(per):
            t = .25 + .75 * (k + s.r(0, .9)) / per
            p, d = at(c, min(.999, t))
            a = turn(d, s.rng.choice([-1, 1]) * s.r(.15, spread), s.r(-.35, .55))
            f = np.array([s.rng.normal(0, face), s.rng.normal(.15, face), 1.])
            size = s.r(.72, 1.15)
            s.leaf(p + a * L * petiole * .5, a, f, L * size, W * size, outline, fold, curl)
    return grow


def oak(s): broad(s, rosette(OAK, .150, .104), per=7)
def maple(s): broad(s, rosette(MAPLE, .150, .168, 1.2, .42, .12), per=5, sides=15, sub=4)
def beech(s): broad(s, rosette(OVATE, .100, .064, 1.1, .38, .2), per=9, sides=19, spread=.16)
def birch(s): broad(s, rosette(OVATE, .066, .052, 1.3, .7, .15), per=11, sides=19, sub=6, hang=.7, angle=1.1, reach=.86, drop=.12)
def tropic(s): broad(s, rosette(OVATE, .235, .102, 1.0, .5, .3, .3), per=5, sides=14, sub=3, drop=.06)
def gum(s): broad(s, rosette(LANCE, .185, .030, .8, .9, .1, .25), per=10, sides=17, sub=6, hang=1.0, angle=.85, drop=.12)


def frond(s, length=1.90, width=.92, needle=.046, thick=.0098, pairs=32, sweep=1.02, step=.0058, fall=.22, open_=0., tip=.20, value=(.80, 1.12)):
    """A conifer's branch: branchlets left and right in one plane, needles all round, the youngest palest."""
    stem = s.path([0, 0, 0], [0, 1, 0], length, .018, 0, 14, .4)
    s.twig(stem, .016, .004, (1.1, .92, .74))
    twigs = [(stem, 1.)]
    for i in range(pairs):
        for side in (-1, 1):
            t = .05 + .91 * (i + s.r(-.3, .3)) / pairs
            if s.rng.random() < open_:
                continue
            p, d = at(stem, max(.02, min(.99, t)))
            long = width * (np.minimum(1., t / .20) ** .8) * (1.05 - .88 * t ** 1.5) * s.r(.80, 1.12)
            b = s.path(p, turn(d, side * sweep * (1.1 - .35 * t), s.r(-.16, .16)), long, .045, .35, 7, .5)
            s.twig(b, .006, .002, (1.1, .92, .74), 3)
            twigs.append((b, .9))
            for j in range(int(long / .13)):
                q, e = at(b, min(.98, .22 + .74 * j / max(1, long / .13)))
                c = s.path(q, turn(e, (1 if j % 2 else -1) * s.r(.6, .85), s.r(-.2, .2)), long * s.r(.22, .34) * (1.1 - .6 * j * .13 / long), .05, .2, 5, .5)
                twigs.append((c, .85))
    for c, w in twigs:
        L = np.linalg.norm(np.diff(c, axis=0), axis=1).sum()
        n = int(L / step)
        tone = s.r(*value)
        num = s.r(.12, 1.)
        for k in range(n):
            t = (k + .5) / n
            p, d = at(c, t)
            a = k * 2.39996
            across = np.cross(d, [0, 0, 1.])
            out = across * np.cos(a) + np.array([0, 0, 1.]) * np.sin(a) * .8
            g = d * s.r(.55, .95) + out
            young = np.clip((t - (1 - tip)) / tip, 0, 1)
            s.leaf(p, g, np.cross(g, d) + [0, 0, .3], needle * s.r(.8, 1.15) * w, thick, NEEDLE, 0., .10, tone * (1 + .34 * young), .02 + .05 * young, num)


def spruce(s): frond(s)
def fir(s): frond(s, width=.98, needle=.062, thick=.0112, pairs=25, sweep=.95, step=.0076, open_=.08, tip=.28)


def pine(s):
    """Long needles in tufts at the ends of a few bare twigs."""
    stem = s.path([0, 0, 0], [s.r(-.1, .1), 1, 0], 1.40, .05, 0, 10)
    s.twig(stem, .020, .010, (1.2, .90, .66))
    ends = [(stem, 1.)]
    for i in range(17):
        t = .07 + .90 * i / 17
        p, d = at(stem, min(.98, t))
        long = s.r(.55, .86) * (1.12 - .5 * t)
        b = s.path(p, turn(d, (1 if i % 2 else -1) * s.r(.75, 1.2), s.r(-.35, .35)), long, .08, .7, 7)
        s.twig(b, .011, .006, (1.2, .90, .66))
        ends.append((b, 1.))
        q, e = at(b, .55)
        c = s.path(q, turn(e, (1 if i % 3 else -1) * s.r(.5, .9), s.r(-.3, .3)), long * .5, .08, .8, 5)
        s.twig(c, .008, .005, (1.2, .90, .66))
        ends.append((c, .9))
    for c, w in ends:
        tone, num = s.r(.80, 1.14), s.r(.12, 1.)
        for k in range(210):
            t = 1 - .46 * (k / 210) ** 1.2
            p, d = at(c, min(.999, t))
            a = k * 2.39996
            across = np.cross(d, [0, 0, 1.])
            out = across * np.cos(a) + np.array([0, 0, 1.]) * np.sin(a)
            g = d * s.r(.5, 1.5) + out
            s.leaf(p, g, np.cross(g, d) + [0, 0, .3], .155 * w * s.r(.8, 1.1), .0098, NEEDLE, 0., .12, tone * s.r(.9, 1.1), None, num)


def juniper(s):
    """Scale leaves: dense upright plumes."""
    stem = s.path([0, 0, 0], [0, 1, 0], 1.6, .05, 0, 10)
    s.twig(stem, .02, .006, (1.1, .9, .74))
    for i in range(44):
        t = .02 + .96 * i / 44
        p, d = at(stem, min(.98, t))
        long = .98 * (np.sin(np.pi * (.25 + .75 * t)) * .7 + .30) * s.r(.7, 1.2)
        b = s.path(p, turn(d, (1 if i % 2 else -1) * s.r(.5, 1.1), s.r(-.4, .4)), long, .07, .9, 7)
        s.twig(b, .007, .003, (1.1, .9, .74), 3)
        for j in range(int(long / .030)):
            q, e = at(b, min(.99, .12 + .88 * j * .030 / long))
            tone, num = s.r(.78, 1.15), s.r(.12, 1.)
            c = s.path(q, turn(e, (1 if j % 2 else -1) * s.r(.35, .8), s.r(-.5, .5)), s.r(.07, .15), .05, .6, 4)
            for k in range(5):
                w, g = at(c, min(.99, k / 5 + .05))
                s.leaf(w, g + s.rng.normal(0, .3, 3), [s.rng.normal(0, .5), s.rng.normal(0, .5), 1], .044, .021, OVATE[::2], .3, .1, tone, None, num)


def palm(s):
    stem = np.stack([.10 * np.sin(T2 * 2.2), T2 * 1.94, -.22 * T2 ** 2], 1)
    s.twig(stem, .024, .005, (1.35, 1.25, .85))
    for i in range(64):
        t = .10 + .895 * i / 64
        p, d = at(stem, min(.999, t))
        long = .78 * np.sin(np.pi * (.12 + .84 * t) ** .85) ** .6 * s.r(.90, 1.08) + .05
        for side in (-1, 1):
            g = turn(d, side * (1.12 - .45 * t) * s.r(.94, 1.06), s.r(-.42, -.05))
            s.leaf(p, g, [side * -.5, .1, 1], long, .040, LANCE, .5, .30, s.r(.78, 1.18), None)


def acacia(s):
    """Feathers of small leaflets on flat twigs."""
    stem = s.path([0, 0, 0], [s.r(-.1, .1), 1, 0], 1.6, .07, 0, 10)
    s.twig(stem, .015, .005)
    for i in range(16):
        p, d = at(stem, .14 + .84 * i / 16)
        long = .78 * (np.sin(np.pi * (.2 + .8 * i / 16)) * .7 + .3) * s.r(.75, 1.15)
        b = s.path(p, turn(d, (1 if i % 2 else -1) * s.r(.7, 1.15), s.r(-.2, .2)), long, .08, .3, 7)
        s.twig(b, .007, .003)
        for j in range(int(long / .055)):
            q, e = at(b, min(.99, .1 + .9 * j * .055 / long))
            tone, num = s.r(.78, 1.18), s.r(.12, 1.)
            ax = turn(e, (1 if j % 2 else -1) * s.r(.7, 1.2), s.r(-.3, .3))
            for k in range(9):
                w = q + ax * .016 * (k + 1.5)
                for side in (-1, 1):
                    s.leaf(w, turn(ax, side * 1.15), [0, 0, 1], .044, .019, OVATE[::2], .1, .05, tone, None, num)


def twigs(s, fine):
    """A leafless spray: forks into ever finer wood. The number is that of wood throughout."""
    def grow(p, d, long, r, depth):
        b = s.path(p, d, long, .10, .5, 7, .6)
        shade = s.r(.80, 1.18)
        s.twig(b, r, r * .55, (1.02 * shade, .95 * shade, .88 * shade), 4 if depth < 2 else 3)
        if depth == 4 or long < .06:
            return
        n = 15 + 3 * fine if depth == 0 else 7 if depth == 1 else 5
        side = s.rng.choice([-1, 1])
        for i in range(n):
            t = (.04 if depth == 0 else .14) + .84 * (i + s.r(0, .8)) / n
            side = -side
            q, e = at(b, min(.99, t))
            k = s.r(.46, .66) * (1.12 - .55 * t) if depth == 0 else s.r(.34, .56) * (1.12 - .5 * t)
            grow(q, turn(e, side * s.r(.55, 1.05) * (1.1 if fine else 1.), s.r(-.3, .3)), long * k, max(.0034, r * .5), depth + 1)
    grow(np.zeros(3), np.array([s.r(-.08, .08), 1, 0]), 1.70, .019 if not fine else .014, 0)


def grass(s, x0, x1, tall, n, thick, lean=.34, heads=0.):
    for i in range(n):
        x = s.r(x0, x1)
        base = np.array([x, s.r(0, .02), s.r(-.12, .12)])
        g = np.array([s.rng.normal(0, lean), 1, s.rng.normal(0, lean * .6)])
        L = tall * s.r(.55, 1.05)
        s.leaf(base, g, [s.rng.normal(0, .8), s.rng.normal(0, .3), 1], L, thick, LANCE[::2], .2, s.r(.1, .42), s.r(.72, 1.22), s.rng.normal(.03, .06))
        if s.rng.random() < heads:
            t = base + g / np.linalg.norm(g) * L * .98
            for k in range(7):
                s.leaf(t + np.array([0, .018 * k, 0]), np.array([(-1) ** k * .5, 1, 0]), [0, 0, 1], .045, .014, OVATE[::2], .2, .1, 1.25, .16)


def fern(s, x0, x1, tall):
    mid = (x0 + x1) / 2
    for i in range(7):
        a = (i - 3) / 3 * .85
        d = np.array([np.sin(a), np.cos(a), 0])
        stem = np.stack([mid + d[0] * T2 * tall * .62, d[1] * T2 * tall, -.25 * T2 ** 2 * tall], 1)
        s.twig(stem, .010, .003, (1.1, 1.05, .8), 3)
        num, tone = s.r(.12, 1.), s.r(.85, 1.12)
        for k in range(26):
            t = .10 + .88 * k / 26
            p, e = at(stem, min(.99, t))
            for side in (-1, 1):
                s.leaf(p, turn(e, side * 1.15, -.1), [0, 0, 1], .26 * tall * (1.02 - t) ** .8 + .02, .034 * tall, LANCE[::2], .2, .2, tone, None, num)


def bark(s, x0, x1, kind):
    """Plates standing out of a dark ground. Repeats up the trunk: whatever crosses the top comes back at the foot."""
    w = x1 - x0
    s.add([[x0, 0, -.06], [x1, 0, -.06], [x1, 2, -.06], [x0, 2, -.06]], [(0, 1, 2), (0, 2, 3)], {'oak': (.52, .50, .48), 'birch': (1.62, 1.60, 1.54), 'pine': (.62, .44, .34), 'smooth': (.98, .98, .95)}[kind], 0.)
    n = {'oak': 330, 'birch': 70, 'pine': 210, 'smooth': 90}[kind]
    for i in range(n):
        x, y = s.r(x0, x1), s.r(0, 2)
        if kind == 'oak':
            L, W, c = s.r(.10, .34), s.r(.018, .040), np.array([1.06, 1.0, .92]) * s.r(.72, 1.25)
        elif kind == 'birch':
            L, W, c = s.r(.006, .020), s.r(.05, .26), np.array([.34, .31, .29]) * s.r(.6, 1.4)
        elif kind == 'pine':
            L, W, c = s.r(.08, .22), s.r(.035, .080), np.array([1.42, .92, .62]) * s.r(.74, 1.22)
        else:
            L, W, c = s.r(.02, .12), s.r(.03, .16), np.array([1., 1., .97]) * s.r(.80, 1.18)
        z = s.r(-.057, -.050) if kind in ('birch', 'smooth') else s.r(-.045, .0)
        o = np.array([[-.5, -.42], [-.2, -.5], [.3, -.46], [.5, -.3], [.46, .35], [.15, .5], [-.35, .45], [-.5, .2]]) * [W, L] + s.rng.normal(0, .06, (8, 2)) * [W, L]
        for yy in ((y, y - 2) if y + L > 2 else (y, y + 2) if y - L < 0 else (y,)):
            v = np.concatenate([np.c_[np.clip(o[:, 0] + x, x0, x1), o[:, 1] + yy, np.full(8, z)], np.c_[np.clip(o[:, 0] * 1.1 + x, x0, x1), o[:, 1] * 1.05 + yy, np.full(8, -.07)]])
            q = [(0, k, k + 1) for k in range(1, 7)] + [t for k in range(8) for t in ((k, 8 + k, 8 + (k + 1) % 8), (k, 8 + (k + 1) % 8, (k + 1) % 8))]
            s.add(v, q, c, 0.)


def barks(s):
    for i, k in enumerate(('oak', 'birch', 'pine', 'smooth')):
        bark(s, -1 + i * .5 + .012, -1 + i * .5 + .488, k)


def ground(s):
    grass(s, -.92, -.08, 1.55, 420, .020, .22, .22)
    fern(s, .06, .98, 1.15)


# Cell order, row by row from the top left. species.js names the same cells.
CELLS = [('oak', oak), ('maple', maple), ('beech', beech), ('birch', birch),
         ('spruce', spruce), ('fir', fir), ('pine', pine), ('juniper', juniper),
         ('tropic', tropic), ('palm', palm), ('gum', gum), ('acacia', acacia),
         ('twigs', lambda s: twigs(s, 0)), ('whips', lambda s: twigs(s, 1)), ('barks', barks), ('ground', ground)]


def build(name):
    i = [c[0] for c in CELLS].index(name)
    s = Spray(4100 + i * 17)
    CELLS[i][1](s)
    v, f, c, number = s.out()
    if name not in ('barks', 'ground'):  # lean it to the middle of its cell, foot in place, and let it fill the cell
        x0, x1 = v[:, 0].min(), v[:, 0].max()
        v[:, 0] -= (x0 + x1) / 2 * np.clip(v[:, 1] / v[:, 1].max(), 0, 1) ** .7
        v *= min(1.94 / np.ptp(v[:, 0]), 1.95 / v[:, 1].max())
    return v, f, c, number
