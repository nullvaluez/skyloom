"""Bark as one sees it who stands before the tree: furrowed (oak, ash, maple), birch, pine in plates, smooth (beech). Grown out of numbers, nothing is photographed; every picture comes
in again on the other side, round the trunk and along it.

  python art/finish/foot/bark/bark.py [furrowed,birch,pine,smooth]      then: node art/finish/foot/bark/pack.mjs

Leaves in work/: <name>-tone.png  shades round the paint of the tree (LIGHT times the picture, linear), alpha = height; <name>-form.png the normal, +x round the trunk, +y up it; bark.json.
A picture is WIDE m round the trunk and TALL m along it; row 0 is its upper end."""
import json, math, os, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); WORK = os.path.join(HERE, 'work'); os.makedirs(WORK, exist_ok=True)
WIDE, TALL, OUT, FINE, LIGHT = .5, 1.0, 1024, 2, 2.6; PX = OUT * FINE
KINDS = ['furrowed', 'birch', 'pine', 'smooth']; WANT = sys.argv[1].split(',') if len(sys.argv) > 1 else KINDS
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
mix = lambda a, b, t: a + (b - a) * t
s = (np.arange(PX) + .5) / PX; X, Y = np.meshgrid(s, s)  # shares of the picture


def noise(x, y, nx, ny, seed):
    """gradient noise, about -1..1, nx by ny cells a picture, repeats"""
    g = np.random.default_rng(seed).uniform(0, 2 * math.pi, (ny, nx)); gx, gy = np.cos(g), np.sin(g); u, v = x * nx, y * ny; i, j = np.floor(u).astype(int), np.floor(v).astype(int); a, b = u - i, v - j
    f = lambda t: t * t * t * (t * (t * 6 - 15) + 10); out = 0
    for di in (0, 1):
        for dj in (0, 1):
            q = (j + dj) % ny, (i + di) % nx; out = out + (f(a) if di else 1 - f(a)) * (f(b) if dj else 1 - f(b)) * (gx[q] * (a - di) + gy[q] * (b - dj))
    return out * 1.5
def fbm(x, y, nx, ny, seed, octaves=4, gain=.5):
    out, k, a = 0, 1, 1.
    for o in range(octaves): out = out + a * noise(x, y, nx * k, ny * k, seed + 101 * o); k *= 2; a *= gain
    return out
def cells(x, y, nx, ny, seed, wild=.45):
    """distance to the nearest and the second point of a jittered lattice, in cells, and which cell"""
    r = np.random.default_rng(seed); jx, jy = r.uniform(.5 - wild, .5 + wild, (ny, nx)), r.uniform(.5 - wild, .5 + wild, (ny, nx)); u, v = x * nx, y * ny; i, j = np.floor(u).astype(int), np.floor(v).astype(int); one, two, who = np.full(x.shape, 9.), np.full(x.shape, 9.), np.zeros(x.shape, int)
    for di in (-2, -1, 0, 1, 2):
        for dj in (-2, -1, 0, 1, 2):
            a, b = (i + di) % nx, (j + dj) % ny; d = np.hypot(u - (i + di + jx[b, a]), v - (j + dj + jy[b, a])); near = d < one; two = np.where(near, one, np.minimum(two, d)); who = np.where(near, b * nx + a, who); one = np.where(near, d, one)
    return one, two, who
def luck(who, seed, n=65536): return np.random.default_rng(seed).uniform(0, 1, n)[who % n]
def blur(a, wide):
    """wide: (round, along) m"""
    n = a.shape[0]; f = np.fft.fftfreq(n) * n; kx, ky = np.exp(-.5 * (2 * math.pi * wide[0] / WIDE * f) ** 2), np.exp(-.5 * (2 * math.pi * wide[1] / TALL * f) ** 2); return np.real(np.fft.ifft2(np.fft.fft2(a) * kx[None, :] * ky[:, None]))


