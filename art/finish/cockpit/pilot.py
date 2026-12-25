"""The pilot: hands grown from distance fields, in gloves or bare, sleeves with folds, legs, vest and kneeboard.
Hand frame: fingers +y, back of the hand +z, thumb at -x (a right hand laid flat); metres. side=-1 mirrors it."""
import hashlib, inspect, os
from parts import *
import openvdb

CM = .01
#            knuckle (cm)          phalanges       radii at the four joints     splay
FINGERS = dict(
    index=((-2.75, 9.0, .35), (4.7, 2.8, 2.2), (1.16, 1.03, .96, .80), -5),
    middle=((-.55, 9.5, .60), (5.1, 3.2, 2.3), (1.18, 1.06, .98, .82), -1),
    ring=((1.60, 9.0, .45), (4.8, 2.9, 2.3), (1.12, 1.00, .92, .78), 4),
    little=((3.45, 8.1, .05), (3.8, 2.2, 2.0), (1.00, .88, .82, .70), 9))


def chain(name, curl):
    """joints of a finger, bent by three angles towards the palm (-z)"""
    p, l, r, splay = FINGERS[name]; p = np.array(p, float); f = np.array([math.sin(R(splay + (curl[3] if len(curl) > 3 else 0))), math.cos(R(splay + (curl[3] if len(curl) > 3 else 0))), 0]); a = 0; out = [p]
    for n, c in zip(l, curl): a += R(c); p = p + n * (math.cos(a) * f + math.sin(a) * np.array([0, 0, -1])); out.append(p)
    return np.array(out), r


def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)


def cone(P, a, b, ra, rb):
    ab = b - a; t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1); return np.linalg.norm(P - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)


def blob(P, c, r, q=None):
    d = P - np.array(c); d = d if q is None else d @ q; r = np.array(r, float); k = np.linalg.norm(d / r, axis=-1); return (k - 1) * r.min()


def field(P, pose):
    """distance to the hand in centimetres; a glove adds its thickness, its folds and its cuff"""
    if pose.get('bare'): return bare_field(P, pose)
    wrist = np.array([.15, 0, 0]); d = np.full(P.shape[:-1], 9.)
    for n, (dx, r0) in dict(index=(-1.25, 1.45), middle=(-.4, 1.5), ring=(.7, 1.45), little=(1.6, 1.35)).items():
        k = np.array(FINGERS[n][0]); d = smin(d, cone(P, wrist + [dx, .3, -.1], k + [0, -.3, -.25], r0, 1.22), .9)
    d = smin(d, blob(P, (2.4, 3.6, -1.0), (1.7, 3.2, 1.35)), .9)                                                          # heel of the hand
    T = [np.array(p, float) for p in pose['thumb']]; tr = (1.75, 1.32, 1.12, .86); th = cone(P, T[0], T[1], tr[0], tr[1]); th = smin(th, cone(P, T[1], T[2], tr[1], tr[2]), .35); th = smin(th, cone(P, T[2], T[3], tr[2], tr[3]), .3); d = smin(d, th, 1.1)
    ax = np.linalg.norm(P - T[2], axis=-1); d = d + .10 * np.cos(ax * 7.5) * np.exp(-(ax / 1.1) ** 2)
    fingers = np.full(P.shape[:-1], 9.)
    for n in FINGERS:
        J, r = chain(n, pose[n]); f = cone(P, J[0], J[1], r[0], r[1])
        for i in (1, 2): f = smin(f, cone(P, J[i], J[i + 1], r[i], r[i + 1]), .28)
        for i, amp in ((1, .10), (2, .07)):                                                                               # cloth gathers at the joints
            q = P - J[i]; t = J[i + 1] - J[i - 1]; t = t / np.linalg.norm(t); s = q @ t; f = f + amp * np.cos(s * 9.) * np.exp(-(np.linalg.norm(q, axis=-1) / 1.5) ** 4)
        fingers = smin(fingers, f, .10); d = smin(d, blob(P, J[0] + [0, .05, .42], (.98, 1.55, .66)), .7)                 # knuckle pads
    d = smin(d, fingers, .75)
    y = P[..., 1]; g = np.hypot((P[..., 0] - .15) / 1.12, P[..., 2] + .05); cuff = np.maximum(np.maximum(g - (2.75 - .13 * y), -5.0 - y), y - .9); d = smin(d, cuff, .8)                                     # gauntlet
    band = np.exp(-((y + 1.35) / .95) ** 6); d = d - .16 * band + .10 * np.exp(-(np.abs(np.abs(y + 1.35) - 1.05) / .16) ** 2)                                                                             # wrist strap
    d = d + .06 * np.sin(y * 2.6 + P[..., 0] * 1.1) * np.sin(P[..., 0] * 2.1 - y * .7) * np.exp(-((y - 4) / 5) ** 2)       # the back never lies quite flat
    return d


