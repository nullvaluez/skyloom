"""A fighter pilot below the chin: flying suit, G-suit, vest, harness, hoses. The cloth falls by itself (cloth.py); what is worn over it is laid on to it."""
from parts import *
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
import cloth

mix = lambda a, b, t: np.array(a, float) * (1 - t) + np.array(b, float) * t


def out(V):
    """the way out of a tube of cloth at every point of its grid"""
    a = np.gradient(np.concatenate([V[:, -1:], V, V[:, :1]], 1), axis=1)[:, 1:-1]; n = cloth.unit(np.cross(np.gradient(V, axis=0), a)); mid = V.mean(1, keepdims=True); return n if np.sum(n * (V - mid)) > 0 else -n


def taut(V, n):
    """drawn tight: what lies over folds does not follow them"""
    for _ in range(n): W = np.concatenate([V[:1], V, V[-1:]]); V = .5 * V + .125 * (W[:-2] + W[2:] + np.roll(V, 1, 1) + np.roll(V, -1, 1))
    return V


def facing(V, i, d):
    """the column of ring i that looks most along d"""
    return int(np.argmax(out(V)[i] @ cloth.unit(np.array(d, float))))


def spot(V, N, s, a):
    """a place on the grid, s 0..1 along and a in turns round, with the way out"""
    ns, na = V.shape[:2]; x = min(max(s, 0), 1) * (ns - 1); i = min(int(x), ns - 2); f = x - i; y = (a % 1) * na; j = int(y) % na; g = y - int(y); k = (j + 1) % na; w = ((1 - f) * (1 - g), (1 - f) * g, f * (1 - g), f * g); at = lambda M: sum(c * M[p, q] for c, (p, q) in zip(w, ((i, j), (i, k), (i + 1, j), (i + 1, k))))
    return at(V), cloth.unit(at(N))


def sewing(K, P, N, pitch=.0062, w=.0011, mat='trim'):
    """thread along P on a surface that looks along N: a flat stitch each, two triangles"""
    P, N = np.array(P, float), np.array(N, float); d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); n = max(1, round(d[-1] / pitch)); at = lambda M, s: np.array([np.interp(s, d, M[:, i]) for i in range(3)]); bm = bmesh.new()
    for i in range(n):
        a, b, u = at(P, (i + .15) * d[-1] / n), at(P, (i + .85) * d[-1] / n), cloth.unit(at(N, (i + .5) * d[-1] / n)); x = cloth.unit(np.cross(b - a, u)) * w / 2; q = [bm.verts.new(v + u * .0006) for v in (a - x, a + x, b + x, b - x)]; f = bm.faces.new(q); f.normal_update()
        if f.normal.dot(Vector(u)) < 0: f.normal_flip()
    k = K.frame((0, 0, 0)); k.M = Matrix(); k.add(bm, mat, wear=0)


class Worn:
    """all the cloth straps may lie on"""
    def __init__(self): self.trees = []

    def add(self, V): ns, na = V.shape[:2]; self.trees.append(BVHTree.FromPolygons(V.reshape(-1, 3).tolist(), [(i * na + j, i * na + (j + 1) % na, (i + 1) * na + (j + 1) % na, (i + 1) * na + j) for i in range(ns - 1) for j in range(na)])); return V

    def hit(self, p, d, back=.16):
        """the first cloth on the way through p along d, and the way out of it"""
        p, d = Vector(p), Vector(d).normalized(); best = None
        for t in self.trees:
            q, n, _, far = t.ray_cast(p - d * back, d, back * 2)
            if q and (best is None or far < best[2]): best = (q, n if n.dot(d) < 0 else -n, far)
        return best[:2] if best else (p, -d)