def furrowed():
    """Long ridges that part and meet again, broken across into scales; furrows a finger deep; the ridges grey and weathered, their flanks warm and dark."""
    wx = X + .030 * fbm(X, Y, 4, 4, 11, 3) + .006 * fbm(X, Y, 16, 12, 12, 2); wy = Y + .020 * fbm(X, Y, 5, 4, 13, 3)
    a, b, who = cells(wx, wy, 11, 4, 21, .46); gap = b - a; a2, b2, who2 = cells(wx + .31, wy + .17, 17, 7, 22, .47); gap2 = b2 - a2
    ridge = smooth(.02, .42, gap) ** .7; split = smooth(.01, .22, gap2); a3, b3, who3 = cells(wx + .01 * noise(X, Y, 30, 20, 14), wy, 26, 34, 23, .46); scale = smooth(.0, .16, b3 - a3)
    fibre = fbm(wx, wy, 90, 9, 31, 3, .6); grain = fbm(X, Y, 120, 160, 32, 3, .6)
    h = ridge * (.62 + .22 * luck(who, 5)) * (.70 + .30 * split) + .085 * (luck(who3, 6) - .5) * ridge * scale - .070 * (1 - scale) * ridge + .030 * fibre * (.4 + .6 * ridge) + .014 * grain
    top = smooth(.45, .85, h / max(h.max(), 1e-6)); deep = 1 - smooth(.02, .36, h)
    grey, flank, dark = np.array([1.34, 1.31, 1.24]), np.array([.98, .84, .69]), np.array([.30, .245, .20])
    c = mix(flank[None, None], grey[None, None], (top * (.72 + .28 * luck(who3, 7)))[..., None]); c = mix(c, dark[None, None], deep[..., None] * .92); c = c * (1 + .16 * fibre + .10 * grain + .16 * (luck(who3, 8) - .5) * ridge)[..., None]
    lichen = smooth(.25, .60, fbm(X, Y, 7, 14, 41, 4) + .35 * grain) * top; c = mix(c, c * np.array([.92, 1.06, .84]) * 1.10, lichen[..., None] * .75); return h * .021, c


def birch():
    """White skin like paper with short dark dashes across it, here and there torn and rolled up at an edge, black and rough where it has burst."""
    wx, wy = X + .010 * fbm(X, Y, 3, 6, 51, 3), Y + .010 * fbm(X, Y, 3, 8, 52, 3); h, c = .10 * fbm(X, Y, 3, 9, 53, 4), np.full((PX, PX, 3), 1.) * np.array([1.30, 1.27, 1.20]); c = c * (1 + .07 * fbm(X, Y, 3, 40, 54, 4))[..., None]; dash = np.zeros_like(X); r = np.random.default_rng(7)
    for _ in range(330):
        x0, y0, long, thick = r.uniform(), r.uniform(), r.uniform(.012, .075) * (1 if r.uniform() < .8 else 1.9), r.uniform(.0011, .0030); dx, dy = (wx - x0 + .5) % 1 - .5, (wy - y0 + .5) % 1 - .5; dash = np.maximum(dash, smooth(1.15, .55, np.sqrt((dx / long) ** 2 + (dy / thick) ** 2)) * r.uniform(.55, 1))
    c = mix(c, np.array([.42, .34, .27])[None, None], (dash * .85)[..., None]); h = h + .10 * dash; tear = np.zeros_like(X); under = np.zeros_like(X)
    for _ in range(26):  # a strip of skin that has come off: warm below, its upper edge rolled out
        x0, y0, long, high = r.uniform(), r.uniform(), r.uniform(.05, .22), r.uniform(.006, .022); dx, dy = (wx - x0 + .5) % 1 - .5, (wy - y0 + .5) % 1 - .5 + .003 * noise(X, Y, 24, 8, int(r.integers(1e6))); in_ = smooth(1.06, .96, np.abs(dx) / long); under = np.maximum(under, in_ * smooth(0, .0014, dy) * smooth(high, high * .7, dy)); tear = np.maximum(tear, in_ * np.exp(-((dy + .0012) / .0017) ** 2))
    c = mix(c, np.array([1.02, .80, .60])[None, None], (under * .55)[..., None]); c = c * (1 + .18 * tear)[..., None]; h = h - .16 * under + .42 * tear
    burst = smooth(.52, .80, fbm(X, Y, 4, 5, 61, 5, .55) + .25 * noise(X, Y, 3, 3, 62)); rough = fbm(X, Y, 40, 40, 63, 4, .6); c = mix(c, (np.array([.26, .235, .21]) * (1 + .5 * rough)[..., None]), (burst * .95)[..., None]); h = h + burst * (.35 * rough - .15); return h * .0045, c


