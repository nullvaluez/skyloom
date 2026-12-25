"""NATURE: the ground's own relief, sixteen seamless height fields worked out in numpy.

  python ground.py <work dir> [layer ...]

Every layer is a square of so many metres that closes on itself: height in metres and albedo against its
mean (1 = as the place is). Written as PNG: red and green the slope (x to the right, y up the picture, 128 is
flat), blue the height between the layer's lowest and highest point, alpha half the albedo ratio.
ground.json holds what the shader needs: metres across, height range, the mean slope.
"""
import json, os, sys, time
import numpy as np
from PIL import Image

N = 512
rng = np.random.default_rng(11)
YY, XX = np.mgrid[0:N, 0:N] / N


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise(lo, hi, slope=1.5, ax=1., ay=1., seed=None):
    """Filtered noise between lo and hi waves across the tile, mean 0, deviation 1. ax, ay: how much longer its features are that way."""
    r = np.random.default_rng(seed) if seed is not None else rng
    f = np.fft.fft2(r.normal(size=(N, N)))
    k = np.hypot(np.fft.fftfreq(N, 1 / N)[None, :] * ax, np.fft.fftfreq(N, 1 / N)[:, None] * ay)
    band = ss(lo * .5, lo, k) * (1 - ss(hi, hi * 1.6, k)) / np.maximum(k, 1) ** slope
    a = np.fft.ifft2(f * band).real
    return (a - a.mean()) / (a.std() + 1e-9)


def blurred(a, px):
    """Blurred by a bell px pixels wide, closing on itself."""
    k = np.hypot(np.fft.fftfreq(N)[None, :], np.fft.fftfreq(N)[:, None])
    return np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * px * k) ** 2)).real


def cells(n, sx=1., sy=1., warp=0., seed=1):
    """Voronoi: distance to the nearest and second point (in tile widths, stretched), and the number of the cell."""
    r = np.random.default_rng(seed)
    p = r.uniform(size=(n, 2))
    x, y = XX, YY
    if warp:
        x, y = x + warp * noise(3, 24, 1.6, seed=seed + 5), y + warp * noise(3, 24, 1.6, seed=seed + 6)
    d1, d2, who = np.full((N, N), 9.), np.full((N, N), 9.), np.zeros((N, N), int)
    for i, (px, py) in enumerate(p):
        dx, dy = np.abs(x - px) % 1, np.abs(y - py) % 1
        d = np.hypot(np.minimum(dx, 1 - dx) * sx, np.minimum(dy, 1 - dy) * sy)
        near = d < d1
        d2 = np.where(near, d1, np.minimum(d2, d))
        who = np.where(near, i, who)
        d1 = np.minimum(d1, d)
    return d1, d2, who, r


def stamp(h, a, n, size, shape, height, tone, seed, aspect=(.55, 1.), turn=None, where=None):
    """Lay n things on the ground, each on top of what is there. size: metres of radius in pixels; shape(u, v, r) -> height 0..1 or < 0 outside."""
    r = np.random.default_rng(seed)
    for i in range(n):
        s = size(r)
        x, y = r.uniform(0, N, 2)
        if where is not None and r.random() > where[int(y) % N, int(x) % N]:
            continue
        w = int(np.ceil(s)) + 1
        ix, iy = np.arange(int(x) - w, int(x) + w + 1), np.arange(int(y) - w, int(y) + w + 1)
        t = r.uniform(0, 2 * np.pi) if turn is None else turn(r)
        u, v = (ix - x)[None, :] / s, (iy - y)[:, None] / s
        c, z = np.cos(t), np.sin(t)
        k = r.uniform(*aspect)
        b = shape(u * c + v * z, (-u * z + v * c) / k, r)
        g = np.ix_(iy % N, ix % N)
        on = b > 0
        base = np.quantile(h[g], .35)
        top = np.where(on, base + b * height(s, r), -9e9)
        win = top > h[g]
        h[g] = np.where(win, top, h[g])
        a[g] = np.where(win, tone(r) * (.80 + .20 * b), a[g])


