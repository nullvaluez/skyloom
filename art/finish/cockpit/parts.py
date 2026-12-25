"""Assemblies several cabins share: quilted blankets, black boxes with plugs, plates, seats, combiner glass."""
from kit import *


def quilt(K, surf, us, vs, t=.013, cell=.036, mat='quilt', snaps=True):
    """A sewn blanket on a surface: surf(u, v) gives a point and the way out of the wall; u and v are metres."""
    nu, nv = (max(1, round((r[1] - r[0]) / cell)) for r in (us, vs)); rows = []; f1, f2 = rng.random() * 6, rng.random() * 6; within = (.02, .10, .24, .5, .76, .90, .98)      # rows of points gather at the seams
    lines = lambda r, n: [r[0]] + [r[0] + (r[1] - r[0]) * (i + w) / n for i in range(n) for w in within] + [r[1]]
    for u in lines(us, nu):
        r = []
        for v in lines(vs, nv):
            p, n = surf(u, v); e = min(u - us[0], us[1] - u, v - vs[0], vs[1] - v); puff = (abs(math.sin(math.pi * (u - us[0]) / (us[1] - us[0]) * nu)) * abs(math.sin(math.pi * (v - vs[0]) / (vs[1] - vs[0]) * nv))) ** .42
            h = t * (1 - math.exp(-max(e, 0) / .0030)) * (.34 + .66 * puff * (.88 + .12 * math.sin(u * 131 + f1) * math.sin(v * 113 + f2))); r.append(tuple(Vector(p) + Vector(n) * (h - .002)))
        rows.append(r)
    K.loft(mat, rows, sheet=True, wear=.3)
    ring = [(us[0], vs[0]), (us[1], vs[0]), (us[1], vs[1]), (us[0], vs[1]), (us[0], vs[0])]; band = []
    for (a, b), (c, d) in zip(ring, ring[1:]):              # bound edge
        n = max(2, round(math.hypot(c - a, d - b) / .02)); band = [(a + (c - a) * i / n, b + (d - b) * i / n) for i in range(n + 1)]
        path = [tuple(Vector(surf(u, v)[0]) + Vector(surf(u, v)[1]) * .003) for u, v in band]; K.tube('webbing', path, .0034, 6, up=surf(a, b)[1])
    if snaps:
        for u in (us[0] + .012, (us[0] + us[1]) / 2, us[1] - .012):
            for v in (vs[0] + .011, vs[1] - .011):
                p, n = surf(u, v); K.lathe('steel', Vector(p) + Vector(n) * .007, [(.0044, 0), (.0044, .0014), (.0034, .0024), (.0015, .0025), (.0012, .0018), (0, .0018)], 14, n)


def hazard(k, w, h, z=0., pitch=.011):
    """slanted warning stripes, cut to a rectangle"""
    k.box('yellow', (0, 0, z), (w, h, .0008), .0001, wear=.5); n = int((w + h) / pitch) + 2
    for i in range(-n, n):
        u0, u1 = i * pitch, (i + .5) * pitch; q = [(u0 - h / 2, -h / 2), (u1 - h / 2, -h / 2), (u1 + h / 2, h / 2), (u0 + h / 2, h / 2)]
        for s in (-1, 1):                                  # clip at both ends
            out = []
            for (a, b), (c, d) in zip(q, q[1:] + q[:1]):
                ia, ic = s * a <= w / 2, s * c <= w / 2
                if ia: out.append((a, b))
                if ia != ic: t = (s * w / 2 - a) / (c - a); out.append((s * w / 2, b + (d - b) * t))
            q = out
            if len(q) < 3: break
        if len(q) < 3: continue
        bm = bmesh.new(); f = bm.faces.new([bm.verts.new((a, b, z + .0005)) for a, b in q]); f.normal_update()
        if f.normal.z < 0: f.normal_flip()
        k.add(bm, 'black', wear=.4)


def plug(k, x, y, r=.0085, length=.030, out=(0, -1, 0), mat='alloy'):
    """a round connector with a knurled ring and its strain relief"""
    k.lathe(mat, (x, y, r), [(0, 0), (r, 0), (r, .004), (r * 1.18, .0045), (r * 1.18, .0125), (r, .013), (r * .92, .020), (r * .55, length), (0, length)], 18, out)