def pine():
    """Plates as large as a hand, each of many thin flakes laid one on the other, cracks as deep as a finger between them; reddish where a flake has gone, grey where it has weathered."""
    wx = X + .035 * fbm(X, Y, 4, 5, 71, 4) + .008 * fbm(X, Y, 20, 24, 72, 2); wy = Y + .028 * fbm(X, Y, 4, 5, 73, 4); a, b, who = cells(wx, wy, 6, 6, 74, .44); gap = b - a; plate = smooth(.02, .20, gap) ** .8
    step, tone = np.zeros_like(X), np.zeros_like(X)
    for k, (n, m) in enumerate([(9, 11), (15, 19), (24, 30)]):
        a1, b1, w1 = cells(wx + .013 * fbm(X, Y, 14, 14, 80 + k, 3), wy + .13 * k, n, m, 81 + k, .47); lies = luck(w1, 90 + k); edge = smooth(0, .10, b1 - a1); step += (lies * edge) * (.5, .32, .20)[k]; tone += (lies - .5) * (.5, .4, .3)[k] - .35 * (1 - edge) * (.5, .4, .3)[k]
    grain = fbm(X, Y, 90, 120, 95, 4, .6); h = plate * (.45 + .42 * step) + .03 * grain * plate + .02 * fbm(wx, wy, 60, 14, 96, 3)
    red, grey, dark = np.array([1.40, .92, .66]), np.array([1.16, 1.08, .98]), np.array([.25, .19, .155]); c = mix(red[None, None], grey[None, None], smooth(-.25, .35, tone + .3 * fbm(X, Y, 6, 6, 97, 3))[..., None]) * (1 + .55 * tone + .12 * grain)[..., None]; c = mix(dark[None, None], c, smooth(.04, .34, h)[..., None]); return h * .024, c


def smoothed():
    """Grey skin like an elephant's: fine creases across it, small warts, old scars, pale crusts of lichen."""
    wx, wy = X + .015 * fbm(X, Y, 4, 6, 101, 3), Y + .012 * fbm(X, Y, 4, 9, 102, 3); crease = np.abs(noise(wx, wy, 5, 46, 103)); fine = np.abs(noise(wx + .2, wy, 9, 110, 104)); lines = np.exp(-(crease / .05) ** 2) * smooth(-.2, .5, fbm(X, Y, 5, 7, 105, 3)); hair = np.exp(-(fine / .07) ** 2) * smooth(-.1, .5, fbm(X, Y, 8, 9, 106, 3))
    a, b, who = cells(X, Y, 20, 40, 107, .47); wart = smooth(.34, .10, a) * (luck(who, 9) > .80); grain = fbm(X, Y, 110, 170, 108, 4, .6); h = .30 * fbm(X, Y, 3, 5, 109, 4) - .30 * lines - .10 * hair + .50 * wart + .05 * grain
    c = np.array([1.05, 1.02, .96])[None, None] * (1 + .16 * fbm(X, Y, 4, 7, 110, 5) + .07 * grain - .34 * lines - .12 * hair + .10 * wart)[..., None]; crust = smooth(.30, .52, fbm(X, Y, 6, 11, 111, 5, .55)); green = smooth(.30, .62, fbm(X, Y, 5, 8, 112, 5, .55))
    c = mix(c, np.array([1.34, 1.36, 1.24])[None, None] * (1 + .10 * grain)[..., None], (crust * .55)[..., None]); c = mix(c, np.array([.80, .90, .58])[None, None], (green * .34)[..., None]); return h * .0042, c


meta = json.load(open(os.path.join(WORK, 'bark.json'))) if os.path.exists(os.path.join(WORK, 'bark.json')) else {}
for name in WANT:
    h, c = {'furrowed': furrowed, 'birch': birch, 'pine': pine, 'smooth': smoothed}[name]()
    # What lies deep sees little sky: by how far it lies under what is round it, a finger wide and a hand wide.
    deep = np.maximum(blur(h, (.006, .006)) - h, 0) / .0035 + np.maximum(blur(h, (.02, .02)) - h, 0) / .010; c = np.maximum(c, .02) * (1 / (1 + .75 * deep))[..., None]
    small = lambda a: a.reshape(OUT, FINE, OUT, FINE, -1).mean((1, 3)); c, h = small(c), small(h)[..., 0]; c = c / c.mean((0, 1)) @ np.eye(3); y = c @ [.2126, .7152, .0722]; c = c / y.mean()
    lo, hi = float(np.percentile(h, .1)), float(np.percentile(h, 99.9)); gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * WIDE / OUT); gy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) / (2 * TALL / OUT); n = np.stack([-gx, -gy, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    Image.fromarray((np.dstack([np.clip(srgb(np.clip(c / LIGHT, 0, 1)), 0, 1), np.clip((h - lo) / (hi - lo), 0, 1)]) * 255 + .5).astype(np.uint8), 'RGBA').save(os.path.join(WORK, f'{name}-tone.png')); Image.fromarray(((n * .5 + .5) * 255 + .5).astype(np.uint8)).save(os.path.join(WORK, f'{name}-form.png'))
    meta[name] = {'deep': round(hi - lo, 5), 'over': round(float((c > LIGHT).mean()), 4)}; print(name, meta[name], 'steepest', round(float(np.percentile(np.hypot(gx, gy), 99)), 2), 'light', [round(float(v), 2) for v in np.percentile(y / y.mean(), [1, 25, 50, 75, 99])], flush=True)
json.dump(meta, open(os.path.join(WORK, 'bark.json'), 'w'), indent=1)
