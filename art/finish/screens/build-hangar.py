"""The hall: a lattice-arch hangar of the 1930s, kept in service. Parametric, metres, +X right, +Y the aircraft's nose, +Z up.
  blender --background --factory-startup --python art/finish/screens/build-hangar.py -- S <out dir>
Writes hall-<size>.blend (source of the bake) and hall-<size>.glb. The rear door (-Y) looks at the place while browsing.

Every part belongs to a surface (a layer of the hall-tiles pack, kept in the vertex colour's red channel by index) and to a
group. Groups: `shell` large flat parts lit by the lightmap on UV2, and with it `ribs`, the folded sheets of the walls; `steel` and `props` lit per vertex; `glass`;
`door-<end><side><n>` one node a leaf, so they can roll; `clock-hour` and `clock-minute`."""
import bpy, bmesh, math, os, random, sys
from mathutils import Matrix, Vector

ARG = sys.argv[sys.argv.index('--') + 1:]
SIZE, OUT = ARG[0], ARG[1]
H = dict(S=dict(w=44, y0=-20, y1=22, eave=9.0, crown=15.5, bay=6.0, door=36, doorh=8.8, panels=12),
         L=dict(w=96, y0=-48, y1=52, eave=20.0, crown=32.0, bay=10.0, door=84, doorh=19.5, panels=18))[SIZE]
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..')
SURF = ['concrete', 'ribbed', 'steel', 'plinth', 'deck', 'door', 'yellow', 'red', 'dark', 'rubber', 'bright', 'wood', 'white', 'lamp', 'paper', 'glass']
LOOK = dict(concrete=(.30, .30, .285, .16, 0), ribbed=(.30, .335, .34, .5, 0), steel=(.64, .655, .63, .42, 0), plinth=(.27, .275, .27, .8, 0),
            deck=(.33, .34, .335, .6, 0), door=(.12, .19, .205, .45, 0), yellow=(.76, .41, .02, .45, 0), red=(.40, .034, .02, .33, 0),
            dark=(.03, .033, .036, .5, 0), rubber=(.022, .022, .022, .85, 0), bright=(.68, .68, .67, .27, 1), wood=(.33, .195, .1, .5, 0),
            white=(.74, .74, .71, .4, 0), lamp=(1, 1, 1, .5, 0), paper=(.62, .58, .48, .8, 0), glass=(.9, .95, .95, .05, 0))
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
W, Y0, Y1, E, C, BAY = H['w'] / 2, H['y0'], H['y1'], H['eave'], H['crown'], H['bay']
S = BAY / 6  # structure grows with the span; everything people touch stays at its own size
groups = {}


class Part:
    """One group being built: geometry with a surface index a face."""

    def __init__(self, name):
        self.name, self.bm = name, bmesh.new()
        self.surf = self.bm.faces.layers.int.new('surf')
        self.flat = self.bm.faces.layers.int.new('flat')  # 1: stands in for a folded sheet while the light is baked
        self.m = Matrix()
        groups[name] = self

    def at(self, x=0, y=0, z=0, rz=0, rx=0, ry=0):
        self.m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X')
        return self

    def add(self, verts, faces, surf, smooth=False):
        v = [self.bm.verts.new(self.m @ Vector(p)) for p in verts]
        out = []
        for f in faces:
            face = self.bm.faces.new([v[i] for i in f])
            face[self.surf] = SURF.index(surf)
            face.smooth = smooth
            out.append(face)
        return v, out

    def box(self, surf, x0, y0, z0, x1, y1, z1, bevel=0, skip=''):
        x0, x1 = min(x0, x1), max(x0, x1)
        y0, y1 = min(y0, y1), max(y0, y1)
        z0, z1 = min(z0, z1), max(z0, z1)
        v = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
        f = dict(l=(0, 1, 3, 2), r=(4, 6, 7, 5), f=(0, 4, 5, 1), b=(2, 3, 7, 6), d=(0, 2, 6, 4), u=(1, 5, 7, 3))
        vs, fs = self.add(v, [q for k, q in f.items() if k not in skip], surf)
        if bevel:
            es = {e for q in fs for e in q.edges}
            r = bmesh.ops.bevel(self.bm, geom=list(es), offset=bevel, segments=1, profile=.7, affect='EDGES')
            for q in r['faces']:
                q[self.surf] = SURF.index(surf)
                q.smooth = True

    def beam(self, surf, a, b, w, d, up=(0, 1, 0)):
        a, b = Vector(a), Vector(b)
        z = b - a
        n = z.length
        z.normalize()
        x = Vector(up).cross(z)
        x = x.normalized() if x.length > 1e-3 else Vector((1, 0, 0))
        y = z.cross(x)
        keep = self.m
        self.m = keep @ Matrix.Translation(a) @ Matrix((x, y, z)).transposed().to_4x4()
        self.box(surf, -w / 2, -d / 2, 0, w / 2, d / 2, n)
        self.m = keep

    def angle(self, surf, a, b, leg, t, flip=1, up=(0, 1, 0)):
        """An L section with real flanges."""
        a, b = Vector(a), Vector(b)
        z = b - a
        n = z.length
        z.normalize()
        x = Vector(up).cross(z).normalized()
        y = z.cross(x) * flip
        keep = self.m
        self.m = keep @ Matrix.Translation(a) @ Matrix((x, y, z)).transposed().to_4x4()
        self.box(surf, -leg / 2, 0, 0, leg / 2, t, n)
        self.box(surf, -t / 2, t, 0, t / 2, leg, n)
        self.m = keep

    def ibeam(self, surf, a, b, h, w, t, up=(0, 1, 0)):
        a, b = Vector(a), Vector(b)
        z = b - a
        n = z.length
        z.normalize()
        x = Vector(up).cross(z).normalized()
        y = z.cross(x)
        keep = self.m
        self.m = keep @ Matrix.Translation(a) @ Matrix((x, y, z)).transposed().to_4x4()
        self.box(surf, -h / 2, -w / 2, 0, -h / 2 + t, w / 2, n)
        self.box(surf, h / 2 - t, -w / 2, 0, h / 2, w / 2, n)
        self.box(surf, -h / 2 + t, -t / 2, 0, h / 2 - t, t / 2, n)
        self.m = keep

    def tube(self, surf, pts, r, n=8, caps=True):
        """A round bar or cable through points."""
        pts = [Vector(p) for p in pts]
        rings = []
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            x = d.orthogonal().normalized() if not i else (x - d * x.dot(d)).normalized()
            y = d.cross(x)
            rings.append([p + (x * math.cos(q * 2 * math.pi / n) + y * math.sin(q * 2 * math.pi / n)) * r for q in range(n)])
        v = [q for ring in rings for q in ring]
        f = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(rings) - 1) for j in range(n)]
        self.add(v, f, surf, True)
        if caps:
            self.add(rings[0], [tuple(range(n))[::-1]], surf)
            self.add(rings[-1], [tuple(range(n))], surf)

    def lathe(self, surf, prof, n=24, axis='Z', smooth=True, arc=2 * math.pi):
        """Turn (radius, height) pairs round an axis. surf may be a list, one a band."""
        k = n if arc > 6.28 else n + 1
        def p(r, h, a):
            c, s = r * math.cos(a), r * math.sin(a)
            return (c, s, h) if axis == 'Z' else (c, h, s) if axis == 'Y' else (h, c, s)
        v = [p(r, h, arc * j / n) for r, h in prof for j in range(k)]
        for i in range(len(prof) - 1):
            f = [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j) for j in range(n)]
            f = [q[::-1] if axis == 'Y' else q for q in f]
            self.add(v, f, surf[i] if isinstance(surf, (list, tuple)) else surf, smooth)

    def sheet(self, surf, quad):
        self.add(quad, [(0, 1, 2, 3)], surf)