def stone(u, v, r):
    """A block: a few planes cut from a dome."""
    t = r.uniform(0, 2 * np.pi, 5)
    d = np.max([np.cos(q) * u + np.sin(q) * v for q in t] + [np.hypot(u, v) * .82], 0)
    lean = r.uniform(-.35, .35, 2)
    return np.where(d < .82, np.minimum(1., (.82 - d) * 3.2) * (.72 + lean[0] * u + lean[1] * v), -1)


def disc(u, v, r):
    return 1 - u * u - v * v


# ---------------------------------------------------------------- the layers: metres across, height, albedo
def runs(r, x0, y0, length, slant, bend, jog):
    """A line that runs down the picture: its x in every row (tile widths), and how far each row lies along it, 0 to 1, or nothing. Straight for tens of metres, then a small step aside."""
    n = max(2, int(length * N))
    knots = max(2, int(length * 9))
    way = np.interp(np.arange(n), np.linspace(0, n, knots + 1), np.r_[0, np.cumsum(r.normal(0, bend, knots))])
    way += np.cumsum(np.where(r.random(n) < 4. / N, r.normal(0, jog, n), 0))
    x, on = np.zeros(N), np.full(N, -1.)
    rows = (int(y0 * N) + np.arange(n)) % N
    x[rows], on[rows] = x0 + slant * np.arange(n) / N + way, np.arange(n) / n
    return x[:, None], on[:, None]


def wall():
    """A big wall of massive stone, 640 m: large calm faces, a few cracks and corners that run up hundreds of metres, arches where a sheet broke away, a ledge or two, and the stains of water."""
    m = 640.
    r = np.random.default_rng(5)
    h = 6.5 * noise(1, 3, 1.2, 1., 2.2, seed=1) + 1.0 * noise(4, 16, 1.6, 1., 3., seed=2) + .10 * noise(30, 160, 1., seed=3)
    a = np.ones((N, N))
    _, _, who, q = cells(16, 1., .4, .03, 21)
    at, gx, gy = np.random.default_rng(21).uniform(size=(16, 2)), q.normal(size=16), q.normal(size=16)
    face = gx[who] * ((XX - at[who, 0] + .5) % 1 - .5) + .5 * gy[who] * ((YY - at[who, 1] + .5) % 1 - .5)
    h += 16. * blurred(face, 4)  # leaning this way and that, their edges worn
    side = lambda x: (XX - x + .5) % 1 - .5
    # length, slant, how far the one side stands out, how far that carries, the groove itself
    for n, lo, hi, slant, out, carry, groove in [(5, .55, .98, .05, 3.4, .075, 1.), (8, .2, .5, .08, 1.9, .045, .8), (9, .07, .2, .12, .9, .02, .6), (5, .12, .34, .75, 1.6, .03, .7)]:
        for _ in range(n):
            x, on = runs(r, r.uniform(), r.uniform(), r.uniform(lo, hi), r.normal(0, slant), .0035, .004)
            d, ends = side(x) * r.choice([-1, 1]), ss(0, .10, on) * (1 - ss(.86, 1, on)) * (on >= 0)
            h += ends * out * r.uniform(.6, 1.3) * np.where(d > 0, np.exp(-np.maximum(d, 0) / carry), 0)
            thin = np.exp(-(d * N / .75) ** 2) * ends * groove
            h -= .55 * thin
            a *= 1 - .30 * thin
    for i in range(4):  # arches: under a curved lip the sheet is gone
        cx, cy, w, t = r.uniform(), r.uniform(), r.uniform(.06, .2), r.uniform(1.6, 4.)
        dx, dy = (XX - cx + .5) % 1 - .5, (YY - cy + .5) % 1 - .5
        lip = -np.sqrt(np.maximum(0, 1 - (dx / w) ** 2)) ** r.uniform(.8, 1.6) * w * r.uniform(.4, .8) + .004 * noise(3, 14, 1.4, seed=60 + i)
        under = (np.abs(dx) < w) * ss(-.0015, .0015, dy - lip) * (1 - ss(.0, .20, dy - lip))
        h -= t * under
        a *= 1 + .07 * under
    for i in range(7):  # ledges
        cx, cy, w, t = r.uniform(), r.uniform(), r.uniform(.04, .16), r.uniform(.9, 2.2)
        dx, dy = (XX - cx + .5) % 1 - .5, (YY - cy + .010 * noise(2, 10, 1.4, seed=100 + i) + .5) % 1 - .5
        on = 1 - ss(w * .5, w, np.abs(dx))
        h += t * on * ss(-.002, .002, dy) * (1 - ss(.0, .10, dy))
        a *= 1 + on * .22 * np.exp(-((dy + .003) / .004) ** 2)
    # Water comes over the rim or out of a crack in a few places, and has left a dark curtain there, fine threads side by side.
    threads = .55 + .45 * np.clip(noise(24, 200, .5, 1., 40., seed=31), -1, 1)
    for i in range(34):
        x, on = runs(r, r.uniform(), r.uniform(), r.uniform(.10, .72), 0, .0012, .0)
        w = r.uniform(.0016, .013)
        a *= 1 - r.uniform(.18, .50) * np.exp(-np.abs(side(x) / w) ** 2.6) * (on >= 0) * ss(0, .03, on) * (1 - ss(.35, 1, on)) * threads
    a *= 1 + .085 * noise(2, 9, 1.2, 1., 1.6, seed=34) + .030 * noise(60, 240, .4, seed=35)
    return m, h, a


