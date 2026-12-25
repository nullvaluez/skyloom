"""The cabin's surfaces close up: eight materials, the frost on the glass and skin, 512 px over 102 mm, tileable. Pure numpy.
python detail.py [sheet.jpg]    then: node ../../../scripts/finish/pack-textures.mjs work/detail/spec.json
normal: slopes, u right and v up. data: roughness offset, height (creases dark), scratches, chips (breaks an edge up)."""
import json, os, sys
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'work', 'detail'); os.makedirs(OUT, exist_ok=True)
N = 512; MM = 102.4 / N                                    # one texel is a fifth of a millimetre
rng = np.random.default_rng(11)
fy, fx = np.meshgrid(np.fft.fftfreq(N), np.fft.rfftfreq(N), indexing='ij'); FR = np.hypot(fx, fy) / MM      # cycles a millimetre
yy, xx = np.meshgrid(np.arange(N) + .5, np.arange(N) + .5, indexing='ij'); X, Y = xx * MM, yy * MM; TILE = N * MM
unit = lambda a: (a - a.mean()) / a.std()
norm = lambda a, lo=1., hi=99.: np.clip((a - np.percentile(a, lo)) / (np.percentile(a, hi) - np.percentile(a, lo)), 0, 1)
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def filt(a, resp):
    return np.fft.irfft2(np.fft.rfft2(a) * resp, s=(N, N))


def band(lo, hi):
    """noise with features between lo and hi millimetres"""
    return unit(filt(rng.standard_normal((N, N)), np.exp(-(FR * lo * .7) ** 4) * (1 - np.exp(-(FR * hi * .9) ** 4))))


blur = lambda a, mm: filt(a, np.exp(-2 * (np.pi * FR * mm) ** 2))


def cells(size, jitter=.8, sx=None, sy=None):
    """distances to the nearest and second nearest of scattered points, in millimetres; wraps"""
    n = round(TILE / size); P = (np.stack(np.meshgrid(np.arange(n), np.arange(n), indexing='ij'), -1) + .5 + (rng.random((n, n, 2)) - .5) * jitter) / n * TILE
    X_, Y_ = X if sx is None else sx, Y if sy is None else sy; i, j = np.floor(X_ / TILE * n).astype(int), np.floor(Y_ / TILE * n).astype(int); a, b = np.full((N, N), 9e9), np.full((N, N), 9e9)
    for di in range(-2, 3):
        for dj in range(-2, 3):
            p = P[(i + di) % n, (j + dj) % n]; dx, dy = [(q - r + TILE / 2) % TILE - TILE / 2 for q, r in ((X_, p[..., 0]), (Y_, p[..., 1]))]; d = np.hypot(dx, dy)
            b = np.where(d < a, a, np.minimum(b, d)); a = np.minimum(a, d)
    return a, b


def lines(count, length, width, straight=.02, way=None):
    """fine scratches: strength 0..1; way: the direction all of them follow, as hairs do"""
    m = np.zeros((N, N))
    for _ in range(count):
        L = rng.uniform(*length) / MM; t = np.linspace(-.5, .5, int(L * 1.5)); th = rng.uniform(0, np.pi) if way is None else rng.normal(way, .30); c = rng.normal(0, straight) * L; x0, y0 = rng.random(2) * N; s = rng.uniform(.25, 1) ** 2
        px, py = x0 + np.cos(th) * t * L - np.sin(th) * c * (t * t * 4), y0 + np.sin(th) * t * L + np.cos(th) * c * (t * t * 4); a = s * (1 - np.abs(t * 2) ** 3)
        for ox in (0, 1):
            for oy in (0, 1):
                w = np.abs(1 - ox - px % 1) * np.abs(1 - oy - py % 1); np.maximum.at(m, ((py.astype(int) + oy) % N, (px.astype(int) + ox) % N), a * np.sqrt(w) * width)
    return m


def weave(p, over=1, amp=1., fuzz=.12):
    """cloth of period p millimetres; `over` 1 is plain, 2 a twill"""
    k = max(2, round(TILE / p / 4) * 4); u, v = X / TILE * k, Y / TILE * k; i, j = np.floor(u), np.floor(v); a, b = np.abs((u % 1) - .5) * 2, np.abs((v % 1) - .5) * 2
    up = ((i + j) % 2 < 1) if over == 1 else ((i + j) % 4 < 2); warp = np.sqrt(np.maximum(0, 1 - a ** 2 * .9)) * (.70 + .30 * np.sqrt(np.maximum(0, 1 - b ** 2))); weft = np.sqrt(np.maximum(0, 1 - b ** 2 * .9)) * (.70 + .30 * np.sqrt(np.maximum(0, 1 - a ** 2)))
    return amp * np.where(up, warp, weft) + fuzz * band(.3, .8) * .3