VEINS = [bez([(x, y, 0) for x, y in line], 30) for line in (   # over the back of the hand: from between the knuckles they join on the way to the wrist
    ((-1.65, 8.6), (-1.30, 7.3), (-1.70, 6.0), (-1.40, 4.6), (-1.90, 3.1), (-1.55, 1.5), (-1.95, 0), (-1.55, -2.2), (-1.90, -5.5)), ((.50, 8.6), (.60, 7.2), (.10, 6.0), (.35, 4.9), (-.35, 3.8), (-1.00, 2.9), (-1.75, 2.3)),
    ((2.55, 7.9), (2.10, 6.6), (2.35, 5.2), (1.70, 3.9), (1.95, 2.5), (1.30, 1.0), (1.60, -.6), (1.15, -2.6), (1.50, -5.5)), ((.20, 5.6), (1.00, 4.9), (1.80, 4.3)), ((-2.90, 6.6), (-2.60, 5.3), (-2.00, 4.0)))]
VEIN = dict(at=(-8., -7.), step=.05, map=None)


def veins(x, y):
    """how near a spot of the back lies to a vein, 1 over its middle"""
    if VEIN['map'] is None:
        X_, Y_ = np.meshgrid(VEIN['at'][0] + VEIN['step'] * np.arange(300), VEIN['at'][1] + VEIN['step'] * np.arange(420), indexing='ij'); d = np.full(X_.shape, 9.)
        for line in VEINS:
            for A, B in zip(line, line[1:]): ab = np.array(B)[:2] - np.array(A)[:2]; t = np.clip(((X_ - A[0]) * ab[0] + (Y_ - A[1]) * ab[1]) / (ab @ ab), 0, 1); d = np.minimum(d, np.hypot(X_ - A[0] - t * ab[0], Y_ - A[1] - t * ab[1]))
        VEIN['map'] = np.exp(-(d / .155) ** 2)
    u, v = np.clip((x - VEIN['at'][0]) / VEIN['step'], 0, 298.9), np.clip((y - VEIN['at'][1]) / VEIN['step'], 0, 418.9); i, j = u.astype(int), v.astype(int); u, v, m = u - i, v - j, VEIN['map']
    return (m[i, j] * (1 - u) + m[i + 1, j] * u) * (1 - v) + (m[i, j + 1] * (1 - u) + m[i + 1, j + 1] * u) * v


def creases(P, J, i, x, width):
    """the skin's folds over a finger's joint i, 1 in the middle of each; x: across the finger"""
    q = P - J[i]; t = J[i + 1] - J[i - 1]; t = t / np.linalg.norm(t); along = q @ t + .035 * np.sin((q @ x) * 6 + 2 * i); return np.clip((q @ np.cross(x, t)) / .6, 0, 1) * sum(np.exp(-((along - c) / width) ** 2) * k for c, k in ((-.40, .45), (-.21, .8), (0, 1.), (.21, .8), (.40, .45)))


across = lambda f: np.array([math.cos(R(FINGERS[f][3])), -math.sin(R(FINGERS[f][3])), 0])


def bare_field(P, pose):
    wrist = np.array([.15, 0, 0]); d = np.full(P.shape[:-1], 9.); x, y, z = P[..., 0], P[..., 1], P[..., 2]
    for n, (dx, r0) in dict(index=(-1.15, 1.28), middle=(-.4, 1.34), ring=(.6, 1.30), little=(1.4, 1.20)).items(): k = np.array(FINGERS[n][0]); d = smin(d, cone(P, wrist + [dx, .3, -.1], k + [0, -.3, -.28], r0, 1.07), .8)
    d = smin(d, blob(P, (2.3, 3.6, -.95), (1.5, 3.1, 1.25)), .9); T = [np.array(p, float) for p in pose['thumb']]; tr = (1.60, 1.16, .98, .74)
    th = cone(P, T[0], T[1], tr[0], tr[1]); th = smin(th, cone(P, T[1], T[2], tr[1], tr[2]), .3); th = smin(th, cone(P, T[2], T[3], tr[2], tr[3]), .25); ax = np.linalg.norm(P - T[2], axis=-1); th = th - .07 * np.exp(-(ax / .95) ** 2); d = smin(d, th, 1.0)
    fingers = np.full(P.shape[:-1], 9.)
    for n in FINGERS:
        J, r = chain(n, pose[n]); r = [q * .885 for q in r]; f = cone(P, J[0], J[1], r[0], r[1])
        for i in (1, 2): f = smin(f, cone(P, J[i], J[i + 1], r[i], r[i + 1]), .22)
        x_ = across(n)
        for i, amp in ((1, .080), (2, .055)): f = f - .06 * np.exp(-(np.linalg.norm(P - J[i], axis=-1) / .80) ** 2) + amp * creases(P, J, i, x_, .075)      # bone, and the skin that has to reach round it
        t = (J[3] - J[2]) / np.linalg.norm(J[3] - J[2]); up = np.cross(x_, t); f = smin(f, blob(P, J[3] - t * .55 - up * r[3] * .42, (.62, .62, .62)), .25)      # the pad of the tip
        fingers = smin(fingers, f, .06); d = smin(d, blob(P, J[0] + [0, -.10, .42], (.74, .82, .58)), .42); e = P - J[0]; d = d + .035 * np.exp(-((e[..., 1] - .30) / .06) ** 2 - (e[..., 0] / .7) ** 2) * (e[..., 2] > 0)                # knuckles
        s0 = np.array([wrist[0] + (J[0][0] - wrist[0]) * .28, .9, .95]); k = J[0] + [0, -.5, .62]; ab = k - s0; t = np.clip(((P - s0) @ ab) / (ab @ ab), 0, 1); d = d - .115 * np.exp(-(np.linalg.norm(P - s0 - t[..., None] * ab, axis=-1) / .22) ** 2)      # tendons
    d = smin(d, fingers, .55); d = smin(d, blob(P, (-2.35, 5.0, -.35), (.95, 2.1, .85)), .9)                              # the muscle between thumb and finger
    arm = np.maximum((np.hypot((x - .15) / 1.24, (z + .05) / .86) - (2.10 + .055 * np.maximum(0, -y - 1.5))) * .9, y - 1.1); d = smin(d, arm, .9); d = d - .16 * np.exp(-(np.linalg.norm(P - np.array([2.05, -.9, .95]), axis=-1) / .75) ** 2)                    # wrist and the bone on its outer side
    d = d - .062 * veins(x, y) * np.clip(z / .5, 0, 1) * np.clip((8.6 - y) / 1.2, 0, 1)
    return d + .014 * np.sin(y * 3.1 + x * 1.7) * np.sin(x * 2.9 - y * .9)


