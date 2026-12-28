"""What one wears over the suit and holds in his hands, in plain numpy: altimeter, toggles, keepers and loops on the risers, rings, harness, handles.
Every part hangs on one bone and is told in its space (lib/fly/finish/foot/kit/arms.js); metres. A part is dict(V, N, F, uv, mat, tone, bone, side): side 0 for both hands, -1 left only."""
import os
import numpy as np

SUIT, GLOVE, BOOT, WEB, YELLOW, BLACK, STEEL, DIAL, RED, ELASTIC, BLOCK, SEWN, CORD, BRASS = range(14)      # materials, as in body-glsl.js
unit = lambda v: np.asarray(v, float) / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))


def normals(V, F, hard=None):
    """smooth, but for edges sharper than `hard` degrees: there the corners are split"""
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); f = unit(n)
    if hard is None: N = np.zeros_like(V); [np.add.at(N, F[:, i], n) for i in range(3)]; return V, unit(N), F, np.arange(len(V))
    key = np.round(V * 1e6).astype(np.int64); _, same = np.unique(key, axis=0, return_inverse=True); same = same.reshape(-1); near = [[] for _ in range(same.max() + 1)]; [near[same[v]].append(i) for i, t in enumerate(F) for v in t]; c = np.cos(np.radians(hard)); P, N, G, of, seen = [], [], np.zeros_like(F), [], {}
    for i, t in enumerate(F):
        for k, v in enumerate(t):
            g = [j for j in near[same[v]] if f[j] @ f[i] > c]; m = unit(n[g].sum(0)); q = (v, *np.round(m, 3))
            if q not in seen: seen[q] = len(P); P.append(V[v]); N.append(m); of.append(v)
            G[i, k] = seen[q]
    return np.array(P), np.array(N), G, np.array(of)


def grid(n, m, closed=False):
    """triangles of a sheet of n rows with m places each"""
    k = m if closed else m - 1; return np.array([t for i in range(n - 1) for j in range(k) for a, b, c, d in [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j)] for t in ((a, b, c), (a, c, d))])


def part(V, F, mat, bone, uv=None, tone=1., hard=None, side=0, half=0.):
    """half: m from the middle of a strap to its edge, for its selvedge"""
    V = np.asarray(V, float); F = np.asarray(F); uv = np.zeros((len(V), 2)) if uv is None else np.asarray(uv, float); V, N, F, of = normals(V, F, hard); each = lambda x: np.broadcast_to(np.asarray(x, float), (len(of),))[...] if np.ndim(x) == 0 else np.asarray(x, float)[of]; return dict(V=V, N=N, F=F, uv=uv[of], mat=np.full(len(V), mat), tone=each(tone), half=each(half), bone=bone, side=side)


def tube(P, r, mat, bone, m=8, closed=False, **kw):
    """a round thing along P"""
    P = np.asarray(P, float); n = len(P); T = unit(np.gradient(np.concatenate([P[-1:], P, P[:1]]) if closed else P, axis=0)); T = T[1:-1] if closed else T; X = np.zeros_like(P); X[0] = unit(np.cross(T[0], (.2, .1, 1) if abs(T[0][2]) < .9 else (1, .1, 0)))
    for i in range(1, n): X[i] = unit(X[i - 1] - T[i] * (X[i - 1] @ T[i]))
    Y = np.cross(T, X); a = np.linspace(0, 2 * np.pi, m, endpoint=False); r = np.broadcast_to(r, (n,)); V = (P[:, None] + (X[:, None] * np.cos(a)[None, :, None] + Y[:, None] * np.sin(a)[None, :, None]) * r[:, None, None]).reshape(-1, 3); F = grid(n, m, True)
    if closed: F = np.concatenate([F, [t for j in range(m) for a_, b, c, d in [((n - 1) * m + j, (n - 1) * m + (j + 1) % m, (j + 1) % m, j)] for t in ((a_, b, c), (a_, c, d))]])
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); return part(V, F, mat, bone, np.stack([np.tile(a / 6.2832, n), np.repeat(s, m)], 1), **kw)


def outward(V, F): return F if np.einsum('ij,ij->', V[F[:, 0]], np.cross(V[F[:, 1]], V[F[:, 2]])) > 0 else F[:, ::-1]      # of a closed thing


