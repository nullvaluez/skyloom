"""What lies at one's feet, made piece by piece and looked at from straight above: asphalt (stones in tar), concrete (broomed, worn, with its sand and small holes), turf (every blade
a strip of its own over old straw). Every picture repeats: what leaves on one side comes in again on the other. All of it is ours, nothing is photographed.

  python art/finish/foot/ground/stuff.py [asphalt,concrete,turf] [pixels]

Leaves in work/: <name>-tone.png  the colour as shades round the paint of the place (half = the paint itself, sRGB), alpha = height; <name>-form.png  the normal, +y up (north); stuff.json  metres and heights.
x east, y north, z up, metres. Row 0 of the picture is north."""
import json, math, os, sys, time
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); WORK = os.path.join(HERE, 'work'); os.makedirs(WORK, exist_ok=True)
SPAN = {'asphalt': 1.28, 'concrete': 2.0, 'turf': 1.2}  # metres a picture covers (lib/fly/finish/foot/ground/stuffs.js says the same)
WANT = sys.argv[1].split(',') if len(sys.argv) > 1 and sys.argv[1] != 'all' else list(SPAN); OUT = int(sys.argv[2]) if len(sys.argv) > 2 else 1024; FINE = {'turf': 2}; PX = OUT  # FINE: so many times finer it is made, and scaled down
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)


# ---------------------------------------------------------------- noise that repeats
def noise(u, v, per, seed):
    """gradient noise, about -1..1; u, v in cells, comes again after `per` cells"""
    g = np.random.default_rng(seed).uniform(0, 2 * math.pi, (per, per)); gx, gy = np.cos(g), np.sin(g); i, j = np.floor(u).astype(int), np.floor(v).astype(int); a, b = u - i, v - j
    f = lambda t: t * t * t * (t * (t * 6 - 15) + 10); out = 0
    for di in (0, 1):
        for dj in (0, 1):
            q = (j + dj) % per, (i + di) % per; out = out + (f(a) if di else 1 - f(a)) * (f(b) if dj else 1 - f(b)) * (gx[q] * (a - di) + gy[q] * (b - dj))
    return out * 1.5
def fbm(x, y, per, seed, octaves=4, gain=.5):
    out, k, a = 0, 1, 1.
    for o in range(octaves): out = out + a * noise(x * per * k, y * per * k, per * k, seed + 101 * o); k *= 2; a *= gain
    return out
def grid():
    s = (np.arange(PX) + .5) / PX; return np.meshgrid(s, s)  # shares of the picture, y southward
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def stones(cells, seed, lo, hi, wild=.42):
    """round stones, one a cell of a jittered lattice: how deep inside its stone a point lies (1 middle, 0 rim, below 0 between), and which"""
    r = np.random.default_rng(seed); X, Y = grid(); u, v = X * cells, Y * cells; i, j = np.floor(u).astype(int), np.floor(v).astype(int)
    jx, jy, rad, ang, flat = r.uniform(.5 - wild, .5 + wild, (cells, cells)), r.uniform(.5 - wild, .5 + wild, (cells, cells)), r.uniform(lo, hi, (cells, cells)), r.uniform(0, math.pi, (cells, cells)), r.uniform(.62, 1, (cells, cells))
    best = np.full((PX, PX), -9.); who = np.zeros((PX, PX), int)
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            a, b = (i + di) % cells, (j + dj) % cells; dx, dy = u - (i + di + jx[b, a]), v - (j + dj + jy[b, a]); c, s = np.cos(ang[b, a]), np.sin(ang[b, a]); p, q = c * dx + s * dy, (-s * dx + c * dy) / flat[b, a]
            # corners: a stone is broken, not turned
            m = np.maximum(np.maximum(np.abs(p), np.abs(q)) * .92, (np.abs(p) + np.abs(q)) * .70); d = 1 - (.55 * m + .45 * np.hypot(p, q)) / rad[b, a]; new = d > best; best[new] = d[new]; who[new] = (b * cells + a)[new]
    return best, who