def skin_tone(C, grad, pose, base):
    """what blood does to a hand: red over knuckles and tips, blue along the veins, dark in the creases, pale in the palm"""
    near = lambda p, r: np.exp(-(np.linalg.norm(C - p, axis=1) / r) ** 2); warm, dark = np.zeros(len(C)), np.zeros(len(C)); wave = lambda k, *w: np.sin(C @ np.array(w) * k) * np.sin(C @ np.array([-w[1], w[2], w[0]]) * k + 1.3)
    for f in FINGERS:
        J, r = chain(f, pose[f])
        for i, k in ((0, .75), (1, .85), (2, .60), (3, 1.)): warm = np.maximum(warm, k * near(J[i], 1.35 if i == 0 else .95))
        for i in (1, 2): dark = np.maximum(dark, creases(C, J, i, across(f), .085) * np.exp(-(np.linalg.norm(C - J[i], axis=1) / 1.25) ** 4))
    T = [np.array(p, float) for p in pose['thumb']]; warm = np.maximum(warm, np.maximum(.7 * near(T[2], 1.1), 1. * near(T[3], 1.05))); back, palm = np.clip(grad[:, 2], 0, 1), np.clip(-grad[:, 2], 0, 1)
    vein = veins(C[:, 0], C[:, 1]) * np.clip(back * 1.6, 0, 1) * (C[:, 2] > 0) * np.clip((8.6 - C[:, 1]) / 1.2, 0, 1); blotch = .5 * wave(1., 2.3, 1.1, .7) + .5 * wave(2.1, .9, 1.9, 1.3)
    mix = lambda k, c: 1 - k[:, None] * np.array(c); return np.array(base) * (1 + .06 * blotch[:, None] * np.array([.6, 1.2, 1.3])) * mix(warm, (-.05, .30, .33)) * mix(vein, (.20, .06, -.04)) * mix(dark, (.24, .38, .42)) * mix(palm, (-.10, -.13, -.15))


def hair(C, grad):
    """how thick the hair stands, 0..0.75: the outer side of wrist and arm, a little on the back"""
    y = C[:, 1]; return .75 * np.clip((3.2 - y) / 3.6, 0, 1) * np.clip(.35 + grad[:, 2] + .45 * grad[:, 0], 0, 1)


def nails(K, side, pose):
    """a nail on every finger, held a hair above the skin"""
    def one(tip, t, up, r):
        t, up = t / np.linalg.norm(t), up - t * (up @ (t / np.linalg.norm(t))); up /= np.linalg.norm(up); x = np.cross(t, up); c = tip - t * .16 + up * r * .90; bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=1)
        for v in bm.verts: q = v.co.copy(); w = c + x * q.x * r * .66 + t * q.y * r * .92 + up * (q.z * .055 - .30 * r * (q.x * .66) ** 2); v.co = (w[0] * CM * side, w[1] * CM, w[2] * CM)
        if side < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        K.add(bm, 'skin', wear=1); K.pieces[-1]['rgb'] = np.tile((.520, .325, .262), (len(K.pieces[-1]['V']), 1))
    for f in FINGERS: J, r = chain(f, pose[f]); x = np.array([math.cos(R(FINGERS[f][3])), -math.sin(R(FINGERS[f][3])), 0]); one(J[3], J[3] - J[2], np.cross(x, J[3] - J[2]), r[3] * .885)
    T = [np.array(p, float) for p in pose['thumb']]; one(T[3], T[3] - T[2], np.array([-.25, .30, .85]), .74)


