"""LIFE: tools to make small living things and machines by rule, in Blender's own Python.

A body is a sum of round cones and ellipsoids melted together (a distance field), turned into a
surface, thinned by Blender to four levels, coloured and hung on bones. Boards, sails, wings and
hulls are laid directly. Metres; x right, y up, the nose looks along -z.
"""
import bpy, itertools, json, math, struct
import numpy as np

V = lambda *p: np.array(p, float)
FLAGS = {'matte': 0, 'gloss': 1, 'cloth': 2, 'lamp': 3, 'zebra': 4, 'giraffe': 5, 'own': 6, 'own2': 7, 'glass': 8, 'flame': 9, 'spin': 10, 'foam': 11, 'rope': 12, 'night': 13, 'balloon': 14, 'mist': 15, 'tuff': 16, 'dust': 17, 'pool': 18}


def srgb(h):
    """'#rrggbb' to linear."""
    c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


class Body:
    """Melted primitives. add(a, ra, b, rb, bone, colour): a round cone from a to b; egg(): an ellipsoid with its own axes."""
    def __init__(self, soft=.04):
        self.parts, self.soft = [], soft

    def add(self, a, ra, b, rb, bone, colour, flag='matte', soft=None):
        self.parts.append(('cone', np.array(a, float), ra, np.array(b, float), rb, bone, srgb(colour) if isinstance(colour, str) else np.array(colour), FLAGS[flag], soft or self.soft)); return self

    def egg(self, at, r, bone, colour, flag='matte', tilt=0, soft=None):
        self.parts.append(('egg', np.array(at, float), np.array(r, float), tilt, None, bone, srgb(colour) if isinstance(colour, str) else np.array(colour), FLAGS[flag], soft or self.soft)); return self

    def one(self, q, p):
        if q[0] == 'cone':
            _, a, ra, b, rb = q[:5]; ab = b - a; L2 = max(ab @ ab, 1e-9); t = np.clip(((p - a) @ ab) / L2, 0, 1)
            return np.linalg.norm(p - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)
        _, c, r, tilt = q[:4]; d = p - c
        if tilt:
            s, k = math.sin(tilt), math.cos(tilt); d = np.stack([d[..., 0], d[..., 1] * k + d[..., 2] * s, -d[..., 1] * s + d[..., 2] * k], -1)
        k0 = np.linalg.norm(d / r, axis=-1); k1 = np.linalg.norm(d / (r * r), axis=-1)
        return np.where(k1 > 1e-9, k0 * (k0 - 1) / np.maximum(k1, 1e-9), -r.min())

    def field(self, p):
        out = None
        for q in self.parts:
            d = self.one(q, p); k = q[8]
            if out is None: out = d; continue
            h = np.maximum(k - np.abs(out - d), 0) / k; out = np.minimum(out, d) - h * h * h * k / 6
        return out

    def normal(self, p, e):
        g = np.stack([self.field(p + V(*(e if i == j else 0 for j in range(3)))) - self.field(p - V(*(e if i == j else 0 for j in range(3)))) for i in range(3)], -1)
        return g / np.maximum(np.linalg.norm(g, axis=-1, keepdims=True), 1e-9)

    def surface(self, step):
        if getattr(self, 'box', None): return self.skin(*self.box, step)
        lo = np.min([np.minimum(q[1] - np.max(q[2]), (q[3] - q[4]) if q[0] == 'cone' else q[1] - np.max(q[2])) for q in self.parts], 0) - 2.5 * step
        hi = np.max([np.maximum(q[1] + np.max(q[2]), (q[3] + q[4]) if q[0] == 'cone' else q[1] + np.max(q[2])) for q in self.parts], 0) + 2.5 * step
        return self.skin(lo, hi, step)

    def skin(self, lo, hi, step):
        n = np.ceil((hi - lo) / step).astype(int) + 1
        ax = [lo[i] + step * np.arange(n[i]) for i in range(3)]; P = np.stack(np.meshgrid(*ax, indexing='ij'), -1); f = self.field(P); s = f < 0
        c = sum(s[i:n[0] - 1 + i, j:n[1] - 1 + j, k:n[2] - 1 + k].astype(int) for i, j, k in itertools.product((0, 1), repeat=3)); live = (c > 0) & (c < 8)
        idx = -np.ones(live.shape, int); idx[live] = np.arange(live.sum()); cell = np.argwhere(live); pos = np.zeros((len(cell), 3)); cnt = np.zeros(len(cell))
        for a in range(3):
            for u, v in itertools.product((0, 1), repeat=2):
                o0 = [0, 0, 0]; o0[(a + 1) % 3], o0[(a + 2) % 3] = u, v; o1 = list(o0); o1[a] = 1
                f0 = f[tuple((cell + o0).T)]; f1 = f[tuple((cell + o1).T)]; x = (f0 < 0) != (f1 < 0); t = np.where(x, f0 / np.where(x, f0 - f1, 1), 0)
                q = np.array(o0, float)[None] + np.eye(3)[a][None] * t[:, None]; pos[x] += q[x]; cnt[x] += 1
        verts = lo + step * (cell + pos / cnt[:, None]); faces = []
        for a in range(3):
            b, d = (a + 1) % 3, (a + 2) % 3; sl0 = [slice(None)] * 3; sl0[a] = slice(0, -1); sl1 = [slice(None)] * 3; sl1[a] = slice(1, None)
            e = np.argwhere(s[tuple(sl0)] != s[tuple(sl1)]); e = e[(e[:, b] > 0) & (e[:, d] > 0) & (e[:, b] < n[b] - 1) & (e[:, d] < n[d] - 1)]; inside = s[tuple(e.T)]
            def at(db, dd): w = e.copy(); w[:, b] -= db; w[:, d] -= dd; return idx[tuple(w.T)]
            q = np.stack([at(1, 1), at(0, 1), at(0, 0), at(1, 0)], 1); faces.append(np.where(inside[:, None], q, q[:, ::-1]))
        return verts, np.concatenate(faces)

    def levels(self, tris, step):
        verts, quads = self.surface(step)
        for _ in range(3):
            verts = verts - self.normal(verts, step * .3) * np.clip(self.field(verts), -step, step)[:, None]
        out = []
        for want in tris:
            if want <= 0: out.append(None); continue
            me = bpy.data.meshes.new('b'); me.from_pydata(verts.tolist(), [], quads.tolist()); ob = bpy.data.objects.new('b', me); bpy.context.scene.collection.objects.link(ob)
            m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, want / (2 * len(quads))); m.use_symmetry = False
            ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); ev.calc_loop_triangles()
            p = np.array([v.co[:] for v in ev.vertices]); t = np.array([x.vertices[:] for x in ev.loop_triangles]); bpy.data.objects.remove(ob); out.append(self.dress(p, t, step))
        return out

    def dress(self, p, t, step):
        d = np.stack([self.one(q, p) for q in self.parts], 1); s = max(self.soft, .01); w = np.exp(-np.clip(d - d.min(1, keepdims=True), 0, None) / (s * .55)); bones = np.array([q[5] for q in self.parts]); many = bones.max() + 1
        bw = np.zeros((len(p), many)); np.add.at(bw.T, bones, w.T); two = np.argsort(-bw, 1)[:, :2] if many > 1 else np.zeros((len(p), 2), int); a = bw[np.arange(len(p)), two[:, 0]]; b = bw[np.arange(len(p)), two[:, 1]]
        cw = np.exp(-np.clip(d - d.min(1, keepdims=True), 0, None) / .006); cw /= cw.sum(1, keepdims=True); colour = cw @ np.stack([q[6] for q in self.parts]); flag = np.array([q[7] for q in self.parts])[d.argmin(1)]
        n = self.normal(p, step * .5); ao = np.ones(len(p))
        for h in (.5, 1.2, 2.6):
            r = h * self.size(); ao *= np.clip(.35 + .65 * self.field(p + n * r) / r, .3, 1)
        return dict(p=p, n=n, t=t, c=colour, ao=np.clip(ao, .25, 1), b=two, w=a / np.maximum(a + b, 1e-9), f=flag)

    def size(self): return .12 * float(np.median([np.max(q[2]) for q in self.parts])) * 3