def strap(P, across, w, t, mat, bone, n=None, tone=1., **kw):
    """webbing along P: as thick as it is, its edges rounded; across: the way its width lies. uv: metres across from the middle, metres along"""
    P = np.asarray(P, float); a = np.broadcast_to(np.asarray(across, float), P.shape); l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); a = np.stack([np.interp(np.linspace(0, l[-1], n), l, a[:, k]) for k in range(3)], 1) if n else a; P = smooth(P, n) if n else P; T = unit(np.gradient(P, axis=0)); a = unit(a - T * (a * T).sum(1, keepdims=True)); b = np.cross(T, a); w = np.interp(np.linspace(0, 1, len(P)), np.linspace(0, 1, np.size(w)), np.ravel(w))[:, None]; e = np.interp(np.linspace(0, 1, len(P)), np.linspace(0, 1, np.size(t)), np.ravel(t))[:, None] / 2
    prof = [(-1, -.35, 0), (-1, .35, 0), (-.93, 1, 1), (.93, 1, 1), (1, .35, 0), (1, -.35, 0), (.93, -1, 1), (-.93, -1, 1)]; V = np.stack([P + a * w / 2 * x + b * e * y for x, y, _ in prof], 1); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); uv = np.stack([np.stack([np.broadcast_to(x * w[:, 0] / 2, (len(P),)), s], 1) for x, _, _ in prof], 1); m = len(prof); F = grid(len(P), m, True); caps = [(0, i + 1, i) for i in range(1, m - 1)] + [((len(P) - 1) * m, (len(P) - 1) * m + i, (len(P) - 1) * m + i + 1) for i in range(1, m - 1)]
    tn = np.repeat(np.broadcast_to(np.asarray(tone, float), (len(P),)), m) if np.ndim(tone) else tone; V = V.reshape(-1, 3); return part(V, outward(V, np.concatenate([F, caps])), mat, bone, uv.reshape(-1, 2), hard=38, tone=tn, half=np.repeat(w[:, 0] / 2, m), **kw)


def smooth(P, n):
    """n places at even distances on a curve through P"""
    P = np.asarray(P, float); Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); out = []
    for i in range(1, len(Q) - 2): a, b, c, d = Q[i - 1:i + 3]; t = np.linspace(0, 1, 24, endpoint=False)[:, None]; out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    L = np.vstack([*out, P[-1:]]); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]); return np.stack([np.interp(np.linspace(0, s[-1], n), s, L[:, k]) for k in range(3)], 1)


def lathe(prof, mat, bone, at, x, y, n=48, uv=None, hard=32, **kw):
    """turned: (radius, height) round the axis x cross y at `at`"""
    x, y = unit(x), unit(y); z = np.cross(x, y); a = np.linspace(0, 2 * np.pi, n, endpoint=False); V = np.array([np.asarray(at) + x * r * np.cos(t) + y * r * np.sin(t) + z * h for r, h in prof for t in a]); q = np.array([(r * np.cos(t), r * np.sin(t)) for r, h in prof for t in a]); return part(V, grid(len(prof), n, True), mat, bone, q / (uv or 1), hard=hard, **kw)


def box(at, x, y, size, mat, bone, r=.0015, **kw):
    """a block with its edges broken; size along x, y and x cross y"""
    x, y = unit(x), unit(y); z = np.cross(x, y); a, b, c = np.array(size) / 2; rows = []
    for h, k in ((-c, r), (-c + r, 0), (c - r, 0), (c, r)): rows.append([np.asarray(at) + x * u + y * v + z * h for u, v in ((-a + k, -b + k + r), (-a + k + r, -b + k), (a - k - r, -b + k), (a - k, -b + k + r), (a - k, b - k - r), (a - k - r, b - k), (-a + k + r, b - k), (-a + k, b - k - r))])
    V = np.array(rows).reshape(-1, 3); m = 8; F = np.concatenate([grid(4, m, True), [(0, i + 1, i) for i in range(1, m - 1)], [(3 * m, 3 * m + i, 3 * m + i + 1) for i in range(1, m - 1)]]); return part(V, outward(V - np.asarray(at), F), mat, bone, np.stack([(V - np.asarray(at)) @ x, (V - np.asarray(at)) @ y], 1), hard=30, **kw)