def watch(K, side):
    """the captain's watch: steel, a leather strap, the time of the flight on its dial (page watch)"""
    C = K.frame((.0015 * side, -.0155, 0)); n = 40; ell = lambda a, g: ((.0262 + g) * math.cos(a), (.0184 + g) * math.sin(a) - .0005)
    C.loft('leather', [[(ell(a, g)[0], y, ell(a, g)[1]) for a in np.linspace(0, 2 * math.pi, n, endpoint=False)] for y, g in ((-.0098, .0006), (-.0098, .0022), (-.0085, .0028), (.0085, .0028), (.0098, .0022), (.0098, .0006))], True, wear=.4)
    D = C.frame((0, 0, 0), (0, R(-46 * side), 0)).frame((0, 0, .0226)); D.lathe('steel', (0, 0, 0), [(.0165, -.002), (.0196, .0010), (.0200, .0030), (.0200, .0062), (.0186, .0082), (.0172, .0088), (.0164, .0080), (.0160, .0060)], 44); D.screen('watch', (0, 0, .0062), .0322, .0322)
    for a in (0, 36, -36): D.lathe('steel', (.0203 * math.cos(R(a)), .0203 * math.sin(R(a)), .0045), [(.0024, 0), (.0026, .0006), (.0026, .0026), (0, .0030)], 14, (math.cos(R(a)), math.sin(R(a)), 0))
    for q in (-1, 1):
        for x in (-.0092, .0092): D.box('steel', (x, q * .0200, .0010), (.0032, .0078, .0052), .0012, (R(q * -24), 0, 0), 2)


def cuff(K, H, side, rgb, mat='suit'):
    """a shirt's cuff: doubled cloth, sewn at both edges, one button"""
    at = lambda a, y, g=0.: ((.0352 + g + .0010 * math.sin(a * 2 + 1)) * math.cos(a) * side + .0015 * side, y, (.0318 + g) * math.sin(a) - .0005); ring = np.linspace(0, 2 * math.pi, 48, endpoint=False)
    H.loft(mat, [[at(a, y + .0015 * math.sin(a * 3), g) for a in ring] for y, g in ((-.0285, -.0040), (-.0272, -.0006), (-.0280, .0010), (-.0300, .0013), (-.0560, .0016), (-.0800, .0010), (-.0815, -.0010), (-.0815, -.0040))], True, wear=0); K.pieces[-1]['rgb'] = np.tile(rgb, (len(K.pieces[-1]['V']), 1))
    for y in (-.0325, -.0775):
        P = [at(a, y + .0015 * math.sin(a * 3), .0014) for a in np.linspace(0, 2 * math.pi, 60)]
        for a, b in zip(P, P[1:]): a, b = Vector(a), Vector(b); H.lathe('paper', a, [(.0003, 0), (.0004, (b - a).length * .6)], 4, (b - a).normalized(), wear=0)
    a = R(148); n = Vector((math.cos(a) * side, 0, math.sin(a))); H.lathe('paper', Vector(at(a, -.055, .0012)), [(.0052, 0), (.0054, .0010), (.0042, .0018), (.0036, .0012), (0, .0012)], 20, n, wear=0)


def hem(K, H, side, rgb, mat):
    """a flying suit's cuff: a doubled band over the glove, sewn at both edges, its tab closed. mat webbing: the knit of a leather jacket"""
    at = lambda a, y, g=0.: ((.0402 + g + .0007 * math.sin(a * 3 + 1)) * math.cos(a) * side + .0015 * side, y + .0009 * math.sin(a * 2 + .6), (.0362 + g) * math.sin(a) - .0005); ring = np.linspace(0, 2 * math.pi, 52, endpoint=False); n = len(K.pieces); tint = lambda c: K.pieces[-1].__setitem__('rgb', np.tile(c, (len(K.pieces[-1]['V']), 1)))
    H.loft(mat, [[at(a, y, g) for a in ring] for y, g in ((-.0300, -.0060), (-.0286, -.0022), (-.0284, -.0002), (-.0296, .0012), (-.0330, .0016), (-.0480, .0018), (-.0620, .0014), (-.0652, .0004), (-.0664, -.0020), (-.0668, -.0060), (-.0672, -.0120))], True, wear=.1); tint(rgb)
    if mat != 'webbing':
        for y in (-.0322, -.0624):
            P = [Vector(at(a, y, .0019)) for a in np.linspace(0, 2 * math.pi, 56)]
            for a, b in zip(P, P[1:]): H.lathe('trim', a, [(.0003, 0), (.0005, (b - a).length * .62)], 4, (b - a).normalized(), wear=0)
        H.loft('black', [[at(a, y, g) for y, g in ((-.0570, .0012), (-.0572, .0030), (-.0552, .0034), (-.0390, .0034), (-.0370, .0030), (-.0372, .0012))] for a in np.linspace(R(48), R(122), 18)], sheet=False, wear=.3)
        e = R(48); H.loft('black', [[at(e + k, y, g) for y in np.linspace(-.0572, -.0370, 6)] for k, g in ((0, .0012), (-.02, .0024), (.012, .0034))], sheet=False, wear=.3)
    for p in K.pieces[n:]: p['late'] = True                # interior.py <id> late: what a bake from before it can still take on