class Parts:
    """Things laid by hand: every call adds vertices of one bone, colour and flag."""
    def __init__(self): self.m = []

    def raw(self, p, t, bone, colour, flag='matte', n=None, ao=1., split=True):
        p = np.array(p, float); t = np.array(t, int); c = srgb(colour) if isinstance(colour, str) else np.array(colour, float)
        if split and n is None: # hard edges: every triangle has its own corners
            c = c[t.ravel()] if c.ndim > 1 else c; p = p[t.ravel()]; t = np.arange(len(p)).reshape(-1, 3)
            fn = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12); n = np.repeat(fn, 3, 0)
        elif n is None:
            n = np.zeros_like(p); fn = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
            for i in range(3): np.add.at(n, t[:, i], fn)
            n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
        k = len(p); c = np.broadcast_to(c, (k, 3)).copy() if c.ndim == 1 else c; bones = np.broadcast_to(np.array(bone if np.ndim(bone) else [bone, bone]), (k, 2)).copy() if np.ndim(bone) < 2 else np.array(bone)
        self.m.append(dict(p=p, n=np.array(n, float), t=t, c=c, ao=np.broadcast_to(np.array(ao, float), (k,)).copy(), b=bones, w=np.ones(k), f=np.full(k, FLAGS[flag]))); return self

    def box(self, at, size, bone, colour, flag='matte', turn=None, taper=(1, 1)):
        s = np.array(size, float) / 2; c = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], float); k = np.where(c[:, 1:2] > 0, 1, 0); c[:, [0, 2]] *= 1 + k * (np.array(taper) - 1); p = c * s
        if turn is not None: p = p @ rot(*turn).T
        q = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
        return self.raw(p + np.array(at, float), [t for a, b, c_, d in q for t in ((a, b, c_), (a, c_, d))], bone, colour, flag)

    def tube(self, path, r, bone, colour, flag='matte', sides=6, caps=True):
        path = [np.array(p, float) for p in path]; r = [r] * len(path) if np.ndim(r) == 0 else r; rings = []; up = V(0, 1, .01)
        for i, p in enumerate(path):
            d = path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]; d = d / max(np.linalg.norm(d), 1e-9); a = np.cross(d, up if abs(d[1]) < .95 else V(1, 0, .01)); a /= np.linalg.norm(a); b = np.cross(d, a)
            rings.append([p + r[i] * (math.cos(q) * a + math.sin(q) * b) for q in np.arange(sides) * 2 * math.pi / sides])
        return self.loft(rings, bone, colour, flag, closed=True, caps=caps)

    def loft(self, rings, bone, colour, flag='matte', closed=False, caps=False, smooth=True, flip=False):
        m = len(rings[0]); p = np.array(rings, float).reshape(-1, 3); t = []; e = m if closed else m - 1
        for i in range(len(rings) - 1):
            for j in range(e):
                a, b, c, d = i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j; t += [(a, b, c), (a, c, d)]
        if flip: t = [x[::-1] for x in t]
        col = colour; self.raw(p, t, bone, col, flag, split=not smooth)
        if caps:
            for i, ring in ((0, rings[0]), (len(rings) - 1, rings[-1])):
                f = [(0, j + 1, j) if (i == 0) != flip else (0, j, j + 1) for j in range(1, m - 1)]; self.raw(ring, f, bone, colour if isinstance(colour, str) or np.ndim(colour) == 1 else colour[i * m], flag)
        return self

    def lathe(self, profile, bone, colour, flag='matte', sides=16, at=(0, 0, 0), axis='y'):
        rings = [];
        for r, y in profile:
            ring = [V(r * math.cos(a), y, r * math.sin(a)) for a in np.arange(sides) * 2 * math.pi / sides]
            if axis == 'z': ring = [V(q[0], q[2], q[1]) for q in ring]
            rings.append([q + np.array(at, float) for q in ring])
        return self.loft(rings, bone, colour, flag, closed=True, flip=axis == 'y')

    def sheet(self, grid, bone, colour, flag='matte', shade=None):
        """A cloth or a wing: rows of points; seen from both sides."""
        return self.loft(grid, bone, colour, flag)

    def done(self): return join(self.m)


