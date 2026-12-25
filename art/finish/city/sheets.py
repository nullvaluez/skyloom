"""Baked facade channels and the roof surfaces -> PNG layers and the texture pack spec.

  python art/finish/city/sheets.py <bake dir> <png dir> [size]
  node scripts/finish/pack-textures.mjs <png dir>/spec.json

A (sRGB): albedo, tintable parts at 0.5 linear; alpha = tint mask.
D: r roughness, g glass, b ambient occlusion, a relief (0.5 = wall face, 1 m each way).
Image row 0 is v = 0, so a sheet starts with its lowest storey.
"""
import glob, json, os, sys
import numpy as np
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
N = int(sys.argv[3]) if len(sys.argv) > 3 else 512
os.makedirs(out, exist_ok=True)
enc = lambda l: np.where(l <= .0031308, l*12.92, 1.055*np.power(np.clip(l, 1e-9, 1), 1/2.4)-.055)
u8 = lambda a: (np.clip(a, 0, 1)*255+.5).astype(np.uint8)
layers = []

def save(name, albedo, tint, rough, glass, ao, relief):
    one = lambda x: np.broadcast_to(np.asarray(x, np.float32), (N, N))[..., None]
    Image.fromarray(u8(np.concatenate([enc(np.clip(albedo, 0, 1)), one(tint)], -1)), 'RGBA').save(f'{out}/{name}-A.png')
    Image.fromarray(u8(np.concatenate([one(rough), one(glass), one(ao), one(relief*.5+.5)], -1)), 'RGBA').save(f'{out}/{name}-D.png')
    layers.append(dict(name=name, A=f'{name}-A.png', D=f'{name}-D.png'))

for file in sorted(glob.glob(f'{src}/*.npz')):
    d = np.load(file); k = d['albedo'].shape[0]//N
    g = lambda c: d[c].reshape(N, k, N, k, 3).mean((1, 3))
    save(os.path.basename(file)[:-4], g('albedo'), g('tint')[..., 0], g('rough')[..., 0], g('glass')[..., 0], g('ao')[..., 0], g('height')[..., 0])

# ---- roofs: 8 x 8 m, tileable, a value pattern round 0.5 that the building's own roof colour multiplies
rng = np.random.default_rng(7)
def noise(lo, hi, seed):
    """Periodic noise with wavelengths between lo and hi pixels, zero mean, unit spread."""
    f = np.hypot(*np.meshgrid(np.fft.fftfreq(N), np.fft.fftfreq(N)))
    s = np.fft.fft2(np.random.default_rng(seed).standard_normal((N, N)))*((f > 1/hi) & (f < 1/lo))
    n = np.real(np.fft.ifft2(s)); return n/n.std()
y, x = np.mgrid[0:N, 0:N]*8/N                                                    # metres
line = lambda c, pitch, w: np.abs((c/pitch+.5) % 1-.5)*pitch < w/2
cells = lambda a, b, seed: np.random.default_rng(seed).random((64, 64))[np.floor(a).astype(int) % 64, np.floor(b).astype(int) % 64]
grey = lambda v: np.repeat(np.clip(v, .05, .95)[..., None], 3, -1)
damp = np.clip(noise(90, 400, 1)*.5, -1, 1)

v = .5+.055*noise(2, 5, 2)+.07*damp-.10*np.clip(noise(40, 160, 3)-.9, 0, 1)      # tar and gravel: grain, ponding, patches
patch = (cells(x/2, y/1.6, 4) > .84); save('roof_gravel', grey(v*np.where(patch, .84, 1.)), 1., .95, 0., 1., noise(2, 5, 2)*.004)
seam = line(x, 2., .06) | line(y+4*(np.floor(x/2) % 2), 8., .06)                  # membrane: 2 m sheets, welded seams, dirt
v = .5+.05*damp+.018*noise(3, 9, 5)-.06*np.clip(noise(30, 200, 6)-.7, 0, 1); save('roof_membrane', grey(np.where(seam, v*.80, v)), 1., .62, 0., np.where(seam, .8, 1.), np.where(seam, .008, 0.))
gap = line(x, .5, .02) | line(y, .5, .02); v = .5+.06*(cells(x*2, y*2, 8)-.5)+.03*damp+.012*noise(2, 6, 9)
save('roof_pavers', grey(np.where(gap, .30, v)), 1., .85, 0., np.where(gap, .5, 1.), np.where(gap, -.01, 0.))
rib = line(x, .5, .05); v = .5+.035*(cells(x*2, np.zeros_like(y), 10)-.5)+.05*damp-.05*np.clip(noise(20, 260, 11)-.8, 0, 1)
save('roof_metal', grey(np.where(rib, v*1.16, v)), 1., .42, 0., np.where(line(x+.05, .5, .06), .72, 1.), np.where(rib, .04, 0.))
row = np.floor(y/.16); tab = cells(x/.33+.5*(row % 2), row, 12); lip = (y/.16) % 1
save('roof_shingle', grey((.5+.14*(tab-.5)+.03*damp)*np.where(lip < .14, .66, 1.)), 1., .93, 0., np.where(lip < .14, .7, 1.), (1-lip)*.008)
across = np.abs((x/.25) % 1-.5)*2; row = np.floor(y/.4); lip = (y/.4) % 1
save('roof_tile', grey((.5+.13*(cells(x/.25, row, 13)-.5)+.03*damp)*(.72+.34*np.sqrt(np.clip(1-across**2, 0, 1)))*np.where(lip < .12, .72, 1.)), 1., .85, 0., .7+.3*(1-across), (1-across)*.05)

json.dump(dict(out='public/finish/city/facades', maps=dict(A=dict(kind='color', size=N, quality=88, alpha=True, alphaQuality='lossless', aniso=16), D=dict(kind='data', size=N, quality='lossless', aniso=16)), layers=layers), open(f'{out}/spec.json', 'w'), indent=1)
print(len(layers), 'layers:', ' '.join(l['name'] for l in layers))
