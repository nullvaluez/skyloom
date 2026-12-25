"""A second, unique UV layout for one interior: every face of every piece gets its own patch of one picture. Pure numpy.
The first UV of a piece is in metres, so its charts are already flat and true to size; they only need cutting apart and packing."""
import numpy as np


def charts(F, U):
    """F: vertex ids per face; U: metric uv per corner, faces in a row. Returns the chart of each face."""
    at = np.cumsum([0] + [len(f) for f in F]); U = np.asarray(U, float); up = np.arange(len(F)); edges = {}

    def root(a):
        while up[a] != a: up[a] = up[up[a]]; a = up[a]
        return a
    turn = np.zeros(len(F))
    for i, f in enumerate(F):
        q = U[at[i]:at[i + 1]]; r = np.roll(q, -1, 0); turn[i] = np.sign((q[:, 0] * r[:, 1] - q[:, 1] * r[:, 0]).sum())
        for k in range(len(f)):
            a, b, p, s = f[k], f[(k + 1) % len(f)], q[k], r[k]
            if a > b: a, b, p, s = b, a, s, p
            for j, p2, s2 in edges.setdefault((a, b), []):
                if turn[j] == turn[i] and abs(p - p2).max() < 2e-5 and abs(s - s2).max() < 2e-5: up[root(i)] = root(j)
            edges[a, b].append((i, p, s))
    return np.array([root(i) for i in range(len(F))])


def pack(F, U, V, chart, width, height, pad=2.0, reach=.62):
    """Corner coordinates 0..1 in the picture. Charts far from the eye get fewer texels. Returns (corners, texels a metre near the eye)."""
    at = np.cumsum([0] + [len(f) for f in F]); face = np.repeat(np.arange(len(F)), np.diff(at)); U = np.asarray(U, float); ids, of = np.unique(chart[face], return_inverse=True); n = len(ids)
    box = np.full(n, np.inf); turn = np.zeros(n)          # turn every chart so that its box is smallest: rails run askew
    for a in np.radians(np.arange(0, 90, 3.)):
        q = U @ np.array([[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]]); lo = np.full((n, 2), np.inf); hi = -lo; np.minimum.at(lo, of, q); np.maximum.at(hi, of, q); area = (hi - lo + .002).prod(1); less = area < box * .98; box[less] = area[less]; turn[less] = a
    c, s = np.cos(turn[of]), np.sin(turn[of]); U = np.stack([U[:, 0] * c + U[:, 1] * s, U[:, 1] * c - U[:, 0] * s], -1)
    P = V[np.concatenate(F)]; count = np.bincount(of); mid = np.stack([np.bincount(of, P[:, k]) / count for k in range(3)], -1); far = np.linalg.norm(mid, axis=1)
    lo = np.full((n, 2), np.inf); hi = np.full((n, 2), -np.inf); np.minimum.at(lo, of, U); np.maximum.at(hi, of, U); size = hi - lo
    want = np.clip(reach / np.maximum(far, .1), .08, 1.25); want *= np.clip(.012 / np.maximum(size.max(1), 1e-4), 1, 1.7)      # small parts are looked at closely
    want *= np.where(mid[:, 1] < -.1, .6, 1)               # what is behind the seat is seldom looked at
    lay = size[:, 1] > size[:, 0]; s = np.where(lay[:, None], size[:, ::-1], size) * want[:, None]

    def attempt(k):
        q = np.ceil(s * k + 2 * pad); order = np.lexsort((-q[:, 0], -q[:, 1])); pos = np.zeros((n, 2)); y = 0; shelf = []            # shelves: [x, y, height]
        for i in order:
            w, h = q[i]
            if w > width: return None
            best = None
            for r in shelf[-40:]:
                if r[0] + w <= width and h <= r[2] and (best is None or r[2] < best[2]): best = r
            if best is None:
                if y + h > height: return None
                best = [0, y, h]; shelf.append(best); y += h
            pos[i] = best[0], best[1]; best[0] += w
        return pos
    a, b, pos = 60., 4000., None
    for _ in range(14):
        k = (a * b) ** .5; p = attempt(k)
        if p is None: b = k
        else: a, pos, scale = k, p, k
    q = (U - lo[of]) * (want[of] * scale)[:, None]; q = np.where(lay[of][:, None], q[:, ::-1], q); return (q + pos[of] + pad) / [width, height], scale