def ring(at, x, y, R, r, mat, bone, n=28, squash=1., **kw): x, y = unit(x), unit(y); t = np.linspace(0, 2 * np.pi, n, endpoint=False); return tube([np.asarray(at) + x * R * np.cos(a) + y * R * squash * np.sin(a) for a in t], r, mat, bone, closed=True, **kw)


def altimeter():
    """on the left wrist, over the cuff of the glove, where one sees it whatever the hand holds: a case turned of black metal, its rim, the dial under glass, a strap. Turned so that its zero is up for one who holds the toggles"""
    out = []; tilt, spin = np.radians(-6), np.radians(38); o = np.array([-.0020, -.0400, .0372]); y = np.array([0, np.cos(tilt), np.sin(tilt)]); x = np.array([1., 0, 0]); z = np.cross(x, y); x, y = x * np.cos(spin) + y * np.sin(spin), y * np.cos(spin) - x * np.sin(spin); R = .0305
    out.append(lathe([(.0300, -.0080), (.0318, -.0064), (.0322, -.0034), (.0301, -.0024), (R, .0010), (R + .0013, .0030), (R + .0013, .0088)], BLACK, 'cuff', o, x, y, 40, side=-1)); out.append(lathe([(R + .0013, .0088), (R + .0018, .0094), (R + .0016, .0118), (R + .0002, .0128), (R - .0020, .0130), (R - .0032, .0114), (R - .0035, .0094)], STEEL, 'cuff', o, x, y, 44, tone=.16, side=-1)); out.append(lathe([(R - .0034, .0095), (.0003, .0095)], DIAL, 'cuff', o, x, y, 44, uv=R - .0034, hard=None, side=-1))
    out.append(box(o + x * (R + .0030) + z * .0050, x, y, (.0050, .0075, .0050), BLACK, 'cuff', .0012, side=-1))      # the knob that sets it to the ground
    return out


def slider():
    """on the zip of the forearm (origin on the cloth, y toward the elbow, z out of it): the slider, its ring, a cord with a knot in the bright dye, long enough for a gloved finger"""
    r = .0011; P = [(0, .0060, .0052), (.0006, .0100, .0068), (.0022, .0170, .0058), (.0040, .0250, .0040), (.0050, .0330, .0036), (.0046, .0400, .0040)]; out = [box((0, 0, .0021), (1, 0, 0), (0, 1, 0), (.0084, .0110, .0034), STEEL, 'fore', .0011), box((0, .0008, .0046), (1, 0, 0), (0, 1, 0), (.0030, .0070, .0022), STEEL, 'fore', .0007), ring((0, .0062, .0050), (1, 0, 0), (0, .6, .5), .0026, .0006, STEEL, 'fore', 12, m=5)]
    out.append(tube(smooth(P, 9), r, CORD, 'fore', 6, half=.001)); out.append(tube([(.0046, .0390, .0040), (.0044, .0410, .0040), (.0042, .0436, .0040), (.0041, .0460, .0040), (.0040, .0480, .0040)], (.0010, .0021, .0025, .0020, .0008), CORD, 'fore', 6, half=.001)); return out


def knot(at, y, x, mat, bone, r=.0019, **kw):
    """the brake line tied to itself: two turns round the standing line, one across them, and an end that sticks out"""
    y, x = unit(y), unit(x); z = np.cross(x, y); at = np.asarray(at, float); out = [ring(at + y * h, unit(x + y * t), unit(z + y * u), r * 1.75, r * 1.12, mat, bone, 9, m=6, **kw) for h, t, u in ((-.0036, .25, .1), (.0002, .2, -.15), (.0040, -.1, .2))]
    out.append(tube([at + x * a + y * b + z * c for a, b, c in ((.001, -.0045, .0030), (.0040, .0000, .0046), (.0030, .0050, .0030), (-.0010, .0066, .0034))], r * 1.1, mat, bone, 6, **kw)); out.append(tube([at + x * a + y * b + z * c for a, b, c in ((-.002, .001, -.002), (-.0068, -.0020, -.0034), (-.0108, -.0078, -.0030), (-.0118, -.0146, -.0022))], (r, r, r * .96, r * 1.12), mat, bone, 6, **kw)); return out