def sewn(K, V, mat, tris, rgb=None, part=0, bend=None, wear=.12, smooth=1):
    """a simulated tube as a piece of the cabin: its folds keep their triangles, its flat parts give theirs away"""
    V = taut(V, smooth); ns, na = V.shape[:2]; o = cloth.grid_mesh('g', V); me = o.data; L = np.linalg.norm(np.diff(V.mean(1), axis=0), axis=1).sum(); C = np.linalg.norm(np.diff(np.concatenate([V, V[:, :1]], 1), axis=1), axis=2).sum(1).mean(); lay = me.uv_layers.new(name='u'); uv = []
    for i in range(ns - 1):
        for j in range(na): uv += [(j / na * C, i / (ns - 1) * L), ((j + 1) / na * C, i / (ns - 1) * L), ((j + 1) / na * C, (i + 1) / (ns - 1) * L), (j / na * C, (i + 1) / (ns - 1) * L)]
    lay.data.foreach_set('uv', np.array(uv, np.float32).ravel()); s = o.modifiers.new('s', 'SUBSURF'); s.levels = 1; shot = lambda: bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); fine = shot(); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, tris / ((ns - 1) * na * 8)); m2 = shot(); bpy.data.objects.remove(o)
    tree = KDTree(len(fine.vertices)); [tree.insert(v.co, i) for i, v in enumerate(fine.vertices)]; tree.balance(); bm = bmesh.new(); bm.from_mesh(m2); bm.normal_update(); mid = lambda f: V[min(ns - 1, int(round(f.loops[0][bm.loops.layers.uv.active].uv[1] / L * (ns - 1))))].mean(0)
    if sum(f.normal.dot(f.calc_center_median() - Vector(mid(f))) for f in list(bm.faces)[::7]) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.verts.index_update(); t = np.zeros(len(bm.verts)); u = bm.loops.layers.uv.active
    for f in bm.faces:
        for l in f.loops: t[l.vert.index] = l[u].uv[1] / L
    near = [(v.normal, [(fine.vertices[i].normal, d) for _, i, d in tree.find_n(v.co, 4)]) for v in bm.verts]; nrm = [sum((f * ((1 if f.dot(n) > 0 else -1) / (d + 1e-4)) for f, d in fs), Vector()).normalized()[:] for n, fs in near]
    k = K.frame((0, 0, 0)); k.M = Matrix(); k.part = part; k.add(bm, mat, wear=wear); p = K.pieces[-1]; p['nrm'] = np.array(nrm)      # the light on the folds is that of the fine mesh
    if rgb is not None: p['rgb'] = np.tile(rgb, (len(p['V']), 1))
    if bend: p['bend'] = np.array([bend(x) for x in t])
    return V


def ribbon(K, Q, N, w, t, mat, rgb=None, thread=None, wear=.3):
    """flat webbing whose middle runs along Q with its face towards N"""
    Q, N = np.array(Q, float), cloth.unit(np.array(N, float)); T = cloth.unit(np.gradient(Q, axis=0)); X = cloth.unit(np.cross(T, N)); Y = np.cross(X, T); prof = [(-w / 2, -t / 2), (-w / 2 + t * .35, t / 2), (w / 2 - t * .35, t / 2), (w / 2, -t / 2)]; k = K.frame((0, 0, 0)); k.M = Matrix()
    k.loft(mat, [[tuple(q + x * a + y * b) for a, b in prof] for q, x, y in zip(Q, X, Y)], True, caps=True, wear=wear)
    if rgb is not None: K.pieces[-1]['rgb'] = np.tile(rgb, (len(K.pieces[-1]['V']), 1))
    if thread: [sewing(K, Q + X * (q * w * .39) + Y * (t / 2), Y, mat=thread) for q in (-1, 1)]
    return Q, X, Y


def lay(K, worn, path, d, w=.044, t=.0026, mat='webbing', n=56, stiff=14, lift=.0022, **kw):
    """webbing laid over the cloth: it follows it, but it bridges the folds. d: the way it is pressed, one or a function of 0..1"""
    P = bez(path, n); at = d if callable(d) else (lambda s: d); H = [worn.hit(p, at(i / (len(P) - 1))) for i, p in enumerate(P)]; A = np.array([h[0][:] for h in H]); N = cloth.unit(np.array([h[1][:] for h in H])); Q = A.copy()
    for _ in range(stiff): Q[1:-1] = .5 * Q[1:-1] + .25 * (Q[:-2] + Q[2:]); N[1:-1] = cloth.unit(.5 * N[1:-1] + .25 * (N[:-2] + N[2:])); Q += N * np.maximum(0, np.sum((A - Q) * N, 1, keepdims=True))
    return ribbon(K, Q + N * (lift + t / 2), N, w, t, mat, **kw)