def beds():
    """Bedded rock, 320 m: a few thick beds that stand out as walls, thin ones between them, soft ones that fall back under their own rubble. A ledge runs for tens of metres and is gone; joints split the hard beds here and there."""
    m = 320.
    r = np.random.default_rng(41)
    edges, y = [0.], 0.
    while y < 1:
        y += r.choice([.012, .025, .05, .10, .15], p=[.22, .24, .22, .20, .12]) * r.uniform(.75, 1.3)
        edges.append(min(y, 1.))
    e = np.array(edges[:-1])
    n = len(e)
    warp = (YY + .012 * noise(1, 4, 1.4, 2.5, 1., seed=42) + .0022 * noise(8, 60, 1., 2., 1., seed=43)) % 1
    who = np.searchsorted(e, warp, 'right') - 1
    top = np.append(e[1:], 1.)[who]
    t = (warp - e[who]) / np.maximum(1e-6, top - e[who])  # 0 at the top of a bed (the picture's upper edge), 1 at its foot
    thick = (top - e[who]) * m
    hard = r.uniform(0, 1, n)
    out, tone = np.where(hard > .5, 1.2 + 4.2 * hard * np.minimum(1, np.diff(np.append(e, 1.)) / .06), .3), r.normal(size=n)
    soft = hard[who] <= .5
    # Along the wall a bed stands out here and is worn back there.
    runs_on = np.stack([ss(-.5, .7, noise(1, 6, 1.3, seed=200 + i)[0]) for i in range(n)])
    there = runs_on[who, np.arange(N)[None, :]]
    h = out[who] * there * ss(0, .06, t) * (1 - .25 * ss(.5, 1, t)) + np.where(soft, 1.8 * t, 0) + .9 * noise(3, 24, 1.5, 1., 1.2, seed=44) + .16 * noise(24, 160, 1.1, seed=48)
    d1, d2, cell, q = cells(130, 1., .5, .010, 45)
    joint = np.exp(-((d2 - d1) / .0032) ** 2) * ss(-.1, .9, noise(2, 9, 1.2, seed=49))
    lift = q.normal(size=130)
    h += np.where(soft, .2, 1.) * (.55 * lift[cell] - .8 * joint)
    a = 1 + .13 * tone[who] + .04 * lift[cell] - .24 * joint * ~soft
    a *= 1 + there * (-.34 * np.exp(-((1 - t) * thick / .9) ** 2) + .16 * np.exp(-(t * thick / .7) ** 2)) * ~soft
    a *= 1 - .22 * ss(.5, 1.6, noise(12, 80, .8, 1., 9., seed=46)) + .04 * noise(60, 230, .4, seed=47)
    return m, blurred(h, .7), a