H, ROUGH, SCRATCH, CHIP = {}, {}, {}, {}                   # height in millimetres, roughness offset, scratches, chips
chips = lambda: norm(.55 * band(.5, 1.6) + .45 * band(1.6, 5) + .5 * band(5, 18), .5, 99.5)
# painted metal: orange peel under a satin coat
H['satin'] = .0065 * band(1.4, 3.6) + .0016 * band(.4, .9); SCRATCH['satin'] = lines(90, (2, 26), .8); ROUGH['satin'] = .06 * band(3, 14) + .03 * band(.4, 1)
# wrinkle finish: short worms a millimetre apart
w = band(1.15, 1.42); w = unit(blur(np.tanh(2.6 * w + .5 * band(2, 6)), .10)); H['wrinkle'] = .034 * w + .002 * band(.3, .7); SCRATCH['wrinkle'] = lines(26, (3, 20), .7); ROUGH['wrinkle'] = -.05 * w
# leather grain: pillows between creases
wx, wy = X + .45 * band(3, 9), Y + .45 * band(3, 9); a, b = cells(1.9, .95, wx, wy); a2, b2 = cells(.95, .9); g = .6 * step(0, .55, b - a) + .16 * step(0, .30, b2 - a2)
H['vinyl'] = .19 * blur(g, .10) + .010 * band(5, 20); SCRATCH['vinyl'] = lines(14, (4, 18), .5); ROUGH['vinyl'] = -.10 * blur(g, .1) + .05 * band(6, 25)
# flying suit: twill with a rip-stop thread every six millimetres
k = 16; rip = np.maximum(step(.90, .96, np.abs((X / TILE * k % 1) - .5) * 2), step(.90, .96, np.abs((Y / TILE * k % 1) - .5) * 2)); H['cloth'] = .11 * weave(1.0, 2) + .018 * rip + .04 * band(8, 30); SCRATCH['cloth'] = 0 * X; ROUGH['cloth'] = .05 * band(1, 6)
# webbing: ribs along u, woven across
k = 44; r = Y / TILE * k; H['webbing'] = .16 * np.abs(np.sin(np.pi * r)) ** .7 + .05 * np.sin(2 * np.pi * (X / TILE * 96 + np.floor(r) * .5)) + .02 * band(.4, 1); SCRATCH['webbing'] = 0 * X; ROUGH['webbing'] = .05 * band(1, 6)
# brushed metal: long strokes along u
streak = filt(rng.standard_normal((N, N)), np.exp(-(fx / MM * 9) ** 2) * np.exp(-(fy / MM * .42) ** 4)); H['alloy'] = .0030 * unit(streak); SCRATCH['alloy'] = lines(60, (2, 22), .9); ROUGH['alloy'] = .05 * unit(streak) + .05 * band(4, 20)
# rubber: moulded grain
H['rubber'] = .010 * band(.5, 1.1) + .006 * band(2, 6); SCRATCH['rubber'] = lines(10, (2, 10), .4); ROUGH['rubber'] = .06 * band(2, 12)
# glove leather: fine grain with the creases of use
a, b = cells(1.15, .95, X + .3 * band(3, 8), Y + .3 * band(3, 8)); fold = np.exp(-np.abs(blur(band(7, 22), .5)) * 7); H['glove'] = .075 * step(0, .30, b - a) - .16 * blur(fold, .35) + .03 * band(6, 18); SCRATCH['glove'] = lines(20, (2, 9), .5); ROUGH['glove'] = .10 * blur(fold, .3) - .04 * step(0, .3, b - a)

# frost: ferns of ice, each with branches that branch again; `chips` holds the haze between them
ice = np.zeros((N, N))