def patch(K, V, s0, s1, a0, a1, lift, mat, rgb=None, n=(14, 12), corner=.22):
    """a pocket or a panel sewn on to a garment: rounded corners, a raised middle, thread round its rim"""
    N = out(taut(V, 4)); W = taut(V, 3); rows, ways = [], []; h = lambda x: min(1., (1 - abs(2 * x - 1)) * 5) ** .5
    for i in range(n[0] + 1):
        row, way = [], []
        for j in range(n[1] + 1):
            u, v = i / n[0], j / n[1]; x, y = 2 * u - 1, 2 * v - 1; e = 1 - corner; cx, cy = max(0, abs(x) - e) / corner, max(0, abs(y) - e) / corner; q = max(1., math.hypot(cx, cy)); x, y = (math.copysign(e + (abs(x) - e) / q, x) if cx else x), (math.copysign(e + (abs(y) - e) / q, y) if cy else y); p, nn = spot(W, N, s0 + (s1 - s0) * (x + 1) / 2, a0 + (a1 - a0) * (y + 1) / 2); row.append(tuple(p + nn * (.0012 + lift * h(u) * h(v)))); way.append(nn)
        rows.append(row); ways.append(way)
    k = K.frame((0, 0, 0)); k.M = Matrix(); k.loft(mat, rows, wear=.2)
    if rgb is not None: K.pieces[-1]['rgb'] = np.tile(rgb, (len(K.pieces[-1]['V']), 1))
    ring = [(1, j) for j in range(1, n[1])] + [(i, n[1] - 1) for i in range(1, n[0])] + [(n[0] - 1, j) for j in range(n[1] - 1, 0, -1)] + [(i, 1) for i in range(n[0] - 1, 0, -1)]; sewing(K, *([M[i][j] for i, j in ring] for M in (rows, ways)))


def zipper(K, Q, N, pull=.15):
    """black tape, a line of steel teeth, a tab"""
    Q, X, Y = ribbon(K, Q, N, .015, .0012, 'black'); ribbon(K, np.array(Q) + Y * .0010, N, .0042, .0014, 'steel', wear=.6); i = int(len(Q) * pull); k = facing_out(K, Q[i] + Y[i] * .004, Y[i], X[i]); k.box('steel', (0, 0, 0), (.0085, .010, .004), .0015, None, 2); k.box('steel', (0, -.014, .0006), (.0055, .020, .0016), .0012, None, 2)


def facing_out(K, at, n, x):
    """a frame at `at` whose z is the way out n and whose x runs along x as well as it can"""
    n, x = Vector(n).normalized(), Vector(x); x = (x - n * x.dot(n)).normalized(); return K.on(tuple(at), tuple(x), tuple(n.cross(x)))


def koch(K, at, x, n, w=.050):
    """the fitting that lets go of a strap: a frame, a sprung cover, a lever"""
    k = facing_out(K, at, n, x); buckle(k, w); k.box('steel', (0, -.026, .0050), (w * .86, .010, .010), .003, None, 3); return k


