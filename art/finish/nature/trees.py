"""NATURE: turns grown trees (grow.py) into meshes with their light worked out, three levels each.

  python trees.py <work dir> [form ...]     with names: only these, the others as they were

Light: the leaves fill a grid of half metre cells. From every vertex 96 rays measure what gets through
from each side, and the answer is kept as the mean s over all sides and the direction that is most open:
light from w arrives as s + 2.7 * s * (1 - s) * dot(open, w), which is exact for a free leaf and for the
heart, and close for a leaf on a wall of leaves. So a crown has a bright side, a dark side and a dark heart.

trees.bin  for every form and level, one after the other: position int16 x4 (x and z in crown radii / 1.3,
           y in heights / 1.3, w sway), uv uint16 x2, open uint8 x4 (direction, s), kind uint8 x4
           (leaf, tone, phase, 0), then the index uint16, each padded to 4 bytes
trees.json where each of them starts, and the measures of every form
"""
import json, os, sys, time
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import grow
from sprays import CELLS

work = sys.argv[1]
cells = json.load(open(os.path.join(work, 'cells.json')))
order = [c[0] for c in CELLS]
BARK = {'oak': 0, 'birch': 1, 'pine': 2, 'smooth': 3}
REACH = 1.22
CARDS = (10 ** 9, 176, 84)  # sprays a level may keep
RNG = np.random.default_rng(3)


def sphere(n):
    i = np.arange(n) + .5
    y = 1 - 2 * i / n
    r = np.sqrt(1 - y * y)
    a = i * np.pi * (3 - np.sqrt(5))
    return np.stack([r * np.cos(a), y, r * np.sin(a)], 1)


DIRS = sphere(96)


class Light:
    """How much a crown lets through."""
    def __init__(self, sprays, size=.5):
        q = np.array([s['p'] + s['d'] * s['s'] * .5 for s in sprays]) if sprays else np.zeros((1, 3))
        self.size = size = max(.12, min(.5, np.ptp(q, 0).max() / 12))
        self.lo = q.min(0) - 2 * size - 1.2
        n = np.ceil((q.max(0) + 2 * size + 1.2 - self.lo) / size).astype(int)
        self.d = np.zeros(n)
        for s in sprays:
            side = np.cross(s['d'], s['f'])
            half = np.array(cells[s['cell']]['half'])
            for v in np.linspace(.12, .95, 7):
                w = np.interp(v, [0, .25, .5, .75, 1], half) * s['s'] * .5 * s['wide']
                for u in (-.75, -.25, .25, .75):
                    p = s['p'] + s['d'] * s['s'] * v + side * u * w + [0, -s['droop'] * s['s'] * v * v, 0]
                    i = tuple(np.clip(((p - self.lo) / size).astype(int), 0, n - 1))
                    self.d[i] += cells[s['cell']]['cover'] * 1.25 * s['s'] ** 2 * s['wide'] / 28 / size ** 3
        # half the leaf area faces any ray; leaves in clumps hide one another
        self.k = .5 * .62 * self.d * size

    def through(self, p):
        p = np.atleast_2d(p)
        tau = np.zeros((len(p), len(DIRS)))
        n = np.array(self.d.shape)
        for step in range(int(n.max() * 1.8)):
            q = p[:, None] + DIRS[None] * self.size * (step + .8)
            i = ((q - self.lo) / self.size).astype(int)
            ok = ((i >= 0) & (i < n)).all(-1)
            if not ok.any():
                break
            i = np.clip(i, 0, n - 1)
            tau += np.where(ok, self.k[i[..., 0], i[..., 1], i[..., 2]], 0)
        return np.exp(-tau)

    def fit(self, p):
        T = self.through(p)
        b = T @ DIRS
        return b / np.maximum(1e-6, np.linalg.norm(b, axis=1, keepdims=True)), T.mean(1)


