"""A closed cabin lined on AIRCRAFT's own rings (<id>_cabin.json, cabin_from_aircraft.py): lining with its openings, window frames that follow the skin, glass.
x from the aircraft's middle, y forward and z up from the pilot's eye."""
import json, os
from parts import *
from mathutils.geometry import delaunay_2d_cdt


class Cabin:
    def __init__(self, name, hub):
        d = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), name + '_cabin.json'))); self.ex, self.ey, self.es = d['at']; self.st = np.array(d['stations']); self.rings = np.array(d['rings']); self.hub = self.es - hub; self.d = d

    def ring(self, y):
        """outline at y ahead of the eye: (half width, height) from the belly to the crown"""
        s = self.es - y; f = np.interp(s, self.st, np.arange(len(self.st))); i = min(len(self.st) - 2, int(f)); q = self.rings[i] * (1 - f + i) + self.rings[i + 1] * (f - i); return np.stack([q[:, 0], q[:, 1] - self.ey], 1)

    def x(self, y, z): q = self.ring(y); return float(np.interp(z, q[:, 1], q[:, 0])) if q[0, 1] < z < q[-1, 1] else 0.

    def inward(self, y, z, q=1):
        """the way into the cabin from the skin on side q"""
        a, b = self.x(y, z - .03), self.x(y, z + .03); c, d = self.x(y + .04, z), self.x(y - .04, z); n = Vector((-1, (c - d) / .08, (b - a) / .06)); return Vector((n.x * q, n.y, n.z)).normalized()

    def ahead(self, az, z):
        """the skin of the windscreen at an azimuth (degrees from straight ahead, seen from the hub) and a height"""
        a, b = self.hub + .10, self.es - self.st[0]        # aft the azimuth is too large, forward too small
        for _ in range(40): y = (a + b) / 2; a, b = (y, b) if math.degrees(math.atan2(self.x(y, z), y - self.hub)) > az else (a, y)
        return self.x(a, z), a, z

    def lining(self, K, zones, y0, y1, t=.030, step=.025, m=88, loops=()):
        """zones: (from height, to height, material, colour or None). loops: where it ends round every window (the lines under the frames, right side); it is cut exactly along them"""
        Y = np.linspace(y0, y1, max(2, round(abs(y1 - y0) / step)) + 1); rows = []
        for y in Y:
            q = self.ring(y); d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]); u = np.linspace(0, d[-1], m); q = np.stack([np.interp(u, d, q[:, i]) for i in (0, 1)], 1); g = np.gradient(q, axis=0); n = np.stack([-g[:, 1], g[:, 0]], 1); n /= np.linalg.norm(n, axis=1, keepdims=True); rows.append(q + n * t)
        P = np.array(rows); P = np.concatenate([np.maximum(P[..., :1], 0), np.broadcast_to(Y[:, None, None], (*P.shape[:2], 1)), P[..., 1:]], -1)
        P[:, [0, -1], 0] = 0                               # both halves meet in the middle, at the belly and in the ceiling
        for z in {z for a, b, *_ in zones for z in (a, b)}:   # where the material changes the line runs level
            for i in range(len(Y)): j = int(np.argmin(abs(P[i, :, 2] - z))); P[i, j, 2] = z if abs(P[i, j, 2] - z) < .02 else P[i, j, 2]

        def on(a, b):
            """the lining at row a, column b"""
            i, j = min(len(Y) - 2, max(0, int(a))), min(m - 2, max(0, int(b))); f, g = a - i, b - j; return (P[i, j] * (1 - g) + P[i, j + 1] * g) * (1 - f) + (P[i + 1, j] * (1 - g) + P[i + 1, j + 1] * g) * f

        def place(p):
            """row and column of a point close to it"""
            a = float(np.interp(-p[1], -Y, np.arange(len(Y)))); i = min(len(Y) - 2, int(a)); q = (P[i] * (1 - a + i) + P[i + 1] * (a - i))[:, [0, 2]]; u, w = np.diff(q, axis=0), np.array([p[0], p[2]]) - q[:-1]; k = np.clip((u * w).sum(1) / np.maximum((u * u).sum(1), 1e-9), 0, 1); j = int(np.argmin(np.linalg.norm(w - u * k[:, None], axis=1))); return a, j + float(k[j])
        cuts = [np.array([place(p) for p in L]) for L in loops]; grid = np.array([(i, j) for i in range(len(Y)) for j in range(m)], float); keep = np.ones(len(grid), bool)
        for c in cuts:                                     # nothing stands so close to a cut that it would leave a splinter
            for a, b in zip(c, np.roll(c, -1, 0)): k = np.clip(((grid - a) @ (b - a)) / max((b - a) @ (b - a), 1e-9), 0, 1); keep &= np.linalg.norm(grid - a - k[:, None] * (b - a), axis=1) > .34
        flat, solid, edges = [tuple(q) for q in grid[keep]], [P[int(i), int(j)] for i, j in grid[keep]], []
        for c, L in zip(cuts, loops): n0 = len(flat); flat += [tuple(q) for q in c]; solid += [np.array(p, float) for p in L]; edges += [(n0 + i, n0 + (i + 1) % len(c)) for i in range(len(c))]
        at, _, faces, orig, *_ = delaunay_2d_cdt([Vector(q) for q in flat], edges, [], 0, 1e-6); at = np.array([tuple(v) for v in at]); X = np.array([solid[o[0]] if o else on(*q) for o, q in zip(orig, at)])
        T = np.array(faces); c = at[T].mean(1); z = X[T][:, :, 2].mean(1); out = np.zeros(len(T), bool)
        for q in cuts:                                     # what lies inside a window goes
            a, b = q, np.roll(q, -1, 0); out |= ((((a[None, :, 1] > c[:, None, 1]) != (b[None, :, 1] > c[:, None, 1])) & (c[:, None, 0] < (b - a)[None, :, 0] * (c[:, None, 1] - a[None, :, 1]) / np.where(b[:, 1] == a[:, 1], 1, b[:, 1] - a[:, 1])[None] + a[None, :, 0])).sum(1) % 2 == 1)
        for z0, z1, mat, rgb in zones:
            for s in (-1, 1):
                bm = bmesh.new(); lay = bm.loops.layers.uv.new('u'); V = {}
                for f3 in T[~out & (z >= z0) & (z < z1)]:
                    for k in f3:
                        if k not in V: V[k] = bm.verts.new((s * X[k][0], X[k][1], X[k][2]))
                    try: f = bm.faces.new([V[k] for k in f3])
                    except ValueError: continue
                    for l, k in zip(f.loops, f3): l[lay].uv = (X[k][1] + 5, at[k][1] * .030)
                K.add(bm, mat, sheet=True, wear=.3)
                if rgb: K.pieces[-1]['rgb'] = np.tile(rgb, (len(K.pieces[-1]['V']), 1))

    def side_outline(self, corners, q, r=.05):
        """a side window's outline on the skin. corners: (y, z) in order round it"""
        c = [np.array(p, float) for p in corners]; out = []
        for i in range(len(c)):
            a, p, b = c[i - 1], c[i], c[(i + 1) % len(c)]; ra, rb = min(r, np.linalg.norm(a - p) * .45), min(r, np.linalg.norm(b - p) * .45); u, v = (a - p) / np.linalg.norm(a - p), (b - p) / np.linalg.norm(b - p)
            for t in np.linspace(0, 1, 8): out.append((1 - t) ** 2 * (p + u * ra) + 2 * t * (1 - t) * p + t * t * (p + v * rb))
        dense = []
        for a, b in zip(out, out[1:] + out[:1]): n = max(1, round(np.linalg.norm(b - a) / .04)); dense += [a + (b - a) * i / n for i in range(n)]
        return [(q * self.x(y, z), y, z) for y, z in dense]