def arm(K, H, side, elbow, shoulder, worn, mat='suit', rgb=None, part=0):
    """one sleeve, from under the cuff to the shoulder"""
    w = lambda *p: np.array(H.M @ Vector((p[0] * .01 * side, p[1] * .01, p[2] * .01))); e, s = np.array(elbow, float), np.array(shoulder, float); P = [w(.1, -3.2, 0), w(.1, -7.6, -.2), mix(w(.1, -10, -.3), e, .46), e, mix(e, s, .5) + (.020 * side, 0, 0), s, s * .5 + (0, -.065, -.120)]
    V = cloth.drape(P, 3, body=(.028, .034, .040, .041, .045, .052, .058, .058), cloth=(.0365, .045, .051, .055, .060, .069, .076, .070), slack=1.13, twist=.8 * side); worn.add(V); follow = lambda t: 1 - min(1, max(0, (t - .10) / .34)) ** 1.5
    V = sewn(K, V, mat, 7600, rgb, part, follow)
    # the left upper arm has its pocket for pens, the right one the squadron's badge
    i = int(.70 * len(V)); a = facing(V, i, (-.75 * side, .25, .75)) / V.shape[1]; dark = tuple(c * .92 for c in rgb or MATERIALS[mat][0])
    if side < 0: patch(K, V, .60, .80, a - .11, a + .11, .0040, mat, dark); patch(K, V, .74, .81, a - .115, a + .115, .0065, mat, dark)
    else:
        W, N = taut(V, 8), out(taut(V, 8)); p, n = spot(W, N, .70, a); k = facing_out(K, Vector(p) + Vector(n) * .0060, n, tuple(np.array(V[i - 6].mean(0)) - V[i + 6].mean(0))); ring = lambda r, z: [(r * math.cos(t), r * math.sin(t), z) for t in np.linspace(0, 2 * math.pi, 48, endpoint=False)]
        k.loft('suit', [ring(.0405, -.0050), ring(.0405, .0008), ring(.0395, .0018), ring(.0365, .0018), ring(.0360, .0010)], True, sheet=False, wear=0); K.pieces[-1]['rgb'] = np.tile((.330, .200, .035), (len(K.pieces[-1]['V']), 1)); k.lathe('suit', (0, 0, 0), [(.0362, .0008), (0, .0011)], 48, wear=0); K.pieces[-1]['rgb'] = np.tile((.018, .034, .070), (len(K.pieces[-1]['V']), 1))
        k.loft('white', [[(x, y, .0016), (x * .55, y * .55 - .002, .0016)] for x, y in ((-.020, -.012), (0, .021), (.020, -.012))], wear=0); [k.text(c, (.0290 * math.cos(t), .0290 * math.sin(t), .0016), .0062, t - math.pi / 2, ink='print') for c, t in zip('SKYLOOM', np.linspace(R(138), R(42), 7))]; [k.text(c, (.0290 * math.cos(t), .0290 * math.sin(t), .0016), .0048, t + math.pi / 2, ink='print') for c, t in zip('FIRST FLIGHT', np.linspace(R(218), R(322), 12))]
    return V


