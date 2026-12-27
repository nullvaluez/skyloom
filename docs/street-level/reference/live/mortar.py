"""The mortar is one plane behind the bricks: most of its points lie in the dark behind one. They take the light of the bricks round them."""
import json, sys
import numpy as np
d = sys.argv[1]; info = json.load(open(d+'/scene.json')); b = bytearray(open(d+'/scene.bin', 'rb').read()); rng = np.random.default_rng(5)
def of(key):
    m = info['meshes'][key]; n = m['points']; P = np.frombuffer(b, '<f4', n*3, m['pos'][0]).reshape(-1, 3); N = np.frombuffer(b, 'i1', n*4, m['nor'][0]).reshape(-1, 4)[:, :3]/127; return m, n, P, np.round(N).astype(np.int64) @ np.array([1, 5, 25])
for house in ('hero-', 'next-'):
    if house+'mortar' not in info['meshes']: continue
    mm, n, P, side = of(house+'mortar'); mb, nb, Q, sb = of(house+'brick'); L = np.concatenate([np.frombuffer(b, '<f2', nb*3, mb[k][0]).reshape(-1, 3).astype(np.float64) for k in ('sky', 'bounce')], 1); out = np.zeros((n, 6)); W = np.zeros(n)
    for i in range(30):
        r = rng.uniform(.3, .6); o = rng.uniform(0, 1, 3); f = lambda X, s: (lambda c: (c[:, 0]*73856093) ^ (c[:, 1]*19349663) ^ (c[:, 2]*83492791) ^ (s*2654435761))(np.floor(X/r+o).astype(np.int64)); hb, hm = f(Q, sb), f(P, side); u, inv = np.unique(hb, return_inverse=True); k = np.bincount(inv); M = np.stack([np.bincount(inv, L[:, j])/k for j in range(6)], 1); w = np.searchsorted(u, hm).clip(0, len(u)-1); ok = u[w] == hm; out[ok] += M[w[ok]]; W[ok] += 1
    print('points', n, 'without a brick near', int((W == 0).sum())); keep = W > 0; out[keep] /= W[keep, None]
    for j, k in enumerate(('sky', 'bounce')): o_, c = mm[k]; a = np.frombuffer(b, '<f2', c, o_).reshape(-1, 3).copy(); a[keep] = out[keep, j*3:j*3+3]; b[o_:o_+c*2] = a.astype('<f2').tobytes()
open(d+'/scene.bin', 'wb').write(b)
