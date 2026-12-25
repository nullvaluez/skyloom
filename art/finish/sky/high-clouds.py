"""The high layers, seen from straight below, one tile that repeats (public/finish/sky/high-*.webp).

  python high-clouds.py out_folder [size]

red    cirrus: ice that falls out of small dense heads and is drawn into fibres by a wind that turns with height.
       Made the way it happens: a sparse sowing of heads, carried downwind along a curling flow, thinning as it goes.
green  altocumulus: a mackerel field of small cells in rows, height of the cell top (its light is made from the slope).
blue   where each of them stands: wide fields with torn edges, so that a cover can be asked for by a threshold.
"""
import sys, numpy as np
from PIL import Image

OUT, N = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 1024
rng = np.random.default_rng(11)
F = np.float32


def spectral(slope, low=1, high=None, seed=0, stretch=1.0):
    """Periodic noise, zero mean and unit deviation, power falling with frequency; stretch > 1 draws it out along x."""
    r = np.random.default_rng(seed)
    fy, fx = np.meshgrid(np.fft.fftfreq(N) * N, np.fft.rfftfreq(N) * N, indexing="ij")
    f = np.sqrt((fx * stretch) ** 2 + fy**2)
    amp = np.where((f >= low) & (f <= (high or N)), np.maximum(f, 1e-6) ** -slope, 0)
    z = np.fft.irfft2(amp * np.exp(2j * np.pi * r.random(f.shape)), s=(N, N))
    return ((z - z.mean()) / z.std()).astype(F)


def soft(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def grad(p):
    return (np.roll(p, -1, 1) - np.roll(p, 1, 1)) / 2, (np.roll(p, -1, 0) - np.roll(p, 1, 0)) / 2


def bilinear(img, x, y):
    i, j = np.floor(x).astype(np.int32), np.floor(y).astype(np.int32)
    u, v = (x - i).astype(F), (y - j).astype(F)
    i0, i1, j0, j1 = i % N, (i + 1) % N, j % N, (j + 1) % N
    return (img[j0, i0] * (1 - u) + img[j0, i1] * u) * (1 - v) + (img[j1, i0] * (1 - u) + img[j1, i1] * u) * v


def drawn(source, fx, fy, steps, h, tail):
    """What the wind has brought here: the source upwind, less of it the farther it came."""
    y, x = np.mgrid[0:N, 0:N].astype(F)
    out, all_ = np.zeros((N, N), F), 0.0
    for s in range(steps):
        w = np.exp(-s * h / tail) * min(1, (s + 1) / 3)
        out += w * bilinear(source, x, y)
        all_ += w
        i, j = np.rint(x).astype(np.int32) % N, np.rint(y).astype(np.int32) % N
        x -= h * fx[j, i]
        y -= h * fy[j, i]
    return out / all_


S = N / 1024
# The wind: along +x, wandering by some twenty degrees over a tile, with faint eddies in it.
pot = spectral(3.6, 1, 5, 1) * 74 * S + spectral(3.2, 4, 18, 2) * 9 * S
gx, gy = grad(pot)
fx, fy = 1 + gy, -gx
n = np.hypot(fx, fy) + 1e-6
fx, fy = (fx / n).astype(F), (fy / n).astype(F)

def unit(a, low=0.02, top=0.997):
    lo, hi = np.quantile(a, low), np.quantile(a, top)
    return np.clip((a - lo) / (hi - lo), 0, 1.2)

# Three kinds of ice: broad veils with feathered ends, sheaves of fibres in them, and single mares' tails with a dense head.
field = spectral(2.1, 1, 40, 3, 1.4)
veil = drawn(soft(0.15, 2.0, spectral(1.7, 2, 40, 4, 0.8) + 0.55 * field), fx, fy, 170, 1.7 * S, 120 * S)
sheaf = drawn(soft(0.3, 2.2, spectral(1.1, 9, 90, 8, 0.7) + 0.5 * field), fx, fy, 200, 1.4 * S, 110 * S)
fibre = drawn(spectral(0.25, 40, 330 * S, 6), fx, fy, 150, 1.0 * S, 60 * S)
hair = drawn(spectral(0.1, 110, 480 * S, 9), fx, fy, 90, 1.0 * S, 30 * S)
heads = spectral(0.5, 14, 60, 5)
tails = drawn(soft(np.quantile(heads, 0.93), np.quantile(heads, 0.93) + 1.3, heads) * soft(-0.8, 1.2, field), fx, fy, 230, 1.5 * S, 95 * S)
strand = np.clip(0.5 + 0.30 * fibre / fibre.std() + 0.16 * hair / hair.std(), 0.05, 1.6)
ice = 0.42 * unit(veil, 0.30) ** 1.5 * (0.45 + 0.55 * strand) + 0.55 * unit(sheaf, 0.45) ** 1.5 * strand + 0.42 * unit(tails, 0.55) ** 1.3 * (0.35 + 0.65 * strand)
ice = np.clip(ice, 0, 1)

# Mackerel: cells on a wavy lattice. Each is a little dome; rows open and close.
def cells(count, seed, squeeze):
    r = np.random.default_rng(seed)
    nx, ny = count, int(count * squeeze)
    px = (np.arange(nx)[None, :] + 0.5 + 0.62 * (r.random((ny, nx)) - 0.5) + 0.5 * (np.arange(ny)[:, None] % 2)) / nx
    py = (np.arange(ny)[:, None] + 0.5 + 0.55 * (r.random((ny, nx)) - 0.5)) / ny
    size = 0.72 + 0.5 * r.random((ny, nx))
    y, x = np.mgrid[0:N, 0:N].astype(F) / N
    x = x + (spectral(2.2, 1, 12, seed + 1) * 0.010).astype(F)
    y = y + (spectral(2.2, 1, 12, seed + 2) * 0.012).astype(F)
    best = np.full((N, N), 9, F)
    ix, iy = np.floor(x * nx).astype(int), np.floor(y * ny).astype(int)
    for j in range(-2, 3):
        for i in range(-2, 3):
            a, b = (ix + i), (iy + j)
            dx = x - (px[b % ny, a % nx] + np.floor(a / nx)); dy = y - (py[b % ny, a % nx] + np.floor(b / ny))
            dx -= np.rint(dx); dy -= np.rint(dy)
            best = np.minimum(best, np.hypot(dx * nx, dy * ny) / size[b % ny, a % nx])
    return best

near = cells(38, 21, 1.5)
rag = spectral(1.0, 30, 420, 23)
swell = spectral(1.7, 3, 40, 24)
dome = np.clip(1 - (near + 0.13 * rag - 0.10 * swell) / 0.80, 0, 1)
mack = np.sqrt(dome) * (0.70 + 0.30 * soft(-1.5, 1.5, swell))
place = spectral(1.8, 1, 40, 31) * 0.8 + spectral(0.9, 20, 160, 32) * 0.35

img = np.stack([ice, mack, soft(-2.2, 2.2, place)], -1)
Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8), "RGB").save(f"{OUT}/high.png")
for c, name in enumerate(["cirrus", "mackerel", "where"]):
    Image.fromarray((np.clip(img[..., c], 0, 1) * 255).astype(np.uint8)).save(f"{OUT}/high-{name}.png")
print("cirrus mean", float(ice.mean()), "cells mean", float(mack.mean()))