def crag():
    """Stone near by, 40 m: broken faces that lean this way and that, blocks proud of their neighbours, a crack here and there, grain."""
    m = 40.
    h = .7 * noise(1, 4, 1.2, seed=51)
    a = np.ones((N, N))
    for n, lean, off, crack, wide, seed in [(13, 1.5, .55, .45, .006, 52), (46, .75, .22, .22, .004, 53), (210, .34, .09, .08, .0028, 54)]:
        d1, d2, who, r = cells(n, 1., .5, .010, seed)
        lift, gx, gy, tone, at = r.normal(size=n), r.normal(size=n), r.normal(size=n), r.normal(size=n), np.random.default_rng(seed).uniform(size=(n, 2))
        dx, dy = (XX - at[who, 0] + .5) % 1 - .5, (YY - at[who, 1] + .5) % 1 - .5
        h += off * lift[who] + lean * (gx[who] * dx + gy[who] * dy) * n ** .5
        gap, open_ = (d2 - d1) / wide, ss(.35, 1.3, noise(2, 9, 1.2, seed=seed + 40))  # most edges only step, some have opened
        h -= crack * np.exp(-gap ** 2) * open_
        a *= 1 + .05 * tone[who] - .30 * np.exp(-(gap * 1.2) ** 2) * open_
    h = blurred(h, .8) + .035 * noise(30, 220, .7, seed=55)
    a *= 1 + .09 * noise(5, 40, .8, seed=56) + .06 * noise(60, 250, .3, seed=57)
    return m, h, a


def scree():
    m = 24.
    p = N / m
    h, a = .30 * noise(1, 6, 1.4, seed=61), np.full((N, N), .82) + .06 * noise(60, 250, .3, seed=62)
    for n, lo, hi, seed in [(5200, .09, .22, 63), (1500, .2, .5, 64), (240, .45, 1.1, 65), (26, 1., 1.9, 66)]:
        stamp(h, a, n, lambda r: r.uniform(lo, hi) * p, stone, lambda s, r: s / p * r.uniform(.55, 1.0), lambda r: r.uniform(.78, 1.28), seed, (.6, 1.))
    return m, h, a


def gravel():
    m = 6.
    p = N / m
    h, a = .05 * noise(1, 7, 1.3, seed=71), np.full((N, N), .88) + .10 * noise(20, 250, .4, seed=72)
    for n, lo, hi, seed in [(9000, .012, .03, 73), (1800, .025, .06, 74), (150, .06, .14, 75)]:
        stamp(h, a, n, lambda r: max(1.1, r.uniform(lo, hi) * p), stone, lambda s, r: s / p * .8, lambda r: r.uniform(.72, 1.42), seed)
    return m, h, a


def strokes(h, a, n, length, rise, tone, seed, heads=None, lean=.9, clump=0, bias=None):
    """Blades: thin lines that rise from a foot and bend over, the later over the earlier."""
    r = np.random.default_rng(seed)
    if clump:
        c = r.uniform(0, N, (clump, 2))
        k = r.integers(0, clump, n)
        foot = c[k] + r.normal(0, 3.2, (n, 2))
    else:
        foot = r.uniform(0, N, (n, 2))
    az = r.uniform(0, 2 * np.pi, n) if bias is None else r.normal(bias[0], bias[1], n)
    L, up, tn = r.uniform(*length, n), r.uniform(*rise, n), r.uniform(*tone, n)
    steps = int(length[1]) + 2
    for t in np.linspace(0, 1, steps):
        x = (foot[:, 0] + np.cos(az) * L * t * lean).astype(int) % N
        y = (foot[:, 1] + np.sin(az) * L * t * lean).astype(int) % N
        z = up * (1.6 * t - .75 * t * t) + 1e-4
        order = np.argsort(z)
        x, y, zz, tt = x[order], y[order], z[order], (tn * (.55 + .55 * t))[order]
        win = zz > h[y, x]
        h[y[win], x[win]] = zz[win]
        a[y[win], x[win]] = tt[win]


def meadow():
    """Rough grass, 5 m: tussocks, dry stalks between."""
    m = 5.
    h, a = .03 * noise(2, 12, 1.2, seed=81), np.full((N, N), .55) + .06 * noise(30, 250, .3, seed=82)
    strokes(h, a, 30000, (6, 15), (.05, .16), (.72, 1.18), 83)
    strokes(h, a, 22000, (10, 26), (.12, .34), (.80, 1.30), 84, clump=420)
    strokes(h, a, 2600, (14, 34), (.18, .40), (1.35, 1.85), 85)
    return m, h, a