class Mesh:
    def __init__(self):
        self.p, self.uv, self.n, self.kind, self.i, self.count = [], [], [], [], [], 0

    def add(self, p, uv, kind, tris, n=None):
        self.p.append(p)
        self.uv.append(uv)
        self.n.append(np.zeros_like(p) if n is None else n)
        self.kind.append(kind)
        self.i.append(np.asarray(tris) + self.count)
        self.count += len(p)

    def card(self, s, rows, tone, phase):
        c = cells[s['cell']]
        side = np.cross(s['d'], s['f'])
        v = np.linspace(0, c['top'], rows)
        w = np.interp(v, [0, .25, .5, .75, 1], c['half'])
        if rows == 2:
            w[:] = max(c['half'][1:4]), max(c['half'][2:])
        mid = s['p'][None] + s['d'][None] * (v * s['s'])[:, None]
        mid[:, 1] -= s['droop'] * s['s'] * v ** 2
        p = np.stack([mid - side * (w * s['s'] * .5 * s['wide'])[:, None], mid + side * (w * s['s'] * .5 * s['wide'])[:, None]], 1).reshape(-1, 3)
        x, y = c['cell'] % 4, c['cell'] // 4
        uv = np.stack([np.stack([(x + .5 - w * .5) / 4, (y + 1 - v) / 4], 1), np.stack([(x + .5 + w * .5) / 4, (y + 1 - v) / 4], 1)], 1).reshape(-1, 2)
        kind = np.stack([np.ones(len(p)), np.full(len(p), tone), np.full(len(p), phase), .35 + .65 * np.repeat(v, 2)], 1)
        t = [q for r in range(rows - 1) for q in ((r * 2, r * 2 + 1, r * 2 + 3), (r * 2, r * 2 + 3, r * 2 + 2))]
        self.add(p, uv, kind, t)

    def tube(self, pts, rad, sides, bark, step=1):
        keep = np.unique(np.r_[np.arange(0, len(pts), step), len(pts) - 1])
        pts, rad = pts[keep], rad[keep]
        d = np.gradient(pts, axis=0)
        d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9
        ref = np.array([0, 0, 1.]) if abs(d[0][1]) > .7 else np.array([0, 1., 0])
        a = np.cross(d, ref)
        a /= np.linalg.norm(a, axis=1, keepdims=True) + 1e-9
        b = np.cross(d, a)
        t = np.arange(sides + 1) / sides
        n = np.cos(t * 2 * np.pi)[None, :, None] * a[:, None] + np.sin(t * 2 * np.pi)[None, :, None] * b[:, None]
        p = pts[:, None] + n * rad[:, None, None]
        u = (2 + (BARK[bark] + .05 + .90 * t) / 4) / 4
        v = (3 + np.where(np.arange(len(pts)) % 2, .02, .98)) / 4
        uv = np.stack(np.broadcast_arrays(u[None], v[:, None]), -1).reshape(-1, 2)
        kind = np.zeros((p.shape[0] * p.shape[1], 4))
        kind[:, 1] = .5
        tri = [q for r in range(len(pts) - 1) for k in range(sides) for q in ((r * (sides + 1) + k, (r + 1) * (sides + 1) + k, r * (sides + 1) + k + 1), (r * (sides + 1) + k + 1, (r + 1) * (sides + 1) + k, (r + 1) * (sides + 1) + k + 1))]
        self.add(p.reshape(-1, 3), uv, kind, tri, n.reshape(-1, 3))


def gather(sprays, most, seed=1):
    """Fewer, larger sprays with the same leaf area, each in the middle of the ones it stands for."""
    if len(sprays) <= most:
        return sprays
    hung = [s for s in sprays if s['inner']]
    if hung and len(hung) < len(sprays):  # fronds that lie and fronds that hang stay apart
        n = max(8, round(most * len(hung) / len(sprays)))
        return gather([s for s in sprays if not s['inner']], most - n, seed) + gather(hung, n, seed)
    rng = np.random.default_rng(seed)
    q = np.array([np.r_[s['p'] + s['d'] * s['s'] * .5, s['d'] * s['s'] * .6] for s in sprays])
    c = q[rng.choice(len(q), most, False)]
    for _ in range(12):
        k = ((q[:, None] - c[None]) ** 2).sum(-1).argmin(1)
        c = np.array([q[k == j].mean(0) if (k == j).any() else q[rng.integers(len(q))] for j in range(most)])
    out = []
    for j in range(most):
        mine = [s for s, m in zip(sprays, k) if m == j]
        if not mine:
            continue
        d = grow.unit(sum(s['d'] * s['s'] for s in mine))
        f = sum(s['f'] for s in mine)
        f = f - d * (f @ d)
        f = grow.unit(f) if np.linalg.norm(f) > .1 else grow.unit(np.cross(d, [.3, .2, 1]))
        size = np.sqrt(sum(s['s'] ** 2 for s in mine)) * (.98 if len(mine) < 3 else .90)
        mid = np.mean([s['p'] + s['d'] * s['s'] * .5 for s in mine], 0)
        out.append({**mine[0], 'p': mid - d * size * .5, 'd': d, 'f': f, 's': size, 'droop': float(np.mean([s['droop'] for s in mine])), 'wide': float(np.mean([s['wide'] for s in mine]))})
    return out


