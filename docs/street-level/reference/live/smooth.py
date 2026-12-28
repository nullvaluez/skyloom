"""Few rays a point leave noise. Mean over many small boxes laid at random over the surface: close to a round, soft filter, and it never mixes two sides of a wall.
  python smooth.py <folder with scene.json, scene.bin> [radius m] [radius for the open ground m]"""
import json, sys, time
import numpy as np
d = sys.argv[1]; r0 = float(sys.argv[2]) if len(sys.argv) > 2 else .28; r1 = float(sys.argv[3]) if len(sys.argv) > 3 else .8; t = time.time()
info = json.load(open(d+'/scene.json')); b = bytearray(open(d+'/scene.bin', 'rb').read()); rng = np.random.default_rng(3)
def turn(rng):
    q = rng.normal(size=4); q /= np.linalg.norm(q); w, x, y, z = q; return np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]])
for key, m in info['meshes'].items():
    if not m.get('sky'): continue
    n = m['points']; far = np.frombuffer(b, 'u1', n*4, m['tone'][0]).reshape(-1, 4)[:, 1]/255; w = np.where(far > .5, 1., .02)   # right under the lap above it is dark: the shader draws that line itself, by its formula
    P = np.frombuffer(b, '<f4', n*3, m['pos'][0]).reshape(-1, 3); N = np.frombuffer(b, 'i1', n*4, m['nor'][0]).reshape(-1, 4)[:, :3]/127; side = np.round(N*1.5).astype(np.int64) @ np.array([1, 7, 49])
    L = np.concatenate([np.frombuffer(b, '<f2', n*3, m[k][0]).reshape(-1, 3).astype(np.float64) for k in ('sky', 'bounce')], 1); out = np.zeros_like(L); r = r1 if key in ('soil', 'road', 'bed') else .10 if key.split('.')[0] in ('box', 'thuja', 'clump', 'mums', 'wreath', 'berries') else r0
    for i in range(24):
        c = np.floor((P @ turn(rng))/(r*rng.uniform(.6, 1.3)) + rng.uniform(0, 1, 3)).astype(np.int64); h = (c[:, 0]*73856093) ^ (c[:, 1]*19349663) ^ (c[:, 2]*83492791) ^ (side*2654435761); _, inv = np.unique(h, return_inverse=True); k = np.bincount(inv, w)
        out += np.stack([np.bincount(inv, L[:, j]*w)/k for j in range(6)], 1)[inv]/24
    for j, k in enumerate(('sky', 'bounce')): o, c = m[k]; b[o:o+c*2] = out[:, j*3:j*3+3].astype('<f2').tobytes()
open(d+'/scene.bin', 'wb').write(b); print('smoothed', round(time.time()-t, 1), 's')
