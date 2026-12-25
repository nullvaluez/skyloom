"""Shapes for the sleigh and its team: soft bodies as distance fields (metres; x right, y up, f forward), tubes, bands and small parts.
A field is meshed finely here, thinned by Blender (thin.py) and then drawn back onto the field, which also gives normals, occlusion and skin weights."""
import hashlib, os, subprocess, sys, tempfile
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '../../../..'))
BLENDER = 'C:/Program Files/Blender Foundation/Blender 5.0/blender.exe'
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x) - a) / (b - a), 0, 1))
A = lambda *v: np.array(v, np.float64)


def hash3(i):
    i = i.astype(np.int64); n = (i[..., 0] * 73856093) ^ (i[..., 1] * 19349663) ^ (i[..., 2] * 83492791); n = (n ^ (n >> 13)) * 1274126177; return ((n ^ (n >> 16)) & 0xffff) / 65535.


def noise(P):
    i = np.floor(P); f = P - i; f = f * f * (3 - 2 * f); out = 0
    for c in range(8): o = np.array([c & 1, c >> 1 & 1, c >> 2 & 1]); out = out + hash3(i + o) * np.prod(np.where(o, f, 1 - f), -1)
    return out


class Field:
    """A smooth union of round parts. Every part belongs to a bone; `mirror` folds x, so that one side is written and two are there."""
    def __init__(s, mirror=True): s.parts, s.mirror, s.after = [], mirror, []

    def cone(s, bone, a, b, ra, rb, k=.03, flat=1., cut=False): s.parts.append((bone, 'cone', A(*a), A(*b), ra, rb, k, flat, cut)); return s
    def ball(s, bone, c, r, k=.03, turn=0., cut=False, axis=0): s.parts.append((bone, 'ball', A(*c), A(*(r if np.ndim(r) else (r, r, r))), turn, axis, k, 1., cut)); return s

    def part(s, q, P):
        bone, kind, a, b, u, v, k, flat, cut = q
        if kind == 'cone':
            d = b - a; e = P - a; t = np.clip((e @ d) / max(d @ d, 1e-12), 0, 1); e = e - t[:, None] * d
            if flat != 1: e = e * A(1 / flat, 1, 1); return (np.sqrt((e * e).sum(1)) - (u + (v - u) * t)) * min(1, flat ** .5)
            return np.sqrt((e * e).sum(1)) - (u + (v - u) * t)
        e = P - a
        if u: c, z = np.cos(u), np.sin(u); i, j = [(1, 2), (0, 2), (0, 1)][v]; e = e.copy(); p, r = e[:, i].copy(), e[:, j].copy(); e[:, i], e[:, j] = c * p + z * r, -z * p + c * r
        k0 = np.sqrt(((e / b) ** 2).sum(1)); k1 = np.sqrt(((e / b ** 2) ** 2).sum(1)); return np.where(k0 < 1e-6, -b.min(), k0 * (k0 - 1) / np.maximum(k1, 1e-9))

    def __call__(s, P, bones=False):
        P = np.asarray(P, np.float64); Q = P * [1, 1, 1]
        if s.mirror: Q[:, 0] = np.abs(Q[:, 0])
        d, near = None, {}
        for q in s.parts:
            e = s.part(q, Q); k = q[6]
            if q[8]: h = np.clip(.5 - .5 * (d + e) / k, 0, 1); d = d + (-e - d) * h + k * h * (1 - h); continue
            if bones: near[q[0]] = np.minimum(near[q[0]], e) if q[0] in near else e
            if d is None: d = e
            else: h = np.clip(.5 + .5 * (d - e) / k, 0, 1); d = d + (e - d) * h - k * h * (1 - h)
        for f in s.after: d = f(P, d)
        return (d, near) if bones else d

    def grad(s, P, e=.002): return unit(np.stack([s(P + e * o) - s(P - e * o) for o in np.eye(3)], 1))

    def onto(s, P, n=3, lift=0.):
        for _ in range(n): P = P - (s(P) - lift)[:, None] * s.grad(P)
        return P

    def ao(s, P, N, reach=.30):
        """how open a point stands: the field itself along the normal, near and far"""
        o = np.zeros(len(P)); w = 0
        for i, t in enumerate((.02, .05, .11, .2, .32)): t = t * reach / .3; k = .72 ** i; o += k * np.clip((t - s(P + N * t)) / t, 0, 1); w += k
        return np.clip(1 - 1.15 * o / w, .06, 1)

    def mesh(s, lo, hi, h, faces):
        key = hashlib.md5(repr((s.parts, s.mirror, [(f.__code__.co_code, f.__code__.co_consts) for f in s.after], lo, hi, h)).encode()).hexdigest(); fine, kept = (os.path.join(tempfile.gettempdir(), 'skyloom-shape-%s.npz' % k) for k in (key, '%s-%d' % (key, faces)))      # a shape that has not changed is not meshed again
        if os.path.exists(kept): q = np.load(kept); return q['V'], q['N'], q['T']
        if os.path.exists(fine): q = np.load(fine); return s.finish(q['V'], q['T'], faces, kept)
        lo, hi = A(*lo), A(*hi); n = np.ceil((hi - lo) / h).astype(int) + 1; ax = [lo[i] + np.arange(n[i]) * h for i in range(3)]; F = np.empty(n, np.float32); yz = np.stack(np.meshgrid(ax[1], ax[2], indexing='ij'), -1).reshape(-1, 2)
        step = max(1, 400000 // len(yz))
        for i in range(0, n[0], step): x = ax[0][i:i + step]; P = np.concatenate([np.repeat(x, len(yz))[:, None], np.tile(yz, (len(x), 1))], 1); F[i:i + step] = s(P).reshape(len(x), n[1], n[2])
        V, T = nets(F, lo, h); np.savez(fine, V=V, T=T); return s.finish(V, T, faces, kept)

    def finish(s, V, T, faces, kept): V, T = thin(V, T, faces); V = s.onto(V); N = s.grad(V); T = facing(V, N, T); np.savez(kept, V=V, N=N, T=T); return V, N, T


def nets(F, lo, h):
    """surface nets: a point in every cell that the surface crosses, a quad for every edge it cuts"""
    S = F < 0; X, Y, Z = np.array(F.shape) - 1; at = lambda G, o: G[o[0]:o[0] + X, o[1]:o[1] + Y, o[2]:o[2] + Z]; C = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    count = sum(at(S, c).astype(np.int8) for c in C); cell = np.argwhere((count > 0) & (count < 8)); idx = np.full((X, Y, Z), -1, np.int64); idx[tuple(cell.T)] = np.arange(len(cell)); P, W = np.zeros((len(cell), 3)), np.zeros(len(cell))
    for c in C:
        for a in range(3):
            if c[a]: continue
            e = list(c); e[a] = 1; f0 = F[tuple((cell + c).T)]; f1 = F[tuple((cell + e).T)]; x = (f0 < 0) != (f1 < 0); t = np.where(x, f0 / np.where(x, f0 - f1, 1), 0); q = np.tile(np.array(c, float), (len(cell), 1)); q[:, a] = t; P[x] += q[x]; W += x
    V = lo + (cell + P / W[:, None]) * h; T = []
    for a in range(3):
        b, c = (a + 1) % 3, (a + 2) % 3; sl0 = [slice(None)] * 3; sl1 = [slice(None)] * 3; sl0[a], sl1[a] = slice(0, -1), slice(1, None); cut = np.argwhere(S[tuple(sl0)] != S[tuple(sl1)]); cut = cut[(cut[:, b] > 0) & (cut[:, c] > 0) & (cut[:, b] < F.shape[b] - 1) & (cut[:, c] < F.shape[c] - 1)]
        q = []
        for i, j in ((0, 0), (1, 0), (1, 1), (0, 1)): p = cut.copy(); p[:, b] -= i; p[:, c] -= j; q.append(idx[tuple(p.T)])
        q = np.stack(q, 1); T += [q[:, [0, 1, 2]], q[:, [0, 2, 3]]]
    return V, np.concatenate(T)


def facing(V, N, T):
    n = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); back = (n * N[T].sum(1)).sum(1) < 0; T = T.copy(); T[back] = T[back][:, ::-1]; return T[np.linalg.norm(n, axis=1) > 1e-10]


