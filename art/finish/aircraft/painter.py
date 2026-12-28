"""The painter: every texel knows its place on the airframe in metres, so joints, doors, grime and lettering are evaluated, not baked.

Output: col = what wear and marks do to the paint (1.0 stored as .5 linear), alpha = trim; orm = occlusion, roughness, metal, alpha = accent;
nrm = tangent normal. The colour itself comes from the livery in the game.

PLAIN=1 in the environment writes plain.png instead, the colour map a drawn paint lies on (lib/fly/finish/aircraft/paints.js): the same sheet metal, joints, wear and
heat without a single patch of the house paint, whose camouflage, belly and dark edges would show through whatever is drawn; alpha = the marks alone, letters and emblems,
which the game gives a colour that stands out from the paint under them. begin() starts the coat, log('finish') ends it, log('marks') ends the marks."""
import json, os, time
import numpy as np
import psutil
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from uvraster import *

HERE = os.path.dirname(os.path.abspath(__file__)); FONT = os.path.join(HERE, '../../../public/fonts/barlow-condensed-latin-700-normal.woff2')
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def drift(t, seed=0.):
    """a slow random walk along a joint, 0..1, one swell a unit"""
    t = np.asarray(t) + 37.7 * seed + 500.; i = np.floor(t).astype(np.int64); f = (t - i).astype(np.float32); f = f * f * (3 - 2 * f); return hash1(i * 7 + 3) * (1 - f) + hash1(i * 7 + 10) * f


saw = lambda t, p, a: a * (2 * np.abs(t / p - np.floor(t / p + .5)))                   # 0..a triangle wave of period p


def lin(h):
    v = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255; return np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4).astype(np.float32)


