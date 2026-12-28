"""How much light the baked turf gives back when one looks into it, against a flat lawn of the same paint: so near and far are one lawn.

  python art/finish/foot/ground/light.py        writes lib/fly/finish/foot/ground/turf-light.js

The sums are those of sheet-shader.js (footTurf): a blade's own normal, the shade of what stands between it and the sun, for eight heights of the
sun and seven sizes of a pixel, over eight bearings. What the sheet draws is divided by these numbers."""
import os, numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); WORK = os.path.join(HERE, 'work'); OUT = os.path.join(HERE, '../../../../lib/fly/finish/foot/ground/turf-light.js')
SPAN, TALL, LODS = 1.2, .045, 7                          # metres of the picture, metres from its lowest to its highest
SUNS = np.array([.03, .09, .17, .26, .40, .60, .82, 1.])  # sines of the sun's height
LEAN, SOFT, REACH, LEAST, OPEN = .9, .20, (.10, .24, .48, .85), .14, (.42, .85)  # as in the shader; LEAST: what comes through the blades into their shade; OPEN: sky at the bottom, and more of it by height
t = np.asarray(Image.open(f'{WORK}/turf-tone.png')).astype(np.float64) / 255; f = np.asarray(Image.open(f'{WORK}/turf-form.png')).astype(np.float64) / 255
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
tone, high, lean = lin(t[..., :3]) * 4.6729 @ np.array([.2126, .7152, .0722]), t[..., 3], (f[..., :2] * 2 - 1) * np.array([1, -1])  # x east, z south
half = lambda a: a.reshape(a.shape[0] // 2, 2, a.shape[1] // 2, 2, *a.shape[2:]).mean((1, 3))
smooth = lambda a, b, x: (lambda k: k * k * (3 - 2 * k))(np.clip((x - a) / (b - a), 0, 1))
sun, sky = np.zeros((len(SUNS), LODS)), np.zeros(LODS)
for lod in range(LODS):
    n = high.shape[0]; N = np.stack([lean[..., 0] * LEAN, np.ones_like(high), lean[..., 1] * LEAN], -1); N /= np.linalg.norm(N, axis=-1, keepdims=True); sky[lod] = (tone * (OPEN[0] + OPEN[1] * high)).mean()
    for i, up in enumerate(SUNS):
        flat = np.sqrt(max(1 - up * up, 1e-6)); rise = up / flat; got = 0
        for b in range(8):
            a = 2 * np.pi * (b + .3) / 8; dx, dz = np.cos(a), np.sin(a); occ = np.full_like(high, -9.)
            for k in REACH:
                far = k * TALL / max(rise, .12); sx, sz = int(round(dx * far / SPAN * n)), int(round(dz * far / SPAN * n)); occ = np.maximum(occ, np.roll(np.roll(high, -sx, 1), -sz, 0) - high - far * rise / TALL)
            ndl = np.maximum(0, N @ np.array([dx * flat, up, dz * flat])) / up; got += (tone * ndl * (1 - (1 - LEAST) * smooth(0, SOFT, occ))).mean() / 8
        sun[i, lod] = got
    tone, high, lean = half(tone), half(high), half(lean)
row = lambda a: ', '.join(f'{v:.3f}' for v in a)
open(OUT, 'w', newline='\n').write(f"""/** Made by art/finish/foot/ground/light.py: what the baked turf gives back against a flat lawn of the same paint. Rows: sines of the sun's height; columns: 0 to {LODS - 1} halvings of the picture. */
export const TURF_LIGHT = {{
  suns: [{', '.join(f'{v:g}' for v in SUNS)}], lods: {LODS}, tall: {TALL}, lean: {LEAN}, soft: {SOFT}, reach: [{', '.join(f'{v:g}' for v in REACH)}], least: {LEAST}, open: [{OPEN[0]}, {OPEN[1]}],
  sun: [
{chr(10).join('    [' + row(r) + '],' for r in sun)}
  ],
  sky: [{row(sky)}],
}};
""")
print(np.round(sun, 2)); print(np.round(sky, 2))
