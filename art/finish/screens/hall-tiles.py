"""The hall's surfaces: six tiling layers, made from nothing but noise and geometry. Colour with roughness in alpha, and a normal map.
  python art/finish/screens/hall-tiles.py <out dir>    then    node scripts/finish/pack-textures.mjs <out dir>/spec.json
Layer order is the surface index of build-hangar.py: concrete, ribbed, steel, plinth, deck, door. Row 0 is v = 0."""
import json, os, sys
import numpy as np
from PIL import Image

OUT, N = sys.argv[1], 1024
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(11)
yy, xx = np.mgrid[0:N, 0:N] / N
fy, fx = np.fft.fftfreq(N)[:, None] * N, np.fft.rfftfreq(N)[None] * N
smooth = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))


def noise(lo, hi, slope=1.0, sx=1.0, sy=1.0):
    """Tiling noise with wavelengths between N/hi and N/lo pixels, zero mean, unit deviation. sx, sy stretch it."""
    f = np.hypot(fx * sx, fy * sy)
    band = np.where((f >= lo) & (f <= hi), np.maximum(f, 1e-6) ** -slope, 0)
    a = np.fft.irfft2(np.fft.rfft2(rng.standard_normal((N, N))) * band, s=(N, N))
    return a / a.std()


def blur(a, px):
    return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * (np.pi * px / N) ** 2 * (fx ** 2 + fy ** 2)), s=(N, N))


def spots(count, r0, r1, strength=1.0):
    a = np.zeros((N, N))
    for _ in range(count):
        x, y, r = rng.integers(N), rng.integers(N), rng.uniform(r0, r1)
        k = int(r + 2)
        g = np.mgrid[-k:k + 1, -k:k + 1]
        a[(y + g[0]) % N, (x + g[1]) % N] += np.clip(r - np.hypot(*g), 0, 1) * rng.uniform(.4, 1) * strength
    return a


def scratches(count, l0, l1, angle=None, width=.8):
    a = np.zeros((N, N))
    for _ in range(count):
        t = rng.uniform(0, np.pi) if angle is None else rng.normal(angle, .12)
        n = int(rng.uniform(l0, l1))
        bend = rng.normal(0, .0012)
        s = np.arange(n)
        x, y = rng.uniform(0, N) + np.cumsum(np.cos(t + bend * s)), rng.uniform(0, N) + np.cumsum(np.sin(t + bend * s))
        a[y.astype(int) % N, x.astype(int) % N] = np.sin(np.pi * s / n) * rng.uniform(.3, 1)
    return blur(a, width) * 2.2 * width


def normal(height_m, tile_m):
    gx = (np.roll(height_m, -1, 1) - np.roll(height_m, 1, 1)) * N / (2 * tile_m)
    gy = (np.roll(height_m, -1, 0) - np.roll(height_m, 1, 0)) * N / (2 * tile_m)
    n = np.dstack([-gx, -gy, np.ones_like(gx)])
    return n / np.linalg.norm(n, axis=2, keepdims=True)


layers = []


def save(name, tile, rgb, rough, height):
    """rgb: linear mean colour times a modulation; rough 0..1; height in metres."""
    col = np.clip(rgb, 0, 1)
    srgb = np.where(col <= .0031308, col * 12.92, 1.055 * col ** (1 / 2.4) - .055)
    Image.fromarray(np.dstack([srgb * 255, np.clip(rough, .02, 1) * 255]).round().astype(np.uint8), 'RGBA').save(f'{OUT}/{name}.png')
    Image.fromarray(((normal(height, tile) * .5 + .5) * 255).round().astype(np.uint8), 'RGB').save(f'{OUT}/{name}-n.png')
    layers.append(dict(name=name, albedo=f'{name}.png', normal=f'{name}-n.png'))
    print(name, 'colour', col.mean((0, 1)).round(3), 'rough', round(float(rough.mean()), 3), 'to', round(float(np.percentile(rough, 99)), 3))


tint = lambda rgb, m: np.asarray(rgb)[None, None] * m[..., None]

# Polished concrete, 5.5 m: cloudy cement, fine sand, worn paths of polish, hairlines, a few drops of oil.
cloud, mid, sand = noise(1, 9, 1.3), noise(8, 60, 1.1), noise(150, 500, .2)
hair = np.abs(noise(3, 40, 1.6))
crack = smooth(1 - hair / .012) * smooth((noise(1, 6) - .55) / .5)
oil = blur(spots(9, 5, 26), 3) + blur(spots(60, 1, 4), 1)
grit = spots(2600, .6, 1.5)
m = 1 + .085 * cloud + .05 * mid + .03 * sand - .55 * crack - .35 * np.clip(oil, 0, 1) - .10 * grit
polish = smooth(.5 + .33 * noise(1, 7, 1.2) + .12 * mid)
swirl = scratches(900, 60, 260, width=.7)
save('concrete', 5.5, tint((.30, .295, .275), m) * (1 + .011 * noise(2, 12)[..., None] * np.array([1, .2, -1.2])),
     .115 + .10 * (1 - polish) + .012 * sand + .10 * swirl + .35 * crack + .06 * grit - .05 * np.clip(oil, 0, 1),
     .00006 * mid + .000015 * sand - .0008 * crack + .00002 * cloud)

