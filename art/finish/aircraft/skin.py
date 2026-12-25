"""Triangle skins that can be cut, shelled and mirrored, and the small solids an airframe needs. Pure numpy."""
import math
import numpy as np
from airlib import *

D2R = np.pi / 180


class Tri:
    """per-vertex position, normal, uv in metres and painter coordinates; faces"""
    def __init__(s, V, N, UV, LOC, F): s.V, s.N, s.UV, s.LOC, s.F = V, N, UV, LOC, F


def plain(V, F, N):
    return Tri(V, N, np.zeros((len(V), 2)), np.zeros((len(V), 3)), F)


def tri(p):
    n, m = p.P.shape[:2]
    V, N, UV, LOC = p.P.reshape(-1, 3), p.N.reshape(-1, 3), p.uv.reshape(-1, 2), p.loc.reshape(-1, 3)
    i, j = np.meshgrid(np.arange(n - 1), np.arange(m - 1), indexing='ij')
    a = (i * m + j).ravel(); b = a + m; c = b + 1; d = a + 1
    F = np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)])
    if p.flip: F = F[:, ::-1]
    A = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    return Tri(V, N, UV, LOC, F[np.linalg.norm(A, axis=1) > 1e-10])


def orient(p, out=None):
    """normals and winding away from each row's centroid, or along `out`"""
    d = p.P - p.P.mean(1, keepdims=True) if out is None else np.asarray(out, float)
    if (p.N * d).sum(-1).mean() < 0: p.N = -p.N
    n = np.cross(np.gradient(p.P, axis=0), np.gradient(p.P, axis=1)); p.flip = bool((n * p.N).sum(-1).mean() < 0)
    return p


def merge(ts):
    off, out = 0, [[], [], [], [], []]
    for t in ts:
        for k, a in enumerate((t.V, t.N, t.UV, t.LOC, t.F + off)): out[k].append(a)
        off += len(t.V)
    return Tri(*(np.concatenate(a) for a in out))


def mirror(t):
    V, N = t.V * [-1, 1, 1], t.N * [-1, 1, 1]
    return Tri(V, N, t.UV.copy(), t.LOC.copy(), t.F[:, ::-1])


def trim(t, f, side=1):
    """the part where f(loc, V) * side > 0; triangles are cut exactly"""
    g = f(t.LOC, t.V) * side; F = t.F; s = g[F] > 0; k = s.sum(1)
    V, N, UV, LOC, base, new = [t.V], [t.N], [t.UV], [t.LOC], len(t.V), [F[k == 3]]
    def cut(a, b):
        nonlocal base
        w = (g[a] / (g[a] - g[b]))[:, None]; nn = t.N[a] * (1 - w) + t.N[b] * w
        for q, A in ((V, t.V), (UV, t.UV), (LOC, t.LOC)): q.append(A[a] * (1 - w) + A[b] * w)
        N.append(nn / np.linalg.norm(nn, axis=1, keepdims=True)); i = base + np.arange(len(a)); base += len(a); return i
    for r in range(3):
        for want, keep in ((1, True), (2, False)):
            q = F[(k == want) & (s[:, r] == keep)]
            if not len(q): continue
            a, b, c = q[:, r], q[:, (r + 1) % 3], q[:, (r + 2) % 3]
            if keep: new.append(np.stack([a, cut(a, b), cut(a, c)], 1))
            else:
                i1, i2 = cut(b, a), cut(c, a); new += [np.stack([i1, b, c], 1), np.stack([i1, c, i2], 1)]
    out = Tri(*(np.concatenate(a) for a in (V, N, UV, LOC, new))); used = np.unique(out.F); mp = np.full(len(out.V), -1); mp[used] = np.arange(len(used))
    return Tri(out.V[used], out.N[used], out.UV[used], out.LOC[used], mp[out.F])


def some(t, m):
    """the triangles m of t with their own vertices"""
    F = t.F[m]; used = np.unique(F); mp = np.full(len(t.V), -1); mp[used] = np.arange(len(used)); return Tri(t.V[used], t.N[used], t.UV[used], t.LOC[used], mp[F])


def cut_convex(t, fs):
    """(inside, outside) of the region where every f > 0; straight edges stay straight on any mesh. Triangles wholly beyond one of the planes are left alone."""
    far = np.any([(f(t.LOC, t.V)[t.F] <= 0).all(1) for f in fs], 0); out = [some(t, far)]; t = some(t, ~far)
    for f in fs: out.append(trim(t, f, -1)); t = trim(t, f, 1)
    return t, merge([o for o in out if len(o.F)])