shell, ribs, steel, props, glass = Part('shell'), Part('ribs'), Part('steel'), Part('props'), Part('glass')


def arch(x, drop=0):
    return E + (C - E) * (1 - (x / W) ** 2) - drop * (1 - .55 * (x / W) ** 2)


# ---- floor: slab, drains, rings, the painted line, bay numbers -------------------------------------------------------
shell.box('concrete', -W, Y0 - 1.4, -.3, W, Y1 + 1.4, 0)
for sx in (-1, 1):  # trench drain along both walls
    x = sx * (W - 2.1)
    shell.box('dark', x - .16, Y0 + .6, .001, x + .16, Y1 - .6, .003, skip='d')
    for i in range(int((Y1 - Y0 - 1.2) / .5)):
        steel.box('steel', x - .15, Y0 + .62 + i * .5, .002, x + .15, Y0 + 1.06 + i * .5, .010, skip='d')
for y in range(int(Y0) + 4, int(Y1), 6):  # tie-down rings in their cups
    for x in (-6, 6):
        props.at(x, y, 0).lathe(['dark', 'bright'], [(.0, .002), (.085, .002), (.105, .004)], 14)
        props.at(x, y, .012, rx=.25).tube('bright', [(.055 * math.cos(a), .055 * math.sin(a), 0) for a in [i * math.pi / 6 for i in range(13)]], .009, 6, False)
props.at()
shell.box('yellow', -.09, Y0 - 1.4, .0005, .09, Y1 + 1.4, .0025, skip='d')
for sx in (-1, 1):
    shell.box('white', sx * W * .74 - .05, Y0 + .5, .0005, sx * W * .74 + .05, Y1 - .5, .002, skip='d')
font = bpy.data.fonts.load(os.path.join(ROOT, 'public', 'finish', 'screens', 'SkyloomRunway.ttf'))


def paint_text(txt, x, y, size, rz=0, surf='white', part=shell, tilt=0, z=.0022):
    cu = bpy.data.curves.new('t', 'FONT')
    cu.body, cu.font, cu.size, cu.align_x = txt, font, size, 'CENTER'
    ob = bpy.data.objects.new('t', cu)
    sc.collection.objects.link(ob)
    me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(tilt, 4, 'X')
    part.at()
    part.add([m @ v.co for v in me.vertices], [tuple(p.vertices) for p in me.polygons], surf)
    bpy.data.objects.remove(ob)


for i in range(int((Y1 - Y0) / BAY)):
    y = Y0 + BAY * (i + .5)
    paint_text(str(i + 1), -W * .80, y - .5, 1.5, -math.pi / 2)
    paint_text(str(i + 1), W * .80, y + .5, 1.5, math.pi / 2)

# ---- lattice arches: twin-angle chords, posts, diagonals, gussets, knee braces, base plates ----------------------------
n, dp = H['panels'], 1.55 * S
ys = [Y0 + BAY * i for i in range(round((Y1 - Y0) / BAY) + 1)]
for y in ys:
    xs = [-W + 2 * W * i / n for i in range(n + 1)]
    top, bot = [Vector((x, y, arch(x))) for x in xs], [Vector((x, y, arch(x, dp))) for x in xs]
    for i in range(n):
        for side in (-1, 1):
            o = Vector((0, side * .035 * S, 0))
            steel.angle('steel', top[i] + o, top[i + 1] + o, .13 * S, .013 * S, side)
            steel.angle('steel', bot[i] + o, bot[i + 1] + o, .11 * S, .012 * S, side)
        a, b = (top[i], bot[i + 1]) if i < n / 2 else (bot[i], top[i + 1])
        steel.angle('steel', a, b, .075 * S, .009 * S)
        steel.angle('steel', top[i], bot[i], .065 * S, .009 * S)
        for p in (top[i], bot[i]):  # gusset plate with its rivets as one raised plate each side
            steel.box('steel', p.x - .15 * S, y - .012, p.z - .13 * S, p.x + .15 * S, y + .012, p.z + .13 * S)
    for sx in (-1, 1):
        x = sx * (W - .30 * S)
        steel.ibeam('steel', (x, y, .03), (x, y, E + .1), .42 * S, .30 * S, .022 * S, (0, 1, 0))
        steel.box('steel', x - .32 * S, y - .26 * S, 0, x + .32 * S, y + .26 * S, .035)
        for bx in (-1, 1):
            for by in (-1, 1):
                steel.at(x + bx * .26 * S, y + by * .20 * S, .035).lathe('steel', [(.022, 0), (.022, .03), (.012, .035), (.012, .07), (0, .07)], 6, smooth=False)
        steel.at()
        k = 3.2 * S
        steel.ibeam('steel', (sx * (W - .5 * S), y, E - 2.3 * S), (sx * (W - k), y, arch(W - k, dp)), .16 * S, .12 * S, .012 * S)
        # a yellow guard at vehicle height
        for a in range(5):
            steel.box('yellow' if a % 2 == 0 else 'dark', x - .235 * S, y - .165 * S, .12 + a * .24, x + .235 * S, y + .165 * S, .36 + a * .24, skip='ud')

# ---- roof: purlins, sag rods, wind bracing, ribbed deck with four rooflights ------------------------------------------
np_ = n * 2
sky = {int(np_ * .27), int(np_ * .27) + 1, np_ - 2 - int(np_ * .27), np_ - 1 - int(np_ * .27)}
for i in range(np_ + 1):
    x = -W + 2 * W * i / np_
    steel.ibeam('steel', (x, Y0, arch(x) + .13 * S), (x, Y1, arch(x) + .13 * S), .15 * S, .07 * S, .008 * S, (1, 0, 0))
for j in range(len(ys) - 1):
    ym = (ys[j] + ys[j + 1]) / 2
    steel.tube('steel', [(-W + 2 * W * i / np_, ym, arch(-W + 2 * W * i / np_) + .13 * S) for i in range(np_ + 1)], .009, 5, False)
for a, b in ((0, 1), (len(ys) - 2, len(ys) - 1)):
    for i in range(0, n, 2):
        p, q = -W + 2 * W * i / n, -W + 2 * W * (i + 2) / n
        steel.tube('steel', [(p, ys[a], arch(p) - .05), (q, ys[b], arch(q) - .05)], .014, 5, False)
        steel.tube('steel', [(q, ys[a], arch(q) - .05), (p, ys[b], arch(p) - .05)], .014, 5, False)