def blackbox(k, w, h, d, lines, plugs=2, mat='panel', fins=True):
    """an equipment box on the wall with cooling ribs, a data plate and its plugs below"""
    k.box(mat, (0, 0, d / 2 - .004), (w, h, d + .008), .003, None, 2); k.box(mat, (0, h * .5 - .004, d * .5), (w + .016, .010, d * .55), .002)
    if fins:
        for i in range(9): k.box(mat, ((i - 4) * w * .085, h * .22, d + .003), (.0032, h * .40, .0075), .0008)
    for q in (-1, 1):
        for r in (-1, 1): k.screw(q * (w / 2 - .007), r * (h / 2 - .007), d, .0026)
    dataplate(k.frame((-w * .02, -h * .24, d)), w * .72, h * .30, lines, 'paper')
    for i in range(plugs): plug(k, (i - (plugs - 1) / 2) * w * .34, -h / 2 + .002, .0078, mat='steel' if i % 2 else 'alloy')


def dataplate(k, w, h, lines, mat='alloy', ink='printShade'):
    k.box(mat, (0, 0, .0003), (w, h, .0010), .0002); n = len(lines)
    for i, t in enumerate(lines):
        size = h * (.86 / n) * (.78 if i else .92); k.text(t, (0, h * (.40 - .84 * (i + .42) / n), .0009), min(size * .72, w * .90 / max(3, len(t)) * 1.5), ink=ink)
    for q in (-1, 1): k.lathe('steel', (q * (w / 2 - .0026), 0, .0008), [(.0014, 0), (.0011, .0006), (0, .0008)], 8)


def decal(k, w, h, lines, mat='yellow', ink='printShade', border=True):
    """a printed warning, flat on what it sticks to"""
    k.box(mat, (0, 0, .0001), (w, h, .0006), .0001, wear=.5)
    if border:
        for q in (-1, 1): k.box('black', (0, q * (h / 2 - .0014), .0004), (w - .002, .0006, .0003), 0, wear=0); k.box('black', (q * (w / 2 - .0014), 0, .0004), (.0006, h - .002, .0003), 0, wear=0)
    n = len(lines)
    for i, t in enumerate(lines): k.text(t, (0, h * (.40 - .80 * (i + .5) / n), .0007), min(h * .80 / n * .66, w * .86 / max(2, len(t)) * 1.55), ink=ink)


def vent(k, r=.020):
    k.lathe('black', (0, 0, -.006), [(r, 0), (r, .012), (r * .90, .016), (r * .80, .015), (r * .72, .009), (0, .009)], 32)
    for i in range(4): k.box('panel', (0, (i - 1.5) * r * .36, .006), (r * 1.36, .0016, .008), .0005, (.5, 0, 0))


def swing(t): return math.sin(math.pi * t) ** 1.2


def corrugated(K, p, r=.0125):
    """a breathing hose along p: held at both ends, swinging between them"""
    K.tube('rubber', p, r, 14, slack=swing)
    for i in range(0, len(p) - 1, 2): K.loose(swing(i / (len(p) - 1))).lathe('rubber', p[i], [(r, -.0035), (r + .002, 0), (r, .0035)], 14, (Vector(p[i + 1]) - Vector(p[i])).normalized(), wear=.2)


def indexer(K, at, rot=(0, 0, 0)):
    """angle of attack at a glance: too slow, right, too fast"""
    k = K.frame(at, rot); k.box('black', (0, 0, -.006), (.024, .062, .016), .004, None, 3); k.box('panel', (0, 0, .002), (.020, .058, .002), .002)
    for name, y, s in (('slow', .0185, -1), ('right', 0, 0), ('fast', -.0185, 1)):
        L = k.light(name, (0, y, .0034))
        if s: [L.box('white', (q * .0032, 0, 0), (.0092, .0026, .0010), .0004, (0, 0, q * -s * R(45)), wear=0) for q in (-1, 1)]
        else: L.lathe('white', (0, 0, 0), [(.0038, 0), (.0040, .0008), (.0062, .0008), (.0064, 0)], 20, wear=0)