def walls(t, d, sign=1):
    """the cut edge of a skin carried d metres inward; sign -1 faces into the hole"""
    w = np.unique(np.round(t.V * 2e4).astype(np.int64), axis=0, return_inverse=True)[1].ravel()
    e = np.concatenate([t.F[:, [0, 1]], t.F[:, [1, 2]], t.F[:, [2, 0]]]); k = w[e]; n = int(w.max()) + 1
    e = e[~np.isin(k[:, 0] * n + k[:, 1], k[:, 1] * n + k[:, 0]) & (k[:, 0] != k[:, 1])]
    a, b, na, nb = t.V[e[:, 0]], t.V[e[:, 1]], t.N[e[:, 0]], t.N[e[:, 1]]
    q = np.cross(b - a, (na + nb) / 2); q *= sign / np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-9)
    m = len(e); i = np.arange(m); F = np.concatenate([np.stack([i, i + 3 * m, i + 2 * m], 1), np.stack([i, i + 2 * m, i + m], 1)])
    return plain(np.concatenate([a, b, b - nb * d, a - na * d]), F if sign > 0 else F[:, ::-1], np.concatenate([q] * 4))


def inner(t, d):
    return plain(t.V - t.N * d, t.F[:, ::-1], -t.N)


# ---------------------------------------------------------------- small solids
def box(c, d, rot=0., q=8.):
    """a bevelled box, turned about x"""
    u, v = np.linspace(-PI / 2, PI / 2, 11)[:, None], np.linspace(-PI, PI, 21); pw = lambda t: np.sign(t) * np.abs(t) ** (2 / q)
    X = d[0] / 2 * pw(np.cos(u)) * pw(np.cos(v)); Y = d[1] / 2 * pw(np.sin(u)) * np.ones_like(v); Zz = d[2] / 2 * pw(np.cos(u)) * pw(np.sin(v)); a, b = math.cos(rot), math.sin(rot)
    return orient(Patch('box', np.stack([X + c[0], Y * a - Zz * b + c[1], Y * b + Zz * a + c[2]], -1), closed_v=True))


def ball(c, r, n=24, lat=(-PI / 2, PI / 2), lon=(-PI, PI)):
    """an ellipsoid or a piece of one; lon 0 looks forward"""
    u, v = np.linspace(*lat, n // 2 + 1)[:, None], np.linspace(*lon, n + 1); r = np.asarray(r, float)
    P = np.stack([c[0] + r[0] * np.cos(u) * np.sin(v), c[1] + r[1] * np.sin(u) * np.ones_like(v), c[2] - r[2] * np.cos(u) * np.cos(v)], -1)
    N = (P - np.asarray(c)) / r ** 2; N /= np.linalg.norm(N, axis=-1, keepdims=True); p = Patch('ball', P, N=N)
    p.flip = bool((np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1)) * N).sum(-1).mean() < 0); return p


def body_loft(st, zc, cx, cy, a, b, q, m=41):
    """a closed superellipse body along stations st (z = st - zc)"""
    ph = np.linspace(-PI / 2, 1.5 * PI, m); rows = []
    for i, s in enumerate(st): ex, ey = superellipse(ph, a[i], b[i], q[i]); rows.append(np.stack([cx[i] + ex, cy[i] + ey, np.full(m, s - zc)], -1))
    P = np.array(rows); per = np.concatenate([np.zeros((len(st), 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=-1), 1)], 1); arc = per - per[:, -1:] * .5
    S = P[..., 2] + zc; return orient(Patch('loft', P, uv=np.stack([S, arc], -1), loc=np.stack([S, P[..., 0], arc], -1), closed_v=True))


def cap(row, out):
    c = row.mean(0); return orient(Patch('cap', np.stack([row, np.repeat(c[None], len(row), 0)])), out)


def wheel(c, R, w, bolts=8):
    """tyre with grooves and two dished hubs, axle along x. Yields (material, patch)."""
    h = w / 2; prof = [(-h * .55, R * .5), (-h * .8, R * .58), (-h, R * .74), (-h * .97, R * .87), (-h * .72, R * .965), (-h * .34, R), (h * .34, R), (h * .72, R * .965), (h * .97, R * .87), (h, R * .74), (h * .8, R * .58), (h * .55, R * .5)]
    yield 'tyre', orient(lathe(prof, c, 'x', 48))
    for t in (-.26, 0, .26): yield 'rubber', orient(lathe([(t * w - .004, R * 1.0015), (t * w + .004, R * 1.0015)], c, 'x', 48))
    for g in (-1, 1):
        yield 'wheel', orient(lathe([(g * h * .55, R * .51), (g * h * .62, R * .47), (g * h * .4, R * .42), (g * h * .36, R * .24), (g * h * .74, R * .19), (g * h * .8, R * .1), (g * h * .8, .001)], c, 'x', 36), (g, 0, 0))
        for k in range(bolts):
            a = 2 * PI * k / bolts; yield 'dark', orient(lathe([(g * .004, R * .055), (g * .0045, .001)], np.array(c) + [g * h * .4, R * .33 * math.cos(a), R * .33 * math.sin(a)], 'x', 10), (g, 0, 0))