for i in range(np_):
    x0, x1 = -W + 2 * W * i / np_, -W + 2 * W * (i + 1) / np_
    z0, z1 = arch(x0) + .22 * S, arch(x1) + .22 * S
    if i in sky:
        glass.sheet('glass', [(x0, Y0, z0), (x0, Y1, z0), (x1, Y1, z1), (x1, Y0, z1)])
        m = int((Y1 - Y0) / 1.5)
        for q in range(m + 1):
            y = Y0 + (Y1 - Y0) * q / m
            steel.beam('steel', (x0, y, z0 - .02), (x1, y, z1 - .02), .035, .05, (0, 1, 0))
    else:
        shell.sheet('deck', [(x0, Y0, z0), (x0, Y1, z0), (x1, Y1, z1), (x1, Y0, z1)])

# ---- side walls: plinth, corrugated steel, clerestory with opening vents and their winding gear -----------------------
RIB, IN = .20, .045
zp, zc0, zc1 = 1.25, E * .60, E * .90
for sx in (-1, 1):
    X = sx * W
    shell.box('plinth', X - .17, Y0, 0, X + .17, Y1, zp)
    shell.box('plinth', X - .20, Y0, zp - .10, X + .20, Y1, zp)
    v, f = [], []
    m = int((Y1 - Y0) / RIB)
    for i in range(m + 1):  # one folded sheet: four points a rib
        y = Y0 + i * RIB
        for dy, dx in ((0, 0), (.07, 0), (.10, IN), (.17, IN)):
            if y + dy <= Y1 + 1e-6:
                for z in (zp, zc0):
                    v.append((X - sx * (.02 + dx), y + dy, z))
    for i in range(len(v) // 2 - 1):
        q = (i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1)
        f.append(q if sx < 0 else q[::-1])
    ribs.add(v, f, 'ribbed')
    # Folds are finer than the lightmap's points: they take the light of a flat sheet over them.
    q = [(X - sx * (.025 + IN), y, z) for y, z in ((Y0, zp), (Y1, zp), (Y1, zc0), (Y0, zc0))]
    for face in shell.add(q, [(0, 1, 2, 3) if sx > 0 else (3, 2, 1, 0)], 'ribbed')[1]:
        face[shell.flat] = 1
    shell.box('ribbed', X - .06, Y0, zc1, X + .06, Y1, E + .5)
    for z in (zc0, zc1):
        steel.ibeam('steel', (X - sx * .08, Y0, z), (X - sx * .08, Y1, z), .18, .12, .012, (1, 0, 0))
    glass.box('glass', X - .006, Y0, zc0, X + .006, Y1, zc1, skip='fbud')
    m = int((Y1 - Y0) / 1.0)
    for i in range(m + 1):
        steel.box('steel', X - .035, Y0 + i - .02, zc0, X + .035, Y0 + i + .02, zc1)
    for t in (.33, .66):
        z = zc0 + (zc1 - zc0) * t
        steel.box('steel', X - .03, Y0, z - .016, X + .03, Y1, z + .016)
    for i in range(2, m - 1, 4):  # every fourth pane stands open on its stay
        z = zc0 + (zc1 - zc0) * .66
        a = math.radians(24)
        steel.at(X - sx * .04, Y0 + i, z, ry=sx * a)
        for (p, q) in (((0, .03, 0), (0, .97, 0)), ((0, .03, .88), (0, .97, .88)), ((0, .03, 0), (0, .03, .88)), ((0, .97, 0), (0, .97, .88))):
            steel.beam('steel', p, q, .035, .035, (1, 0, 0))
        glass.at(X - sx * .04, Y0 + i, z, ry=sx * a).box('glass', -.004, .05, .02, .004, .95, .86, skip='fbud')
        steel.at()
        glass.at()
    steel.tube('steel', [(X - sx * .30, Y0 + .5, zc0 + (zc1 - zc0) * .66 - .12), (X - sx * .30, Y1 - .5, zc0 + (zc1 - zc0) * .66 - .12)], .016, 6)
    for y in ys[1:-1:2]:
        steel.tube('steel', [(X - sx * .30, y + .5, zc0 + (zc1 - zc0) * .66 - .12), (X - sx * .30, y + .5, 1.5)], .011, 6)
        steel.at(X - sx * .30, y + .5, 1.5, rz=0, ry=math.pi / 2).tube('bright', [(.13 * math.cos(a), .13 * math.sin(a), 0) for a in [i * math.pi / 8 for i in range(17)]], .011, 6, False)
        steel.at()

# ---- end walls: piers, header with its rails and motor, glazed gable -------------------------------------------------
D, DH = H['door'] / 2, H['doorh']
DOORM = DH * .64
for Y, sy in ((Y0, -1), (Y1, 1)):
    for sx in (-1, 1):
        shell.box('ribbed', sx * D, Y - .14, zp, sx * W, Y + .14, DH)
        shell.box('plinth', sx * D, Y - .19, 0, sx * W, Y + .19, zp)
        steel.ibeam('steel', (sx * (D + .16), Y, 0), (sx * (D + .16), Y, DH), .36, .34, .02, (0, 1, 0))
    for off in (-.42, .42):  # header: two I-beams and the rail boxes under them
        steel.ibeam('steel', (-W, Y + off, DH + .52), (W, Y + off, DH + .52), .62, .18, .02, (0, 1, 0))
    for q in range(4):
        steel.box('dark', -D - 9, Y - sy * (.20 + .24 * q) - .05, DH - .02, D + 9 if D + 9 < W else W, Y - sy * (.20 + .24 * q) + .05, DH + .12)
        shell.box('dark', -D, Y - sy * (.20 + .24 * q) - .03, .0005, D, Y - sy * (.20 + .24 * q) + .03, .004, skip='d')
    steel.box('yellow', -D, Y - .60, DH + .14, D, Y - .57, DH + .22)
    steel.box('yellow', -D, Y + .57, DH + .14, D, Y + .60, DH + .22)
    zg = DH + .86
    m = 60
    for i in range(m + 1):
        x = -W + 2 * W * i / m
        z1 = arch(x)
        if z1 - zg > .15:
            steel.box('steel', x - .022, Y - .045, zg, x + .022, Y + .045, z1)
        if i < m:
            xa = x + 2 * W / m
            za = arch(xa)
            if max(z1, za) - zg > .05:
                glass.sheet('glass', [(x, Y, zg), (xa, Y, zg), (xa, Y, max(zg, za)), (x, Y, max(zg, z1))])
    for t in range(1, 6):
        z = zg + t * 1.02 * S
        if z < C - .3:
            half = W * math.sqrt(max(0, 1 - (z - E) / (C - E))) if z > E else W
            steel.box('steel', -half, Y - .035, z - .018, half, Y + .035, z + .018)
    steel.ibeam('steel', (-W, Y, zg - .02), (W, Y, zg - .02), .10, .30, .012, (0, 1, 0))
    # motor and gearbox, warning lamp, cable reel
    mx = D - 3
    props.at(mx, Y - sy * .85, DH + .30).box('dark', -.45, -.24, 0, .45, .24, .40, .02)
    props.at(mx + .45, Y - sy * .85, DH + .20, ry=math.pi / 2).lathe('steel', [(0, 0), (.17, 0), (.17, .42), (.14, .46), (0, .46)], 18)
    for f in range(6):
        props.at(mx + .50 + f * .06, Y - sy * .85, DH + .20, ry=math.pi / 2).lathe('steel', [(.17, 0), (.20, 0), (.20, .02), (.17, .02)], 18)
    props.at(mx - 1.4, Y - sy * .80, DH - .02, rx=math.pi).lathe(['dark', 'dark', 'lamp', 'lamp', 'lamp'], [(.10, -.08), (.10, .02), (.075, .02), (.075, .14), (.05, .18), (0, .19)], 16)
    props.at(-D - 1.6, Y - sy * .30, 2.0, rx=sy * math.pi / 2).lathe('red', [(.10, 0), (.34, 0), (.34, .02), (.12, .04), (.12, .20), (.34, .22), (.34, .24), (.10, .24)], 22)
    props.at(-D - 1.6, Y - sy * .30, 2.0, rx=sy * math.pi / 2).lathe('rubber', [(.12, .045), (.27, .05), (.29, .08), (.29, .17), (.27, .195), (.12, .20)], 22)
    props.at()

# ---- sliding leaves: eight an end, each its own node, closed at its place across the opening -------------------------
LW = H['door'] / 8
for Y, sy, tag in ((Y0, -1, 'r'), (Y1, 1, 'f')):
    for i in range(8):
        lane = min(i, 7 - i)  # outer leaves run nearest the wall
        d = Part(f'door-{tag}{i}')
        d.origin = Vector((-D + LW * (i + .5), Y - sy * (.20 + .24 * lane), 0))
        d.at(*d.origin)
        w = LW / 2 - .012
        top, mid = DH - .06, DH * .50
        for x in (-w + .06, w - .06):
            d.box('door', x - .06, -.045, .16, x + .06, .045, top, .006)
        for z in (.24, mid, top - .07):
            d.box('door', -w, -.05, z - .08, w, .05, z + .08, .006)
        m = int((2 * w - .24) / .16)  # folded infill below
        v, f = [], []
        for q in range(m + 1):
            x = -w + .12 + (2 * w - .24) * q / m
            for dx, dy in ((0, -.018), (.05, -.018), (.075, .018), (.125, .018)):
                if x + dx <= w - .12 + 1e-6:
                    v += [(x + dx, dy, .32), (x + dx, dy, mid - .08)]
        f = [(a * 2, a * 2 + 2, a * 2 + 3, a * 2 + 1) for a in range(len(v) // 2 - 1)]
        d.add(v, f, 'door')
        d.add([(p[0], p[1] - .004, p[2]) for p in v], [q[::-1] for q in f], 'door')
        for sx in (-1, 1):
            d.beam('door', (sx * (w - .15), sy * -.035, .34), (sx * -(w - .15), sy * -.035, mid - .12), .07, .02, (0, 1, 0))
        d.box('yellow', -w, -.052, .10, w, .052, .32)
        for q in range(1, 5):
            x = -w + .12 + (2 * w - .24) * q / 5
            d.box('door', x - .02, -.03, mid + .08, x + .02, .03, top - .14)
        for q in range(1, 4):
            z = mid + .08 + (top - .22 - mid) * q / 4
            d.box('door', -w + .12, -.026, z - .018, w - .12, .026, z + .018)
        g = Part(f'glass-{tag}{i}')
        g.origin = d.origin
        g.at(*d.origin).box('glass', -w + .12, -.004, mid + .08, w - .12, .004, top - .14, skip='lrud')
        for x in (-w * .6, w * .6):
            d.at(d.origin.x + x, d.origin.y - .03, .10, rx=-math.pi / 2).lathe('bright', [(0, 0), (.10, 0), (.10, .06), (0, .06)], 16)
        d.at(*d.origin)
        d.tube('bright', [(w - .30, -sy * .06, 1.05), (w - .30, -sy * .13, 1.09), (w - .30, -sy * .13, 1.41), (w - .30, -sy * .06, 1.45)], .014, 8)
        d.box('dark', w - .36, -sy * .045, .92, w - .24, -sy * .075, 1.02, .006)

# ---- pendants: enamel bells on their flex ---------------------------------------------------------------------------
lamps = []
for y in ys[1:-1]:
    for fx in (-.60, -.20, .20, .60):
        x = fx * W
        z = arch(x, dp) - 1.25 * S
        q = S ** .6
        steel.tube('dark', [(x, y, z + .30 * q), (x, y, arch(x, dp))], .012, 6, False)
        steel.at(x, y, z).lathe(['dark', 'dark', 'dark', 'dark', 'white', 'white'], [(.03 * q, .34 * q), (.07 * q, .32 * q), (.09 * q, .20 * q), (.30 * q, .05 * q), (.36 * q, 0), (.33 * q, .015 * q), (.10 * q, .17 * q)], 20)
        steel.at(x, y, z).lathe('lamp', [(0, .015 * q), (.055 * q, .03 * q), (.075 * q, .09 * q), (.05 * q, .16 * q)], 14)
        for a in range(4):
            c, s_ = math.cos(a * math.pi / 4), math.sin(a * math.pi / 4)
            steel.at(x, y, z).tube('dark', [(-.30 * q * c, -.30 * q * s_, .02 * q), (-.2 * q * c, -.2 * q * s_, -.05 * q), (0, 0, -.075 * q), (.2 * q * c, .2 * q * s_, -.05 * q), (.30 * q * c, .30 * q * s_, .02 * q)], .005, 4, False)
        steel.at()
        lamps.append((x, y, z))

# ---- the office on its mezzanine, left wall -------------------------------------------------------------------------
ox, oy0, oy1, oz = -W + .25, -9.0, 3.0, 3.2
shell.box('deck', ox, oy0, oz - .12, ox + 4.6, oy1, oz)
steel.ibeam('steel', (ox + 4.5, oy0, oz - .28), (ox + 4.5, oy1, oz - .28), .32, .16, .014, (1, 0, 0))
for i in range(9):
    steel.ibeam('steel', (ox, oy0 + .1 + i * 1.475, oz - .24), (ox + 4.4, oy0 + .1 + i * 1.475, oz - .24), .20, .10, .01, (0, 1, 0))
for y in (oy0 + .2, -5, -1, oy1 - .2):
    steel.ibeam('steel', (ox + 4.5, y, 0), (ox + 4.5, y, oz - .44), .18, .16, .012)
    steel.box('steel', ox + 4.36, y - .14, 0, ox + 4.64, y + .14, .02)
fx = ox + 3.7
shell.box('ribbed', fx - .04, oy0, oz, fx + .04, oy1, oz + .95)
shell.box('ribbed', fx - .06, oy0, oz + 2.45, fx + .10, oy1, oz + 2.65)
shell.box('deck', ox, oy0, oz + 2.65, fx + .25, oy1, oz + 2.75)
for y in (oy0, oy1):
    shell.box('ribbed', ox, y - .04, oz, fx, y + .04, oz + 2.65)
shell.box('white', ox + .02, oy0 + .05, oz, ox + .06, oy1 - .05, oz + 2.6)
for i in range(13):
    steel.box('steel', fx - .035, oy0 + i - .025, oz + .95, fx + .035, oy0 + i + .025, oz + 2.45)
steel.box('steel', fx - .03, oy0, oz + 1.9, fx + .03, oy1, oz + 1.93)
glass.box('glass', fx - .004, oy0, oz + .95, fx + .004, oy1, oz + 2.45, skip='fbud')
for i in (1, 2, 7, 8):  # blinds, half down
    for q in range(11):
        props.box('paper', fx - .075, oy0 + i + .05, oz + 2.40 - q * .062, fx - .045, oy0 + i + .95, oz + 2.405 - q * .062)
props.at(fx - .9, -3.0, oz).box('wood', -.42, -.9, .70, .42, .9, .75, .01)
for y in (-.8, .55):
    props.box('wood', -.38, y, 0, .38, y + .28, .70, .008)
props.box('paper', -.2, -.3, .75, .1, .1, .762)
props.box('red', -.3, .3, .75, -.05, .5, .83, .006)
props.at(fx - .75, -2.35, oz + .75).lathe('dark', [(.10, 0), (.10, .02), (.02, .03)], 14)
props.tube('dark', [(0, 0, .03), (.02, 0, .25), (.10, 0, .42), (.2, 0, .46)], .010, 6)
props.at(fx - .53, -2.35, oz + 1.17, ry=.35).lathe(['red', 'red', 'lamp'], [(.03, .08), (.05, .06), (.11, 0), (.02, .02)], 16)
props.at()
for i in range(18):  # stair along the wall face, treads and strings
    props.box('steel', ox + 3.75, oy1 + .2 + i * .25, oz - .19 - i * .178 + .16, ox + 4.6, oy1 + .47 + i * .25, oz - .19 - i * .178 + .19)
for x in (ox + 3.73, ox + 4.62):
    props.beam('steel', (x, oy1 + .1, oz - .10), (x, oy1 + 4.75, .04), .04, .22, (1, 0, 0))
rail = [(ox + 4.62, oy0, oz + 1.05), (ox + 4.62, oy1 + .1, oz + 1.05), (ox + 4.62, oy1 + 4.75, 1.02)]
props.tube('yellow', rail, .021, 8)
props.tube('yellow', [(x, y, z - .5) for x, y, z in rail], .014, 8)
for i in range(9):
    y = oy0 + .05 + i * 1.5
    props.tube('yellow', [(ox + 4.62, y, oz), (ox + 4.62, y, oz + 1.05)], .018, 6)
for i in range(1, 5):
    t = i / 4
    props.tube('yellow', [(ox + 4.62, oy1 + .1 + 4.65 * t, oz - .10 + (.04 - oz + .10) * t), (ox + 4.62, oy1 + .1 + 4.65 * t, oz + 1.05 + (1.02 - oz - 1.05) * t)], .018, 6)

# ---- service wall under it: tool cabinets, bench, vice, lamp, manuals ------------------------------------------------
for i in range(6):
    y = -8.5 + i * 1.18
    props.at(ox + .35, y, 0).box('red', 0, 0, .14, .62, 1.12, 1.42, .015)
    props.box('dark', .05, .04, 0, .55, 1.08, .14)
    for q, (z, h) in enumerate(((.19, .30), (.51, .22), (.75, .16), (.93, .13), (1.08, .13), (1.23, .13))):
        props.box('red', .62, .05, z, .645, 1.07, z + h, .008)
        props.box('bright', .645, .12, z + h - .045, .668, 1.0, z + h - .020, .004)
        props.box('paper', .646, .46, z + h * .30, .648, .64, z + h * .30 + .04)
    props.box('dark', .02, .03, 1.42, .60, 1.09, 1.435)
props.at(ox + .35, -.9, 0).box('wood', 0, 0, .86, .85, 3.4, .93, .008)
for y in (.05, 1.6, 3.2):
    for x in (.06, .70):
        props.box('steel', x, y, 0, x + .08, y + .08, .86)
props.box('wood', .05, .1, .28, .80, 3.3, .32)
for i in range(7):
    props.box(random.choice(['dark', 'door', 'red', 'paper', 'yellow']), .15, .25 + i * .42, .32, .60, .25 + i * .42 + random.uniform(.2, .36), .32 + random.uniform(.12, .34), .006)
for i in range(6):
    h = random.uniform(.24, .31)
    props.box(random.choice(['paper', 'red', 'door', 'dark']), .10, 2.45 + i * .055, .93, .34, 2.495 + i * .055, .93 + h, .003)
props.box('door', .52, .55, .93, .78, .80, 1.01, .012)  # vice
props.box('door', .56, .58, 1.01, .66, .77, 1.13, .01)
props.box('door', .70, .58, 1.01, .80, .77, 1.13, .01)
props.tube('bright', [(.62, .675, 1.06), (.98, .675, 1.06)], .016, 8)
props.tube('bright', [(.95, .55, 1.06), (.95, .80, 1.06)], .008, 6)
props.tube('dark', [(.2, 1.5, .93), (.2, 1.5, 1.35), (.45, 1.5, 1.55)], .012, 6)
props.at(ox + .82, .60, 1.52, ry=.5).lathe(['door', 'door', 'lamp'], [(.03, .10), (.05, .08), (.12, 0), (.02, .02)], 16)
props.at()

# right wall: racking, hose reel, extinguishers, fuse board, conduit, clock
rx = W - .35
RACK, WALL = (-22.4, -26) if SIZE == 'L' else (3.0, 13.4)  # where racks and hose reel stand: never behind the words of any aircraft
for i in range(5):
    y = RACK + i * 2.1
    for x in (rx - .75, rx):
        steel.box('steel', x - .03, y - .03, 0, x + .03, y + .03, 3.1)
    if i < 4:
        for q in range(4):
            z = .35 + q * .82
            for x in (rx - .75, rx):
                steel.box('red', x - .02, y, z - .05, x + .02, y + 2.1, z + .04)
            props.box('wood', rx - .77, y + .04, z + .04, rx + .02, y + 2.06, z + .065)
            t = y + .12
            while t < y + 1.8:
                w = random.uniform(.25, .6)
                h = random.uniform(.16, .5)
                if random.random() < .82:
                    props.box(random.choice(['paper', 'dark', 'door', 'red', 'white', 'wood', 'bright']), rx - .70 + random.uniform(0, .08), t, z + .065, rx - .08, min(t + w, y + 2.02), z + .065 + h, .008)
                t += w + random.uniform(.05, .2)
props.at(W - .30, WALL, 1.5, ry=-math.pi / 2).lathe('red', [(.05, 0), (.36, 0), (.36, .02), (.12, .04), (.12, .16), (.36, .18), (.36, .20), (.05, .20)], 24)
props.at(W - .30, WALL, 1.5, ry=-math.pi / 2).lathe('rubber', [(.12, .045), (.30, .05), (.31, .08), (.31, .13), (.30, .155), (.12, .16)], 24)
props.at().tube('rubber', [(W - .42, WALL + .3, 1.45), (W - .44, WALL + .5, .8), (W - .5, WALL + .6, .1), (W - .9, WALL + .9, .03), (W - 1.5, WALL + .7, .03), (W - 1.7, WALL, .03), (W - 1.2, WALL - .4, .03)], .020, 8)
for y in (WALL - 1.3, WALL - .9):
    props.at(W - .40, y, .12).lathe(['red', 'red', 'red', 'dark', 'dark'], [(.0, 0), (.09, 0), (.09, .50), (.05, .58), (.025, .60), (.025, .68)], 16)
    props.at().tube('dark', [(W - .40, y, .76), (W - .50, y, .74), (W - .52, y, .45)], .010, 6)
FUSE = WALL + 1.6
props.box('steel', W - .42, FUSE, 1.0, W - .18, FUSE + 1.1, 2.4, .012)
props.box('dark', W - .44, FUSE + .1, 1.1, W - .42, FUSE + 1.0, 2.3)
for q in range(4):
    for r in range(3):
        props.box('steel' if (q + r) % 3 else 'red', W - .47, FUSE + .2 + r * .28, 1.2 + q * .26, W - .44, FUSE + .37 + r * .28, 1.38 + q * .26, .004)
for q in range(3):
    props.tube('steel', [(W - .30, FUSE + .2 + q * .12, 2.4), (W - .30, FUSE + .2 + q * .12, zc0 - .25), (W - .30, Y1 - 1 - q, zc0 - .25 - q * .06)], .016, 6)
# The station clock beside the rear door shows the time at the place: the way out is the way there.
CR = 1.5 if SIZE == 'L' else .78
CX, CY, CZ = (-(D + W) / 2 if SIZE == 'L' else (D + W) / 2), Y0 + .17, DOORM
props.at(CX, CY, CZ, rx=-math.pi / 2).lathe(['dark', 'dark', 'dark', 'white'], [(CR, 0), (CR, .16), (CR * .93, .16), (CR * .93, .10), (0, .10)], 56)
props.box('dark', -.05, CR, .02, .05, CR + 1.2, .08)
for i in range(60):
    a = i * math.pi / 30
    l, o = (.20, .034) if i % 15 == 0 else (.14, .022) if i % 5 == 0 else (.05, .008)
    props.at(CX, CY, CZ, rx=-math.pi / 2).add([(math.sin(a) * r * CR + math.cos(a) * q * CR, math.cos(a) * r * CR - math.sin(a) * q * CR, .112) for r, q in ((.86 - l, -o), (.86, -o), (.86, o), (.86 - l, o))], [(3, 2, 1, 0)], 'dark')
for name, l, w, z in (('clock-hour', .52, .048, .13), ('clock-minute', .80, .032, .15)):  # turned about their axis by hall-set.js; they point up here
    c = Part(name)
    c.origin = Vector((CX, CY + z, CZ))
    c.at(*c.origin).box('dark', -w * CR, -.006, -.16 * CR, w * CR, .006, l * CR)
props.at()

# ---- loose props, at human size in both halls ------------------------------------------------------------------------
def turbofan(x, y, rz):
    base = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(rz, 4, 'Z')
    z, r = 1.62, .60
    def on(m=Matrix()):
        props.m = base @ Matrix.Translation((0, 0, z)) @ m
        return props
    on().lathe(['bright', 'bright', 'white', 'white', 'steel', 'steel', 'bright', 'steel', 'bright', 'dark'],
               [(r * .96, -1.32), (r * 1.06, -1.40), (r * 1.12, -1.30), (r * 1.15, -.9), (r * 1.10, -.15), (r * .80, -.05), (r * .74, .55), (r * .78, .62), (r * .60, 1.05), (r * .55, 1.35), (r * .48, 1.34)], 44, 'Y')
    on().lathe('dark', [(r * .96, -1.32), (r * 1.0, -.80), (r * .55, -.62), (0, -.60)], 44, 'Y')
    for i in range(38):  # fan blades, twisted
        a = i * 2 * math.pi / 38
        v = []
        for q in range(5):
            t = q / 4
            rad = r * (.27 + .69 * t)
            tw = math.radians(28 + 34 * t)
            c = .062 + .03 * t
            v += [(-c * math.cos(tw), -c * math.sin(tw) - 1.12, rad), (c * math.cos(tw), c * math.sin(tw) - 1.12, rad)]
        f = [(q * 2, q * 2 + 1, q * 2 + 3, q * 2 + 2) for q in range(4)]
        on(Matrix.Rotation(a, 4, 'Y')).add(v, f, 'bright', True)
        on(Matrix.Rotation(a, 4, 'Y')).add([(p[0], p[1] + .004, p[2]) for p in v], [q[::-1] for q in f], 'bright', True)
    on().lathe(['dark', 'dark', 'white'], [(0, -1.42), (r * .12, -1.36), (r * .22, -1.22), (r * .27, -1.10)], 28, 'Y')
    for i in range(3):  # casing flanges with bolts
        yy = (.0, .30, .58)[i]
        rr = r * (.80, .775, .79)[i]
        on().lathe('steel', [(rr, yy - .02), (rr + .035, yy - .02), (rr + .035, yy + .02), (rr, yy + .02)], 44, 'Y')
        for b in range(24):
            a = b * math.pi / 12
            on().box('bright', (rr + .02) * math.cos(a) - .01, yy - .035, (rr + .02) * math.sin(a) - .01, (rr + .02) * math.cos(a) + .01, yy + .035, (rr + .02) * math.sin(a) + .01)
    for i in range(9):  # pipework
        a = i * .7 + .3
        rr = r * .86
        on().tube(random.choice(['bright', 'dark', 'yellow', 'steel']), [(rr * math.cos(a + t * .16), -.02 + t * .13, rr * math.sin(a + t * .16)) for t in range(6)], random.choice([.012, .018, .024]), 6)
    on().box('dark', -.22, .02, -r * 1.12, .22, .5, -r * .74, .03)
    props.m = base  # stand
    for sy in (-.95, .75):
        for sx in (-1, 1):
            props.beam('yellow', (sx * .78, sy, .24), (sx * .42, sy, 1.30), .09, .09)
        props.beam('yellow', (-.85, sy, .22), (.85, sy, .22), .10, .10)
    for sx in (-1, 1):
        props.beam('yellow', (sx * .78, -1.05, .22), (sx * .78, .95, .22), .10, .10)
        props.beam('yellow', (sx * .60, -.95, .78), (sx * .60, .75, .78), .06, .06)
        for sy in (-.95, .85):
            w = Matrix(base)
            props.m = w @ Matrix.Translation((sx * .78, sy, .10))
            props.lathe(['bright', 'rubber', 'rubber', 'bright'], [(0, -.03), (.055, -.035), (.10, -.03), (.10, .03), (.0, .03)], 16, 'X')
            props.m = base


def cart(x, y, rz, col):
    """Ground power unit: louvres, panel, towbar, its cable on the floor."""
    b = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(rz, 4, 'Z')
    props.m = b
    props.box(col, -.80, -1.25, .42, .80, 1.25, 1.42, .05)
    props.box('dark', -.76, -1.20, .30, .76, 1.20, .43)
    for sx in (-1, 1):
        for i in range(9):
            props.m = b @ Matrix.Translation((sx * .805, .25 + i * .095, .95)) @ Matrix.Rotation(sx * .5, 4, 'Z')
            props.box('dark', -.012, -.03, -.24, .012, .03, .24)
        props.m = b
        props.box('dark', sx * .80, -1.0, .70, sx * .812, -.15, 1.25, .004)
        for q in range(3):
            props.m = b @ Matrix.Translation((sx * .812, -.85 + q * .26, 1.08))
            props.lathe(['bright', 'white'], [(.055, 0), (.055, sx * .015), (0, sx * .012)], 16, 'X')
        props.m = b
        for q in range(5):
            props.box(('red', 'yellow', 'bright', 'bright', 'dark')[q], sx * .812, -.92 + q * .15, .82, sx * .835, -.87 + q * .15, .87)
        for sy in (-.85, .85):
            props.m = b @ Matrix.Translation((sx * .74, sy, .29))
            props.lathe(['bright', 'bright', 'rubber', 'rubber', 'rubber', 'rubber', 'bright'], [(0, -.05), (.13, -.08), (.17, -.10), (.27, -.10), (.29, -.06), (.29, .06), (.27, .10), (.0, .08)], 24, 'X')
        props.m = b
    props.box('yellow', -.82, -1.27, .43, .82, 1.27, .52, .01)
    for sx in (-1, 1):
        props.beam('yellow', (sx * .30, 1.24, .40), (0, 2.25, .30), .06, .06)
    props.tube('yellow', [(-.06, 2.30, .30), (0, 2.36, .30), (.06, 2.30, .30), (0, 2.24, .30), (-.06, 2.30, .30)], .02, 6, False)
    props.tube('dark', [(-.3, -.9, 1.42), (-.3, -.9, 1.62), (-.3, -1.02, 1.70)], .045, 12)
    props.tube('rubber', [(.5, -1.25, .8), (.52, -1.6, .35), (.7, -1.9, .03), (1.4, -2.0, .03), (1.8, -1.5, .03), (1.3, -1.2, .03), (1.0, -1.7, .03), (1.7, -2.4, .03), (2.6, -2.3, .03), (3.4, -1.8, .03)], .024, 8)
    props.m = Matrix()


def tractor(x, y, rz):
    b = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(rz, 4, 'Z')
    props.m = b
    props.box('yellow', -.78, -1.45, .34, .78, 1.45, .84, .06)
    props.box('yellow', -.70, .35, .84, .70, 1.40, 1.08, .05)
    props.box('dark', -.62, -.55, .84, .62, .30, .90)
    for sx in (-.32, .32):
        props.box('dark', sx - .24, -.75, .90, sx + .24, -.30, 1.04, .03)
        props.box('dark', sx - .24, -.90, .95, sx + .24, -.76, 1.45, .03)
    props.tube('dark', [(-.32, .32, 1.0), (-.32, .05, 1.28)], .018, 8)
    props.m = b @ Matrix.Translation((-.32, .03, 1.30)) @ Matrix.Rotation(-.7, 4, 'X')
    props.tube('dark', [(.18 * math.cos(a), .18 * math.sin(a), 0) for a in [i * math.pi / 9 for i in range(19)]], .013, 6, False)
    props.m = b
    for sx in (-1, 1):
        props.box('white', sx * .55 - .10, 1.44, .58, sx * .55 + .10, 1.47, .74, .01)
        props.box('red', sx * .60 - .07, -1.47, .60, sx * .60 + .07, -1.44, .70, .008)
        for sy, r in ((.92, .33), (-.92, .38)):
            props.m = b @ Matrix.Translation((sx * .74, sy, r))
            props.lathe(['bright', 'bright', 'rubber', 'rubber', 'rubber', 'rubber', 'bright'], [(0, -.06), (r * .5, -.10), (r * .6, -.13), (r * .94, -.13), (r, -.08), (r, .08), (r * .94, .13), (0, .10)], 28, 'X')
            props.m = b
    for i in range(7):
        props.box('dark', -.45 + i * .14, 1.445, .46, -.37 + i * .14, 1.46, .56)
    props.tube('yellow', [(0, -1.5, .42), (0, -4.6, .40)], .045, 10)
    props.box('yellow', -.30, -4.72, .34, .30, -4.60, .46, .01)
    for sx in (-1, 1):
        props.m = b @ Matrix.Translation((sx * .22, -3.4, .15))
        props.lathe(['bright', 'rubber', 'rubber', 'rubber', 'bright'], [(0, -.03), (.08, -.04), (.14, -.04), (.14, .04), (.08, .04), (0, .03)], 18, 'X')
        props.m = b
        props.beam('yellow', (0, -3.4, .40), (sx * .20, -3.4, .15), .04, .04)
    props.m = Matrix()


def steps(x, y, rz):
    props.m = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(rz, 4, 'Z')
    m, rise, run = 8, .26, .24
    for i in range(m):
        props.box('steel', -.36, i * run, (i + 1) * rise - .025, .36, i * run + .25, (i + 1) * rise, .004)
    for sx in (-.38, .38):
        props.beam('yellow', (sx, -.04, .04), (sx, m * run, m * rise), .045, .12, (1, 0, 0))
        props.tube('yellow', [(sx, m * run - .02, .08), (sx, m * run - .02, m * rise + .95)], .02, 8)
        props.tube('yellow', [(sx, .15, .26), (sx, .15, 1.15), (sx, m * run - .02, m * rise + .95)], .02, 8)
        props.tube('yellow', [(sx, .15, .75), (sx, m * run - .02, m * rise + .50)], .014, 8)
        props.beam('yellow', (sx, .0, .07), (sx, m * run, .07), .045, .05, (1, 0, 0))
        for yy in (.05, m * run - .06):
            b = Matrix(props.m)
            props.m = b @ Matrix.Translation((sx, yy, .055))
            props.lathe(['bright', 'rubber', 'rubber', 'bright'], [(0, -.02), (.03, -.02), (.055, -.018), (.055, .018), (0, .02)], 14, 'X')
            props.m = b
    props.m = Matrix()


def jack(x, y):
    props.at(x, y, 0)
    for a in range(3):
        c, s_ = math.cos(a * 2.094 + .5), math.sin(a * 2.094 + .5)
        props.beam('red', (c * .52, s_ * .52, .05), (c * .07, s_ * .07, .55), .05, .05)
        props.beam('red', (c * .52, s_ * .52, .05), (0, 0, .10), .04, .04)
        b = Matrix(props.m)
        props.m = b @ Matrix.Translation((c * .54, s_ * .54, 0))
        props.lathe('dark', [(0, 0), (.09, 0), (.09, .025), (.03, .05), (0, .05)], 14)
        props.m = b
    props.lathe(['red', 'red', 'red', 'bright', 'bright'], [(.0, .08), (.09, .08), (.09, .66), (.055, .70), (.055, 1.02), (0, 1.03)], 20)
    props.tube('dark', [(.1, 0, .2), (.42, .1, .32)], .014, 6)
    props.at()


def chocks(x, y, rz):
    props.at(x, y, 0, rz)
    for sy in (-1, 1):
        v = [(-.28, sy * .20, 0), (.28, sy * .20, 0), (.28, sy * .36, 0), (-.28, sy * .36, 0), (-.28, sy * .34, .15), (.28, sy * .34, .15)]
        f = [(0, 1, 2, 3)[::-1], (0, 1, 5, 4), (3, 4, 5, 2), (0, 4, 3), (1, 2, 5)]
        props.add(v, f if sy > 0 else [q[::-1] for q in f], 'yellow')
    props.tube('dark', [(.30, -.3, .05), (.36, 0, .02), (.30, .3, .05)], .009, 5)
    props.at()


def oxygen(x, y, rz):
    props.at(x, y, 0, rz)
    b = Matrix(props.m)
    for sx in (-.16, .16):
        props.m = b @ Matrix.Translation((sx, 0, .18)) @ Matrix.Rotation(-.18, 4, 'X')
        props.lathe(['white', 'white', 'white', 'door', 'bright', 'bright'], [(0, 0), (.115, 0), (.115, 1.15), (.075, 1.30), (.04, 1.33), (.04, 1.42), (0, 1.43)], 20)
    props.m = b
    props.tube('steel', [(-.30, .12, .12), (-.30, .32, 1.25), (-.22, .42, 1.32), (.22, .42, 1.32), (.30, .32, 1.25), (.30, .12, .12)], .018, 8)
    props.box('steel', -.32, -.14, .14, .32, .20, .17)
    for sx in (-1, 1):
        props.m = b @ Matrix.Translation((sx * .37, .12, .17))
        props.lathe(['bright', 'rubber', 'rubber', 'bright'], [(0, -.03), (.10, -.03), (.17, -.028), (.17, .028), (0, .03)], 20, 'X')
    props.at()


def covers(x, y):
    """Folded covers on a pallet: soft boxes that sag."""
    props.at(x, y, 0, .2)
    for i in range(3):
        props.box('wood', -.6, -.5 + i * .42, 0, .6, -.38 + i * .42, .10)
    for i in range(6):
        props.box('wood', -.6 + i * .21, -.5, .10, -.44 + i * .21, .5, .125)
    z = .125
    for i, c in enumerate(('red', 'red', 'door', 'paper')):
        h = (.14, .11, .13, .09)[i]
        k = .5 - i * .05
        props.box(c, -k, -k * .8, z, k, k * .8, z + h, .045)
        z += h - .012
    props.at()


# Nothing between the camera and the aircraft, nothing behind the words, nothing under a wing: the engine shows its blades on the
# right of the picture, the rest stands by the walls (tools/props.mjs measures it for all thirteen).
if SIZE == 'L':
    turbofan(-31.0, 17.0, 2.5)
    cart(-37.5, -2.0, .5, 'door')
    tractor(-37.0, -24.0, .35)
    steps(-36.5, 7.0, 1.9)
    jack(43.5, -27.5)
    oxygen(-41.5, 14.0, 2.1)
    covers(43.0, -31.0)
    for x, y, rz in ((0, 27.5, 0), (7.0, -7.5, 0), (-7.0, -7.5, 0)):
        chocks(x, y, rz)
else:
    turbofan(-11.6, -4.6, 2.5)
    cart(-17.8, -15.2, .9, 'door')
    tractor(-15.4, -16.6, 1.2)
    steps(11.0, -8.0, math.pi / 2 + .12)
    jack(16.4, 13.8)
    oxygen(-20.6, -12.6, 2.1)
    covers(16.6, 16.4)
    for x, y, rz in ((0, 6.0, 0), (2.0, -2.4, 0), (-2.0, -2.4, 0)):
        chocks(x, y, rz)

# ---- out of the kit: meshes, normals, tile UVs, light coordinates --------------------------------------------------------
TILE = dict(concrete=5.5, ribbed=2.4, steel=1.2, plinth=2.5, deck=2.4, door=2.4)
mats = {}
for s_ in SURF:
    m = mats[s_] = bpy.data.materials.new(s_)
    m.use_nodes = True
    r, g, b, ro, me_ = LOOK[s_]
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (r, g, b, 1)
    p.inputs['Roughness'].default_value = ro
    p.inputs['Metallic'].default_value = me_
objects = {}
for name, part in groups.items():
    bm = part.bm
    if name == 'shell':
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    uv = bm.loops.layers.uv.new('tile')
    for f in bm.faces:
        n_ = f.normal
        k = 1 / TILE.get(SURF[f[part.surf]], 1.0)
        ax = max(range(3), key=lambda i: abs(n_[i]))
        for lp in f.loops:
            c = lp.vert.co
            lp[uv].uv = ((c.y, c.z) if ax == 0 else (c.x, c.z) if ax == 1 else (c.x, c.y))
            lp[uv].uv *= k
    me = bpy.data.meshes.new(name)
    used = sorted({f[part.surf] for f in bm.faces})
    for i, u in enumerate(used):
        me.materials.append(mats[SURF[u]])
    for f in bm.faces:
        f.material_index = used.index(f[part.surf])
    bm.to_mesh(me)
    ob = bpy.data.objects.new(name, me)
    o = getattr(part, 'origin', None)
    if o:
        me.transform(Matrix.Translation(-o))
        ob.location = o
    sc.collection.objects.link(ob)
    objects[name] = ob
objects['ribs'].data.uv_layers.new(name='light')
tris = {k: sum(len(p.vertices) - 2 for p in o.data.polygons) for k, o in objects.items()}
door = sum(v for k, v in tris.items() if k.startswith(('door', 'glass-')))
print('HALL', SIZE, 'triangles', sum(tris.values()), {k: v for k, v in tris.items() if not k.startswith(('door', 'glass-'))}, 'doors', door)

# UV2 for the lightmap: the shell only, unwrapped by its flat faces.
bpy.context.view_layer.objects.active = objects['shell']
objects['shell'].select_set(True)
objects['shell'].data.uv_layers.new(name='light')
objects['shell'].data.uv_layers.active = objects['shell'].data.uv_layers['light']
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(76), island_margin=.0015, area_weight=0, correct_aspect=True, scale_to_bounds=False)
bpy.ops.object.mode_set(mode='OBJECT')
me = objects['shell'].data
lay, flat = me.uv_layers['light'].data, me.attributes['flat'].data
for q in me.polygons:  # every folded sheet: the place of its flat stand-in on the map
    if not flat[q.index].value:
        continue
    c = [(me.vertices[me.loops[i].vertex_index].co, lay[i].uv) for i in q.loop_indices]
    a, bx = c[0], q.normal.x
    ey, ez = next(o for o in c if abs(o[0].z - a[0].z) < .01 and o is not a), next(o for o in c if abs(o[0].y - a[0].y) < .01 and o is not a)
    dy, dz = (ey[1] - a[1]) / (ey[0].y - a[0].y), (ez[1] - a[1]) / (ez[0].z - a[0].z)
    mr = objects['ribs'].data
    for lp in mr.loops:
        co = mr.vertices[lp.vertex_index].co
        if co.x * a[0].x > 0:
            mr.uv_layers['light'].data[lp.index].uv = a[1] + dy * (co.y - a[0].y) + dz * (co.z - a[0].z)
sc['lamps'] = [c for p in lamps for c in p]
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, f'hall-{SIZE.lower()}.blend'), compress=True)