def loop(K, c, w, h, r=.0062, n=40, tilt=0.):
    """a pull handle in yellow and black"""
    k = K.frame(c, (tilt, 0, 0)); path = [(w / 2 * math.copysign(abs(math.cos(t)) ** .7, math.cos(t)), 0, h * abs(math.sin(t)) ** .7) for t in np.linspace(0, math.pi, n + 1)]
    for i in range(0, n, 4): k.tube('yellow' if i // 4 % 2 else 'black', path[i:i + 5], r, 12, up=(0, 1, 0))


def stitch(k, pts, up=(0, 0, 1), pitch=.0050, mat='webbing', r=.00062):
    """a row of thread along pts, one short piece after the other"""
    P = np.array(pts, float); d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); at = lambda s: Vector([float(np.interp(s, d, P[:, i])) for i in range(3)]); n = max(1, round(d[-1] / pitch)); q = d[-1] / n; lift = Vector(up) * .0004
    for i in range(n): a, b = at((i + .16) * q) + lift, at((i + .84) * q) + lift; k.lathe(mat, a, [(r * .7, 0), (r, (b - a).length * .5), (r * .7, (b - a).length)], 5, (b - a).normalized(), wear=0)


def cushion(k, w, h, t, mat='leather', r=.026, us=(), vs=(), pipe='vinyl', thread='trim', n=30, pitch=.0052, soft=1., rgb=None):
    """A sewn pad lying on z = 0: rounded outline, seams at the given u and v (metres from its middle), piping round the rim, thread both sides of every seam."""
    W, H = w / 2, h / 2; f1, f2 = rng.random() * 6, rng.random() * 6

    def put(u, v):
        qx, qy = abs(u) - (W - r), abs(v) - (H - r)
        if qx > 0 and qy > 0 and math.hypot(qx, qy) > r: s = r / math.hypot(qx, qy); u, v = math.copysign(W - r + qx * s, u), math.copysign(H - r + qy * s, v)
        qx, qy = abs(u) - (W - r), abs(v) - (H - r); e = max(0., r - math.hypot(max(qx, 0), max(qy, 0)) - min(max(qx, qy), 0)); z = t * (1 - math.exp(-e / (t * .42))) * (.84 + .16 * (1 - (u / W) ** 4) * (1 - (v / H) ** 4)); g = 0.
        for c, x in [(c, u) for c in us] + [(c, v) for c in vs]: g = max(g, .62 * math.exp(-abs(x - c) / .0026) + .38 * math.exp(-((x - c) / .017) ** 2))
        crease = math.sin(u * 71 + v * 19 + f1) * math.sin(v * 63 - u * 23 + f2) * .0011 + math.sin(u * 163 + f2) * math.sin(v * 149 + f1) * .0004
        return u, v, z * (1 - .36 * soft * g) + crease * min(1, e / .012)
    lines = lambda R_, cuts: np.unique(np.round(np.concatenate([np.linspace(-R_, R_, n), *[s * (R_ - np.array([.0015, .004, .008, .013, .019])) for s in (-1, 1)], *[c + np.array([-.012, -.006, -.003, -.0012, 0, .0012, .003, .006, .012]) for c in cuts]]), 5))
    k.loft(mat, [[put(u, v) for u in lines(W, us) if abs(u) <= W] for v in lines(H, vs) if abs(v) <= H], sheet=True, wear=.35)
    if rgb: k.pieces[-1]['rgb'] = np.tile(rgb, (len(k.pieces[-1]['V']), 1))
    ring = [(sx * (W - r) + r * math.cos(R(a + 90 * i / 7)), sy * (H - r) + r * math.sin(R(a + 90 * i / 7)), .0030) for sx, sy, a in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)) for i in range(8)]; dense = []
    for a, b in zip(ring, ring[1:] + ring[:1]): m = max(1, round(math.dist(a, b) / .02)); dense += [lerp3(a, b, i / m) for i in range(m)]
    k.tube(pipe, [*dense, dense[0]], .0033, 8)
    for side in (-.0046, .0046):
        for c in us: stitch(k, [put(c + side, v) for v in np.linspace(-H + .006, H - .006, 40)], pitch=pitch, mat=thread)
        for c in vs: stitch(k, [put(u, c + side) for u in np.linspace(-W + .006, W - .006, 40)], pitch=pitch, mat=thread)