def stroke(x0, y0, th, length, width, s0, bend):
    n = max(3, int(length / MM * 1.6)); t = np.linspace(0, 1, n); a = th + bend * t; px, py = x0 + np.cumsum(np.cos(a)) * length / n / MM, y0 + np.cumsum(np.sin(a)) * length / n / MM; k = s0 * (1 - .75 * t)
    for ox in range(-1, 2):
        for oy in range(-1, 2):
            ix, iy = np.floor(px).astype(int) + ox, np.floor(py).astype(int) + oy; w = k * np.exp(-((ix + .5 - px) ** 2 + (iy + .5 - py) ** 2) / (2 * (width / MM) ** 2)); np.maximum.at(ice, (iy % N, ix % N), w)
    return px, py, a


for _ in range(46):
    L_ = rng.uniform(16, 46); px, py, a = stroke(*(rng.random(2) * N), rng.uniform(0, 2 * np.pi), L_, .22, rng.uniform(.6, 1), rng.normal(0, .5)); m = int(L_ / 1.15)
    for j in range(1, m):
        i = int(j / m * (len(px) - 1)); l = L_ * .30 * (1 - j / m) ** .7 * rng.uniform(.6, 1.1)
        for q in (-1, 1):
            bx, by, ba = stroke(px[i], py[i], a[i] + q * 1.0, l, .14, .72, -q * .15)
            for u in range(1, int(l / 1.1)): v = int(u / (l / 1.1) * (len(bx) - 1)); [stroke(bx[v], by[v], ba[v] + r * 1.0, l * .22 * (1 - u / (l / 1.1)), .10, .5, 0) for r in (-1, 1)]
H['frost'] = .10 * ice; ROUGH['frost'] = ice - .5; SCRATCH['frost'] = 0 * X

# skin: small lozenges between fine lines, a pore where they meet; what scratches are elsewhere are hairs here, they lie along v
kept, rng = rng, np.random.default_rng(23)              # its own dice: the layers above stay as they were shipped
a, b = cells(1.25, .85, X + .30 * band(3, 9), Y + .30 * band(3, 9)); a2, b2 = cells(.70, .9); net = step(0, .34, b - a)
H['skin'] = .040 * blur(net, .08) + .012 * step(0, .22, b2 - a2) + .020 * band(5, 16) - .020 * step(.82, .97, norm(band(.5, .8))); SCRATCH['skin'] = lines(330, (4, 10), 1., .10, np.pi / 2); ROUGH['skin'] = .05 * band(3, 14) - .05 * blur(net, .08); rng = kept

names = list(H); sheet = []
for n in names:
    h = H[n]; gx, gy = [(np.roll(h, -1, a) - np.roll(h, 1, a)) / (2 * MM) for a in (1, 0)]
    nz = 1 / np.sqrt(1 + gx * gx + gy * gy); nm = np.stack([-gx * nz, -gy * nz, nz], -1); steep = np.percentile(np.hypot(gx, gy), 95)
    nm8 = np.uint8(np.clip(nm * .5 + .5, 0, 1) * 255 + .5); cav = norm(h, 1, 99.7)
    data = np.stack([np.clip(.5 + ROUGH[n], 0, 1), cav, np.clip(SCRATCH[n], 0, 1), chips()], -1); d8 = np.uint8(data * 255 + .5)
    Image.fromarray(nm8).save(os.path.join(OUT, n + '-n.png')); Image.fromarray(d8, 'RGBA').save(os.path.join(OUT, n + '-d.png'))
    print('%-8s slope %.3f' % (n, steep)); L = np.array([-.55, .45, .70]); L /= np.linalg.norm(L); shade = np.clip((nm * L).sum(-1), 0, 1); V = np.array([0, 0, 1.]); half = (L + V) / np.linalg.norm(L + V); spec = np.clip((nm * half).sum(-1), 0, 1) ** 40
    row = np.concatenate([np.clip(.45 * shade + .35 * spec, 0, 1), data[..., 1], data[..., 2], data[..., 3]], 1); sheet.append(row[:300])
json.dump(dict(out='public/finish/cockpit/detail', maps=dict(normal=dict(kind='normal', size=N, quality=88, raw=True), data=dict(kind='data', size=N, quality=80, raw=True)), layers=[dict(name=n, normal=n + '-n.png', data=n + '-d.png') for n in names]), open(os.path.join(OUT, 'spec.json'), 'w'))
if len(sys.argv) > 1: Image.fromarray(np.uint8(np.concatenate(sheet) * 255)).resize((1024, 1200)).convert('RGB').save(sys.argv[1], quality=88)
