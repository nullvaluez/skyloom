"""Every aircraft of the hangar from above, at one true scale, as SVG paths in metres (x right, y toward the tail, 0 at the middle).
  node art/finish/screens/trace-silhouettes.mjs   prepares the list of models and calls this."""
import json, math, struct, sys
import numpy as np

SRC, OUT = sys.argv[1:3]
PX = 24  # raster cells a metre, fewer for the large ones


def triangles(file):
    """All triangles of a plain GLB, in its own axes."""
    raw = open(file, 'rb').read()
    n = struct.unpack('<I', raw[12:16])[0]
    j, blob = json.loads(raw[20:20 + n]), raw[28 + n:]
    kind = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
    wide = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4)

    def read(i):
        ac = j['accessors'][i]
        v = j['bufferViews'][ac['bufferView']]
        t = np.dtype(kind[ac['componentType']])
        k = wide[ac['type']]
        step = v.get('byteStride', t.itemsize * k)
        at = v.get('byteOffset', 0) + ac.get('byteOffset', 0)
        r = np.ndarray((ac['count'], k), t, blob, at, (step, t.itemsize)).astype(float)
        return r / np.iinfo(t).max if ac.get('normalized') else r

    out = []

    def walk(i, up):
        node = j['nodes'][i]
        if 'matrix' in node:
            m = np.array(node['matrix'], float).reshape(4, 4).T
        else:
            x, y, z, w = node.get('rotation', (0, 0, 0, 1))
            r = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
            m = np.eye(4)
            m[:3, :3] = r * np.array(node.get('scale', (1, 1, 1)))
            m[:3, 3] = node.get('translation', (0, 0, 0))
        m = up @ m
        for prim in j['meshes'][node['mesh']]['primitives'] if 'mesh' in node else []:
            v = read(prim['attributes']['POSITION']) @ m[:3, :3].T + m[:3, 3]
            ix = read(prim['indices']).astype(int).ravel() if 'indices' in prim else np.arange(len(v))
            out.append(v[ix].reshape(-1, 3, 3))
        for c in node.get('children', []):
            walk(c, m)

    for i in j['scenes'][j.get('scene', 0)]['nodes']:
        walk(i, np.eye(4))
    return np.concatenate(out)


out = {}
for a in json.load(open(SRC, encoding='utf8')):
    t = triangles(a['file'])
    # The game turns the model by yaw about y until the nose is -z.
    c, s = math.cos(a['yaw']), math.sin(a['yaw'])
    x, z = t[:, :, 0], t[:, :, 2]
    p = np.stack([c * x + s * z, -s * x + c * z], 2)
    lo, hi = p.min((0, 1)), p.max((0, 1))
    p = (p - (lo + hi) / 2) * a['length'] / (hi - lo)[1]
    size = p.max((0, 1))
    k = min(PX, 900 / (2 * size.max()))
    W, H = (np.ceil(size * k).astype(int) + 12) * 2
    g = np.zeros((H, W), bool)
    q = p * k + (W / 2, H / 2)
    for v in q:
        x0, y0 = np.floor(v.min(0)).astype(int)
        x1, y1 = np.ceil(v.max(0)).astype(int) + 1
        yy, xx = np.mgrid[y0:y1, x0:x1] + .5
        e = [(v[(i + 1) % 3][0] - v[i][0]) * (yy - v[i][1]) - (v[(i + 1) % 3][1] - v[i][1]) * (xx - v[i][0]) for i in range(3)]
        g[y0:y1, x0:x1] |= ((e[0] >= -.6) & (e[1] >= -.6) & (e[2] >= -.6)) | ((e[0] <= .6) & (e[1] <= .6) & (e[2] <= .6))
    g |= g[:, ::-1]  # both halves alike
    grow = lambda b: b | np.roll(b, 1, 0) | np.roll(b, -1, 0) | np.roll(b, 1, 1) | np.roll(b, -1, 1)
    for _ in range(max(2, round(.22 * k))):  # hinge lines and gaps between panels are not part of a silhouette
        g = grow(g)
    for _ in range(max(2, round(.22 * k))):
        g = ~grow(~g)
    # Walk the border: the outline between cells, left side filled.
    edges = {}
    for y, x_ in zip(*np.nonzero(g)):
        for (dx, dy, p0, p1) in ((0, -1, (0, 0), (1, 0)), (1, 0, (1, 0), (1, 1)), (0, 1, (1, 1), (0, 1)), (-1, 0, (0, 1), (0, 0))):
            if not g[y + dy, x_ + dx]:
                edges.setdefault((x_ + p0[0], y + p0[1]), []).append((x_ + p1[0], y + p1[1]))
    loops = []
    while edges:
        start = next(iter(edges))
        loop, at = [start], start
        while True:
            nxt = edges[at].pop()
            if not edges[at]:
                del edges[at]
            if nxt == start:
                break
            loop.append(nxt)
            at = nxt
        loops.append(np.array(loop, float))

    def thin(pts, tol):
        if len(pts) < 3:
            return pts
        d = pts[-1] - pts[0]
        n = np.hypot(*d)
        off = np.abs(d[0] * (pts[:, 1] - pts[0][1]) - d[1] * (pts[:, 0] - pts[0][0])) / n if n > 1e-9 else np.hypot(*(pts - pts[0]).T)
        i = int(off.argmax())
        return np.vstack([thin(pts[:i + 1], tol)[:-1], thin(pts[i:], tol)]) if off[i] > tol else pts[[0, -1]]

    sys.setrecursionlimit(9000)
    path = ''
    for loop in loops:
        area = abs(np.sum(loop[:, 0] * np.roll(loop[:, 1], -1) - loop[:, 1] * np.roll(loop[:, 0], -1))) / 2 / k ** 2
        if area < .05:
            continue
        far = int(np.hypot(*(loop - loop[0]).T).argmax())
        pts = np.vstack([thin(loop[:far + 1], .9)[:-1], thin(np.vstack([loop[far:], loop[:1]]), .9)[:-1]])
        m = (pts - (W / 2, H / 2)) / k
        path += 'M' + 'L'.join(f'{u:.2f} {w:.2f}'.replace('-0.00', '0.00') for u, w in m) + 'Z'
    out[a['id']] = dict(w=round(2 * size[0], 2), l=round(2 * size[1], 2), d=path)
    print('TRACED', a['id'], out[a['id']]['w'], 'x', out[a['id']]['l'], 'm', len(path), 'characters')
json.dump(out, open(OUT, 'w'), separators=(',', ':'))