class Painter:
    def __init__(p, work, R=4096):
        p.plain, p.stage = os.environ.get('PLAIN') == '1', ''; p.work, p.R, p.t0 = work, R, time.time(); D = np.load(os.path.join(work, 'skin.npz')); p.info = json.load(open(os.path.join(work, 'model.json')))
        p.PX = 4096 / R / p.info['ppm']; F, uv = D['F'], D['UV']; p.idx, tid, b, c = raster(uv * R, F, R); p.n = n = len(p.idx)
        p.P, p.N, p.L, p.AO = (lerp(D[k], F, tid, b, c).astype(np.float32) for k in ('V', 'N', 'LOC', 'AO')); p.K, p.part = D['K'][F[tid, 0]], D['PART'][F[tid, 0]]
        h = raster(uv * (R // 2), F, R // 2, .3); p.half = (h[0], lerp(D['V'], F, *h[1:]).astype(np.float32)); y, x = np.divmod(p.idx, R); p.hx, p.hy = np.clip((x - .5) / 2, 0, R // 2 - 1.001).astype(np.float32), np.clip((y - .5) / 2, 0, R // 2 - 1.001).astype(np.float32)
        p.S, p.X, p.Y = p.P[:, 2] + p.info.get('zc', p.info['length'] / 2), p.P[:, 0], p.P[:, 1]; p.AX = np.abs(p.X); p.AO = .35 + .65 * ss(.08, .85, p.AO)
        p.seam, p.rivet, p.tape, p.trail, p.trim, p.acc, p.metal, p.press, p.rim, p.rel, p.vent = (np.zeros(n, np.float32) for _ in range(11)); p.rim_w = .045; p.joints = 0; p.pid = np.full(n, 7, np.int64); p.rough = np.full(n, .40, np.float32); p.log(n, 'texels, %.0f a metre' % (1 / p.PX))

    def log(p, *a): p.stage = dict(finish='marks', marks='').get(a[0], p.stage); print('[paint %.0fs]' % (time.time() - p.t0), *a, flush=True)
    def is_(p, *k): return np.isin(p.K, [p.info['kinds'][q] for q in k])
    def edge(p, d, k=3.): return np.clip(d / (p.PX * k) + .5, 0, 1)                    # a masked edge, three texels soft: the game draws the livery's edges sharp again (hero-material.js), so they run without steps

    def noise(p, f, octaves=3, at=None):
        """fractal noise, worked out at half size; `at` maps the half-size points first"""
        i, P = p.half; q = fbm(P if at is None else at(P), f, octaves); R = p.R // 2; im = np.full(R * R, .5, np.float32); im[i] = q; cov = np.zeros(R * R, bool); cov[i] = True
        im = dilate(im.reshape(R, R), cov.reshape(R, R), 2); x0, y0 = p.hx.astype(int), p.hy.astype(int); a, b = p.hx - x0, p.hy - y0
        return (im[y0, x0] * (1 - a) + im[y0, x0 + 1] * a) * (1 - b) + (im[y0 + 1, x0] * (1 - a) + im[y0 + 1, x0 + 1] * a) * b

    # ------------------------------------------------------------ structure
    def line(p, m, d, t, w=.0045, k=1., riv=True, band=0., pitch=.042, fade=0.):
        """a joint: d = signed distance (m), t = position along it. Coverage is analytic, so nothing aliases.
        fade: how far it has been filled and painted over; it comes and goes along its length, and each joint has a strength of its own."""
        PX = p.PX; i = np.flatnonzero(m); p.joints += 1; own = 1 - .55 * fade * float(hash1(np.array([p.joints * 13 + 5]))[0]); near = np.abs(d) < 3 * p.rim_w; p.rim[i[near]] = np.maximum(p.rim[i[near]], np.exp(-np.abs(d[near]) / p.rim_w)); near = np.abs(d) < max(.05, band); i, d, t = i[near], d[near], t[near]
        if fade: k = k * own * (1 - fade * ss(.38, .66, drift(t * .85, p.joints)))
        p.seam[i] = np.maximum(p.seam[i], np.clip((w / 2 + PX / 2 - np.abs(d)) / PX, 0, min(1, w / PX)) * k)
        if band: p.tape[i] = np.maximum(p.tape[i], np.clip((band / 2 - np.abs(d)) / PX + .5, 0, 1))
        if riv: r = np.hypot(np.abs(d) - .024, (t % pitch) - pitch / 2); p.rivet[i] = np.maximum(p.rivet[i], np.clip((.0036 + PX / 2 - r) / PX, 0, 1) * .9)

    def frames(p, m, s, t, at, slope=1., strips=None, shift=.0, **kw):
        """joints across the airflow; grime trails aft of each. Sheets are laid like bricks: each of `strips` (whole numbers) has its joints up to `shift` metres elsewhere."""
        at = np.asarray(at); kw.setdefault('fade', .7 if kw.get('riv', True) else 0.)
        if strips is not None: s = s + (hash1(np.asarray(strips) * 131 + 7) - .5) * 2 * shift
        for a in at: p.line(m, (s - a) / slope, t, **kw)
        q = s - at[np.clip(np.searchsorted(at, s) - 1, 0, len(at) - 1)]; p.trail[m] = np.maximum(p.trail[m], np.where(q > 0, np.exp(-q / .30), 0)); return np.searchsorted(at, s)

    def strings(p, m, c, t, at, **kw):
        kw.setdefault('fade', .6)
        for a in at: p.line(m, c - a, t, **kw)
        return np.searchsorted(np.asarray(at), c)

    def door(p, m, a, b, a0, a1, b0, b1, r=.03, w=.005, zig=0., tone=0.):
        """an access panel with its own tone; saw-tooth ends if `zig`"""
        ca, cb, ha, hb = (a0 + a1) / 2, (b0 + b1) / 2, (a1 - a0) / 2, (b1 - b0) / 2; aa = a + np.sign(a - ca) * saw(b, hb, zig) if zig else a; dx, dy = np.abs(aa - ca) - ha, np.abs(b - cb) - hb
        q = np.hypot(np.maximum(dx + r, 0), np.maximum(dy + r, 0)) + np.minimum(np.maximum(dx, dy) + r, 0) - r; p.line(m, q, a + b, w); i = np.flatnonzero(m)[q < 0]; p.pid[i] = p.pid[i] * 31 + int(a0 * 97 + b0 * 13 + 5); p.press[i] += tone
        k = (np.abs(b - cb) < hb * .92) & (a > a1) & (a < a1 + 5 * p.rim_w / .045 * .2); i = np.flatnonzero(m)[k]; p.trail[i] = np.maximum(p.trail[i], np.exp(-(a[k] - a1) / (.2 * p.rim_w / .045)))      # latches and vents leave streaks behind them

    def grille(p, m, a, b, a0, a1, b0, b1, n=7, deep=.010):
        """louvres across the airflow: n slits, each behind a slat that stands up into the wind"""
        i = np.flatnonzero(m); i = i[(a[i] > a0) & (a[i] < a1) & (b[i] > b0) & (b[i] < b1)] if len(a) == p.n else i[(a > a0) & (a < a1) & (b > b0) & (b < b1)]
        q = (a[i] if len(a) == p.n else a[(a > a0) & (a < a1) & (b > b0) & (b < b1)]); f = ((q - a0) / (a1 - a0) * n) % 1; soft = p.PX * n / (a1 - a0)
        slit = np.clip((f - .56) / soft + .5, 0, 1) * np.clip((1 - f) / soft + .5, 0, 1); p.vent[i] = np.maximum(p.vent[i], slit); p.rel[i] += deep * np.where(f < .56, f / .56, 0)

    def foils(p, table, fine=.0055, main=.009, band=.034, shift=.30, gone=.30, riv=True, tape=False):
        """Joints of the lifting surfaces: spars run through, ribs go from spar to spar, and every bay between two spars has its own, some of them none.
        table: name -> (foil, spars, ribs), chord and span fractions; the first and last of each are cuts of the structure"""
        span = {k: float(np.linalg.norm((f.t - f.r) * [1, 1, 0])) for k, (f, _, _) in table.items()}
        for nm, (f, cs, ws) in table.items():
            for sd in ('up', 'lo'):
                m = p.is_(f'{nm}-{sd}'); c, w = p.L[m, 0], p.L[m, 1]; ch = f.chord(w); j = np.searchsorted(cs, c); rib = np.zeros(m.sum(), int); base = len(nm) * 97 + (sd == 'up') * 31
                for q in cs: end = q in (cs[0], cs[-1]); p.line(m, (c - q) * ch, w * span[nm], main if end else fine, band=band if end or tape else 0, riv=riv, fade=.15 if end else .75)
                for n, q in enumerate(ws):
                    end = n in (0, len(ws) - 1); gap = min(abs(q - o) for o in ws if o != q); at = q if end else q + (hash1(j * 17 + n * 5 + base) - .5) * 2 * shift * gap; there = np.ones(len(c), bool) if end else hash1(j * 31 + n * 7 + base) > gone
                    g = m.copy(); g[m] = there; p.line(g, ((w - at) * span[nm])[there], (c * ch)[there], main if end else fine, band=band if end or tape else 0, riv=riv, fade=.15 if end else .75); rib += (w > at) & there
                p.pid[m] = j * 53 + rib * 709 + (p.X[m] > 0) * 23 + (sd == 'up') * 31 + len(nm) * 7919; p.trail[m] = np.maximum(p.trail[m], np.exp(-((c * 5.3) % 1) * 2.2) * .5)
        return span

    # ------------------------------------------------------------ paint
    def begin(p, house, metal):
        """house = hull, trim, accent; colours below are absolute and turned into detail at the end"""
        p.stage = 'coat'; p.house, p.metalref = [np.asarray(h, np.float32) for h in house], np.asarray(metal, np.float32); p.col = np.repeat(p.house[0][None], p.n, 0)

    def paint(p, w, c, r=None, me=None, role=None, keep=False):
        """role: 'h' hull, 't' trim, 'a' accent; None leaves the role, so a mark follows the paint below it. keep: no livery, it stays on the plain map, as bare metal does"""
        if p.plain and p.stage and not keep and (me is None or p.stage == 'marks'): return
        w = np.clip(np.asarray(w, np.float32), 0, 1); p.col += (np.asarray(c, np.float32) - p.col) * w[:, None]
        if r is not None: p.rough += (r - p.rough) * w
        if me is not None: p.metal += (me - p.metal) * w
        if role and not p.plain: p.trim += ((role == 't') - p.trim) * w; p.acc += ((role == 'a') - p.acc) * w

    def shade(p, w, k, r=None):
        """multiply the paint: worn, cleaned, stained or non-slip areas"""
        w = np.clip(np.asarray(w, np.float32), 0, 1); p.col *= 1 + (np.asarray(k, np.float32) - 1) * w[:, None]
        if r is not None: p.rough += (r - p.rough) * w

    def flaps(p, kind, f, span, spoilers, n, gap, cuts, ink):
        """what moves on top of an airliner's wing, strong enough for the camera behind it: n spoilers of different batches (from, to of the chord, from, to of the span) inside a thin line nobody may step over, the gap ahead of the flaps, the gaps between them"""
        c0, c1, w0, w1 = spoilers; m = p.is_(kind); c, w = p.L[m, 0], p.L[m, 1]; ch = f.chord(w); q = np.zeros(p.n, np.float32); d = np.minimum(np.minimum(c - c0, c1 - c) * ch, np.minimum(w - w0, w1 - w) * span)
        def lay(v, colour, r, role=None): q[m] = v; p.paint(q, np.asarray(colour, np.float32), r, role=role)
        lay(p.edge(.024 - np.abs(d - .08)), ink, .4, 't'); k = np.clip((w - w0) / (w1 - w0) * n, 0, n - .01).astype(int); q[m] = np.where(d > 0, np.array([1.07, .90, 1.02, .87, .97])[k % 5], 1); p.shade(q > 0, q[:, None])
        for j in range(1, n): lay(p.edge(.022 - np.abs(w - w0 - (w1 - w0) * j / n) * span) * (d > 0), [.07, .075, .08], .5)
        lay(p.edge(.034 - np.abs(c - gap) * ch) * (w > .05), [.055, .058, .062], .6)
        for j in cuts: lay(p.edge(.026 - np.abs(w - j) * span) * (c > gap), [.06, .065, .07], .6)

    def splinter(p, u, v, size, shares, seed=3):
        """straight-edged camouflage: which of len(shares) tones a point of the plan (u, v) gets"""
        rng = np.random.default_rng(seed); lo, hi = (float(u.min()), float(v.min())), (float(u.max()), float(v.max())); nu, nv = (int((hi[i] - lo[i]) / size) + 2 for i in (0, 1))
        pts = np.array([[lo[0] + (i + rng.uniform(.1, .9)) * size, lo[1] + (j + rng.uniform(.1, .9)) * size * .8, rng.uniform()] for i in range(nu) for j in range(nv + 1)], np.float32); best, who = np.full(len(u), 1e9, np.float32), np.zeros(len(u), np.float32)
        for a, b, t in pts: d = np.abs(u - a) * 1. + np.abs(v - b) * .75 + .45 * np.abs(u - a + v - b); k = d < best; best[k] = d[k]; who[k] = t
        return np.searchsorted(np.cumsum(shares), who)

    # ------------------------------------------------------------ marks, drawn once and projected in metres
    @staticmethod
    def text(t, px=220):
        f = ImageFont.truetype(FONT, px); b = f.getbbox(t); im = Image.new('L', (b[2] - b[0] + 20, b[3] - b[1] + 20), 0); ImageDraw.Draw(im).text((10 - b[0], 10 - b[1]), t, 255, f); return np.asarray(im, np.float32) / 255

    @staticmethod
    def shape(w, h, *polys, ring=None):
        im = Image.new('L', (w, h), 0); q = ImageDraw.Draw(im)
        if ring: q.ellipse((6, 6, w - 6, h - 6), 255); q.ellipse((ring, ring, w - ring, h - ring), 0)
        for o in polys: q.polygon(o, 255)
        return np.asarray(im, np.float32) / 255

    def stamp(p, m, u, v, img, height, c, r=None, role=None, alpha=1., keep=False):
        """u to the right, v up, metres from the centre. Area averaged: small print turns to grey, not to noise."""
        h, w_ = img.shape; q = height / h; gx, gy = u / q + w_ / 2, h / 2 - v / q; i = np.flatnonzero(m & (gx > 1) & (gy > 1) & (gx < w_ - 2) & (gy < h - 2))
        if not len(i): p.log('empty stamp', img.shape); return
        if role and height > 30 * p.PX: img = np.asarray(Image.fromarray((img * 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(1.3 * p.PX / q)), np.float32) / 255      # as soft as edge()
        k = max(1, int(p.PX / q)); g = img if k == 1 else np.asarray(Image.fromarray((img * 255).astype(np.uint8)).resize((max(2, w_ // k), max(2, h // k)), Image.BOX), np.float32) / 255
        fx, fy = gx[i] * g.shape[1] / w_ - .5, gy[i] * g.shape[0] / h - .5; x0, y0 = np.clip(fx.astype(int), 0, g.shape[1] - 2), np.clip(fy.astype(int), 0, g.shape[0] - 2); a, b = np.clip(fx - x0, 0, 1), np.clip(fy - y0, 0, 1)
        w = np.zeros(p.n, np.float32); w[i] = ((g[y0, x0] * (1 - a) + g[y0, x0 + 1] * a) * (1 - b) + (g[y0 + 1, x0] * (1 - a) + g[y0 + 1, x0 + 1] * a) * b) * alpha
        if p.plain and p.stage == 'marks' and not keep: p.trim = np.maximum(p.trim, w)
        else: p.paint(w, c, r, role=role, keep=keep)

    def worn(p, table, kinds, width=.016, r=.40, c=(.42, .42, .41)):
        """leading edges that rain and grit have rubbed bare: a thin band that widens and narrows along the span, nothing on the flats"""
        n = p.noise(3.1, 2) * .6 + p.noise(17., 2) * .4
        for nm, sides in kinds.items():
            f = table[nm][0]
            for sd in sides: m = p.is_(f'{nm}-{sd}'); w = np.zeros(p.n, np.float32); w[m] = p.edge(width * (2.6 * n[m] - .55) - p.L[m, 0] * f.chord(p.L[m, 1]), 2.); p.paint(w * .85, np.array(c, np.float32), r, keep=True)

    def boots(p, m, u, v, at, c=(.27, .25, .22), alpha=.20):
        """dusty soles: at = (u, v, heading in degrees, left foot?) in metres"""
        im = Image.new('L', (130, 300), 0); q = ImageDraw.Draw(im); q.ellipse((12, 4, 118, 176), 255); q.polygon([(24, 120), (106, 120), (92, 190), (40, 190)], 255); q.rounded_rectangle((30, 206, 100, 294), 30, 255)
        for y in range(16, 296, 17): q.rectangle((0, y, 130, y + 5), 90)
        a = np.asarray(im, np.float32) / 255
        for n, (x, y, h, left) in enumerate(at): h = h * np.pi / 180; du, dv = u - x, v - y; p.stamp(m & (np.abs(du) < .3) & (np.abs(dv) < .3), du * np.cos(h) - dv * np.sin(h), du * np.sin(h) + dv * np.cos(h), a[:, ::-1] if left else a, .30, np.array(c, np.float32), .8, alpha=alpha * (.45 + .55 * float(hash1(np.array([n * 71 + 9]))[0])), keep=True)

    # ------------------------------------------------------------ wear, relief, files
    def wear(p, grime=1., tone=.24, dirt='#3d3a35', tape=-.17, age=0., touch=0.):
        """panel by panel: tone, gloss, a hair of tilt; then what the airflow leaves behind. `age` lets old panels yellow and new ones stay cool"""
        h = [hash1(p.pid), hash1(p.pid + 911), hash1(p.pid * 3 + 17), hash1(p.pid * 7 + 3)]; m1 = 1 - .5 * p.metal; clean = (h[2] > .90) * 1.
        p.col *= (1 + ((h[0] - .5) * tone + .10 * clean + 1.4 * p.press) * m1)[:, None]; p.rough += (h[1] - .5) * .18 - .08 * clean; p.col *= (1 + tape * p.tape * (1 - p.metal))[:, None]; p.rough += .05 * p.tape
        if touch:                                                     # paint dabbed over joints and scratches by hand, never quite the same grey
            rim = ss(.05, .6, p.rim)
            for seed, k, gloss in ((0., touch, -.05), (61.3, -.85 * touch, .06)): q = p.noise(2.3, 3, lambda P: P + seed); w = np.clip((q + .10 * rim - .63) / .012, 0, 1) * m1; p.col *= (1 + k * w)[:, None]; p.rough += gloss * w
        if age: p.col *= 1 + (hash1(p.pid * 11 + 29) - .5)[:, None] * m1[:, None] * np.array([.10, -.10, -1.1], np.float32) * age
        flow = lambda k: (lambda P: P * np.array([1, 1, k], np.float32)); st = .55 * p.noise(9., 4, flow(.055)) + .45 * p.noise(27., 2, flow(.10)); big, fine = p.noise(1.1, 3), p.noise(26., 2); p.big = big
        under = np.clip(-p.N[:, 1], 0, 1); aft = ss(.3, .85, p.S / p.info['length']); g = np.maximum(p.trail * ss(.42, .74, st) * (.55 + .5 * under + .35 * aft), .55 * p.rim * (.35 + .65 * ss(.35, .7, fine))); g += .5 * under * aft * ss(.60, .85, st) + (1 - p.AO) * .30      # behind joints, along their rims, down the belly; clean fields between
        g = np.clip(g * grime, 0, .85) * (1 - .55 * p.metal); p.col += (lin(dirt) - p.col) * (g * .25)[:, None]; p.rough += g * .15 + (fine - .5) * .05 + (big - .5) * .02; p.st, p.h = st, h
        p.col *= (1 - .84 * p.seam)[:, None]; p.col += (np.array([.012, .012, .013], np.float32) - p.col) * p.vent[:, None]; p.rough += .25 * p.seam; p.metal *= 1 - .6 * p.seam; p.col *= (1 - .34 * p.rivet * (.4 + .6 * h[3]))[:, None]; p.col *= (.62 + .38 * np.clip(p.AO * 1.15, 0, 1))[:, None]; p.occ = p.AO * (1 - .5 * p.seam) * (1 - .8 * p.vent); p.log('wear')

    def write(p):
        R, PX, idx = p.R, p.PX, p.idx; cov = np.zeros(R * R, bool); cov[idx] = True; cv = cov.reshape(R, R)
        def out(n, a, fill):
            im = np.zeros((R * R, a.shape[1]), np.float32); im[idx] = a; im = dilate(im.reshape(R, R, -1), cv, 7).reshape(R * R, -1); im[~cov & (im.sum(1) == 0)] = fill; save(n, (np.clip(im, 0, 1).reshape(R, R, -1) * 255 + .5).astype(np.uint8))
        def detail(ref): ref = ref + (p.metalref - ref) * p.metal[:, None]; d = np.clip(p.col / ref * .5, 0, 1); return np.where(d <= .0031308, d * 12.92, 1.055 * np.maximum(d, 1e-6) ** (1 / 2.4) - .055)
        save = lambda n, a: Image.fromarray(a).save(os.path.join(p.work, n), compress_level=1)
        if p.plain: out('plain.png', np.concatenate([detail(p.house[0][None]), p.trim[:, None]], 1), (.735, .735, .735, 0)); p.log('plain'); return
        H = np.zeros(R * R, np.float32)
        # relief about three times life, as every painted model is
        H[idx] = -.0034 * p.seam - .0008 * p.rivet + .0009 * (p.h[2] - .5) + .0034 * (p.noise(2.6, 1) - .5) + .0006 * (p.noise(9., 2) - .5) + .0007 * p.tape + p.rel
        H = dilate(H.reshape(R, R), cv, 3); gx, gy = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) / (2 * PX), (np.roll(H, 1, 0) - np.roll(H, -1, 0)) / (2 * PX); t = np.zeros((2, R * R), np.float32); t[0, idx], t[1, idx] = (p.h[0] - .5) * .030, (p.h[3] - .5) * .030
        x, y = -(gx + t[0].reshape(R, R)), -(gy + t[1].reshape(R, R)); q = 1 / np.sqrt(x * x + y * y + 1); x, y, q = x * q, y * q, q; x[~cv] = y[~cv] = 0; q[~cv] = 1
        save('nrm.png', (np.stack([x, y, q], -1) * 127.5 + 128).astype(np.uint8)); del H, gx, gy, t, x, y, q
        ref = p.house[0] + (p.house[1] - p.house[0]) * p.trim[:, None]; ref += (p.house[2] - ref) * p.acc[:, None]
        out('col.png', np.concatenate([detail(ref), p.trim[:, None]], 1), (.735, .735, .735, 0)); out('orm.png', np.stack([p.occ, np.clip(p.rough, .12, .95), p.metal, p.acc], 1), (1, .5, 0, 0)); p.log('written, %.1f GB at the most' % (psutil.Process().memory_info().peak_pagefile / 2 ** 30))
