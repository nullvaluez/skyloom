"""Lays the blown-up cells of crinkle.py side by side as one small picture for the game:

    python art/finish/foot/look/crinkle-pack.py CELL.npz CELL.npz ...      (needs numpy and ffmpeg with libwebp)

public/finish/foot/crinkle.webp, grey: on its left half how much the cloth leans from rib to rib, on its right half how much it leans along the chord, 128 is flat and 1 a slope of 45 degrees;
in each half one cell beside the other, the rib with the lines on the left, the nose at the top. What is kept is the wrinkle, not the bulge: that the game has from the flight of the cloth.
"""
import os, subprocess, sys
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..')); OUT = os.path.join(ROOT, 'public', 'finish', 'foot', 'crinkle.webp')
ACROSS, ALONG = 128, 768  # points of a cell; the same numbers stand in lib/fly/finish/foot/kit/crinkle.js
SMOOTH = (.030, .050)    # m, across and along: what is broader than that belongs to the bulge

def blur(a, s, axis):
    r = int(3 * s + 1); k = np.exp(-.5 * (np.arange(-r, r + 1) / s) ** 2); k /= k.sum(); pad = [(0, 0), (0, 0)]; pad[axis] = (r, r)
    # beyond the seam the cloth is taken to go on as it leans, or every rib would be a wrinkle
    b = np.pad(a, pad, mode='reflect', reflect_type='odd'); return np.apply_along_axis(lambda q: np.convolve(q, k, 'valid'), axis, b)
def even(a, n, axis):
    x = np.linspace(0, a.shape[axis] - 1, n); return np.apply_along_axis(lambda q: np.interp(x, np.arange(len(q)), q), axis, a)

lean, slope = [], []
for path in sys.argv[1:]:
    d = np.load(path); p = d['p'].astype(float); h, w = p.shape[:2]; dx, dy = float(d['wide']) / (w - 1), float(d['long']) / (h - 1); z = p[..., 2]
    z = z - blur(blur(z, SMOOTH[0] / dx, 1), SMOOTH[1] / dy, 0)
    z = blur(blur(z, .0030 / dy, 0), .0030 / dx, 1)  # the chequer of a grid of springs is no cloth
    a, b = np.gradient(z, dx, axis=1), np.gradient(z, dy, axis=0)
    a, b = (even(even(q, ACROSS, 1), ALONG, 0) for q in (a, b)); lean.append(a); slope.append(b)
    print(f'{os.path.basename(path)}: leans {a.std():.3f} across, {b.std():.3f} along; at most {np.abs(a).max():.2f}, {np.abs(b).max():.2f}')
img = np.clip(128 + 127 * np.concatenate(lean + slope, 1), 0, 255).round().astype(np.uint8)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', f'{img.shape[1]}x{img.shape[0]}', '-i', 'pipe:0', '-c:v', 'libwebp', '-quality', '86', '-compression_level', '6', '-map_metadata', '-1', OUT], input=img.tobytes(), check=True)
print(OUT, img.shape, os.path.getsize(OUT) // 1024, 'kB')