def even(a, wide):
    """a picture that repeats must have nothing in it that is wider than a hand: one would see it come again, row beside row, across a whole lawn. What is wide the shader adds, and that never repeats. wide: share of the picture"""
    n = a.shape[0]; f = np.fft.fftfreq(n) * n; k = np.exp(-.5 * (2 * math.pi * wide) ** 2 * (f[:, None] ** 2 + f[None, :] ** 2)); return np.real(np.fft.ifft2(np.fft.fft2(a) * k))


def save(name, tone, height, normal):
    """tone: shades round the paint, linear, 1 = the paint; normal from the heights where there is none"""
    wide = {'turf': .035, 'asphalt': .05, 'concrete': .06}[name]; y = tone.mean(-1); slow = even(y, wide); tone = tone * (y.mean() / np.maximum(slow, .2 * y.mean()))[..., None]; height = height - (even(height, wide) - height.mean()) * (.85 if name == 'turf' else .6)
    if PX > OUT: k = PX // OUT; small = lambda a: a.reshape(OUT, k, OUT, k, -1).mean((1, 3)); tone, height = small(tone), small(height)[..., 0]; normal = None if normal is None else small(normal / np.linalg.norm(normal, axis=-1, keepdims=True))
    lo, hi = float(np.percentile(height, .05)), float(np.percentile(height, 99.95)); h = np.clip((height - lo) / max(hi - lo, 1e-6), 0, 1)
    if normal is None:
        m = SPAN[name] / OUT; gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / (2 * m); gy = (np.roll(height, 1, 0) - np.roll(height, -1, 0)) / (2 * m); normal = np.stack([-gx, -gy, np.ones_like(gx)], -1)
    normal = normal / np.linalg.norm(normal, axis=-1, keepdims=True); mean = tone.reshape(-1, 3).mean(0); tone = tone / mean  # the paint is what one sees from afar
    rgba = np.concatenate([srgb(np.clip(tone * .2140, 0, 1)), h[..., None]], -1); Image.fromarray((np.clip(rgba, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(os.path.join(WORK, f'{name}-tone.png'))
    Image.fromarray((np.clip(normal * .5 + .5, 0, 1) * 255 + .5).astype(np.uint8), 'RGB').save(os.path.join(WORK, f'{name}-form.png'))
    path = os.path.join(WORK, 'stuff.json'); meta = json.load(open(path)) if os.path.exists(path) else {}; meta[name] = {'span': SPAN[name], 'low': lo, 'high': hi, 'mean': [float(v) for v in mean]}; json.dump(meta, open(path, 'w'), indent=1)
    print(name, 'heights', round(lo * 1000, 2), 'to', round(hi * 1000, 2), 'mm, shades', np.round(np.percentile(tone[..., 1], [1, 25, 50, 75, 99]), 2))


def asphalt():
    """a street some years old: the tar is worn off the tops of the stones, which are grey, some pale, a few brown; between them it is dark and lies lower"""
    X, Y = grid(); r = np.random.default_rng(5); height, tone = np.zeros((PX, PX)), np.ones((PX, PX, 3)) * .40; tone *= (1 + .22 * fbm(X, Y, 160, 3, 2))[..., None]
    for cells, seed, lo, hi, high in ((300, 11, .34, .56, .0010), (150, 12, .30, .54, .0017), (96, 13, .22, .50, .0022)):  # sand, grit, stone: 4, 8 and 13 mm apart
        d, who = stones(cells, seed, lo, hi); n = cells * cells; there = r.uniform(0, 1, n) < {300: .9, 150: .72, 96: .52}[cells]; on = (d > 0) & there[who]; dome = 1 - (1 - np.clip(d, 0, 1)) ** 2.6
        grey = np.clip(r.normal(1.02, .24, n), .5, 1.9); pale = r.uniform(0, 1, n) < .055; grey[pale] *= r.uniform(1.5, 2.3, pale.sum()); warm = r.normal(0, .035, n); brown = r.uniform(0, 1, n) < .05; warm[brown] += .16
        c = np.stack([grey * (1 + warm), grey, grey * (1 - warm)], -1); h = high * dome * (.75 + .5 * r.uniform(0, 1, n))[who]; over = on & (h > height); worn = smooth(.10, .55, d)[..., None]
        tone = np.where(over[..., None], tone * (1 - worn) + (c[who] * (1 + .10 * noise(X * 256, Y * 256, 256, seed))[..., None]) * worn, tone); height = np.where(over, h, height)
    low = np.minimum(1, .55 + height / .0016); tone *= low[..., None] ** .55; lies = fbm(X, Y, 5, 21, 3); height = height + .0010 * lies
    tone *= (1 + .07 * fbm(X, Y, 7, 31, 3) + .05 * fbm(X, Y, 28, 33, 2))[..., None]; save('asphalt', tone, height, None)


def concrete():
    """broomed across while it was wet, then walked and driven on: the broom's lines, sand that shows, small holes, here and there a stone's top"""
    X, Y = grid(); r = np.random.default_rng(6); sand = noise(X * 512, Y * 512, 512, 1) * .6 + noise(X * 256, Y * 256, 256, 2) * .4
    bend = .0022 * noise(X * 6, Y * 6, 6, 7); line = 0
    for k, a, s in ((380, 1., 41), (236, .8, 42), (128, .5, 43)):  # streaks along x: long in x, 5 to 16 mm apart in y
        g = np.random.default_rng(s).normal(0, 1, (12, k)); u, v = X * 12, ((Y + bend) % 1) * k; i, j = np.floor(u).astype(int), np.floor(v).astype(int); f, q = smooth(0, 1, u - i), smooth(0, 1, v - j); at = lambda di, dj: g[(i + di) % 12, (j + dj) % k]
        line = line + a * ((at(0, 0) * (1 - f) + at(1, 0) * f) * (1 - q) + (at(0, 1) * (1 - f) + at(1, 1) * f) * q)
    worn = smooth(-.35, .55, fbm(X, Y, 4, 9, 3)); height = .00013 * line * (.2 + .8 * worn) + .00030 * sand; tone = 1 + .012 * line * worn + .12 * sand + .035 * fbm(X, Y, 6, 13, 4) + .05 * fbm(X, Y, 40, 15, 2)
    for cells, seed, share, much in ((420, 51, .55, .34), (260, 52, .34, .30)):  # the sand and the fine grit that the weather has laid bare
        d, who = stones(cells, seed, .26, .5); n = cells * cells; there = r.uniform(0, 1, n) < share; k = np.clip(d * 3, 0, 1) * there[who] * (1.15 - .75 * worn) * much; tone = tone * (1 - k) + k * np.clip(r.normal(1.0, .36, n), .35, 2.1)[who]; height = height + .00022 * k
    d, who = stones(170, 17, .20, .44); there = r.uniform(0, 1, 170 * 170) < .14; top = (d > 0) & there[who] & (worn < .72); shade = np.clip(r.normal(.98, .20, 170 * 170), .55, 1.6)[who]; tone = np.where(top, tone * .35 + shade * .65, tone); height = np.where(top, height + .0003 * np.clip(d, 0, .5), height)
    d, who = stones(120, 23, .05, .20); hole = (d > 0) & (r.uniform(0, 1, 120 * 120) < .055)[who]; deep = np.clip(d * 2.2, 0, 1); height = np.where(hole, height - .0022 * deep, height); tone = np.where(hole, tone * (1 - .55 * deep), tone)
    warm = .020 * fbm(X, Y, 5, 19, 3); save('concrete', np.stack([tone * (1.0 + warm), tone, tone * (1.0 - warm)], -1), height, None)


def turf():
    """a lawn five centimetres high, mown a week or two ago, in winter: old straw below, then blade over blade, each with a fold down its middle; a fifth of them have gone pale"""
    w = SPAN['turf']; r = np.random.default_rng(8); X, Y = grid(); m = w / PX; height = .004 + .003 * fbm(X, Y, 40, 1, 3); tone = np.stack([1.05 + .3 * fbm(X, Y, 60, 2, 3), .80 + .24 * fbm(X, Y, 60, 2, 3), .55 + .18 * fbm(X, Y, 60, 2, 3)], -1) * .62; normal = np.zeros((PX, PX, 3)); normal[..., 2] = 1
    clump, lean = fbm(X, Y, 11, 4, 3), (fbm(X, Y, 9, 5, 2) * .8, fbm(X, Y, 9, 6, 2) * .8)
    for kind, count, z0, z1 in (('straw', 9000, .004, .014), ('low', 17000, .010, .028), ('high', 15000, .022, .046)):
        for n in range(int(count * w * w / 1.44)):
            x, y = r.uniform(0, 1, 2); px, py = int(x * PX) % PX, int(y * PX) % PX; thick = clump[py, px]
            if kind != 'straw' and r.uniform() > .80 + .32 * thick: continue
            long_ = r.uniform(.022, .060) * (1.25 if kind == 'straw' else 1); half = r.uniform(.0011, .0021) * (1.1 if kind == 'high' else .95); a = r.uniform(0, 2 * math.pi)
            if kind != 'straw': a = math.atan2(math.sin(a) + lean[1][py, px], math.cos(a) + lean[0][py, px])
            bow = r.normal(0, .35); top = r.uniform(z0, z1); base = max(.002, top - r.uniform(.010, .026)) if kind != 'straw' else top
            reach = int((long_ + half) / m) + 2; g = np.arange(-reach, reach + 1); gx, gy = np.meshgrid(g * m, -g * m); c, s = math.cos(a), math.sin(a); u, v = c * gx + s * gy, -s * gx + c * gy; t = np.clip(u / long_, 0, 1); v = v - bow * long_ * t * t
            wide = half * (1 - .92 * t ** 3); off = v / np.maximum(wide, 1e-5); on = (np.abs(off) < 1) & (u > 0) & (u < long_)
            if not on.any(): continue
            z = base + (top - base) * np.sin(t * math.pi * .62) / math.sin(.62 * math.pi) - .0006 * np.abs(off); yy, xx = (py + g) % PX, (px + g) % PX; at = np.ix_(yy, xx); new = on & (z > height[at])
            if not new.any(): continue
            if kind == 'straw': col = np.array([1.62, 1.30, .84]) * r.uniform(.55, 1.05)
            else:
                k = r.uniform(); col = (np.array([.96, 1.06, .70]) if k < .60 else np.array([1.18, 1.14, .66]) if k < .82 else np.array([1.70, 1.40, .86])) * r.uniform(.78, 1.22) * (.80 if kind == 'low' else 1.06)
            shade = (1 - .13 * (np.abs(off) < .16)) * (.86 + .22 * t); tilt = np.where(off > 0, 1., -1.) * .42; slope = (top - base) / long_ * np.cos(t * math.pi * .62) * 1.6; nu, nv = -slope, tilt
            H, T, N = height[at], tone[at], normal[at]; H[new] = z[new]; T[new] = (col[None, None] * shade[..., None])[new]; N[new] = np.stack([c * nu - s * nv, s * nu + c * nv, np.ones_like(u)], -1)[new]; height[at] = H; tone[at] = T; normal[at] = N
    # between the blades it is dark: how much lies higher round a place
    dark = 0
    for q in (2, 5, 11):
        for dx, dy in ((q, 0), (-q, 0), (0, q), (0, -q), (int(q * .7), int(q * .7)), (-int(q * .7), int(q * .7)), (int(q * .7), -int(q * .7)), (-int(q * .7), -int(q * .7))): dark = dark + np.clip((np.roll(np.roll(height, dx, 1), dy, 0) - height) / (q * m * 1.6 + .002), 0, 1) / 24
    tone *= np.clip(1.08 - 1.05 * dark, .22, 1.1)[..., None]; tone *= (1 + .10 * fbm(X, Y, 6, 14, 3))[..., None]; save('turf', tone, height, normal)


for name in WANT: t = time.time(); PX = OUT * FINE.get(name, 1); globals()[name](); print(name, round(time.time() - t, 1), 's')