def lerp3(a, b, t): return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def strap(k, path, w=.044, t=.0026, mat='webbing', up=(0, 0, 1), thread='trim', cross=()):
    """flat webbing along a path, sewn at both edges; cross: where along it (0..1) a box of thread holds a fold"""
    P = bez(path, 40); k.sweep(mat, P, [(-w / 2, -t / 2), (-w / 2 + t * .4, t / 2), (w / 2 - t * .4, t / 2), (w / 2, -t / 2)], up, True, .3)

    def at(s, x):
        i = min(len(P) - 2, int(s * (len(P) - 1))); f = s * (len(P) - 1) - i; p = Vector(P[i]).lerp(Vector(P[i + 1]), f); d = (Vector(P[i + 1]) - Vector(P[i])).normalized(); a = d.cross(Vector(up)).normalized(); return tuple(p + a * x + a.cross(d) * (t * .5))
    for x in (-w * .40, w * .40): stitch(k, [at(s, x) for s in np.linspace(.01, .99, 60)], up, .0062, thread)
    L_ = sum(math.dist(a, b) for a, b in zip(P, P[1:]))
    for s in cross:
        d = w * .36 / L_; q = [(s - d, -w * .30), (s + d, -w * .30), (s + d, w * .30), (s - d, w * .30)]
        for a, b in ((0, 1), (1, 2), (2, 3), (3, 0), (0, 2), (1, 3)): stitch(k, [at(q[a][0] + (q[b][0] - q[a][0]) * i / 6, q[a][1] + (q[b][1] - q[a][1]) * i / 6) for i in range(7)], up, .0046, 'yellow')


def buckle(k, w=.050):
    """the release fitting that joins riser and vest: a frame, a sprung cover, a finger ring"""
    k.box('steel', (0, 0, .002), (w, .040, .008), .003, None, 3); k.box('alloy', (0, .002, .0075), (w * .74, .026, .007), .003, None, 3); k.box('black', (0, -.0135, .0080), (w * .52, .008, .008), .0026, None, 3); k.lathe('steel', (0, .010, .0105), [(.0042, 0), (.0038, .0012), (0, .0016)], 14)
    for q in (-1, 1): k.lathe('steel', (q * w * .40, .0, .0062), [(.0030, 0), (.0026, .0010), (0, .0013)], 10)