def leg(K, q, worn, mat='suit', rgb=None, over=(.040, .044, .032)):
    """a trouser leg on the seat, and over the thigh the G-suit: laced where it faces up and out, zipped along the inner side"""
    P = [(q * .130, .815, -.722), (q * .136, .700, -.668), (q * .146, .560, -.607), (q * .150, .455, -.560), (q * .143, .300, -.566), (q * .126, .130, -.588), (q * .108, -.020, -.600), (q * .100, -.080, -.600)]
    V = cloth.drape(P, 3, body=(.044, .054, .060, .061, .068, .078, .086, .090), cloth=(.054, .066, .074, .076, .083, .094, .104, .108), slack=1.10, twist=.35 * q, more=((0, .12, -.745, .56, .62, .10),), pin=(.04, .96), rest=40); V = sewn(K, V, mat, 7000, rgb); worn.add(V)
    ns, na = V.shape[:2]; lo, hi = int(ns * .47), int(ns * .92); G = taut(V, 26); N = out(G); puff = .0072 + .0036 * np.sin(np.linspace(0, math.pi, hi - lo)) ** .5; g = G[lo:hi] + N[lo:hi] * puff[:, None, None]; Ng = N[lo:hi]; gap = 3; laced = facing(V, (lo + hi) // 2, (q * .52, 0, .86)); cols = [(laced + gap + j) % na for j in range(na - 2 * gap + 1)]; sheet, S = g[:, cols], Ng[:, cols]; m, c = sheet.shape[:2]; rim = lambda x: min(1., x * 10, (1 - x) * 10) ** .5
    k = K.frame((0, 0, 0)); k.M = Matrix(); k.loft('canvas', [[tuple(sheet[i, j] - S[i, j] * .0070 * (1 - rim(i / (m - 1)) * rim(j / (c - 1)))) for j in [*range(0, c - 1, 2), c - 1]] for i in [*range(0, m - 1, 2), m - 1]], wear=.3); K.pieces[-1]['rgb'] = np.tile(over, (len(K.pieces[-1]['V']), 1)); worn.add(g); off = lambda i, j, h=.0006: tuple(sheet[i, j] + S[i, j] * h)
    for j in (1, 6, c - 7, c - 2): sewing(K, sheet[2:m - 2, j], S[2:m - 2, j])
    for i in (1, m - 2): sewing(K, sheet[i, 1:c - 1], S[i, 1:c - 1])
    # one cord through eyelets down both edges, crossing from side to side over the cloth below
    idx = list(range(3, m - 3, 2)); left, right = [np.array(off(i, 3, .0012)) for i in idx], [np.array(off(i, c - 4, .0012)) for i in idx]
    for i, a, b in zip(idx, left, right): [k.lathe('steel', tuple(p), [(.0042, 0), (.0040, .0013), (.0023, .0011), (.0019, -.0004)], 10, tuple(S[i, j]), wear=.4) for p, j in ((a, 3), (b, c - 4))]
    for n, (a, b, a2, b2) in enumerate(zip(left, right, left[1:], right[1:])):
        up = S[idx[n], 3] + S[idx[n], c - 4]
        for p, r, h in ((a, b2, .0016), (b, a2, .0030)): mid = (p + r) / 2 + cloth.unit(up) * h; k.tube('webbing', bez([tuple(p), tuple(mid), tuple(r)], 8), .0014, 6, wear=0)
    # the zipper that closes it, and a pocket for the map on the left thigh
    j = facing(V, (lo + hi) // 2, (-q * .72, 0, .69)); Q, M_ = G[lo + 1:hi - 1, j] + N[lo + 1:hi - 1, j] * (puff[1:-1, None] + .0010), N[lo + 1:hi - 1, j]; zipper(K, Q, M_, .10)
    if q < 0: W = G + N * .0095; a = facing(V, int(ns * .70), (.02, 0, 1)) / na; dark = tuple(x * .90 for x in over); patch(K, W, .575, .800, a - .105, a + .105, .0055, 'canvas', dark, n=(18, 14)); O = out(W); row = [spot(W, O, .785, a + x) for x in np.linspace(-.085, .085, 22)]; zipper(K, [p + n * .0070 for p, n in row], [n for _, n in row], .12)
    return V


def board(K, worn):
    """the kneeboard with the flight's card, strapped to the right thigh, a pencil on it"""
    H = [worn.hit((.140 + x, .300 + y, -.46), (0, 0, -1)) for x in (-.05, 0, .05) for y in (-.07, 0, .07)]; n = Vector(np.mean([h[1][:] for h in H], 0)).normalized(); p = Vector(np.mean([h[0][:] for h in H], 0)); p += n * (max((h[0] - p).dot(n) for h in H) + .0050); B = facing_out(K, p, n, (1, .07, 0))
    B.box('panel', (0, 0, 0), (.142, .204, .005), .006, None, 3); B.box('paper', (.001, -.006, .0032), (.126, .178, .0012), .0005); B.box('alloy', (0, .094, .006), (.064, .014, .008), .003, None, 3); [B.box('black', (q * .069, y, .0034), (.006, .024, .004), .0015, None, 2) for q in (-1, 1) for y in (-.066, .058)]
    for y in (-.066, .058): a, b = B.M @ Vector((-.150, y, -.010)), B.M @ Vector((.150, y, -.010)); lay(K, worn, [tuple(a), tuple(a.lerp(b, .2)), tuple(a.lerp(b, .5)), tuple(a.lerp(b, .8)), tuple(b)], lambda s: (.9 * (1 - 2 * s), 0, -1), .024, .0018, stiff=8, lift=.001, n=40)
    for i, t in enumerate(('FLIGHT CARD', '1  FREQ      TWR 118.30', '2  FREQ      DEP 125.45', '3  ALT       AS CLEARED', '4  RIVER, THEN NORTH', '5  BRIDGE    TURN POINT', '6  HOME      BEFORE DARK')): B.text(t, (-.055, .071 - i * .0215, .0040), .0056 if i else .0066, 0, 'left', ink='printShade')
    B.tube('yellow', [(.054, -.085, .0062), (.051, .050, .0062)], .0027, 6); B.tube('black', [(.051, .050, .0062), (.0508, .061, .0062)], .0014, 6)


def flyer(K, hands, rgb=None):
    """hands: rows (hand frame, side, elbow, shoulder, part) of what crew() has put on stick and throttle"""
    worn = Worn(); [arm(K, H, side, e, s, worn, rgb=rgb, part=part) for H, side, e, s, part in hands]; lap = Worn(); [leg(K, q, lap, rgb=rgb) for q in (-1, 1)]; k = K.frame((0, 0, 0)); k.M = Matrix()
    # the trunk, sitting: one sees little of it, the head stands before it
    B = cloth.drape([(0, .150, -.690), (0, .040, -.640), (0, -.060, -.540), (0, -.112, -.420), (0, -.125, -.300), (0, -.118, -.190), (0, -.100, -.120)], 2, body=((.150, .095), (.168, .112), (.160, .112), (.158, .108), (.168, .112), (.165, .104), (.080, .070)), cloth=((.158, .104), (.178, .124), (.176, .130), (.176, .128), (.184, .130), (.178, .120), (.090, .080)), slack=1.12, ns=72, na=64, pin=(.05, .93), more=((0, .12, -.745, .56, .62, .10),), first=(0, 1, 0)); lap.add(sewn(K, B, 'suit', 3000, rgb))
    # harness: down from the shoulders to the lock, the belt over the hips, a strap between the legs
    front = lambda s: (0, -1, -.25 - .9 * s)
    for q in (-1, 1):
        lay(K, lap, [(q * .056, -.02, -.240), (q * .054, .03, -.340), (q * .050, .06, -.430), (q * .046, .11, -.530), (q * .020, .150, -.570)], front, .042, .0028, thread='trim')
        lay(K, lap, [(q * .235, -.010, -.620), (q * .205, .060, -.540), (q * .140, .140, -.510), (q * .070, .165, -.530), (q * .016, .165, -.555)], lambda s: (0, -.35, -1), .046, .0030, thread='trim', stiff=20, lift=.004); p, n = lap.hit((q * .150, .130, -.500), (0, -.3, -1)); koch(K, p + n * .012, n, (q * .52, -.70, 0))
    p, n = lap.hit((0, .160, -.54), (0, -.45, -1)); at = p + n * .016; c = facing_out(K, at, n, (-1, 0, 0)); c.lathe('black', (0, 0, -.006), [(.036, 0), (.036, .012), (.032, .0155), (.024, .0170), (0, .0170)], 44, wear=.5); c.lathe('steel', (0, 0, .0108), [(.0225, 0), (.0225, .0030), (.0205, .0042), (0, .0044)], 40, wear=.4); [c.box('steel', (math.cos(a) * .030, math.sin(a) * .030, .0112), (.010, .005, .0022), .0010, (0, 0, a), 2) for a in np.linspace(0, 2 * math.pi, 8, endpoint=False)]; [c.text(t, (0, y, .0154), .0042, ink='shade') for t, y in (('TURN', .0065), ('PRESS', -.0065))]
    k.sweep('webbing', bez([tuple(at + Vector((0, .02, -.012))), (0, .210, -.640), (0, .260, -.700)], 20), [(-.020, -.0014), (.020, -.0014), (.020, .0014), (-.020, .0014)], (1, 0, 0), wear=.3); board(K, lap)
    # breathing: a hose from the mask to its fitting on the harness, a thinner one on to the console
    m, n = Vector((.088, .045, -.345)), Vector((0, .93, .37)); corrugated(K, bez([(.012, .058, -.070), (.030, .112, -.165), (.068, .118, -.270), tuple(m + Vector((0, .012, .030)))], 46), .0135); f = facing_out(K, m, n, (-1, 0, 0)); f.lathe('alloy', (0, -.020, 0), [(.0125, 0), (.0150, .003), (.0150, .028), (.0165, .030), (.0165, .040), (.0135, .044)], 26, (0, 1, 0)); f.box('black', (0, -.004, -.008), (.034, .026, .014), .004, None, 3); f.lathe('steel', (.017, -.004, .002), [(.0050, 0), (.0050, .008), (0, .009)], 14, (1, 0, 0)); K.tube('rubber', bez([tuple(m + Vector((.004, .002, -.022))), tuple(m + Vector((.050, .040, -.095))), (.215, .100, -.470), (.262, .130, -.540)], 30), .0078, 12, slack=swing)
