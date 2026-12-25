"""A UV-space rasteriser in plain numpy: every texel of an atlas gets its triangle and barycentrics.

Replaces the Cycles position/normal/coordinate bakes (minutes, one attribute at a time) with one
pass of a few seconds that serves every attribute.
"""
import numpy as np


def spans(T, W, H, eps=1e-4, rows=1_000_000, texels=4_000_000):
    """Walks triangles T (m, 3, 2) row by row and yields what they cover: (triangle, x, y, b, c). Long thin ones cost no more than their area."""
    T = np.asarray(T, np.float64); e1, e2 = T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]; area = e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]; ids = np.flatnonzero(np.isfinite(area) & (np.abs(area) > 1e-7))
    lo, hi = np.clip(np.floor(T[ids, :, 1].min(1)), 0, H).astype(np.int64), np.clip(np.ceil(T[ids, :, 1].max(1)), 0, H).astype(np.int64); n = np.maximum(hi - lo, 0); cut = np.searchsorted(np.cumsum(n), np.arange(rows, n.sum() + rows, rows)); at = 0
    for end in np.unique(np.append(cut + 1, len(ids))):
        i = ids[at:end]; k = n[at:end]; r = np.repeat(np.arange(len(i)), k); y = np.arange(len(r)) - np.repeat(np.cumsum(k) - k, k) + lo[at:end][r]; at = end; t = i[r]
        if not len(t): continue
        inv = 1 / area[t]; py = y + .5 - T[t, 0, 1]; av, bv, aw, bw = e2[t, 1] * inv, -py * e2[t, 0] * inv, -e1[t, 1] * inv, e1[t, 0] * py * inv; left, right = np.full(len(t), -1e9), np.full(len(t), 1e9); ok = np.ones(len(t), bool)
        for a, b in ((av, bv), (aw, bw), (-av - aw, 1 - bv - bw)):
            with np.errstate(divide='ignore', invalid='ignore'): x = (-eps - b) / a
            left = np.where(a > 1e-12, np.maximum(left, x), left); right = np.where(a < -1e-12, np.minimum(right, x), right); ok &= (np.abs(a) > 1e-12) | (b >= -eps)
        o = T[t, 0, 0] - .5; x0, x1 = np.clip(np.ceil(left + o), 0, W).astype(np.int64), np.clip(np.floor(right + o) + 1, 0, W).astype(np.int64); m = np.where(ok, np.maximum(x1 - x0, 0), 0); g = np.flatnonzero(m); parts = np.searchsorted(np.cumsum(m[g]), np.arange(texels, m.sum() + texels, texels)); q = 0
        for stop in np.unique(np.append(parts + 1, len(g))):
            j = g[q:stop]; q = stop; c = m[j]
            if not len(j): continue
            w = np.repeat(j, c); x = np.arange(len(w)) - np.repeat(np.cumsum(c) - c, c) + x0[w]; px = x - o[w]; yield t[w], x, y[w], (av[w] * px + bv[w]).astype(np.float32), (aw[w] * px + bw[w]).astype(np.float32)


def raster(uv, F, R, eps=.02):
    """uv in texels (n, 2), F (m, 3). Returns flat texel index, triangle id, barycentrics b, c."""
    tid = np.full(R * R, -1, np.int32); B = np.zeros(R * R, np.float32); C = np.zeros(R * R, np.float32)
    for t, x, y, b, c in spans(uv[F], R, R, eps): k = y * R + x; tid[k] = t; B[k] = b; C[k] = c
    idx = np.flatnonzero(tid >= 0)
    return idx, tid[idx], np.clip(B[idx], 0, 1), np.clip(C[idx], 0, 1)


def lerp(A, F, tid, b, c):
    t = F[tid]; a = 1 - b - c
    if A.ndim == 1: return A[t[:, 0]] * a + A[t[:, 1]] * b + A[t[:, 2]] * c
    return A[t[:, 0]] * a[:, None] + A[t[:, 1]] * b[:, None] + A[t[:, 2]] * c[:, None]


def dilate(img, cov, steps=10):
    """push island borders outward so mips never pull in the background; only the texels of the new rim are touched."""
    R = cov.shape[0]; out = img.copy(); flat = out.reshape(R * R, -1); c = cov.copy().ravel()
    for _ in range(steps):
        g = c.reshape(R, R); near = np.zeros_like(g); near[1:] |= g[:-1]; near[:-1] |= g[1:]; near[:, 1:] |= g[:, :-1]; near[:, :-1] |= g[:, 1:]; new = np.flatnonzero(near.ravel() & ~c)
        if not len(new): break
        y, x = np.divmod(new, R); acc = np.zeros((len(new), flat.shape[1]), np.float32); n = np.zeros(len(new), np.float32)
        for step, ok in ((-1, x > 0), (1, x < R - 1), (-R, y > 0), (R, y < R - 1)): i = np.flatnonzero(ok); i = i[c[new[i] + step]]; acc[i] += flat[new[i] + step]; n[i] += 1
        flat[new] = acc / n[:, None]; c[new] = True
    return out


# ------------------------------------------------------------------ noise on 3-D points
def _h(i, j, k):
    n = (i.astype(np.uint32) * np.uint32(374761393) + j.astype(np.uint32) * np.uint32(668265263) + k.astype(np.uint32) * np.uint32(2147483647 & 1274126177))
    n = (n ^ (n >> np.uint32(13))) * np.uint32(1274126177); return ((n ^ (n >> np.uint32(16))) & np.uint32(0xffff)).astype(np.float32) / 65535


def noise(P, f):
    """value noise, 0..1; f per axis."""
    q = P * np.asarray(f, np.float32) + 1000; i = np.floor(q).astype(np.int64); t = (q - i).astype(np.float32); t = t * t * (3 - 2 * t)
    x, y, z = i[:, 0], i[:, 1], i[:, 2]; u, v, w = t[:, 0], t[:, 1], t[:, 2]
    l = lambda a, b, s: a + (b - a) * s
    return l(l(l(_h(x, y, z), _h(x + 1, y, z), u), l(_h(x, y + 1, z), _h(x + 1, y + 1, z), u), v),
             l(l(_h(x, y, z + 1), _h(x + 1, y, z + 1), u), l(_h(x, y + 1, z + 1), _h(x + 1, y + 1, z + 1), u), v), w)


def fbm(P, f, n=4):
    a, s, g = 0, 0, 1.; f = np.asarray(f, np.float32) * np.ones(3, np.float32)
    for i in range(n): a = a + noise(P + 17.3 * i, f) * g; s += g; g *= .5; f = f * 2.03
    return a / s


def hash1(n):
    n = np.asarray(n).astype(np.int64).astype(np.uint32); n = (n ^ (n >> np.uint32(16))) * np.uint32(0x45d9f3b); n = (n ^ (n >> np.uint32(16))) * np.uint32(0x45d9f3b)
    return ((n ^ (n >> np.uint32(16))) & np.uint32(0xffff)).astype(np.float32) / 65535