def rot(x=0, y=0, z=0):
    cx, sx, cy, sy, cz, sz = math.cos(x), math.sin(x), math.cos(y), math.sin(y), math.cos(z), math.sin(z)
    return np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])


def join(ms):
    ms = [m for m in ms if m is not None and len(m['p'])]; out = {k: np.concatenate([m[k] for m in ms]) for k in ('p', 'n', 'c', 'ao', 'b', 'w', 'f')}; at = 0; t = []
    for m in ms: t.append(m['t'] + at); at += len(m['p'])
    out['t'] = np.concatenate(t); return out


def film(bones, clips):
    """bones: [(parent, pivot)], clips: {name: (frames, pose(phase) -> {bone: (rx, ry, rz[, tx, ty, tz])})}. Rows of 3x4 matrices: clip after clip, frame after frame."""
    rows, table = [], {}
    for name, (n, pose) in clips.items():
        table[name] = [len(rows), n]
        for f in range(n):
            P, world = pose(f / n), []; row = []
            for i, (up, at) in enumerate(bones):
                r = P.get(i, (0, 0, 0)); M = np.eye(4); M[:3, :3] = rot(*r[:3]); at = np.array(at, float); M[:3, 3] = at - M[:3, :3] @ at + (np.array(r[3:6]) if len(r) > 3 else 0); W = M if up < 0 else world[up] @ M; world.append(W); row.append(W[:3])
            rows.append(np.array(row))
    return np.array(rows), table