def thin(V, T, faces):
    if len(T) <= faces: return V, T
    d = tempfile.mkdtemp(); np.savez(d + '/in.npz', V=V, T=T, n=faces); env = dict(os.environ); env.pop('PYTHONPATH', None); env.pop('PYTHONHOME', None)
    r = subprocess.run([BLENDER, '-b', '--factory-startup', '-t', '4', '-P', os.path.join(HERE, 'thin.py'), '--', d], capture_output=True, text=True, env=env)
    if not os.path.exists(d + '/out.npz'): print(r.stdout[-2000:], r.stderr[-2000:]); sys.exit('blender did not thin the mesh')
    q = np.load(d + '/out.npz'); return q['V'].astype(np.float64), q['T'].astype(np.int64)


def spline(K, n, closed=False):
    """Catmull-Rom through the rows of K"""
    K = np.asarray(K, float); m = len(K); t = np.linspace(0, m if closed else m - 1, n, endpoint=not closed); i = np.minimum(t.astype(int), m - 1 if closed else m - 2); f = (t - i)[:, None]
    at = (lambda j: K[j % m]) if closed else (lambda j: np.where(((j < 0) | (j >= m))[:, None], np.where((j < 0)[:, None], 2 * K[0] - K[1], 2 * K[-1] - K[-2]), K[np.clip(j, 0, m - 1)]))
    a, b, c, d = at(i - 1), at(i), at(i + 1), at(i + 2); return .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)