def frame(K, L, into, mat='trim', rgb=None, trim=.030, depth=.034, seal=True):
    """rubber and a moulded reveal round an opening. L: its outline, into: for every point the way into the cabin. Returns the line under its flange where the lining ends"""
    L, N = np.array(L), np.array([tuple(v) for v in into]); mid = L.mean(0); d = L - mid; d -= N * (d * N).sum(1, keepdims=True); d /= np.linalg.norm(d, axis=1, keepdims=True); row = lambda grow, up: [tuple(p) for p in L + d * grow + N * up]
    K.loft(mat, [row(-.002, -.004), row(.000, .008), row(.009, depth - .006), row(.015, depth), row(trim, depth), row(trim + .008, depth - .010)], True, sheet=True, wear=.3)
    if rgb: K.pieces[-1]['rgb'] = np.tile(rgb, (len(K.pieces[-1]['V']), 1))
    if seal: K.loft('rubber', [row(-.013, .001), row(-.010, .0055), row(.000, .0075), row(.004, .003)], True, sheet=True, wear=0)
    return row(trim - .008, depth - .006)


def glass(K, P, aft=False):
    """a pane from a grid of points, rows from the foot up. The air runs up it, on a side window (aft) along the rows"""
    P = np.array(P); m, n = P.shape[:2]; W = np.concatenate([np.zeros((m, 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2), 1)], 1); H = np.concatenate([np.zeros((1, n)), np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2), 0)], 0); rim = np.concatenate([P[0], P[-1], P[:, 0], P[:, -1]])
    bm = bmesh.new(); lay = bm.loops.layers.uv.new('u'); V = [[bm.verts.new(p) for p in r] for r in P]
    for i in range(m - 1):
        for j in range(n - 1):
            f = bm.faces.new((V[i][j], V[i][j + 1], V[i + 1][j + 1], V[i + 1][j]))
            for l, (a, b) in zip(f.loops, ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))): l[lay].uv = (H[a, b] + 1, W[a, b]) if aft else (W[a, b] + 1, H[a, b])
    K.add(bm, 'canopy'); K.clear[-1]['extra'] = [[min(1, float(np.linalg.norm(rim - p, axis=1).min()) / .6), 0] for p in P.reshape(-1, 3)]