def grow(pose, faces, h):
    """a hand's skin: vertices in centimetres, triangles, the way out at every vertex. Growing one takes a minute, so it is kept in work/hands"""
    key = hashlib.md5(repr((sorted((k, v) for k, v in pose.items() if k != 'bare'), bool(pose.get('bare')), faces, h, *[inspect.getsource(f) for f in ((bare_field, veins, creases) if pose.get('bare') else (field,)) + (blob, cone, smin, chain)], VEINS if pose.get('bare') else 0)).encode()).hexdigest()[:12]; folder = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work', 'hands'); path = os.path.join(folder, key + '.npz')
    if os.path.exists(path): z = np.load(path); return z['C'], z['T'], z['grad']
    lo, hi = np.array([-11.6, -6.6, -10.5]), np.array([6.5, 21, 4.2]); n = np.ceil((hi - lo) / h).astype(int); g = [lo[i] + h * np.arange(n[i]) for i in range(3)]; P = np.stack(np.meshgrid(*g, indexing='ij'), -1).astype(np.float32)
    D = np.concatenate([field(c, pose) for c in np.array_split(P, 24)]); vdb = openvdb.FloatGrid(9.); vdb.copyFromArray(D.astype(np.float32)); V, Q = vdb.convertToQuads(isovalue=0.)
    V = V * h + lo; me = bpy.data.meshes.new('g'); me.from_pydata(V.tolist(), [], Q.tolist()); me.update(); o = bpy.data.objects.new('g', me); bpy.context.scene.collection.objects.link(o)
    s = o.modifiers.new('s', 'SMOOTH'); s.factor = .5; s.iterations = 1 if pose.get('bare') else 2; m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, faces / (len(Q) * 2)); m2 = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
    bm = bmesh.new(); bm.from_mesh(m2); bmesh.ops.triangulate(bm, faces=bm.faces); bm.verts.index_update(); C = np.array([v.co[:] for v in bm.verts]); T = np.array([[v.index for v in f.verts] for f in bm.faces]); bm.free()
    e = .06; grad = np.stack([field(C + np.eye(3)[i] * e, pose) - field(C - np.eye(3)[i] * e, pose) for i in range(3)], -1); grad /= np.linalg.norm(grad, axis=1, keepdims=True); os.makedirs(folder, exist_ok=True); np.savez_compressed(path, C=C, T=T, grad=grad); return C, T, grad


def glove(K, side, pose, faces=11000, h=.115, hide=None):
    """adds the glove to K (hand frame) and returns a function that finds its surface"""
    C, T, grad = grow(pose, *((23000, .082) if pose.get('bare') else (faces, h))); bm = bmesh.new(); bv = [bm.verts.new(c) for c in C.tolist()]; [bm.faces.new([bv[i] for i in t]) for t in T.tolist()]
    # sage cloth on the back, leather on palm, fingers' insides and tips
    back = grad[:, 2].copy()
    for f in FINGERS:
        J, r = chain(f, pose[f])
        for i in range(3):
            t = J[i + 1] - J[i]; l = np.linalg.norm(t); t /= l; s = np.clip((C - J[i]) @ t, 0, l); near = np.linalg.norm(C - J[i] - s[:, None] * t, axis=1) < r[i] * 1.35; up = np.array([0, 0, 1.]) - t[2] * t; up /= max(1e-6, np.linalg.norm(up)); up = up if i == 0 or t[2] < .2 else up
            lateral = np.cross(t, (math.cos(R(FINGERS[f][3])), -math.sin(R(FINGERS[f][3])), 0)); lateral = -lateral if lateral @ up < 0 and i == 0 else lateral; back[near] = (grad @ (up if i == 0 else np.cross((math.cos(R(FINGERS[f][3])), -math.sin(R(FINGERS[f][3])), 0), t)))[near] if i < 2 else -1
    cloth = 1 / (1 + np.exp(-(back - .42) * 14)); cloth[C[:, 1] < -.2] = 1; strap = np.abs(C[:, 1] + 1.35) < 1.0
    rgb = np.array([.046, .042, .037]) * (1 - cloth[:, None]) + np.array([.066, .070, .051]) * cloth[:, None]; rgb[strap] = (.030, .031, .028)
    if hide: rgb[:] = hide                                 # all leather, as before there was cloth that does not burn
    if pose.get('bare'): rgb = skin_tone(C, grad, pose, pose['bare'])
    if pose.get('bare'):                                   # the skin's grain and its hairs run along the arm
        bm.normal_update(); grain = bm.loops.layers.uv.new('uv')
        for f in bm.faces:
            n = f.normal; a, b = (0, 2) if abs(n.y) > .85 else (2, 1) if abs(n.x) > abs(n.z) else (0, 1)
            for l in f.loops: l[grain].uv = (l.vert.co[a] * CM + 1, l.vert.co[b] * CM + 1)
    for v, c in zip(bm.verts, C): v.co = (c[0] * CM * side, c[1] * CM, c[2] * CM)
    if side < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    K.add(bm, 'skin' if pose.get('bare') else 'glove', wear=.15); K.pieces[-1]['rgb'] = rgb; K.pieces[-1]['smooth'] = True
    if pose.get('bare'): K.pieces[-1]['wear'] = np.round(hair(C, grad)[T].mean(1) * 4) / 4; nails(K, side, pose); return None

    def out(p, d):
        """walk from inside the glove along d to its skin, in metres of the hand frame"""
        t = np.linspace(0, 3.4, 220); q = np.array(p) + t[:, None] * np.array(d); f = field(q, pose); i = int(np.argmax(f > 0)); return Vector((q[i] + np.array(d) * .045) * CM * [side, 1, 1])
    seams(K, pose, out); return out