def tube(P, r, sides=6, flat=None, up=None, cap=True, closed=False):
    """a tube along P with radius r; flat = (across, along up) to press it; ends closed with a point"""
    P = np.asarray(P, float); n = len(P); r = np.broadcast_to(np.asarray(r, float), n); D = unit(np.gradient(P, axis=0)) if not closed else unit(np.roll(P, -1, 0) - np.roll(P, 1, 0)); U = np.empty_like(P); u = A(0, 1, 0) if up is None else np.asarray(up, float)
    if u.ndim == 1: u = u - D[0] * (u @ D[0]); u = unit(u) if np.linalg.norm(u) > .05 else unit(np.cross(D[0], A(1, 0, 0) if abs(D[0][0]) < .9 else A(0, 0, 1)))
    for i in range(n):
        q = u[i] if u.ndim == 2 else u; q = unit(q - D[i] * (q @ D[i])); U[i] = q
        if u.ndim == 1: u = q
    B = np.cross(D, U); a = np.arange(sides) * 2 * np.pi / sides; fa, fu = flat or (1, 1); fa, fu = np.broadcast_to(fa, n)[:, None, None], np.broadcast_to(fu, n)[:, None, None]
    ca, sa = np.cos(a)[None, :, None], np.sin(a)[None, :, None]; V = P[:, None] + r[:, None, None] * (B[:, None] * ca * fa + U[:, None] * sa * fu); N = unit(B[:, None] * ca / fa + U[:, None] * sa / fu); idx = np.arange(n * sides).reshape(n, sides); m = n if closed else n - 1; i = np.arange(m); j = (i + 1) % n
    q = np.stack([idx[i], np.roll(idx[i], -1, 1), np.roll(idx[j], -1, 1), idx[j]], -1).reshape(-1, 4); T = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); V, N = V.reshape(-1, 3), N.reshape(-1, 3)
    if cap and not closed:
        for e, w in ((0, -1), (n - 1, 1)): V = np.concatenate([V, P[e:e + 1] + D[e] * w * r[e] * .5]); N = np.concatenate([N, D[e:e + 1] * w]); o = idx[e]; T = np.concatenate([T, np.stack([o, np.roll(o, -1), np.full(sides, len(V) - 1)], 1)])
    return V, N, facing(V, N, T)


def ball(c, r, nu=8, nv=5):
    th = np.linspace(0, np.pi, nv + 1)[1:-1]; ph = np.arange(nu) * 2 * np.pi / nu; N = np.concatenate([[[0, 1, 0]], np.stack([np.outer(np.sin(th), np.cos(ph)), np.outer(np.cos(th), np.ones(nu)), np.outer(np.sin(th), np.sin(ph))], -1).reshape(-1, 3), [[0, -1, 0]]]); T = []
    for i in range(nu): j = (i + 1) % nu; T.append((0, 1 + i, 1 + j)); T += [t for k in range(nv - 2) for t in ((1 + k * nu + i, 1 + (k + 1) * nu + i, 1 + (k + 1) * nu + j), (1 + k * nu + i, 1 + (k + 1) * nu + j, 1 + k * nu + j))]; T.append((len(N) - 1, 1 + (nv - 2) * nu + j, 1 + (nv - 2) * nu + i))
    r = A(*(r if np.ndim(r) else (r, r, r))); V = A(*c) + N * r; n = unit(N / r); return V, n, facing(V, n, np.array(T))