# Ribbed steel sheet, 2.4 m: a trapezoid rib every 200 mm, rain dirt running down between them, dents, lap joint.
ph = (xx * 12) % 1
rib = smooth((np.minimum(ph, 1 - ph) - .10) / .18)
run = noise(2, 220, .9, 1, 14)
dirt = smooth(.42 + .28 * run + .10 * noise(1, 6))
lap = smooth(1 - np.abs(((yy * 1 + .5) % 1) - .5) / .004)
chips = smooth((noise(20, 200, 1.0) - 2.35) / .25) * smooth(noise(2, 8))
m = 1 - .26 * dirt * (1.25 - .5 * rib) + .03 * noise(4, 60) - .45 * lap
rust = np.clip(chips + .8 * smooth((noise(4, 60, 1.2, 1, 5) - 2.0) / .6) * (1 - rib), 0, 1)
col = tint((.30, .335, .34), m) * (1 - rust[..., None]) + tint((.16, .075, .035), 1 + .3 * mid) * rust[..., None]
save('ribbed', 2.4, col, .46 + .12 * dirt + .25 * rust + .02 * sand, .016 * rib + .0006 * noise(2, 14) - .001 * lap)

# Painted steel, 1.2 m: brush marks, chipped edges, handling dirt.
brush = noise(20, 400, .5, 1, 16)
chips = smooth((noise(8, 160, 1.3) - 2.7) / .2)
halo = np.clip(blur(chips, 5) * 1.6, 0, 1) * (1 - chips)
m = 1 + .018 * brush + .04 * noise(1, 10) - .22 * smooth(.3 + .3 * noise(1, 9, 1.1)) * .5 - .18 * halo
col = tint((.64, .655, .625), m) * (1 - chips[..., None]) + tint((.17, .10, .065), 1 + .25 * mid) * chips[..., None]
save('steel', 1.2, col, .38 + .03 * brush + .32 * chips + .06 * noise(2, 20), .00004 * brush - .00025 * chips)

# Plinth, 2.5 m: board-marked concrete, bug holes, grey wash of dirt at the seams.
board = (yy * 10) % 1
seam = smooth(1 - np.minimum(board, 1 - board) / .035)
grain = noise(4, 420, .8, 12, 1)
each = np.repeat(rng.normal(0, 1, 10), N // 10 + 1)[:N][:, None]
holes = spots(520, .8, 3.6)
m = 1 + .05 * each + .055 * grain + .07 * cloud - .30 * seam - .45 * np.clip(holes, 0, 1) - .14 * smooth(.35 + .3 * noise(1, 60, 1.0, 1, 8))
save('plinth', 2.5, tint((.27, .272, .262), m), .78 + .05 * grain + .06 * each * .5, .0009 * each - .003 * seam + .0004 * grain - .003 * np.clip(holes, 0, 1))

# Roof deck, 2.4 m: small box profile, dust, a few water rings.
ph = (xx * 16) % 1
rib = smooth((np.minimum(ph, 1 - ph) - .12) / .18)
ring = np.zeros((N, N))
for _ in range(7):
    cx, cy, r = rng.uniform(0, 1), rng.uniform(0, 1), rng.uniform(.04, .13)
    d = np.hypot((xx - cx + .5) % 1 - .5, (yy - cy + .5) % 1 - .5) + .006 * noise(3, 24)
    ring = np.maximum(ring, smooth(1 - np.abs(d - r) / .006) * .8 + smooth((r - d) / .01) * .25)
m = 1 + .03 * noise(4, 80) - .15 * smooth(.4 + .3 * noise(1, 30, 1, 1, 5)) - .14 * ring
save('deck', 2.4, tint((.33, .338, .33), m) * (1 - .10 * ring[..., None] * np.array([0, .4, 1])), .58 + .08 * ring + .03 * noise(4, 80), .012 * rib)

# Door paint, 2.4 m: deep green-blue, polished by hands and sun, chipped down to primer.
fade = smooth(.5 + .3 * noise(1, 7))
chips = smooth((noise(8, 170, 1.2) - 2.6) / .18)
line = scratches(120, 40, 260, np.pi / 2, .7)
m = 1 + .22 * fade - .12 * smooth(.3 + .3 * noise(2, 200, .9, 1, 12)) + .02 * noise(30, 300)
col = tint((.115, .185, .20), m) * (1 - np.clip(chips + .5 * line, 0, 1)[..., None]) + tint((.40, .36, .29), 1 + .1 * mid) * np.clip(chips + .5 * line, 0, 1)[..., None]
save('door', 2.4, col, .40 + .10 * (1 - fade) + .25 * chips + .15 * line, .00012 * noise(3, 30) - .0003 * chips - .0001 * line)

json.dump(dict(out='public/finish/screens/hall-tiles', maps=dict(albedo=dict(kind='color', size=N, quality=84, alpha=True), normal=dict(kind='normal', size=N, quality=88)), layers=layers), open(f'{OUT}/spec.json', 'w'), indent=1)