def seams(K, pose, out):
    """raised seams along both edges of each finger's back, and round the back of the hand"""
    for f in FINGERS:
        J, r = chain(f, pose[f]); x = np.array([math.cos(R(FINGERS[f][3])), -math.sin(R(FINGERS[f][3])), 0])
        for q in (-1, 1):
            path = []
            for i in range(2):
                t = J[i + 1] - J[i]; t = t / np.linalg.norm(t); up = np.cross(x, t); d = up * math.cos(R(58)) + x * q * math.sin(R(58))
                for s in np.linspace(.10 if i else .28, .97, 7): path.append(out(J[i] + (J[i + 1] - J[i]) * s, d))
            K.tube('webbing', bez(path, 40), .00062, 5, wear=0)
    line = [out((x, y, 0), d) for x, y, d in ((-3.1, 7.6, (-.55, 0, .83)), (-2.9, 5.2, (-.6, 0, .8)), (-2.3, 2.8, (-.55, 0, .83)), (-1.6, .8, (-.5, 0, .86)))]; K.tube('webbing', bez(line, 20), .00062, 5, wear=0)
    line = [out((x, y, 0), d) for x, y, d in ((3.6, 7.0, (.6, 0, .8)), (3.2, 4.8, (.62, 0, .78)), (2.6, 2.6, (.6, 0, .8)), (1.9, .8, (.55, 0, .83)))]; K.tube('webbing', bez(line, 20), .00062, 5, wear=0)
    for x in (-1.7, .5, 2.4): K.tube('webbing', bez([out((x + k * .15, y, 0), (0, 0, 1)) for k, y in enumerate((7.4, 6.4, 5.4, 4.4, 3.4, 2.4))], 30), .00055, 5, wear=0)
    T = [np.array(p, float) for p in pose['thumb']]
    for d in ((-.75, 0, .66), (.3, .5, .8)):               # both sides of the thumb
        d = np.array(d) / np.linalg.norm(d); K.tube('webbing', bez([out(T[i] + (T[i + 1] - T[i]) * t, d) for i, t in ((0, .45), (0, .8), (1, .2), (1, .6), (1, .95), (2, .4), (2, .8))], 36), .00055, 5, wear=0)
    tab = [out((x * .4, -1.35, 0), (x * .42, 0, 1)) for x in np.linspace(-1.9, 1.9, 11)]; K.sweep('black', [tuple(p + Vector((0, 0, .0002))) for p in tab], [(-.0082, -.001), (-.0082, .0012), (.0082, .0012), (.0082, -.001)], (0, 0, 1), wear=0)


COTTON = ('shirt', 'linen')                                 # woven too fine to see: the twill of a flying suit would cloud a white shirt
CLOTH = dict(suit=None, tan=(.112, .088, .058), navy=(.026, .031, .048), jacket=(.062, .036, .022), shirt=(.640, .650, .670), denim=(.090, .130, .200), linen=(.420, .380, .300))             # None keeps the material's own colour
LEGS = dict(jacket=(.098, .082, .054), shirt=(.046, .052, .074), denim=(.150, .128, .096), linen=(.080, .090, .105))


def sleeve(K, path, radii, mat='suit', folds=(), seed=3, n=36, m=84, bend=None, part=0, rgb=None):
    """a cloth tube along points: radii run with it; folds are (where 0..1, strength, slant)"""
    P = np.array(bez(path, m)); L_ = np.linspace(0, 1, len(P)); r = random.Random(seed); rows = []; ph = [r.random() * 6.28 for _ in range(12)]
    T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); up = np.array([0, 0, 1.])
    for i, (p, t) in enumerate(zip(P, T)):
        x = np.cross(t, up); x /= np.linalg.norm(x); y = np.cross(x, t); s = L_[i]; R0 = float(np.interp(s, np.linspace(0, 1, len(radii)), radii)); row = []
        for j in range(n):
            a = 2 * math.pi * j / n; k = .010 * math.sin(a * 2 + ph[0] + s * 5) + .014 * math.sin(a + ph[1] - s * 9) * math.sin(s * 14 + ph[2]) + .008 * math.sin(a * 5 + s * 21 + ph[3])
            for q, (c, amp, slant) in enumerate(folds):
                e = (s - c - slant * math.sin(a + ph[4 + q % 8])) / .022; k += amp * (math.exp(-e * e) - .55 * math.exp(-(e - 1.7) ** 2 / .8)) * (.35 + .65 * math.cos(a - ph[(5 + 3 * q) % 12]) ** 2)
            row.append(tuple(p + (x * math.cos(a) + y * math.sin(a)) * R0 * (1 + k)))
        rows.append(row)
    k = K.frame((0, 0, 0)); k.part = part; k.loft(mat, rows, True, caps=True, wear=.1)
    if rgb: K.pieces[-1]['rgb'] = np.tile(rgb, (len(K.pieces[-1]['V']), 1))
    if bend: piece = K.pieces[-1]; piece['bend'] = np.repeat([bend(s) for s in L_], n)