def lawn():
    m = 3.
    h, a = .0035 * noise(2, 14, 1.2, seed=91), np.full((N, N), .72) + .05 * noise(30, 250, .3, seed=92)
    strokes(h, a, 60000, (3, 8), (.02, .05), (.82, 1.20), 93)
    strokes(h, a, 1500, (3, 9), (.03, .06), (1.35, 1.7), 94)
    return m, h, a


def stubble():
    """A field after the harvest, 9.12 m: twelve rows up the picture, cut stalks, straw between them over dark soil."""
    m = 9.12
    row = np.cos(XX * 2 * np.pi * 12)
    h, a = .05 * row + .015 * noise(20, 200, .8, seed=101), np.full((N, N), .58) + .06 * noise(20, 250, .4, seed=102)
    strokes(h, a, 5200, (8, 26), (.04, .10), (.9, 1.5), 103)
    r = np.random.default_rng(104)
    for k in range(12):
        for q in range(66):
            x, y = (k / 12 + r.normal(0, .0022)) * N, (q + r.uniform(-.3, .3)) / 66 * N
            for j in range(7):
                i, l = int(x + r.integers(-2, 3)) % N, int(y + r.integers(-3, 4)) % N
                h[l, i], a[l, i] = r.uniform(.20, .34), r.uniform(1.4, 2.1)
    strokes(h, a, 900, (10, 30), (.08, .14), (1.3, 1.95), 105)
    return m, h, a


def plough():
    """Turned earth, 7.2 m: sixteen furrows up the picture, clods, a little straw."""
    m = 7.2
    p = N / m
    w = XX * 16 + .10 * noise(2, 16, 1.3, seed=111)
    h = .17 * np.abs(np.sin(np.pi * w)) ** .8 + .018 * noise(10, 120, .8, seed=112)
    a = .74 + .34 * (h - h.min()) / np.ptp(h) + .05 * noise(20, 250, .4, seed=113)
    for n, lo, hi, seed in [(2600, .02, .045, 114), (420, .05, .10, 115), (50, .10, .17, 116)]:
        stamp(h, a, n, lambda r: max(1.2, r.uniform(lo, hi) * p), stone, lambda s, r: s / p * .8, lambda r: r.uniform(.78, 1.25), seed)
    strokes(h, a, 700, (6, 18), (.10, .16), (1.5, 2.0), 117)
    return m, h, a


def litter():
    """The floor of a leafy wood, 5 m: leaves on leaves, sticks."""
    m = 5.
    p = N / m
    h, a = .05 * noise(1, 8, 1.3, seed=121), np.full((N, N), .55)
    leaf = lambda u, v, r: np.where(np.abs(v) < (1 - u * u) * (1 + .25 * np.sin(9 * u + r.uniform(0, 6))), .55 + .45 * np.abs(v) + .25 * u * u, -1)
    stamp(h, a, 9500, lambda r: r.uniform(.035, .075) * p, leaf, lambda s, r: .012 + .02 * r.random(), lambda r: r.choice([.62, .85, 1.05, 1.25, 1.6], p=[.18, .27, .27, .2, .08]), 122, (.45, .8))
    strokes(h, a, 260, (20, 90), (.03, .06), (.5, .9), 123, lean=1.)
    return m, h, a


def ripples():
    m = 12.
    w = XX * 17 + 1.5 * noise(1, 5, 1.6, seed=131) * .5 + .16 * noise(6, 30, 1.2, seed=132)
    t = w % 1
    h = .055 * np.where(t < .7, t / .7, (1 - t) / .3) * (1 + .35 * noise(2, 9, 1.2, seed=133)) + .0035 * noise(60, 250, .3, seed=134)
    a = 1 + .10 * (t < .7) * (t / .7 - .5) - .16 * (t >= .7) + .035 * noise(40, 250, .3, seed=135)
    return m, h, a