def eyelet(at, x, y, h, bone, **kw):
    """a brass eyelet pressed through cloth of half the thickness h; what is behind it is dark"""
    out = [lathe([(.0066, h), (.0062, h + .0008), (.0050, h + .0011), (.0040, h + .0006), (.0035, 0), (.0040, -h - .0006), (.0050, -h - .0011), (.0062, -h - .0008), (.0066, -h)], BRASS, bone, at, x, y, 12, hard=55, **kw)]
    x, y = unit(x), unit(y); z = np.cross(x, y); a = np.linspace(0, 2 * np.pi, 8, endpoint=False); at = np.asarray(at, float); V = np.array([at + z * s * h * 1.02 + .0036 * (x * np.cos(t) + y * np.sin(t)) for s in (1, -1) for t in a]); out.append(part(V, np.concatenate([[(0, i, i + 1) for i in range(1, 7)], [(8, 8 + i + 1, 8 + i) for i in range(1, 7)]]), BLACK, bone, tone=.2, hard=40, **kw)); return out


def toggles():
    """In the fist a loop of yellow webbing whose two ends are sewn between the halves of a stiff tongue; the brake line is tied through the eyelet in it. Taut, for the wing pulls: out of the crook of the fingers, past the
    index and the small finger and straight to the tongue, a little out of true (bone toggle: origin in the fist, x along the bar, y toward the line)."""
    L = np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'work', 'body', 'loop.npz')); P, X = L['P'], L['X']; T = unit(np.gradient(P, axis=0)); step = np.linalg.norm(np.diff(P, axis=0), axis=1) + .011 * np.arccos(np.clip((T[1:] * T[:-1]).sum(1), -1, 1)); step *= np.where(L['kind'][1:] == 2, .45, 1.); s = np.concatenate([[0], np.cumsum(step)]); at = np.linspace(0, s[-1], 34); P, X = (np.stack([np.interp(at, s, A[:, k]) for k in range(3)], 1) for A in (P, X))      # more corners where it bends, few inside the fist
    out = [strap(P, X, .0250, .0016, YELLOW, 'toggle'), strap([(0, .1050, 0), (0, .1060, 0), (0, .1260, 0), (0, .1460, 0), (0, .1600, 0), (0, .1690, 0), (0, .1730, 0)], (0, 0, 1), (.0250, .0252, .0252, .0252, .0250, .0190, .0130), (.0048, .0056, .0054, .0050, .0046, .0040, .0032), SEWN, 'toggle')]
    y, r = (0, 1, 0), .0019; out += eyelet((0, .1500, 0), (0, 0, 1), y, .0026, 'toggle')
    out.append(tube([(0, .1500, 0), (.0042, .1522, 0), (.0056, .1600, .0002), (.0052, .1710, .0004), (.0034, .1800, .0003), (.0012, .1860, 0), (-.0012, .1860, 0), (-.0034, .1800, -.0003), (-.0052, .1710, -.0004), (-.0056, .1600, 0), (-.0042, .1522, 0)], r, CORD, 'toggle', 6, closed=True)); return out + knot((0, .1900, 0), y, (0, 0, 1), CORD, 'toggle')


def stowed():
    """on the riser (bone back: origin at the ring, y along the riser, z its face outward, x to the front): the tongue in its keepers, the loop folded back on itself, creased where it always is"""
    out = [strap([(0, .1230, .0052), (0, .1240, .0052), (0, .1500, .0056), (0, .1700, .0056), (0, .1840, .0054), (0, .1930, .0050), (0, .1970, .0048)], (1, 0, 0), (.0250, .0252, .0252, .0252, .0250, .0190, .0130), (.0040, .0046, .0046, .0044, .0040, .0036, .0030), SEWN, 'back')]
    out.append(strap([(0, .1390, .0074), (0, .1290, .0078), (0, .1215, .0086), (0, .1196, .0106), (0, .1212, .0150), (.0006, .1262, .0265), (.0014, .1330, .0395), (.0018, .1400, .0480), (.0016, .1435, .0500), (.0012, .1500, .0500), (.0006, .1610, .0465), (.0002, .1700, .0385), (0, .1735, .0270), (0, .1715, .0160), (0, .1640, .0098), (0, .1560, .0080)], (1, 0, .02), .0250, .0016, YELLOW, 'back', n=26)); out += eyelet((0, .1720, .0056), (1, 0, 0), (0, 1, 0), .0022, 'back')
    out.append(tube([(0, .1720, .0056), (0, .1742, .0098), (0, .1820, .0112), (0, .1930, .0104), (0, .2020, .0088)], .0019, CORD, 'back', 6)); out += knot((0, .2060, .0084), (0, 1, 0), (1, 0, 0), CORD, 'back')
    for p in out: p['only'] = 1      # gone once the hands have taken them
    return out