def grid(P, thick=0., wrap=False):
    """a sheet through points (n, m, 3); with thickness it has two sides and an edge"""
    P = np.asarray(P, float); n, m = P.shape[:2]; du = np.gradient(P, axis=0); dv = np.gradient(P, axis=1); N = unit(np.cross(du, dv)); idx = np.arange(n * m).reshape(n, m); q = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], -1).reshape(-1, 4); T = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); V, M = P.reshape(-1, 3), N.reshape(-1, 3)
    if not thick: return V, M, facing(V, M, T)
    a, b = V + M * thick / 2, V - M * thick / 2; T1, T2 = facing(a, M, T), facing(b, -M, T); rim = np.concatenate([idx[0], idx[1:, -1], idx[-1, ::-1][1:], idx[::-1, 0][1:-1]]); nx = np.roll(rim, -1); c = P.reshape(-1, 3); out = unit(c[rim] - (np.roll(c[rim], 1, 0) + np.roll(c[rim], -1, 0)) / 2 + 1e-9 * M[rim]); tan = unit(np.roll(c[rim], -1, 0) - np.roll(c[rim], 1, 0)); out = unit(np.cross(tan, M[rim])); out *= np.sign((out * (c[rim] - c.mean(0))).sum(1))[:, None] + 1e-9
    k = len(rim); o = 2 * len(V); i = np.arange(k); j = (i + 1) % k; E = np.concatenate([np.stack([o + i, o + j, o + k + j], 1), np.stack([o + i, o + k + j, o + k + i], 1)]); VV = np.concatenate([a, b, a[rim], b[rim]]); NN = np.concatenate([M, -M, unit(out), unit(out)]); return VV, NN, np.concatenate([T1, T2 + len(V), facing(VV, NN, E)])


class Set:
    """parts with what the shader wants to know of every vertex: colour, roughness, metal, light of its own, occlusion, bones"""
    def __init__(s): s.q = []

    def add(s, mesh, col, rough=.6, metal=0., kind=0, ao=1., bone=0, weights=None):
        V, N, T = mesh; n = len(V); full = lambda v, w: np.broadcast_to(np.asarray(v, float), (n, w)).copy() if w > 1 else np.broadcast_to(np.asarray(v, float), n).copy()
        if weights is None: weights = (np.full((n, 1), bone), np.ones((n, 1)))
        s.q.append(dict(V=V, N=N, T=T, C=full(col, 3), R=full(rough, 1), M=full(metal, 1), K=full(kind, 1), O=full(ao, 1), B=weights[0], W=weights[1])); return s

    def join(s):
        off = np.cumsum([0] + [len(q['V']) for q in s.q]); out = {k: np.concatenate([q[k] for q in s.q]) for k in ('V', 'N', 'C', 'R', 'M', 'K', 'O')}; out['T'] = np.concatenate([q['T'] + o for q, o in zip(s.q, off)]); w = max(q['B'].shape[1] for q in s.q); pad = lambda a: np.concatenate([a, np.zeros((len(a), w - a.shape[1]))], 1)
        out['B'], out['W'] = np.concatenate([pad(q['B']) for q in s.q]).astype(int), np.concatenate([pad(q['W']) for q in s.q]); return out


def weights(near, names, soft, most=3):
    """bones by how near their parts are"""
    d = np.stack([near.get(b, np.full(len(next(iter(near.values()))), 9.)) for b in names], 1); w = np.exp(-np.maximum(d - d.min(1, keepdims=True), 0) / soft); b = np.argsort(-w, 1)[:, :most]; w = np.take_along_axis(w, b, 1); w = np.where(w < .03, 0, w); return b, w / w.sum(1, keepdims=True)