def build(name, tree):
    leafy = not name.endswith('-bare') and name != 'snag'
    light = Light(tree.sprays)
    levels = []
    for level in range(3):
        m = Mesh()
        for s in gather(tree.sprays, CARDS[level]):
            m.card(s, 3 if level < 2 else 2, RNG.uniform(.38, .62), RNG.uniform(0, 1))
        for pts, rad, depth in tree.limbs:
            if level == 0:
                sides, step, on = (8, 5, 3)[depth], (1, 1, 2)[depth], depth < 2 or not leafy
            elif level == 1:
                sides, step, on = (5, 3, 3)[depth], (2, 3, 4)[depth], depth < 2
            else:
                sides, step, on = (4, 3, 3)[depth], (5, 4, 4)[depth], depth == 0 or depth == 1 and not leafy  # a bare crown is its limbs
            if on and (depth == 0 or np.linalg.norm(pts[-1] - pts[0]) > (0, 1.3, 2.6)[level]):
                m.tube(pts, rad, sides, tree.bark, step)
        p, uv, n, kind = np.concatenate(m.p), np.concatenate(m.uv), np.concatenate(m.n), np.concatenate(m.kind)
        d, s = light.fit(p)
        wood = np.linalg.norm(n, axis=1) > .5
        d[wood] = n[wood] * .85 + d[wood] * .35
        d /= np.maximum(1e-6, np.linalg.norm(d, axis=1, keepdims=True))
        levels.append((p, uv, d, s, kind, np.concatenate(m.i)))
    # the measures: a crown radius is where the outermost corners are 1.22 radii out
    leaf = levels[0][4][:, 0] > .5
    p = levels[0][0][leaf] if leaf.any() else levels[0][0]
    r, h = float(np.quantile(np.hypot(p[:, 0], p[:, 2]), .995)) / REACH, float(levels[0][0][:, 1].max())
    low = float(np.quantile(p[:, 1], .03)) / h
    return levels, r, h, low


out, blob, forms = [], bytearray(), {}


def put(a):
    at = len(blob)
    blob.extend(a.tobytes())
    while len(blob) % 4:
        blob.append(0)
    return at


def as_before(name):
    """The rows and bytes of a form from the last run."""
    rows = []
    for n, m, a, b, c, e, i in old['forms'][name]['levels']:
        rows.append([n, m] + [put(np.frombuffer(raw, 'u1', size, at)) for at, size in ((a, n * 8), (b, n * 4), (c, n * 4), (e, n * 4), (i, m * 2))])
    forms[name] = {**old['forms'][name], 'levels': rows}


t0 = time.time()
only = sys.argv[2:]
if only:
    old, raw = json.load(open(os.path.join(work, 'out', 'trees.json'))), open(os.path.join(work, 'out', 'trees.bin'), 'rb').read()
for name, tree in grow.species().items():
    if only and name not in only and name in old['forms']:
        as_before(name)
        continue
    levels, r, h, low = build(name, tree)
    rows = []
    for p, uv, d, s, kind, idx in levels:
        q = np.c_[p[:, 0] / r, p[:, 1] / h, p[:, 2] / r, np.clip(p[:, 1] / h, 0, 1) ** 2 * (.3 + .7 * kind[:, 0] * kind[:, 3])] / 1.3
        a = put((np.clip(q, -1, 1) * 32767).round().astype('<i2'))
        b = put((np.clip(uv, 0, 1) * 65535).round().astype('<u2'))
        c = put((np.c_[d * .5 + .5, s] * 255).round().astype('u1'))
        e = put((np.clip(np.c_[kind[:, 0], kind[:, 1], kind[:, 2], np.zeros(len(p))], 0, 1) * 255).round().astype('u1'))
        assert len(p) < 65536
        i = put(idx.reshape(-1).astype('<u2'))
        rows.append([len(p), int(idx.size), a, b, c, e, i])
    forms[name] = {'r': round(r, 2), 'h': round(h, 2), 'low': round(low, 3), 'levels': rows}
    print(f"[trees] {name:11s} r {r:4.1f} h {h:4.1f} low {low:.2f}  triangles {[x[1] // 3 for x in rows]}  open {np.mean(levels[0][3]):.2f}", flush=True)
os.makedirs(os.path.join(work, 'out'), exist_ok=True)
open(os.path.join(work, 'out', 'trees.bin'), 'wb').write(blob)
json.dump({'forms': forms, 'bytes': len(blob)}, open(os.path.join(work, 'out', 'trees.json'), 'w'), separators=(',', ':'))
print(f'[trees] {len(blob) / 1e6:.2f} MB in {time.time() - t0:.0f} s')