def ejection_seat(K):
    """What a look over the shoulder and a look down find: the headbox with its pad, wings, risers and labels, the rails, the bucket and its cushions."""
    front = lambda at, lean: K.on(at, (-1, 0, 0), (0, math.sin(R(-lean)), math.cos(R(lean))))      # x to the right of who looks back at it, y up, z towards him
    B = front((0, -.214, -.010), 7)
    # headbox: a folded shell with a rolled lip, its cover plate behind, two breakers for the canopy on top
    B.box('panel', (0, .012, -.085), (.336, .238, .170), .020, None, 4); B.box('black', (0, .012, .0015), (.300, .206, .006), .010, None, 3); B.box('frame', (0, .142, -.092), (.292, .036, .140), .012, None, 3); B.ring('frame', .340, .242, .306, .208, -.010, .0045, .024, .014, .0020, 6)
    for q in (-1, 1):
        B.lathe('steel', (q * .118, .158, -.060), [(0, 0), (.0135, 0), (.0135, .016), (.0085, .020), (.0085, .046), (.0040, .060), (0, .061)], 20, (0, 1, 0)); B.lathe('panel', (q * .118, .157, -.060), [(.021, 0), (.021, .004), (.017, .006)], 20, (0, 1, 0))
        for i in range(4): B.screw(q * .1535, .085 - i * .052, .0050, .0026)
        for i in range(3): B.screw((i - 1) * .11, q * .1055 + .012, .0050, .0026)
    # the pad: three panels sewn together, a wing either side that keeps the helmet from rolling
    P = B.frame((0, .006, .004)); hide = (.078, .070, .058); cushion(P, .196, .176, .036, 'leather', .030, (-.052, .052), rgb=hide); P.box('alloy', (0, -.0965, .010), (.058, .013, .003), .0010); P.text('HEAD PAD  SIZE M', (0, -.0965, .0117), .0040, ink='printShade')
    for q in (-1, 1): V = B.frame((q * .1335, .004, .012), (0, R(-q * 30), 0)); V.box('panel', (0, 0, .002), (.058, .168, .026), .010, None, 4); cushion(V.frame((0, 0, .015)), .046, .150, .016, 'leather', .016, n=16, rgb=hide)
    # risers: out of the parachute container above the wings, over the shoulders, a release fitting on each
    for q in (-1, 1):
        B.box('black', (q * .086, .1230, .004), (.056, .012, .010), .003, None, 2); strap(B, [(q * .086, .122, .006), (q * .094, .108, .020), (q * .108, .050, .046), (q * .112, -.030, .062), (q * .106, -.105, .082), (q * .096, -.180, .106), (q * .090, -.240, .098), (q * .084, -.300, .098)], .044, .0030, cross=(.10, .74))
        F = B.on((q * .1085, -.082, .0785), (1, 0, 0), (0, .96, -.28)); buckle(F); K.rub(F.M @ Vector((0, 0, 0)), .04)
    # what is written on it, and the drogue's red cord
    T = B.frame((-.052, .1435, -.0215), (R(-2), 0, 0)); decal(T.frame((0, 0, 0)), .108, .020, ('DANGER  EJECTION SEAT',), 'red', 'print'); decal(B.frame((.070, .1435, -.0215)), .092, .020, ('PARACHUTE', 'NEXT PACK MAR 28'), 'white')
    for q in (-1, 1): D = B.frame((q * .1695, -.010, -.080), (0, R(90 * q), 0)); decal(D, .074, .034, ('DANGER', 'EXPLOSIVE'), 'red', 'print'); [D.screw(x, y, .0002, .0028) for x in (-.066, .066) for y in (-.09, .09)]
    B.tube('red', bez([(-.150, .118, .006), (-.146, .090, .016), (-.150, .050, .010), (-.158, .020, .006)], 16), .0022, 8); B.lathe('steel', (-.150, .120, .004), [(.0065, 0), (.0065, .004), (.0045, .006), (0, .006)], 16)
    # rails with their rollers, a mortar on the left, a pitot on the right, hoses down both sides
    for q in (-1, 1):
        S_ = B.frame((q * .196, -.170, -.062)); S_.box('alloy', (0, 0, 0), (.0160, .660, .052), .0025, None, 2); S_.box('steel', (q * -.010, 0, .021), (.006, .660, .009), .0015)
        for i in range(9): S_.lathe('black', (q * .0082, .290 - i * .070, 0), [(.0098, 0), (.0098, .0006), (0, .0006)], 20, (q, 0, 0), wear=0); S_.lathe('steel', (q * .0082, .255 - i * .070, .012), [(.0036, 0), (.0030, .0016), (0, .0019)], 10, (q, 0, 0))
        for i, (r_, m) in enumerate(((.0050, 'steel'), (.0036, 'black'), (.0030, 'yellow'))): B.cable(bez([(q * (.176 - i * .004), .070 - i * .020, .000 + i * .002), (q * (.180 - i * .003), -.050, .006 + i * .003), (q * (.176 - i * .004), -.180, .002 + i * .002), (q * (.180 - i * .003), -.330, -.004)], 30), r_, range(5, 30, 8), m)
    M = B.frame((.2220, .060, -.050)); M.lathe('steel', (0, -.110, 0), [(0, 0), (.0180, 0), (.0200, .004), (.0200, .150), (.0225, .152), (.0225, .172), (.0190, .176), (0, .176)], 28, (0, 1, 0)); [M.lathe('yellow', (0, -.110 + y, 0), [(.0203, 0), (.0203, .010)], 28, (0, 1, 0), wear=.6) for y in (.040, .116)]
    N = B.frame((-.2200, .070, -.050)); N.box('panel', (0, -.040, 0), (.034, .110, .040), .006, None, 3); N.lathe('steel', (0, .012, 0), [(.0085, 0), (.0085, .060), (.0052, .074), (.0052, .096), (.0030, .099), (.0030, .080)], 20, (0, 1, 0))
    # back: a hard shell and a cushion in sewn channels between two firm bolsters
    A = front((0, -.262, -.395), 9); A.box('panel', (0, 0, -.030), (.360, .560, .050), .016, None, 3); cushion(A.frame((0, .006, -.004)), .226, .500, .046, 'canvas', .030, (), (-.165, -.085, -.005, .075, .155), pitch=.0066)
    for q in (-1, 1): cushion(A.frame((q * .144, .006, -.002), (0, R(-q * 16), 0)), .060, .500, .044, 'leather', .024, n=22, rgb=hide)
    # seat pan, survival kit under its cushion, the firing handle, the arming lever
    K.box('panel', (0, .07, -.735), (.440, .60, .12), .014, None, 3); C = K.on((0, .072, -.672), (1, 0, 0), (0, 1, R(4))); cushion(C, .372, .500, .050, 'canvas', .040, (0,), (-.120, .060), pitch=.0066)
    for q in (-1, 1):
        K.box('wall', (q * .222, .06, -.665), (.020, .58, .24), .008, None, 3); K.box('yellow', (q * .222, .20, -.535), (.026, .110, .022), .006, None, 3)
        for i in range(3): K.box('black', (q * .222, .172 + i * .030, -.535), (.0265, .012, .0225), .006, (0, 0, .4), 2)
        strap(K, [(q * .200, -.060, -.560), (q * .170, .020, -.575), (q * .125, .085, -.592), (q * .070, .120, -.600)], .046, .0030, cross=(.16,))
    loop(K, (0, .285, -.640), .085, .075, .0066, 40, R(-20))


