"""
The surfaces of the landmarks, drawn by script: `python sheets.py <out folder> [names...]`, then
`node scripts/finish/pack-textures.mjs <out folder>/spec.json`.

Same format as CITY's facades (art/finish/city): A = colour, tintable parts at 0.5 linear, alpha = how much the
tint takes; D = roughness, glass (metal on a plain sheet), occlusion, relief. A facade is two sheets of 4 bays by
4 storeys (shaft: A, B, C, belt; trim: ground, second, top, blank), relief 1 m each way. A plain sheet is SIZE
metres square and repeats, relief 0.125 m each way. Row 0 of the picture is the foot (v = 0).
"""
import json, os, sys
import numpy as np
from PIL import Image

N, SS = 512, 3
W = N * SS
rng = np.random.default_rng(7)


def lin(c):
    c = np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)]) / 255 if isinstance(c, str) else np.array(c, float)
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4) if isinstance(c, np.ndarray) else c


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)


def noise(seed, beta=1.8, lo=1, hi=200, stretch=(1, 1), n=W):
    """Periodic noise, mean 0, spread 1. stretch = (x, y) pulls the grain."""
    r = np.random.default_rng(seed)
    f = np.fft.rfft2(r.standard_normal((n, n)))
    ky, kx = np.meshgrid(np.fft.fftfreq(n) * n * stretch[1], np.fft.rfftfreq(n) * n * stretch[0], indexing='ij')
    k = np.hypot(kx, ky)
    a = np.where((k >= lo) & (k <= hi), np.maximum(k, 1) ** (-beta / 1.0), 0)
    g = np.fft.irfft2(f * a, s=(n, n))
    return (g - g.mean()) / g.std()


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def occlusion(h, metre_px, reach):
    """Share of the sky a point of the relief sees; h in metres, wraps."""
    s = 4  # a quarter of the pixels is plenty
    q = h.reshape(W // s, s, W // s, s).mean((1, 3))
    px = metre_px / s
    out = np.zeros_like(q)
    for k in range(12):
        a = k / 12 * 2 * np.pi
        top = np.zeros_like(q)
        for d in np.geomspace(.03, reach, 7):
            dx, dy = int(round(np.cos(a) * d * px)), int(round(np.sin(a) * d * px))
            if dx or dy:
                top = np.maximum(top, (np.roll(q, (-dy, -dx), (0, 1)) - q) / d)
        out += 1 - top / np.sqrt(1 + top * top)
    out = np.asarray(Image.fromarray((out / 12).astype(np.float32)).resize((W, W), Image.BILINEAR))
    return np.clip(out, 0, 1)


class Sheet:
    def __init__(s, name, w, h, rgb=.5, mask=1., rough=.85, g=0., reach=None, relief=.125):
        s.name, s.w, s.h, s.relief = name, w, h, relief
        s.H = np.zeros((W, W)); s.C = np.ones((W, W, 3)) * lin(rgb) if isinstance(rgb, str) else np.ones((W, W, 3)) * rgb
        s.M = np.full((W, W), float(mask)); s.R = np.full((W, W), float(rough)); s.G = np.full((W, W), float(g))
        s.x = (np.arange(W) + .5) / W * w; s.y = (np.arange(W) + .5) / W * h
        s.reach = reach or .4

    def span(s, a, b, axis):
        c, L = (s.x, s.w) if axis else (s.y, s.h)
        a0, l = a % L, b - a
        return ((c - a0) % L) < l

    def box(s, x0, y0, x1, y1, h=None, rgb=None, mask=None, rough=None, g=None, add=None):
        m = np.ix_(s.span(y0, y1, 0), s.span(x0, x1, 1))
        s.paint(m, h, rgb, mask, rough, g, add)

    def paint(s, m, h=None, rgb=None, mask=None, rough=None, g=None, add=None):
        if h is not None: s.H[m] = h
        if add is not None: s.H[m] += add
        if rgb is not None: s.C[m] = lin(rgb) if isinstance(rgb, str) else rgb
        if mask is not None: s.M[m] = mask
        if rough is not None: s.R[m] = rough
        if g is not None: s.G[m] = g

    def grid(s):
        return np.meshgrid(s.x, s.y)

    def mottle(s, seed, amount, beta=1.5, lo=1, hi=120, stretch=(1, 1), where=None):
        n = 1 + amount * noise(seed, beta, lo, hi, stretch)
        s.C *= (np.where(where, n, 1) if where is not None else n)[..., None]

    def save(s, out):
        ao = getattr(s, 'pane', None)
        if ao is None: ao = occlusion(s.H, W / s.w, s.reach)
        half = lambda a: a.reshape(N, SS, N, SS, *a.shape[2:]).mean((1, 3))
        A = np.dstack([srgb(half(s.C)), np.clip(half(s.M), 0, 1)])
        D = np.dstack([half(s.R), half(s.G), half(ao), np.clip(.5 + half(s.H) * .5 / s.relief, 0, 1)])
        Image.fromarray((np.clip(A, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(f'{out}/{s.name}-A.png')
        Image.fromarray((np.clip(D, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(f'{out}/{s.name}-D.png')


SHEETS, SIZE = {}, {}


def sheet(size):
    def wrap(f):
        SHEETS[f.__name__] = f; SIZE[f.__name__] = size
        return f
    return wrap


def facade(f):
    SHEETS[f.__name__] = f; SIZE[f.__name__] = 0
    return f


# --- plain sheets ----------------------------------------------------------------------------------------------
def courses(s, rows, lo, hi, joint, depth, tone, bulge, seed):
    """Blocks in courses, every block its own tone and face."""
    r = np.random.default_rng(seed); ch = s.h / rows
    X, Y = s.grid()
    for i in range(rows):
        x, cuts = r.uniform(0, lo), []
        end = x + s.w
        while x < end - lo * .7:
            l = min(r.uniform(lo, hi), end - x)
            if end - x - l < lo * .7: l = end - x
            cuts.append((x, l)); x += l
        for x, l in cuts:
            m = np.ix_(s.span(i * ch, (i + 1) * ch, 0), s.span(x, x + l, 1))
            u, v = ((X[m] - x) % s.w), Y[m] - i * ch
            edge = np.minimum(np.minimum(u, l - u), np.minimum(v, ch - v))
            s.H[m] = np.where(edge < joint, -depth, bulge * smooth(joint, joint + .09, edge))
            t = 1 + tone * r.normal()
            s.C[m] *= np.where(edge < joint, .82, t)[..., None]
            s.C[m] *= (1 + .02 * tone / .1 * np.array([1, 0, -1]) * r.normal())


@sheet(8)
def ashlar(s):  # granite and limestone of the bridge towers, rock-faced, weathered
    courses(s, 11, 1.1, 2.3, .016, .035, .13, .03, 3)
    rock = noise(11, 1.35, 8, 400)
    s.H += np.where(s.H > -.01, .012 * rock, 0)
    s.mottle(12, .10, 1.1, 3, 300)
    run = np.maximum(0, noise(13, 1.4, 2, 90, (1, 9)))  # dirt runs down
    s.C *= (1 - .13 * np.clip(run, 0, 2))[..., None]
    s.R[:] = .92


@sheet(6)
def limestone(s):  # smooth Indiana limestone in large panels
    courses(s, 6, 1.2, 2.0, .008, .018, .045, 0, 5)
    s.mottle(21, .035, 1.6, 1, 200)
    s.C *= (1 - .06 * np.clip(noise(22, 1.5, 2, 60, (1, 10)), 0, 2))[..., None]
    s.R[:] = .82


@sheet(4)
def brickwork(s):
    courses(s, 52, .19, .23, .005, .008, .17, 0, 6)
    s.mottle(31, .08, 1.4, 1, 80)


@sheet(4)
def steelwork(s):  # riveted, painted plate
    X, Y = s.grid(); s.R[:] = .58
    for x in (0, 2): s.box(x - .16, 0, x + .16, 4, add=.014)
    for y in (0, 2): s.box(0, y - .16, 4, y + .16, add=.014)
    fx, fy = (X + .5) % 2 - .5, (Y + .5) % 2 - .5
    for (a, b) in ((fx, Y), (fy, X)):
        for off in (-.09, .09):
            d = np.hypot(a - off, (b + .075) % .15 - .075)
            s.H += np.where(d < .019, .013 * np.sqrt(np.clip(1 - (d / .019) ** 2, 0, 1)), 0)
    s.mottle(41, .05, 1.7, 1, 60)
    rust = .55 * smooth(1.9, 3.4, noise(42, .7, 14, 200, (1, 7)) + .9 * np.exp(-np.abs(fy + .12) * 12))
    s.C = s.C * (1 - rust[..., None]) + lin('#6b4028') * rust[..., None]
    s.M *= 1 - rust; s.R += .3 * rust


@sheet(2.4)
def steel(s):  # plain painted steel for members
    s.mottle(51, .05, 1.6, 1, 60); s.R[:] = .55
    streak = .6 * smooth(1.9, 3.2, noise(52, .8, 10, 160, (1, 6)))
    s.C = s.C * (1 - .7 * streak[..., None]) + lin('#74492f') * .7 * streak[..., None]; s.M *= 1 - .7 * streak


@sheet(4.572)
def floorbeams(s):  # a bridge floor from below: beams every 7.5 ft, stringers between them
    s.C *= .55
    for i in range(3): s.box(i * 1.524 - .07, 0, i * 1.524 + .07, 4.572, h=.06)
    for i in range(2):
        s.box(0, i * 2.286 - .16, 4.572, i * 2.286 + .16, h=.115, rgb=.5)
        s.box(0, i * 2.286 - .03, 4.572, i * 2.286 + .03, h=.09, rgb=.42)
    s.mottle(61, .10, 1.5, 1, 90); s.R[:] = .7
    s.reach = .5


@sheet(24)
def road(s):  # two lanes across, 24 m along: u across, v along
    s.w = 6.6; s.x = (np.arange(W) + .5) / W * s.w
    s.C[:] = lin('#3f4042'); s.M[:] = 0; s.R[:] = .9
    for x in (.0, 3.3):  # wheel tracks darker than the crown of the lane
        for t in (.75, 2.45):
            s.C *= (1 - .10 * np.exp(-(((s.x - x - t + 3.3) % 6.6 - 3.3) / .32) ** 2))[None, :, None]
    s.mottle(71, .07, 1.2, 1, 300)
    s.mottle(72, .08, 1.7, 1, 12, (6, 1))
    for x in (0, 3.3):
        for y in (0, 12): s.box(x - .065, y, x + .065, y + 3.2, rgb='#c9c6ba', rough=.7)


@sheet(3)
def planks(s):  # a boardwalk, boards across
    r = np.random.default_rng(8); s.C[:] = lin('#8a7a66'); s.M[:] = 0
    for i in range(20):
        y = i * .15; s.box(0, y, 3, y + .008, h=-.03, rgb='#2b241d')
        m = np.ix_(s.span(y + .008, y + .15, 0), np.ones(W, bool)); s.C[m] *= 1 + .16 * r.normal()
    s.C *= (1 + .10 * noise(82, 1.2, 2, 300, (.2, 6)))[..., None]


@sheet(2.4)
def stainless(s):  # chrome-nickel sheet with standing seams
    s.C[:] = lin('#b9bdc0'); s.M[:] = .0; s.G[:] = 1; s.R[:] = .24
    for i in range(4): s.box(i * .6 - .022, 0, i * .6 + .022, 2.4, h=.05, rough=.3)
    s.box(0, 0, 2.4, .012, h=-.012)
    s.mottle(91, .035, 1.4, 1, 30, (5, 1)); s.R += .05 * noise(92, 1.4, 2, 200, (6, 1))


@sheet(3)
def metal(s):  # smooth cladding panels
    s.G[:] = .75; s.R[:] = .34
    for i in range(2): s.box(i * 1.5 - .008, 0, i * 1.5 + .008, 3, h=-.012); s.box(0, i * 1.5 - .008, 3, i * 1.5 + .008, h=-.012)
    s.mottle(95, .03, 1.6, 1, 40)


@sheet(4)
def louvres(s):
    X, Y = s.grid(); f = (Y % .2) / .2
    s.H = .06 * (1 - f); s.C *= (.25 + .75 * f)[..., None]; s.R[:] = .6; s.G[:] = .3
    for i in range(3): s.box(i * 4 / 3 - .05, 0, i * 4 / 3 + .05, 4, h=.07, rgb=.55)


@sheet(8)
def concrete(s):
    r = np.random.default_rng(9)
    for i in range(4):
        for j in range(3):
            m = np.ix_(s.span(i * 2, i * 2 + 2, 0), s.span(j * 8 / 3, (j + 1) * 8 / 3, 1)); s.C[m] *= 1 + .035 * r.normal()
            for dx in (.4, 2.27):
                for dy in (.45, 1.55):
                    X, Y = s.grid(); d = np.hypot((X - j * 8 / 3 - dx + 4) % 8 - 4, (Y - i * 2 - dy + 4) % 8 - 4); s.paint(d < .035, add=-.02)
    for i in range(4): s.box(0, i * 2 - .008, 8, i * 2 + .008, h=-.008)
    for j in range(3): s.box(j * 8 / 3 - .008, 0, j * 8 / 3 + .008, 8, h=-.008)
    s.mottle(101, .05, 1.7, 1, 200); s.C *= (1 - .10 * np.clip(noise(102, 1.4, 2, 60, (1, 9)), 0, 2))[..., None]


@sheet(4.572)
def truss(s):  # stiffening truss of the Brooklyn Bridge as a panel with holes: G is how much steel there is
    X, Y = s.grid(); h = s.h
    s.G[:] = 0
    bars = np.zeros((W, W), bool)
    for i in range(2): bars |= np.abs((X - i * 2.286 + 2.286) % 4.572 - 2.286) < .10
    for sgn in (1, -1): bars |= np.abs(((X - sgn * Y + h) % h) - h / 2) < .085
    bars |= (Y < .26) | (Y > h - .26)
    s.paint(bars, h=.05, g=1.); s.R[:] = .6


@sheet(1)
def plain(s):
    s.R[:] = .6


@sheet(1)
def lampglass(s):  # dark by day, for surfaces that glow by themselves at night
    s.C[:] = .03; s.R[:] = .12


def bars(s, lines, width, h=.05):
    """Steel between holes: lines as (x0, y0, x1, y1) in shares of the sheet, repeated on every side; width in shares of its height."""
    X, Y = s.grid(); X = X / s.w; Y = Y / s.h; on = np.zeros((W, W), bool)
    for x0, y0, x1, y1 in lines:
        for ox in (-1, 0, 1):
            for oy in (-1, 0, 1):
                ax, ay, bx, by = x0 + ox, y0 + oy, x1 + ox, y1 + oy
                t = np.clip(((X - ax) * (bx - ax) + (Y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1)
                on |= np.hypot(X - ax - t * (bx - ax), Y - ay - t * (by - ay)) < width / 2
    s.paint(on, h=h, g=1.)


@sheet(1)
def lacing(s):  # one face of a built-up member: two angles joined by crossed flats; u across, v along
    s.G[:] = 0; s.R[:] = .6
    bars(s, [(.1, 0, .9, .5), (.9, 0, .1, .5), (.1, .5, .9, 1), (.9, .5, .1, 1)], .085, h=.02)
    s.box(0, 0, .17, 1, h=.05, g=1.); s.box(.83, 0, 1, 1, h=.05, g=1.)
    X, Y = s.grid()
    for x in (.085, .915): s.paint(np.hypot(X - x, (Y + .0625) % .125 - .0625) < .022, add=.02)


@sheet(1)
def warren(s):  # a panel of a Warren truss with its posts, chord to chord
    s.G[:] = 0; s.R[:] = .6
    bars(s, [(0, 0, .5, 1), (.5, 1, 1, 0)], .07); s.box(-.018, 0, .018, 1, h=.05, g=1.); s.box(.482, 0, .518, 1, h=.05, g=1.)
    s.box(0, 0, 1, .10, h=.07, g=1.); s.box(0, .90, 1, 1, h=.07, g=1.)


@sheet(1)
def lattice(s):  # two panels of a deep truss whose diagonals cross twice
    s.G[:] = 0; s.R[:] = .6
    bars(s, [(0, 0, 1, 1), (1, 0, 0, 1), (.5, 0, 1.5, 1), (1.5, 0, .5, 1)], .042); s.box(-.022, 0, .022, 1, h=.05, g=1.); s.box(.478, 0, .522, 1, h=.05, g=1.)
    s.box(0, 0, 1, .065, h=.07, g=1.); s.box(0, .935, 1, 1, h=.07, g=1.)


@sheet(1)
def xbrace(s):  # a braced panel of a steel tower between its posts
    s.G[:] = 0; s.R[:] = .6
    bars(s, [(0, 0, 1, 1), (1, 0, 0, 1)], .085); s.box(0, 0, 1, .055, h=.05, g=1.); s.box(0, .945, 1, 1, h=.05, g=1.)


@sheet(3)
def soapstone(s):  # a skin of small triangles of pale soapstone, cast in bands
    X, Y = s.grid(); a, b = X / .06, (Y / .052); i, j = np.floor(a + .5 * (np.floor(b) % 2)), np.floor(b)
    up = ((a + .5 * (j % 2)) % 1 + (b % 1) * .5) % 1 > (b % 1)
    r = np.random.default_rng(17).normal(size=(64, 128, 2)); tone = r[(j % 58).astype(int) % 64, (i % 50).astype(int) % 128, up.astype(int)]
    s.C *= (1 + .045 * tone)[..., None]; s.mottle(131, .07, 1.6, 1, 60)
    s.C *= (1 - .10 * np.clip(noise(132, 1.4, 2, 60, (1, 8)), 0, 2))[..., None]; s.R[:] = .8
    for y in (0, 1.5): s.box(0, y - .006, 3, y + .006, h=-.006)


@sheet(16)
def rock(s):  # gneiss of the peaks of Rio: dark water stains down pale rock, moss and shrubs in the cracks
    big, run, fine = noise(141, 1.7, 1, 40), noise(142, 1.3, 2, 90, (1, 6)), noise(143, 1.3, 6, 300)
    s.C[:] = lin('#8d857a'); s.M[:] = .0; s.R[:] = .92
    s.C *= (1 + .14 * big + .08 * fine)[..., None]
    wet = smooth(.2, 1.6, run); s.C = s.C * (1 - .62 * wet[..., None]) + lin('#33322f') * .62 * wet[..., None]
    crack = np.exp(-(np.abs(noise(144, 1.5, 2, 50, (1.6, 1))) / .05) ** 2)
    s.H = .055 * big + .035 * fine - .09 * crack
    green = smooth(.9, 1.7, noise(145, 1.5, 2, 120) - .5 * wet + .5 * crack); s.C = s.C * (1 - green[..., None]) + lin('#3d4a2a') * green[..., None] * (1 + .25 * fine[..., None])
    s.C = np.clip(s.C * (1 - .4 * crack)[..., None], .01, .9); s.H = np.clip(s.H, -.12, .12); s.reach = 1.2


@sheet(1)
def sails(s):  # a lid of the Opera House: glossy white tiles in a chevron, matt cream ones along its edges
    X, Y = s.grid(); u = np.abs(X - .5) * 2; row = (Y * 5 + u * .9)  # courses climb to the edges of the lid
    s.C[:] = lin('#f3f0e8'); s.M[:] = 0; s.R[:] = .22
    r = np.random.default_rng(23).normal(size=(32, 40)); s.C *= (1 + .022 * r[(np.floor(row * 4) % 32).astype(int), np.floor(X * 40).astype(int)])[..., None]
    s.paint((row * 4) % 1 < .10, rgb='#d9d2c2', rough=.6); s.paint((X * 40) % 1 < .10, rgb='#ddd7c8', rough=.6)
    s.paint(u > .84, rgb='#e4dac3', rough=.62); s.paint((row % 1) < .045, rgb='#d6cbb2', rough=.65); s.paint(u > .985, h=-.02, rgb='#8f8676', rough=.8)


@sheet(1)
def shellribs(s):  # the same from below: a concrete rib to every lid
    X, Y = s.grid(); u = np.abs(X - .5) * 2
    s.H = np.where(u < .5, .10, 0) - .05 * smooth(.5, .9, u); s.C *= np.where(u < .5, 1.1, .62)[..., None]
    s.paint(np.abs((Y * 3) % 1 - .5) > .485, rgb=.3); s.mottle(181, .06, 1.6, 1, 60); s.R[:] = .85; s.reach = .1


@sheet(4)
def granite(s):  # large slabs of polished aggregate
    courses(s, 3, 1.2, 1.5, .012, .015, .05, 0, 27); s.mottle(191, .05, 1.1, 20, 400); s.R[:] = .6


@sheet(6)
def seats(s):  # rows of folding seats with stairs: u along the row, v up the stand
    X, Y = s.grid()
    for i in range(8): s.box(0, i * .75 + .5, 6, i * .75 + .75, h=-.05, rgb='#77756f', mask=0)  # the step behind each row
    s.C *= np.where((s.M > .5) & (np.abs((X % .5) - .25) > .21), .55, 1)[..., None]
    s.box(-.55, 0, .55, 6, h=-.02, rgb='#a5a29a', mask=0); s.R[:] = .55; s.mottle(151, .06, 1.2, 1, 200)


@sheet(20)
def pitch(s):  # mown grass in two greens
    X, Y = s.grid(); s.M[:] = 0; s.C[:] = lin('#3f7a34'); s.C *= np.where((X % 10) < 5, 1.16, .88)[..., None]; s.mottle(161, .10, 1.1, 2, 300); s.R[:] = .95


@sheet(6)
def cloth(s):  # coated fabric in welded strips, a little light comes through
    s.R[:] = .55; s.mottle(171, .035, 1.7, 1, 40)
    for i in range(2): s.box(i * 3 - .03, 0, i * 3 + .03, 6, rgb=.44)


@sheet(3)
def panes(s):  # glass lit from inside: the occlusion channel says how bright, the frames stay dark
    s.C[:] = .035; s.R[:] = .15
    X, Y = s.grid(); u, v = X % 1., Y % 1.5
    s.pane = np.where((np.abs(u - .5) < .43) & (np.abs(v - .75) < .69), .72 + .28 * np.exp(-((u - .5) / .3) ** 2) * (.7 + .3 * np.cos((v - .75) * 2)), .05)
    s.paint(s.pane < .1, h=.05, rgb='#5a5046', mask=0, rough=.4)


@sheet(1)
def glassweb(s):  # lozenges of clear glass on a web of steel, lit from inside like panes
    X, Y = s.grid(); s.C[:] = (.27, .31, .34); s.M[:] = 0; s.R[:] = .10; s.G[:] = 1.
    near = np.minimum(np.abs((X + Y + .5) % 1 - .5), np.abs((X - Y + .5) % 1 - .5))
    s.pane = np.where(near < .045, .06, .82); s.paint(near < .045, rgb=(.36, .37, .38), mask=0, rough=.35, g=.6)


@sheet(3.6)
def track(s):  # a railway track on open ties: u across, v along
    s.C[:] = lin('#2c2a28'); s.M[:] = 0; s.R[:] = .9
    for i in range(6): s.box(.5, i * .6, 3.1, i * .6 + .26, h=.05, rgb='#4d4239')
    for x in (1.08, 2.52): s.box(x - .1, 0, x + .1, 3.6, h=.07, rgb='#3b2c22'); s.box(x - .035, 0, x + .035, 3.6, h=.12, rgb='#a9a7a3', rough=.3, g=.8)
    s.box(.62, 0, .74, 3.6, h=.11, rgb='#5a5048')  # the third rail
    s.mottle(111, .12, 1.4, 1, 120)


@sheet(6)
def copper(s):  # hammered copper gone green: pale where the rain runs, dark and brown where it does not
    s.R[:] = .74; s.G[:] = .10
    run, cloud = noise(121, 1.3, 2, 80, (1, 7)), noise(122, 1.7, 1, 30)
    pale, dark = smooth(.3, 2.0, run + .5 * cloud), smooth(.5, 2.2, -run - .7 * cloud)
    s.C *= (1 + .34 * pale - .40 * dark)[..., None]
    brown = .42 * smooth(1.6, 3.0, -run - .6 * cloud + .4 * noise(123, 1.1, 8, 200))
    s.C = s.C * (1 - brown[..., None]) + lin('#4b3a2b') * brown[..., None]; s.M *= 1 - brown
    s.mottle(124, .05, 1.3, 4, 300)
    for y in (0, 3): s.box(0, y - .012, 6, y + .012, h=-.012)  # the seams of the sheets
    for i, x in enumerate((0, 2, 4)): s.box(x - .012, 0, x + .012, 3, h=-.012); s.box(x + .988, 3, x + 1.012, 6, h=-.012)
    s.H += .010 * noise(125, 1.4, 6, 120)


# --- facades ---------------------------------------------------------------------------------------------------
def wall(name, bay, storey, **k):
    s = Sheet(name, bay * 4, storey * 4, relief=1, reach=1.2, **k); s.bay, s.st = bay, storey
    return s


GLASS = dict(rgb=(.030, .036, .042), mask=0, rough=.08, g=1.)


def esb():
    """Empire State Building: limestone piers, pairs of windows between them, aluminium spandrels, bright steel mullions running up past every floor."""
    bay, st = 2.2, 3.6
    shaft, trim = wall('esb-shaft', bay, st, rough=.8), wall('esb-trim', bay, st, rough=.8)
    for s in (shaft, trim):
        s.C[:] = .5
        for r in range(4):
            y = r * st
            if s is trim and r == 3:  # blank limestone
                continue
            for g in range(2):  # a pair of windows
                x = g * bay * 2 + .62
                w, mul = 1.42, .33
                top = s is trim and r == 2
                head = y + (2.62 if top else st)
                s.box(x, y, x + 2 * w + mul, head, h=-.24, rgb=(.16, .165, .17), mask=0, rough=.42, g=.12)  # spandrel
                for i in range(3): s.box(x + .12 + i * .0, y + .10 + i * .24, x + w - .12, y + .20 + i * .24, h=-.20); s.box(x + w + mul + .12, y + .10 + i * .24, x + 2 * w + mul - .12, y + .20 + i * .24, h=-.20)
                for i in range(2):
                    a = x + i * (w + mul)
                    s.box(a + .06, y + .92, a + w - .06, y + (2.45 if top else 3.05), h=-.36, **GLASS)
                    s.box(a, y + .86, a + w, y + .93, h=-.18, rgb=(.42, .42, .41), mask=0, rough=.4)  # sill
                    s.box(a + .06, y + 1.96, a + w - .06, y + 2.02, h=-.31, rgb='#6e3a2c', mask=0, rough=.6, g=0)  # sash bar, the red frames
                    for e in (a + .03, a + w - .09): s.box(e, y + .92, e + .06, y + (2.45 if top else 3.05), h=-.31, rgb='#6e3a2c', mask=0, g=0)
                # the mullion between the pair and the two strips beside the piers: chrome-nickel steel
                for a, q in ((x + w + .02, mul - .04), (x - .10, .10), (x + 2 * w + mul, .10)):
                    s.box(a, y, a + q, head, h=-.02 if q > .2 else -.10, rgb=(.52, .53, .54), mask=0, rough=.22, g=.42)
                s.box(x + w + mul / 2 - .03, y, x + w + mul / 2 + .03, head, h=.05, rgb=(.62, .63, .64), mask=0, rough=.2, g=.42)
            for j in range(2):  # joints of the stone
                yy = y + j * 1.8
                m = (s.M > .5) & (np.abs(((s.y - yy + 7.2) % 14.4) - 7.2) < .012)[:, None]; s.C[m] *= .72
        if s is trim:
            y = 2 * st
            for g in range(2): s.box(g * bay * 2 + .5, y + 2.72, g * bay * 2 + 3.9, y + 2.95, h=.10)
            s.box(0, y + 3.30, bay * 4, y + 3.6, h=.14)  # coping
            # ground: dark granite, tall shop windows
            s.box(0, 0, bay * 4, st, h=-.05, rgb=(.035, .035, .037), mask=0, rough=.3)
            for g in range(2): s.box(g * 4.4 + .5, .45, g * 4.4 + 3.95, 3.0, h=-.3, **GLASS); s.box(g * 4.4 + 2.2, .45, g * 4.4 + 2.27, 3.0, h=-.22, rgb=(.4, .4, .4), mask=0, rough=.3, g=0)
        s.mottle(201, .035, 1.5, 1, 160, where=s.M > .5)
        s.C *= np.where(s.M > .5, 1 - .05 * np.clip(noise(202, 1.4, 2, 60, (1, 12)), 0, 2), 1)[..., None]
        s.G += .0
    return shaft, trim


def chrysler():
    """Chrysler Building: white brick with grey bands, single sash windows, dark spandrels in the middle bays."""
    bay, st = 2.55, 3.55
    shaft, trim = wall('chrysler-shaft', bay, st), wall('chrysler-trim', bay, st)
    for s in (shaft, trim):
        s.C[:] = .5
        X, Y = s.grid()
        for r in range(4):
            y = r * st; ground = s is trim and r == 0; top = s is trim and r == 2
            if s is trim and r == 3: continue
            belt = s is shaft and r == 3
            if ground:
                s.box(0, 0, bay * 4, st, rgb=(.03, .03, .032), mask=0, rough=.25)
                for b in range(4): s.box(b * bay + .3, .4, b * bay + bay - .3, 3.0, h=-.25, **GLASS)
                continue
            for b in range(4):
                x = b * bay + .58; w = bay - 1.16
                # spandrel stripes: grey and white brick standing on end
                for i in range(5): s.box(x + i * w / 5, y, x + (i + .5) * w / 5, y + .95, rgb=.23, h=-.05)
                s.box(x, y, x + w, y + .95, add=-.05)
                s.box(x, y + .95, x + w, y + 3.05, h=-.26, rgb=(.32, .33, .34), mask=0, rough=.35, g=0)
                s.box(x + .07, y + 1.02, x + w - .07, y + 2.98, h=-.32, **GLASS)
                s.box(x + .07, y + 1.96, x + w - .07, y + 2.03, h=-.27, rgb=(.35, .36, .37), mask=0, rough=.35, g=0)
                s.box(x - .05, y + .90, x + w + .05, y + .97, h=.05)
            if belt: s.box(0, y + 3.12, bay * 4, y + 3.42, rgb=.20, h=.03)  # a dark course now and then
            if top: s.box(0, y + 3.1, bay * 4, y + 3.55, h=.16, rgb=.42)
        brick = ((Y % .075) < .010) | (((X + ((Y // .075) % 2) * .1) % .2) < .008)
        s.C *= np.where((s.M > .5) & brick, .86, 1)[..., None]
        s.mottle(211, .05, 1.5, 1, 200, where=s.M > .5)
    return shaft, trim


def owtc():
    """One World Trade Center: panels of glass a storey high and five feet wide, no mullion proud of the face."""
    bay, st = 3.05, 4.063
    shaft, trim = wall('owtc-shaft', bay, st), wall('owtc-trim', bay, st)
    for s in (shaft, trim):
        s.C[:] = (.055, .066, .076); s.M[:] = .5; s.R[:] = .06; s.G[:] = 1
        for r in range(4):
            y = r * st
            if s is trim and r == 3: s.box(0, y, bay * 4, y + st, rgb=(.10, .11, .12), mask=.3, rough=.3, g=.35); continue
            if s is shaft and r == 3:  # plant storey: louvres behind the same line
                for i in range(20): s.box(0, y + i * st / 20, bay * 4, y + (i + .55) * st / 20, h=-.05, rgb=(.075, .083, .09), mask=.2, rough=.4, g=.3)
            else: s.box(0, y, bay * 4, y + 1.02, rgb=(.060, .070, .080), rough=.10, g=.86)  # the floor edge behind the glass
            s.box(0, y - .02, bay * 4, y + .02, h=-.03, rgb=(.03, .03, .033), mask=0, rough=.5, g=.2)
        for i in range(8): s.box(i * bay / 2 - .018, 0, i * bay / 2 + .018, st * 4, h=-.03, rgb=(.03, .03, .033), mask=0, rough=.5, g=.2)
    return shaft, trim


def owtcbase():
    """The foot of One World Trade Center: 4 m fins of glass, turned in turn, on bands of stainless steel."""
    bay, st = 3.05, 4.4
    shaft, trim = wall('owtcbase-shaft', bay, st), wall('owtcbase-trim', bay, st)
    for s in (shaft, trim):
        s.C[:] = (.30, .33, .35); s.M[:] = 0; s.R[:] = .3; s.G[:] = .25
        X, _ = s.grid(); p = bay / 5; f = (X % p) / p; k = np.floor(X / p) % 2
        s.H[:] = np.where(k > 0, f, 1 - f) * .32 - .1
        s.C[:] *= (.55 + .75 * np.where(k > 0, f, 1 - f))[..., None]; s.G[:] = .30 + .35 * np.where(k > 0, 1 - f, f)
        for r in range(4): s.box(0, r * st - .10, bay * 4, r * st + .10, h=.04, rgb=(.46, .47, .48), rough=.25, g=.4)
        if s is trim: s.box(0, 0, bay * 4, st, h=-.3, rgb=(.05, .058, .064), rough=.06, g=1.); [s.box(i * bay - .06, 0, i * bay + .06, st, h=0, rgb=(.5, .5, .5), rough=.25, g=.2) for i in range(4)]
    return shaft, trim


def park432():
    """432 Park Avenue: white concrete, one square window of 10 ft in every bay."""
    out = []
    for name in ('park432-shaft', 'park432-trim'):
        s = wall(name, 4.75, 4.72, rough=.75); s.C[:] = .5
        for r in range(4):
            if name.endswith('trim') and r == 3: continue
            for b in range(4):
                x, y = b * 4.75 + .85, r * 4.72 + .83
                s.box(x, y, x + 3.05, y + 3.05, h=-.42, rgb=(.10, .10, .105), mask=0, rough=.4)
                s.box(x + .07, y + .07, x + 2.98, y + 2.98, h=-.46, **GLASS)
        s.mottle(221, .03, 1.6, 1, 120, where=s.M > .5); out.append(s)
    return out


def citi():
    """Citigroup Center: bands of natural aluminium and ribbons of window."""
    out = []
    for name in ('citi-shaft', 'citi-trim'):
        s = wall(name, 3.0, 3.87, rough=.38, g=.22); s.C[:] = .5
        for r in range(4):
            if name.endswith('trim') and r == 3: continue
            y = r * 3.87; s.box(0, y + 1.75, 12, y + 3.70, h=-.10, **GLASS)
            for b in range(8): s.box(b * 1.5 - .03, y + 1.75, b * 1.5 + .03, y + 3.70, h=-.05, rgb=(.4, .41, .42), mask=0, rough=.35, g=.2)
            s.box(0, y + .86, 12, y + .885, h=-.03)
        for b in range(8): s.box(b * 1.5 - .008, 0, b * 1.5 + .008, 15.48, add=-.02)
        s.mottle(231, .02, 1.6, 1, 60, where=s.M > .5); out.append(s)
    return out


def homeglass():
    """A glass tower of flats: panes from floor to ceiling, the edge of every slab a pale band, one narrow pane in four that opens."""
    out, bay, st = [], 3.2, 3.3
    for name in ('homeglass-shaft', 'homeglass-trim'):
        s = wall(name, bay, st, rough=.45); s.C[:] = .24; s.M[:] = .55
        for r in range(4):
            y = r * st
            if name.endswith('trim') and r == 3: continue
            s.box(0, y + .36, bay * 4, y + st, h=-.10, **GLASS)
            s.box(0, y + .33, bay * 4, y + .38, h=.03, rgb=(.30, .31, .32), mask=0, rough=.4)
            for b in range(4):
                for x, w in ((b * bay, .07), (b * bay + 1.25, .05), (b * bay + 2.2, .05)): s.box(x - w / 2, y + .36, x + w / 2, y + st, h=-.03, rgb=(.17, .175, .18), mask=0, rough=.4, g=.15)
                s.box(b * bay + 1.28, y + .36, b * bay + 2.17, y + 1.25, h=-.09, rgb=(.06, .07, .08), mask=0, rough=.12, g=.75)  # a panel to the sill
        out.append(s)
    return out


def flats():
    """A tower of flats: the white edge and parapet of every floor, glass set back behind it, a white wall between two homes."""
    out, bay, st = [], 3.6, 3.4
    for name in ('flats-shaft', 'flats-trim'):
        s = wall(name, bay, st, rough=.7); s.C[:] = .5
        for r in range(4):
            y = r * st; ground = name.endswith('trim') and r == 0
            if name.endswith('trim') and r == 3: continue
            for b in range(4):
                x, w = b * bay + (.55 if b % 2 == 0 else .12), bay - .67
                s.box(x, y + (.1 if ground else 1.0), x + w, y + 2.95, h=-.45, **GLASS)
                s.box(x + w * (.62 if b % 2 else .38) - .04, y + (.1 if ground else 1.0), x + w * (.62 if b % 2 else .38) + .04, y + 2.95, h=-.36, rgb=(.30, .31, .32), mask=0, rough=.4, g=.1)
            if not ground: s.box(0, y, bay * 4, y + .16, h=.10); s.box(0, y + .92, bay * 4, y + 1.0, h=.06, rgb=(.34, .35, .36), mask=0, rough=.3, g=.2)
        s.mottle(311, .04, 1.6, 1, 60, where=s.M > .5); out.append(s)
    return out


def burj():
    """Burj Khalifa: silver glass and spandrels of ribbed steel that mirror the same sky, so no storey shows; a polished fin at every joint."""
    out, bay, st = [], 2.8, 3.6
    for name in ('burj-shaft', 'burj-trim'):
        s = wall(name, bay, st, rough=.22); X, _ = s.grid(); s.C[:] = (.052, .058, .064); s.M[:] = 0; s.G[:] = .86
        for r in range(4):
            y = r * st; ground = name.endswith('trim') and r == 0
            if name.endswith('trim') and r == 3: continue
            s.box(0, y + (.35 if ground else 1.02), bay * 4, y + st, h=-.04, rgb=(.030, .036, .042), mask=0, rough=.07, g=1.)
            if not ground:
                s.H[s.span(y, y + 1.02, 0)] = (.006 * np.sin(X[0] / .07 * 2 * np.pi))[None, :]  # ribbed steel
        for i in range(8): s.box(i * 1.4 - .085, 0, i * 1.4 + .085, st * 4, h=.24, rgb=(.50, .52, .54), mask=0, rough=.24, g=.30)
        s.mottle(241, .05, 1.5, 1, 40, where=s.G < .9); out.append(s)
    return out


def sailside():
    """The wings of the Burj Al Arab: rooms of two storeys behind blue glass, white slabs between them."""
    out, bay, st = [], 3.6, 7.0
    for name in ('sailside-shaft', 'sailside-trim'):
        s = wall(name, bay, st, rough=.4); s.C[:] = .5
        for r in range(4):
            y = r * st
            if name.endswith('trim') and r == 3: continue
            s.box(0, y + .95, bay * 4, y + 3.55, h=-.30, **GLASS); s.box(0, y + 4.15, bay * 4, y + 6.75, h=-.30, **GLASS)
            for b in range(4):
                for x, w in ((b * bay, .30), (b * bay + 1.2, .06), (b * bay + 2.4, .06)): s.box(x - w / 2, y + .95, x + w / 2, y + 6.75, h=-.10 if w > .1 else -.24, rgb=.5 if w > .1 else (.30, .31, .32), mask=1 if w > .1 else 0, rough=.4, g=0)
            s.box(0, y + .55, bay * 4, y + .80, h=.12)
        s.mottle(251, .02, 1.6, 1, 60, where=s.M > .5); out.append(s)
    return out


def leveque():
    """LeVeque Tower: cream terracotta in small blocks, slim piers that run up past the floors, a pair of sashes between them, spandrels cast in relief."""
    bay, st = 2.35, 3.55
    shaft, trim = wall('leveque-shaft', bay, st, rough=.55), wall('leveque-trim', bay, st, rough=.55)
    for s in (shaft, trim):
        s.C[:] = .5; X, Y = s.grid()
        for r in range(4):
            y = r * st; ground, top, blank = (s is trim and r == i for i in (0, 2, 3)); belt = s is shaft and r == 3
            if blank: continue
            if ground:
                s.box(0, 0, bay * 4, .7, rgb=(.10, .095, .09), mask=0, rough=.4, h=.05)
                for b in range(2): s.box(b * 4.7 + .55, .7, b * 4.7 + 4.15, 3.1, h=-.34, **GLASS); s.box(b * 4.7 + 2.30, .7, b * 4.7 + 2.40, 3.1, h=-.24, rgb=(.22, .20, .16), mask=0, rough=.4, g=.1)
                s.box(0, 3.25, bay * 4, 3.42, h=.12); continue
            for b in range(4):
                x, w = b * bay + .50, bay - 1.0; head = 2.95
                s.box(x - .08, y, x + w + .08, y + st, h=-.12)  # the window strip lies back between the piers
                s.box(x, y + .10, x + w, y + .80, h=-.06); s.box(x + .14, y + .20, x + w - .14, y + .70, h=-.11, rgb=.40); s.box(x + w / 2 - .20, y + .26, x + w / 2 + .20, y + .64, h=-.02, rgb=.46)
                s.box(x, y + .95, x + w, y + head, h=-.30, rgb=(.20, .20, .19), mask=0, rough=.5)
                s.box(x + .06, y + 1.02, x + w - .06, y + head - .06, h=-.36, **GLASS); s.box(x + .06, y + 1.98, x + w - .06, y + 2.05, h=-.29, rgb=(.26, .26, .25), mask=0, rough=.5, g=0)
                s.box(x + w / 2 - .035, y + 1.02, x + w / 2 + .035, y + head - .06, h=-.29, rgb=(.26, .26, .25), mask=0, rough=.5, g=0)
                s.box(b * bay - .10, y, b * bay + .10, y + st, h=.10)  # a rib up the middle of the pier
            if belt or top: s.box(0, y + 3.12, bay * 4, y + 3.45, h=.16); s.box(0, y + 3.02, bay * 4, y + 3.12, h=.08, rgb=.42)
        joints = (Y % .6 < .012) | ((X + (np.floor(Y / .6) % 2) * .45) % .9 < .010)
        s.C *= np.where((s.M > .5) & joints, .80, 1)[..., None]
        s.mottle(261, .045, 1.5, 1, 160, where=s.M > .5)
        s.C *= np.where(s.M > .5, 1 - .07 * np.clip(noise(262, 1.4, 2, 60, (1, 12)), 0, 2), 1)[..., None]  # what the rain has left
    return shaft, trim


def ribs(name, bay, st, pier, sill, head, spandrel, deep=.30, grain=.05, seed=271, fin=0., glass=GLASS):
    """An office tower of the seventies: solid piers, dark strips of window between them from foot to top."""
    out = []
    for part in ('shaft', 'trim'):
        s = wall(f'{name}-{part}', bay, st, rough=.6); s.C[:] = .5
        for r in range(4):
            y = r * st; ground, blank = part == 'trim' and r == 0, part == 'trim' and r == 3
            if blank: continue
            for b in range(4):
                x, w = b * bay + pier / 2, bay - pier
                s.box(x, y, x + w, y + st, h=-deep * .55, **spandrel)
                s.box(x + .03, y + (.1 if ground else sill), x + w - .03, y + head, h=-deep, **glass)
                if w > 1.7: s.box(x + w / 2 - .03, y + (.1 if ground else sill), x + w / 2 + .03, y + head, h=-deep * .8, rgb=(.10, .10, .10), mask=0, rough=.4, g=.1)
                if fin: s.box(b * bay - fin / 2, y, b * bay + fin / 2, y + st, h=.12)
        X, Y = s.grid(); s.C *= np.where((s.M > .5) & (Y % (st / 2) < .014), .72, 1)[..., None]
        s.mottle(seed, grain, 1.0, 20, 300, where=s.M > .5); s.mottle(seed + 1, .03, 1.6, 1, 20, where=s.M > .5); out.append(s)
    return out


def rhodes(): return ribs('rhodes', 1.83, 3.9, 1.0, 1.15, 3.55, dict(rgb=.44, mask=1, rough=.5), deep=.42, grain=.09, seed=281)  # carnelian granite from Milbank


def huntington():
    """Huntington Center: polished granite with a square window to every bay."""
    out, bay, st = [], 2.9, 3.95
    for name in ('huntington-shaft', 'huntington-trim'):
        s = wall(name, bay, st, rough=.35); s.C[:] = .5; X, Y = s.grid()
        for r in range(4):
            if name.endswith('trim') and r == 3: continue
            for b in range(4): s.box(b * bay + .55, r * st + 1.0, b * bay + bay - .55, r * st + 2.95, h=-.16, rgb=(.06, .06, .06), mask=0, rough=.3); s.box(b * bay + .62, r * st + 1.07, b * bay + bay - .62, r * st + 2.88, h=-.20, **GLASS); s.box(b * bay + bay / 2 - .03, r * st + 1.07, b * bay + bay / 2 + .03, r * st + 2.88, h=-.17, rgb=(.05, .05, .05), mask=0, rough=.3, g=0)
        s.C *= np.where((s.M > .5) & ((Y % (st / 2) < .014) | (X % (bay / 2) < .012)), .66, 1)[..., None]
        s.mottle(291, .10, .9, 30, 300, where=s.M > .5); out.append(s)
    return out


def nationwide(): return ribs('nationwide', 1.52, 3.75, .62, .95, 3.35, dict(rgb=(.055, .053, .05), mask=0, rough=.3, g=.3), deep=.55, grain=.03, seed=301, fin=.24)  # white stone fins before bronze glass


def gothic():
    """Palace of Westminster: a buttress to every bay, a window of four lights with a transom under a flat pointed arch, a band of carved panels below it."""
    bay, st = 4.0, 5.6
    shaft, trim = wall('gothic-shaft', bay, st, rough=.8), wall('gothic-trim', bay, st, rough=.8)
    for s in (shaft, trim):
        s.C[:] = .5; X, Y = s.grid(); u, v = X % bay, Y % st; row = np.floor(Y / st)
        blank = (s is trim) & (row == 3); ground = (s is trim) & (row == 0)
        xc, half = bay / 2, (bay - 1.5) / 2; t = np.clip(np.abs(u - xc) / half, 0, 1)
        foot, spring = np.where(ground, 1.0, 1.55), np.where(ground, 3.4, 4.25); head = spring + np.where(ground, .25, .62) * (1 - t ** 1.7)
        inside = (np.abs(u - xc) < half) & (v > foot) & (v < head) & ~blank
        hood = (np.abs(u - xc) < half + .16) & (v > foot - .1) & (v < head + .2) & ~inside & ~blank
        s.paint(hood, h=.07, rgb=.54); s.paint(inside, h=-.38, **GLASS)
        light = half / 2; k = (u - xc + half) % light; q = np.clip(np.abs(k - light / 2) / (light / 2 - .06), 0, 1)
        mull = inside & (np.minimum(k, light - k) < .065)
        transom = inside & (np.abs(v - (foot + .52 * (spring - foot))) < .08)
        tracery = inside & (v > spring - .55 + .42 * (1 - q ** 1.6)) & ((v < spring - .02) | (np.abs(u - xc) % light < .10) | (np.abs((v - spring) - .24) < .05))
        cusps = inside & (v < foot + .52 * (spring - foot)) & (v > foot + .52 * (spring - foot) - .42 + .34 * (1 - q ** 1.6))
        s.paint(mull | transom | tracery | cusps, h=-.20, rgb=.47, mask=1, rough=.8, g=0)
        band = (np.abs(u - xc) < half + .1) & (v > .35) & (v < 1.25) & ~ground & ~blank
        cell = (u - xc + half) % light, v - .8; r = np.hypot(cell[0] - light / 2, cell[1])
        s.paint(band, h=-.07, rgb=.44); s.paint(band & (r < .27), h=.05, rgb=.52); s.paint(band & (np.minimum(cell[0], light - cell[0]) < .05), h=.02, rgb=.50)
        rib = np.minimum(u, bay - u)
        s.paint(rib < .40, h=.30, rgb=.50); s.paint((rib < .26) & (rib > .17) & (v % 2.8 > .3) & (v % 2.8 < 2.45), h=.20, rgb=.42)
        s.paint((v < .22) | (v > st - .08), h=.16, rgb=.54)
        s.paint((v < .22) & (rib < .40), h=.38, rgb=.54)
        joints = ((Y % .46 < .012) | ((X + (np.floor(Y / .46) % 2) * .35) % .7 < .010)) & (s.M > .5) & (s.H > -.05)
        s.C *= np.where(joints, .86, 1)[..., None]
        s.mottle(311, .08, 1.5, 1, 140, where=s.M > .5)
        s.C *= np.where(s.M > .5, 1 - .13 * np.clip(noise(312, 1.4, 2, 60, (1, 9)), 0, 2), 1)[..., None]  # soot under every ledge
    return shaft, trim


def diagrid():
    """30 St Mary Axe: lozenges of glass a storey high in a net of white steel."""
    bay, st = 2.5, 4.15
    shaft, trim = wall('diagrid-shaft', bay, st, rough=.35), wall('diagrid-trim', bay, st, rough=.35)
    for s in (shaft, trim):
        s.M[:] = 0; X, Y = s.grid(); a, b = (X / bay + Y / st) % 1, (X / bay - Y / st) % 1
        near = np.minimum(np.minimum(a, 1 - a), np.minimum(b, 1 - b)) * bay * .86
        s.paint(np.ones_like(X, bool), h=0, **GLASS)
        s.paint((Y % st < .13) | (Y % st > st - .13), rgb=(.10, .11, .12), mask=0, rough=.3, g=.6)
        s.paint(near < .085, h=.08, rgb=.60, mask=1, rough=.4, g=0)
    return shaft, trim


def willis():
    """Willis Tower: black aluminium over every column and beam, three bronze panes between two columns 15 ft apart. The metal takes the tint."""
    out, bay, st = [], 4.572, 3.92
    for name in ('willis-shaft', 'willis-trim'):
        s = wall(name, bay, st, rough=.38, g=.24); s.C[:] = .5; X, Y = s.grid()
        for r in range(4):
            y = r * st; ground = name.endswith('trim') and r == 0
            if name.endswith('trim') and r == 3: continue
            for b in range(4):
                x, w = b * bay + .46, bay - .92
                s.box(x, y, x + w, y + st, h=-.14)
                s.box(x + .05, y + (.25 if ground else 1.18), x + w - .05, y + 3.66, h=-.32, **GLASS)
                for i in (1, 2): s.box(x + w * i / 3 - .06, y + (.25 if ground else 1.18), x + w * i / 3 + .06, y + 3.66, h=-.20, rgb=.5, mask=1, rough=.38, g=.24)
        s.C *= np.where((s.M > .5) & ((Y % st < .03) | ((X % bay > .44) & (X % bay < .48))), .55, 1)[..., None]
        s.mottle(331, .05, 1.4, 1, 80, where=s.M > .5); out.append(s)
    return out


for f in (esb, chrysler, owtc, owtcbase, park432, citi, homeglass, burj, sailside, leveque, rhodes, huntington, nationwide, flats, gothic, diagrid, willis): facade(f)

if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    only = sys.argv[2:]
    layers = []
    for name, f in SHEETS.items():
        size = SIZE[name]
        if size:
            layers.append(name)
            if not only or name in only: s = Sheet(name, size, size); f(s); s.save(out)
        else:
            layers += [f'{name}-shaft', f'{name}-trim']
            if not only or name in only:
                for s in f(): s.save(out)
    json.dump({'layers': layers, 'size': {k: v for k, v in SIZE.items() if v}}, open(f'{out}/sheets.json', 'w'))
    print(len(layers), 'layers')