def save(folder, name, levels, bones, clips, **more):
    levels = [join(l) if isinstance(l, list) else l for l in levels]; size = max(np.abs(l['p']).max() for l in levels) * 1.0001; rows, table = film(bones, clips); vb, ib, at, first, info = [], [], 0, 0, []
    for l in levels:
        k = len(l['p']); a = np.zeros(k, dtype=[('p', '<i2', 4), ('n', 'i1', 4), ('c', 'u1', 4), ('b', 'u1', 4)]); a['p'][:, :3] = np.round(l['p'] / size * 32767); a['n'][:, :3] = np.round(np.clip(l['n'], -1, 1) * 127); a['n'][:, 3] = l['f']
        a['c'][:, :3] = np.round(np.sqrt(np.clip(l['c'], 0, 1)) * 255); a['c'][:, 3] = np.round(np.clip(l['ao'], 0, 1) * 255); a['b'][:, :2] = l['b']; a['b'][:, 2] = np.round(np.clip(l['w'], 0, 1) * 255)
        vb.append(a.tobytes()); ib.append((l['t'] + at).astype('<u2').tobytes()); info.append([first, len(l['t']) * 3]); at += k; first += len(l['t']) * 3
    assert at < 65536, name; rf = rows.astype('<f4'); head = json.dumps(dict(name=name, size=size, verts=at, index=first, levels=info, bones=len(bones), rows=len(rows), clips=table, **more)).encode(); head += b' ' * (-(len(head) + 4) % 4); ibs = b''.join(ib); ibs += b'\0' * (-len(ibs) % 4)
    with open(f'{folder}/{name}.bin', 'wb') as f: f.write(struct.pack('<I', len(head)) + head + b''.join(vb) + ibs + rf.tobytes())
    print('LIFE', name, 'tris', [i[1] // 3 for i in info], 'verts', at, 'size %.2f' % size, 'rows', len(rows), 'bytes', 4 + len(head) + at * 20 + len(ibs) + rf.nbytes)