def combiner(K, bottom, top, foot, round_=.020):
    """Glass between two slim posts. bottom and top: (half width, y, z); foot: height the posts reach on the glass, 0..1."""
    (w0, y0, z0), (w1, y1, z1) = bottom, top; at = lambda t: (w0 + (w1 - w0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t); L_ = math.dist((y0, z0), (y1, z1)); u = Vector((0, y1 - y0, z1 - z0)) / L_; n = Vector((0, u.z, -u.y))      # n points away from the eye
    edge = []; hw = lambda s: w0 + (w1 - w0) * s / L_
    for cx, cs, a0 in ((1, L_ - round_, 0), (-1, L_ - round_, 90)):
        for i in range(9): a = R(a0 + i * 11.25); edge.append((cx * (hw(cs) - round_) + round_ * math.cos(a), cs + round_ * math.sin(a)))
    edge += [(-hw(0), 0.), (hw(0), 0.)]; P = [Vector((x, y0, z0)) + u * s for x, s in edge]
    bm = bmesh.new(); f = bm.faces.new([bm.verts.new(p) for p in P]); lay = bm.loops.layers.uv.new('u')
    for l, (x, s) in zip(f.loops, edge): l[lay].uv = (x + 1, s)
    K.add(bm, 'glass', sheet=True, wear=0)
    K.loft('edge', [[tuple(p + n * d) for p in P[:-1]] for d in (.0002, .0036)], sheet=False, wear=0)      # the polished rim of the plate
    for q in (-1, 1):
        rows = []; m = 26
        for i in range(m + 1):
            t = foot * (1 - (1 - i / m) ** 1.9); x, y, z = at(t); k = math.sqrt(max(.004, 1 - max(0, 1 - (foot - t) * L_ / .0046) ** 2)); base = 1 + 1.3 * math.exp(-t * 9)
            c = Vector((q * (x + .0010), y, z)); rows.append([tuple(c + Vector((q * a * k * base, 0, 0)) + n * (b * k)) for a, b in ((-.0030, -.0040), (-.0012, -.0058), (.0014, -.0058), (.0034, -.0040), (.0034, .0100), (.0014, .0118), (-.0012, .0118), (-.0030, .0100))])
        K.loft('black', rows, True, caps=True, wear=.25)
        for t in (foot * .52, foot * .86): x, y, z = at(t); K.lathe('steel', Vector((q * (x + .0010), y, z)) - n * .0056, [(.0026, 0), (.0024, .0010), (0, .0013)], 12, -n)