def risers():
    """the keepers that hold a folded toggle, black and sewn on, the ring the brake line runs through, the loop one pulls at the front ones"""
    out = [strap([(-.0140, .1330, .0022), (-.0130, .1330, .0078), (-.0060, .1330, .0092), (.0060, .1330, .0092), (.0130, .1330, .0078), (.0140, .1330, .0022)], (0, 1, 0), .0150, .0018, BLOCK, 'back', n=8), strap([(-.0132, .1900, .0022), (-.0120, .1900, .0078), (-.0050, .1900, .0088), (.0050, .1900, .0088), (.0120, .1900, .0078), (.0132, .1900, .0022)], (0, 1, 0), .0130, .0018, BLOCK, 'back', n=8)]
    out += [ring((0, .266, .0090), (0, 1, 0), (0, .2, 1), .0072, .0019, STEEL, 'back', 14, m=6), strap([(0, .2540, .0016), (0, .2600, .0034), (0, .2660, .0048), (0, .2720, .0034), (0, .2780, .0016)], (1, 0, 0), .0120, .0016, BLOCK, 'back', n=6)]
    out.append(strap([(0, .2130, .0030), (0, .2040, .0062), (0, .1990, .0170), (.0004, .2010, .0330), (.0010, .2090, .0420), (.0012, .2230, .0446), (.0008, .2380, .0410), (.0002, .2490, .0290), (0, .2520, .0150), (0, .2460, .0050), (0, .2400, .0028)], (1, 0, .02), .0230, .0022, WEB, 'front', n=18)); out.append(strap([(0, .2070, .0016), (0, .2085, .0026), (0, .2470, .0026), (0, .2485, .0016)], (1, 0, 0), .0245, .0026, BLOCK, 'front', n=5)); return out


_chest = None
def chest(x, y, over=0.):
    """how far forward his jacket is at a place before him (skin.py jacket has the same shape), less so much that something lies on it: below 0 is ahead"""
    global _chest
    if _chest is None: v = np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'work', 'body', 'jacket.npy')).astype(float); _chest = worn_jacket(v)
    v = _chest; i = int(np.argmin(np.abs(v[:, :, 1].mean(1) - y))); r = v[max(0, i - 3):i + 4].reshape(-1, 3); m = (r[:, 2] < np.median(r[:, 2])) & (np.abs(np.abs(r[:, 0]) - abs(x)) < .012); return (np.percentile(r[m, 2], 20) if m.any() else r[np.argmax(np.abs(r[:, 0])), 2]) - over


def worn_jacket(v): return np.stack([v[..., 2], -.32 - v[..., 1], v[..., 0] * .94 + .016], -1)      # as cloth.py lets it fall -> y from the hips to the neck, z back


def harness():
    """bone trunk: x right, y up, z back. Told for the right side; the left one is its mirror"""
    out = []; one = lambda p: {**p, 'side': 9}; on = lambda x, y, over=.006: (x, y, chest(x, y, over))      # 9: hangs on the trunk, once a side
    # the shoulder the sleeve comes out of
    a, b = np.linspace(.05, 1.75, 6), np.linspace(0, 2 * np.pi, 15)[:-1]; c, ax = np.array([.134, -.034, .010]), unit(np.array([.80, .55, -.12])); e = unit(np.cross(ax, (0, 0, 1))); g = np.cross(ax, e); V = np.array([c + (ax * np.cos(t) + (e * np.cos(s) + g * np.sin(s)) * np.sin(t)) * np.array([.084, .080, .098]) for t in a for s in b]); F = grid(6, 14, True); out.append(one(part(V, outward_from(V, F, c), SUIT, 'trunk', np.array([(.06 + .55 * (j / 14), .30 + .045 * i) for i in range(6) for j in range(14)]))))
    # over the shoulder, the pad that keeps it from cutting in, the big ring with the two small ones, the main web down to the hip
    out.append(one(strap([(.112, -.085, .125), (.128, .008, .100), (.142, .046, .046), (.150, .040, -.004), (.152, -.004, -.050), (.148, -.055, chest(.148, -.070, .012))], (1, 0, .25), .062, .011, BLOCK, 'trunk', n=12)))
    out.append(one(strap([on(.148, -.040, .010), on(.146, -.100, .010), on(.143, -.190, .008), on(.140, -.320), on(.140, -.440), on(.148, -.545), (.156, -.600, chest(.150, -.590, .004))], (1, 0, .25), .044, .0050, WEB, 'trunk', n=15)))
    for y, z, R, n, m in ((-.018, -.066, .0265, 24, 6), (.024, -.052, .0165, 18, 5), (.050, -.040, .0095, 14, 5)): out.append(one(ring((.168, y, z), (.30, .16, .94), (.22, .95, -.18), R, .0031 if R > .02 else .0022, STEEL, 'trunk', n, m=m)))
    # hip ring, leg strap round the thigh, its buckle
    h = chest(.155, -.590, .008); out.append(one(ring((.158, -.592, h), (0, 1, .1), (.45, 0, 1), .0250, .0032, STEEL, 'trunk', 14, m=5))); out.append(one(strap([(.156, -.602, h - .012), (.140, -.655, -.098), (.090, -.715, -.108), (.040, -.755, -.068), (.018, -.765, -.005), (.030, -.750, .060)], (.75, .45, .3), .048, .0060, WEB, 'trunk', n=13))); out.append(one(box((.128, -.674, -.110), (.75, .35, .25), (-.45, -.75, -.25), (.060, .040, .0040), STEEL, 'trunk', .0012))); return out