def snow():
    """Wind-packed snow, 60 m: long low waves, sharp little edges that all look one way."""
    m = 60.
    f = noise(3, 26, 1.1, .45, 1.6, seed=141)
    h = .16 * noise(1, 5, 1.4, seed=142) + .10 * np.where(f > 0, np.abs(f) ** .6, -np.abs(f) ** .9 * .4) + .012 * noise(40, 220, .6, .5, 1.5, seed=143)
    return m, h, 1 + .035 * noise(4, 60, .8, .5, 1.5, seed=144)


def moss():
    """Heath and dwarf scrub from above, 16 m: cushions of all sizes, stones between."""
    m = 16.
    p = N / m
    h, a = .06 * noise(2, 14, 1.2, seed=151), np.full((N, N), .75) + .10 * noise(30, 250, .3, seed=152)
    stamp(h, a, 420, lambda r: r.uniform(.08, .3) * p, stone, lambda s, r: s / p * .7, lambda r: r.uniform(1.3, 1.8), 153)
    stamp(h, a, 5200, lambda r: r.uniform(.10, .34) * p, disc, lambda s, r: s / p * r.uniform(.6, 1.1), lambda r: r.uniform(.70, 1.25), 154, (.7, 1.))
    h += .02 * noise(80, 250, .3, seed=155)
    a *= 1 + .10 * noise(70, 250, .2, seed=156)
    return m, h, a


def crop():
    """A crop in leaf, 9.12 m: twelve closed rows up the picture."""
    m = 9.12
    h, a = .04 * np.cos(XX * 2 * np.pi * 12), np.full((N, N), .42) + .05 * noise(20, 250, .4, seed=161)
    r = np.random.default_rng(162)
    n = 26000
    fx = (r.integers(0, 12, n) / 12 + r.normal(0, .006, n)) * N
    fy = r.uniform(0, N, n)
    az, L, up, tn = r.uniform(0, 2 * np.pi, n), r.uniform(8, 17, n), r.uniform(.25, .75, n), r.uniform(.72, 1.35, n)
    for t in np.linspace(0, 1, 19):
        x, y, z = (fx + np.cos(az) * L * t).astype(int) % N, (fy + np.sin(az) * L * t).astype(int) % N, up * (1.5 * t - .8 * t * t) + .1
        o = np.argsort(z)
        x, y, z, tt = x[o], y[o], z[o], (tn * (.6 + .5 * t))[o]
        w = z > h[y, x]
        h[y[w], x[w]] = z[w]
        a[y[w], x[w]] = tt[w]
    return m, h, a


LAYERS = [wall, beds, crag, scree, gravel, meadow, lawn, stubble, plough, litter, ripples, snow, moss, crop]

if __name__ == '__main__':
    work = sys.argv[1]
    out = os.path.join(work, 'ground')
    os.makedirs(out, exist_ok=True)
    facts_at = os.path.join(out, 'ground.json')
    facts = json.load(open(facts_at)) if os.path.exists(facts_at) else {}
    for f in LAYERS:
        name = f.__name__
        if len(sys.argv) > 2 and name not in sys.argv[2:]:
            continue
        t0 = time.time()
        m, h, a = f()
        step = 2 * m / N
        gx, gy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / step, -(np.roll(h, -1, 0) - np.roll(h, 1, 0)) / step
        a = a / a.mean()
        lo, hi = np.quantile(h, .002), np.quantile(h, .998)
        reach = min(5., float(np.quantile(np.abs(np.r_[gx.ravel(), gy.ravel()]), .995)))  # steeper is a wall whatever the number, and the byte must still tell the gentle ones apart
        level = lambda g: 128 + 127 * np.clip(g / reach, -1, 1)  # flat is a whole number
        px = np.stack([level(gx), level(gy), 255 * np.clip((h - lo) / (hi - lo), 0, 1), 127.5 * np.clip(a, 0, 2)], -1)
        Image.fromarray((px + .5).astype('u1'), 'RGBA').save(os.path.join(out, name + '.png'))
        facts[name] = {'m': m, 'range': round(float(hi - lo), 3), 'reach': round(reach, 3)}
        print(f"[ground] {name:8s} {m:6.1f} m  height {hi - lo:6.2f} m  slope to {reach:.2f}  albedo {a.std():.2f}  {time.time() - t0:.1f} s", flush=True)
        json.dump(facts, open(facts_at, 'w'))