GRASP = dict(  # finger bends in degrees: knuckle, middle joint, last joint (and splay); thumb joints in cm
    block=dict(index=(24, 62, 40, 3), middle=(28, 66, 42, 0), ring=(34, 68, 42, -2), little=(40, 66, 42, -4), thumb=((-1.9, 2.4, -1.0), (-3.9, 5.2, -2.6), (-4.4, 7.9, -3.7), (-3.9, 10.2, -4.7))),
    stick=dict(index=(42, 66, 38, 6), middle=(62, 74, 48, 2), ring=(66, 76, 50, 0), little=(68, 74, 48, -4), thumb=((-1.9, 2.4, -.9), (-5.6, 3.6, -1.2), (-8.25, 4.8, -2.3), (-8.75, 6.6, -4.2))))


def crew(K, knee=True, cloth='suit', fighter=True, bare=None, bars=0):
    """K.hands: (kit frame of the moving part, side, grasp, wrist in that frame, elbow, shoulder), the last two in the cabin.
    bare: the colour of hands without gloves; the left one wears a watch. bars: gold on the shoulders."""
    for frame, side, grasp, (at, *turns), elbow, shoulder in K.hands:
        far = Vector(K.notes['gear']) - Vector(K.notes['throttle']) if 'throttle' in K.parts and frame.part == list(K.parts).index('throttle') and {'gear', 'throttle'} <= K.notes.keys() else None
        H = frame.frame(at, part='reach' if far else None)
        if far: K.notes['reach'] = [round(v, 4) for v in far]      # this hand can leave the throttle for the gear lever
        for a in turns: H = H.frame((0, 0, 0), a)
        if cloth == 'jacket': K.tints['webbing'] = (.115, .076, .048)      # waxed thread, a shade lighter than the hide
        glove(H, side, dict(GRASP[grasp], bare=bare), hide=(.070, .044, .028) if cloth == 'jacket' else None); K.tints.pop('webbing', None); w = lambda *p: tuple(H.M @ Vector((p[0] * CM * side, p[1] * CM, p[2] * CM))); e = Vector(elbow); s = Vector(shoulder)
        sleeve(K, [w(.1, -2.5, 0), w(.1, -5.5, -.1), tuple(Vector(w(.1, -9, -.3)) * .85 + e * .15), tuple(Vector(w(.1, -9, -.3)) * .35 + e * .65), tuple(e), tuple(e * .5 + s * .5 + Vector((.020 * side, 0, 0))), tuple(s), tuple(s * .5 + Vector((0, -.065, -.120))), (.02 * side, -.10, -.190)],
               ((.0270, .0290, .0375) if bare else (.0270, .0300, .0405)) + (.0490, .0540, .0560, .0600, .0660, .0760, .0720, .0600), folds=((.08, .10, .010), (.13, .14, .018), (.21, .10, -.025), (.28, .13, .025), (.37, .22, .016), (.42, .24, -.016), (.47, .18, .025), (.58, .12, -.025), (.68, .14, .02), (.80, .12, -.02)), seed=5 + side, part=H.part, rgb=CLOTH[cloth], mat='leather' if cloth == 'jacket' else 'paper' if cloth in COTTON else 'suit', bend=lambda t: 1 - min(1, max(0, (t - .13) / .32)) ** 1.5)
        if bare: cuff(K, H, side, CLOTH[cloth], 'paper' if cloth in COTTON else 'suit')
        elif cloth == 'jacket': hem(K, H, side, (.036, .023, .015), 'webbing')
        else: hem(K, H, side, tuple(c * 1.18 for c in CLOTH[cloth] or MATERIALS['suit'][0]), 'suit')
        if bare and side < 0: watch(H, side)
        if bars:                                           # a slide on the shoulder strap
            B = K.on(s + Vector((-.030 * side, -.012, .0800)), (side, 0, -.34), (0, side, 0)); B.box('suit', (0, 0, 0), (.092, .048, .005), .0020, None, 3); K.pieces[-1]['rgb'] = np.tile((.014, .016, .024), (len(K.pieces[-1]['V']), 1)); [B.box('yellow', (.030 - i * .0145, 0, .0028), (.0088, .0485, .0014), .0006, wear=.2) for i in range(bars)]
    for q in (-1, 1):                                      # legs, with the lacing of the G-suit
        hip, kn, ank = (q * .105, -.02, -.600), (q * .150, .455, -.560), (q * .130, .800, -.715)
        sleeve(K, [hip, (q * .125, .16, -.575), (q * .142, .33, -.556), kn, (q * .148, .60, -.640), ank], (.098, .096, .088, .080, .076, .070, .060, .056, .050), folds=((.06, .12, .03), (.16, .10, -.03), (.42, .08, .02), (.55, .16, .02), (.62, .18, -.02), (.80, .10, .03)), seed=9 + q, m=84, rgb=LEGS.get(cloth, CLOTH[cloth]))
        K.box('leather', (q * .128, .850, -.730), (.090, .250, .075), .030, (R(-24), 0, 0), 4); K.box('rubber', (q * .128, .846, -.772), (.096, .270, .022), .008, (R(-24), 0, 0), 2)
        if not fighter: continue
        lace = [(q * (.125 + .072), .10 + i * .013, -.560) for i in range(20)]
        for i, p in enumerate(lace[:-1]): K.tube('webbing', [(p[0] - q * .004 + (-1) ** i * .008, p[1], p[2] + .036), (p[0] + q * .002 - (-1) ** i * .008, p[1] + .013, p[2] + .030)], .0013, 5, wear=0)
    # vest with pouches, harness and buckle; on a flight deck only the overall
    rows = []
    for t in np.linspace(0, 1, 26):
        y, z, hw, dp = -.105 + .150 * t ** .8, -.215 - .335 * t, .185 - .015 * t, .118 + .030 * math.sin(math.pi * t); rows.append([(hw * math.copysign(abs(math.sin(a)) ** .85, math.sin(a)), y - .10 + dp * math.cos(a) ** (1 if abs(a) < 1.57 else 3) + .003 * math.sin(a * 9 + t * 17), z) for a in np.linspace(-1.75, 1.75, 45)])
    K.loft('canvas' if fighter else 'leather' if cloth == 'jacket' else 'paper' if cloth in COTTON else 'suit', rows, sheet=True, wear=.2)
    if not fighter:
        if CLOTH[cloth]: K.pieces[-1]['rgb'] = np.tile(CLOTH[cloth], (len(K.pieces[-1]['V']), 1))
        if bars:                                           # a dark tie on the shirt, held by its clip
            mid = [(-.205 + .150 * t ** .8 + .118 + .030 * math.sin(math.pi * t) + .005, -.215 - .335 * t, .014 + .024 * t) for t in np.linspace(0, .92, 18)]; K.loft('suit', [[(x * w, y - .004 * abs(x) ** 2, z) for x in (-1, -.5, 0, .5, 1)] for y, z, w in mid], sheet=True, wear=0); K.pieces[-1]['rgb'] = np.tile((.020, .024, .042), (len(K.pieces[-1]['V']), 1)); K.box('yellow', (0, mid[9][0] + .002, mid[9][1]), (.050, .004, .006), .0015, None, 2)
        return
    for q in (-1, 1):
        for z, h in ((-.330, .085), (-.440, .080)): P = K.frame((q * .095, .062 - (z < -.4) * -.018, z), (R(80), 0, 0)); P.box('canvas', (0, 0, .008), (.082, h, .030), .008, None, 3, wear=.3); P.box('canvas', (0, h * .30, .024), (.085, h * .42, .004), .0016, None, 2, wear=.4); P.lathe('steel', (0, h * .16, .026), [(.0062, 0), (.0056, .0016), (0, .0018)], 14)
    K.box('steel', (0, .078, -.355), (.052, .014, .040), .005, None, 3); K.box('red', (0, .087, -.355), (.030, .008, .018), .003, None, 2)
    for q in (-1, 1): K.loft('webbing', [[(q * (x + dx), y, z) for dx in (-.020, 0, .020)] for x, y, z in ((.105, -.075, -.200), (.090, .010, -.245), (.062, .056, -.300), (.028, .076, -.350))], sheet=True)
    if knee:                                               # kneeboard on the right thigh
        B = K.frame((.146, .335, -.4585), (R(6), R(4), R(-4))); B.box('panel', (0, 0, 0), (.138, .200, .005), .004, None, 3); B.box('paper', (.001, -.006, .0032), (.124, .176, .0012), .0005); B.box('alloy', (0, .092, .006), (.062, .014, .008), .003, None, 3)
        for z in (-.070, .055): B.loft('webbing', [[(x, z + d, .001 - .045 * max(0, abs(x) - .068) / .03) for d in (-.012, .012)] for x in (-.098, -.069, .069, .098)], sheet=True)
        for i, t in enumerate(('FLIGHT CARD', '1  FREQ      TWR 118.30', '2  FREQ      DEP 125.45', '3  ALT       AS CLEARED', '4  RIVER, THEN NORTH', '5  BRIDGE    TURN POINT', '6  HOME      BEFORE DARK')): B.text(t, (-.054, .070 - i * .0215, .0040), .0056 if i else .0066, 0, 'left', ink='printShade')
        B.tube('yellow', [(.052, -.085, .0062), (.049, .050, .0062)], .0027, 6); B.tube('black', [(.049, .050, .0062), (.0488, .061, .0062)], .0014, 6)


def shadow_only(K, seat=True):
    """helmet and shoulders: never seen, but the sun behind the pilot throws them on the panel"""
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=16, radius=1); bmesh.ops.transform(bm, matrix=Matrix.Translation((0, -.085, .012)) @ Matrix.Diagonal((.128, .155, .150, 1)), verts=bm.verts); K.add(bm, 'caster')
    K.box('caster', (0, -.12, -.235), (.44, .17, .11), .04, None, 3)
    if seat: K.box('caster', (0, -.33, .02), (.33, .16, .30), .02)