def outward_from(V, F, c): return F if np.sum(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]) * (V[F[:, 0]] - c)) > 0 else F[:, ::-1]


def middle():
    """what lies across the chest, once: the strap with its buckle, the two handles: a soft red one to cut away on the right, a steel one for the reserve on the left"""
    c = lambda x, y=-.182, over=.016: (x, y, chest(x, y, over)); out = [strap([(-.146, -.176, chest(-.146, -.176, .012)), c(-.100), c(-.045), c(.045), c(.100), (.146, -.176, chest(.146, -.176, .012))], (0, 1, .15), .0265, .0036, WEB, 'trunk', n=17), box(c(.052, -.182, .0195), (1, 0, .10), (0, 1, .12), (.034, .040, .0050), STEEL, 'trunk', .0012), strap([c(.056, -.183, .021), c(.096, -.188, .021), (.122, -.210, chest(.122, -.210, .018)), (.128, -.246, chest(.128, -.246, .014))], (0, 1, .15), .0260, .0028, WEB, 'trunk', n=8)]
    r, l = chest(.146, -.300, .024), chest(-.146, -.300, .022); out.append(box((.146, -.300, r), (1, 0, .45), (.02, 1, 0), (.046, .092, .024), RED, 'trunk', .0085)); a = np.linspace(-.1, np.pi + .1, 11); out.append(tube([(-.146 + .034 * np.cos(t), -.292 + .040 * np.sin(t), l - .010 - .030 * np.cos(t) * .45) for t in a] + [(-.174, -.318, l + .006), (-.146, -.326, l - .006), (-.118, -.318, l - .018)], .0040, STEEL, 'trunk', 7)); out.append(box((-.146, -.316, l), (1, 0, -.45), (0, 1, 0), (.050, .032, .012), WEB, 'trunk', .003)); return [{**p, 'side': 0, 'once': 1} for p in out]


def collar():
    """what closes the jacket round the neck: a stand-up collar over the zip"""
    n = 40; rows = []; a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    for rx, rz, y, dz in ((.128, .078, -.035, .030), (.118, .074, -.012, .032), (.092, .070, .012, .034), (.078, .068, .030, .036), (.073, .066, .052, .034), (.069, .063, .054, .034), (.068, .062, .020, .036), (.060, .056, .000, .036)): rows.append([(rx * np.cos(t), y - .018 * np.exp(-((t - 1.5 * np.pi) / .5) ** 2), dz + rz * np.sin(t)) for t in a])
    V = np.array(rows).reshape(-1, 3); s = np.array([[(t / 6.2832, i / 8) for t in a] for i in range(8)]).reshape(-1, 2); tone = np.repeat([1, 1, .95, .9, 1, .8, .35, .15], n); return [{**part(V, grid(8, n, True)[:, ::-1], SUIT, 'trunk', s, tone), 'side': 0, 'once': 1}]


ALL = lambda: altimeter() + toggles() + stowed() + risers() + harness() + middle() + collar()
