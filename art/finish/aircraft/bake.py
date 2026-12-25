"""bake.py <aircraft> <out dir> [directions]: parts -> atlas, occlusion, raw meshes. Numpy alone, about two minutes and 1 GB; no Blender.

Occlusion is how much of the open sky and ground a vertex sees in flight: doors shut, wheels away, one shadow map a direction."""
import importlib, os, sys, time
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import Model
from peek import unit, zbuffer

slug, OUT = sys.argv[1:3]; N = int(sys.argv[3]) if len(sys.argv) > 3 else 72; os.makedirs(OUT, exist_ok=True); T0 = time.time(); log = lambda *a: print('[%s %.1fs]' % (slug, time.time() - T0), *a, flush=True)
air = importlib.import_module(slug); M = Model(slug, air.L); air.build(M); log(sum(len(p[4].F) for p in M.parts), 'triangles,', len(M.rig), 'moving parts'); log(M.pack(), 'islands at %.0f px/m' % M.ppm)

away = [p[0].startswith(('gear', 'wheel', 'canopy')) for p in M.parts]; flying = [p[4] for p, a in zip(M.parts, away) if not a]; off = np.cumsum([0] + [len(t.V) for t in flying])
V, Nm = np.concatenate([t.V for t in flying]), np.concatenate([t.N for t in flying]); F = np.concatenate([t.F + o for t, o in zip(flying, off)]); C, R = (V.max(0) + V.min(0)) / 2, 1400; q = R / np.linalg.norm(np.ptp(V, axis=0)); P = V + Nm * (1.3 / q); see, sum_ = np.zeros(len(V)), np.zeros(len(V))
for i in range(N):
    y = 1 - 2 * (i + .5) / N; a = i * np.pi * (3 - 5 ** .5); d = np.array([np.sqrt(1 - y * y) * np.cos(a), y, np.sqrt(1 - y * y) * np.sin(a)]); u = unit(np.cross([0, 1, 0] if abs(y) < .9 else [1, 0, 0], d)); w = np.cross(d, u); to = lambda A: np.stack([(A - C) @ u, (A - C) @ w], 1) * q + R / 2
    D = zbuffer(to(V), ((V - C) @ d).astype(np.float32), F, R, R, cull=False, coarse=True)[3].reshape(R, R); g = to(P) - .5; x, y_ = np.clip(g[:, 0].astype(int), 0, R - 2), np.clip(g[:, 1].astype(int), 0, R - 2); z = (P - C) @ d + .7 / q; cos = np.clip(Nm @ d, 0, 1)
    fx, fy = np.clip(g[:, 0] - x, 0, 1), np.clip(g[:, 1] - y_, 0, 1); vis = sum((z > D[y_ + j, x + i_]) * (fx if i_ else 1 - fx) * (fy if j else 1 - fy) for i_ in (0, 1) for j in (0, 1)); see += cos * vis; sum_ += cos
ao = np.where(sum_ > 1e-3, see / np.maximum(sum_, 1e-3), 0); log('occlusion'); AO, k, at = [], 0, {v: n for n, v in M.kinds.items()}
for p, a in zip(M.parts, away):
    if a: AO.append(np.ones(len(p[4].V))); continue
    v = ao[off[k]:off[k + 1]]; k += 1; kind = at[p[2]]; v = np.maximum(np.nan_to_num(v), .06)
    # An intake is a dark hole from every side: light is gone within a stride of the lip, the fan is a gleam.
    if kind == 'duct': u = p[4].UV[:, 0]; v = np.minimum(v, .80 * np.exp(-np.abs(u - u.min()) / M.info.get('duct', .30)) + .012)
    elif kind == 'fan': v = np.full(len(v), M.info.get('fan', .10))
    elif kind == 'nozzle' and M.info.get('nozzle') and p[1] in ('inpetal', 'liner', 'hot', 'steel'): inside = np.maximum(M.info['nozzle'][2] + M.info['nozzle'][3] - p[4].V[:, 2], 0); v = np.where(p[1] == 'steel' and inside.min() < 1.5, v, .06 + .62 * np.exp(-inside / .95))      # pale walls hand the light from the open end down to each other
    elif kind == 'cascade': v = np.full(len(v), .45)      # shut away while this is baked, in the open when it is seen
    elif kind == 'crew': v = np.maximum(v, .30)      # a flight deck has light of its own
    elif kind.endswith('-edge') and p[1] == 'rail': v = np.minimum(v, .12)      # hinge gaps are finer than a shadow map
    AO.append(v)
M.write(OUT, AO); log('written')
