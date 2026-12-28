"""What grows before the houses of lib/fly/finish/doorstep/, as sixteen pictures on one sheet of 1024 px: sprays of clipped and of loose evergreens, twigs with
leaves and bare ones, dry flower heads, grasses. Leaf for leaf and twig for twig built as meshes and looked at from the front in Cycles; nothing is photographed.

  blender --background --factory-startup -t 8 --python art/finish/doorstep/twig.py -- [pixels] [samples]

Leaves in work/stuff: twig-tone.png  the colour as shades round a paint (half = the paint itself, sRGB), alpha = is there a leaf; twig-form.png  the normal, +y up.
The sheet has four rows of four, row 0 below; KINDS says what is where, garden.js knows them by the same numbers. A picture is one unit wide and high, what grows
out of the ground begins at the middle of its lower edge."""
import json, math, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); WORK = os.path.join(HERE, 'work', 'stuff'); os.makedirs(WORK, exist_ok=True)
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PX = int(A[0]) if A else 1024; SAMPLES = int(A[1]) if len(A) > 1 else 96
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
unit = lambda v: v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True))


class Plant:
    """triangles with a colour a corner; x -.5..5, y 0..1, z towards the eye"""
    def __init__(self, seed): self.r, self.V, self.C, self.F, self.n = np.random.default_rng(seed), [], [], [], 0
    def add(self, V, C, F): V = np.asarray(V, float); self.V.append(V); self.C.append(np.broadcast_to(np.asarray(C, float), V.shape).copy()); self.F.append(np.asarray(F, int) + self.n); self.n += len(V)
    def leaf(self, at, along, up, l, w, colour, fold=.35, droop=.25, tip=1.6, vein=.10):
        """a leaf from its stalk `at` along a way, its face to `up`, l long and 2 w wide; folded at its rib, its tip hanging"""
        along = unit(np.asarray(along, float)); side = np.cross(along, up); side = unit(side) if np.linalg.norm(side) > 1e-6 else np.array([1., 0, 0]); n = np.cross(side, along); T = np.linspace(0, 1, 6); V, C = [], []
        for t in T:
            b = w * math.sin(math.pi * t ** (1 / tip)) if 0 < t < 1 else 0.
            for s in (-1, 0, 1): V.append(np.asarray(at) + along * l * t + side * b * s + n * (abs(s) * b * fold - droop * l * t * t)); C.append(np.asarray(colour) * (1 + vein * (s == 0) + .06 * s))
        F = []
        for i in range(5):
            for j in (0, 1): a = i * 3 + j; F += [(a, a + 1, a + 4), (a, a + 4, a + 3)]
        self.add(V, C, F)
    def stick(self, p, q, a, b, colour, tip=1.):
        """a round twig from p to q, a and b thick at its ends: five sides are enough"""
        p, q = np.asarray(p, float), np.asarray(q, float); d = unit(q - p); u = np.cross(d, [0, 0, 1.]); u = unit(u) if np.linalg.norm(u) > 1e-4 else np.array([1., 0, 0]); v = np.cross(d, u); t = np.arange(5) * 2 * math.pi / 5; ring = np.cos(t)[:, None] * u + np.sin(t)[:, None] * v
        self.add(np.concatenate([p + ring * a, q + ring * b]), np.concatenate([np.tile(colour, (5, 1)), np.tile(np.asarray(colour) * tip, (5, 1))]), [f for i in range(5) for f in ((i, (i + 1) % 5, 5 + (i + 1) % 5), (i, 5 + (i + 1) % 5, 5 + i))])
    def blade(self, line, w, colour, top):
        """a blade of grass along a bowed line"""
        line = np.asarray(line, float); n = len(line); d = unit(np.gradient(line, axis=0)); side = unit(np.cross(d, [0, 0, 1.]) + [0, 0, 1e-6]); t = np.linspace(0, 1, n)[:, None]; k = w * (1 - t ** 2.5 * .92); a = float(self.r.uniform(-.7, .7)); side = unit(side * math.cos(a) + np.array([0, 0, 1.]) * math.sin(a))
        self.add(np.concatenate([line - side * k, line + side * k]), np.tile(np.asarray(colour) * (1 - t) + np.asarray(top) * t, (2, 1)), [f for i in range(n - 1) for f in ((i, i + n, i + n + 1), (i, i + n + 1, i + 1))])


def green(r, spread=.16, new=.18, dark=0.):
    """the shade of one leaf round its paint: some are new and pale, some old"""
    return (np.array([1.32, 1.24, .82]) if r.random() < new else np.array([.96, 1., .94])) * r.uniform(1 - spread, 1 + spread) * (1 - dark)

BARK = np.array([1., .93, .86])


def clipped(seed, long=.062, n=1500, tufts=150):
    """box or yew under the shears: small stiff leaves in tufts on short shoots, full in the middle, single shoots at the rim"""
    p = Plant(seed); r = p.r
    for _ in range(tufts):
        a, d = r.uniform(0, 2 * math.pi), .43 * math.sqrt(r.random()) * (1 if r.random() < .8 else .6); c = np.array([math.cos(a) * d, .5 + math.sin(a) * d, .16 * (1 - (d / .42) ** 2) + r.uniform(-.03, .03)]); way = unit(np.array([math.cos(a) * (.25 + d * 1.9), math.sin(a) * (.25 + d * 1.9) + .25, .75 - d * 1.2]) + r.normal(0, .28, 3)); l = r.uniform(.05, .10); p.stick(c - way * l, c + way * l * .5, .0035, .0018, BARK * .5)
        for k in range(n // tufts + 1):
            t = r.uniform(-.7, .6); q = c + way * l * t; b = unit(way * .8 + unit(r.normal(0, 1, 3)) * .95); p.leaf(q, b, unit(way + r.normal(0, .5, 3)), long * r.uniform(.75, 1.25), long * r.uniform(.17, .25), green(r, dark=.30 * max(0, -t)), .3, .1, 1.1)
    return p

def broad(seed, n=8, long=.17):
    """holly, laurel, rhododendron: leathery leaves in whorls at the ends of the shoots"""
    p = Plant(seed); r = p.r
    for i in range(n):
        a = (i - (n - 1) / 2) / n * 2.5 + r.normal(0, .12); base = np.array([a * .03, .02, -.04]); far = r.uniform(.52, 1.); end = np.array([math.sin(a) * .40 * far, .16 + .62 * math.cos(a) * far, r.uniform(-.08, .14)]); mid = (base + end) / 2 + [-.04 * math.sin(a), .05, .03]; p.stick(base, mid, .010, .007, BARK * .7); p.stick(mid, end, .007, .004, BARK * .8)
        for f in np.linspace(.35, 1, 9):
            q = mid + (end - mid) * f if f > .5 else base + (mid - base) * f * 2
            for k in range(2 if f < .95 else 6): b = unit(np.array([math.sin(a) * .35, .35, .45]) + unit(r.normal(0, 1, 3)) * 1.05); p.leaf(q, b, unit(np.array([0, .45, 1.]) + r.normal(0, .35, 3)), long * r.uniform(.7, 1.15), long * r.uniform(.17, .24), green(r, .14, .12), .28, .35, 1.25, .16)
    return p

def conifer(seed):
    """arborvitae, juniper: flat sprays of scales that fork and fork again"""
    p = Plant(seed); r = p.r
    def spray(q, way, l, w, depth):
        n = max(3, int(l / .030)); pts = [q]; d = way
        for _ in range(n): d = unit(d + r.normal(0, .05, 3) + [0, .02, 0]); pts.append(pts[-1] + d * l / n)
        for i in range(n): k = i / n; p.stick(pts[i], pts[i + 1], w * (1 - .6 * k), w * (1 - .6 * (k + 1 / n)), green(r, .14, .10) * (.72 + .4 * k) * (1.1 if depth else .8), 1.08)
        if depth < 2:
            for i in range(1, n):
                for s in (-1, 1):
                    if r.random() < (.95 if depth else .85): k = i / n; side = unit(np.cross(pts[i + 1] - pts[i], [0, 0, 1.])) * s; spray(pts[i], unit((pts[i + 1] - pts[i]) / np.linalg.norm(pts[i + 1] - pts[i]) + side * r.uniform(.75, 1.1) + [0, 0, r.normal(0, .25)]), l * (.40 - .22 * k) * r.uniform(.75, 1.15) * (1 if depth == 0 else .62), w * .92, depth + 1)
    for a in (-.75, -.42, -.12, .20, .50, .80): spray(np.array([a * .14, .01, r.uniform(-.05, .05)]), unit(np.array([math.sin(a), math.cos(a), r.uniform(-.1, .25)])), r.uniform(.62, .92) * (1 - .25 * abs(a)), .0085, 0)
    return p

def grow(p, q, way, l, w, depth, bare, tips, gnarl=.16, up=.10, forks=(2, 3), shade=1.):
    """one shoot that bends and forks; tips gets its ends and joints"""
    r = p.r; n = 4; pts = [np.asarray(q, float)]; d = way
    for i in range(n): d = unit(d + r.normal(0, gnarl, 3) * [1, 1, .8] + [0, up, 0]); pts.append(pts[-1] + d * l / n)
    for i in range(n): p.stick(pts[i], pts[i + 1], w * (1 - .11 * i), w * (1 - .11 * (i + 1)), BARK * shade * r.uniform(.86, 1.12) * (1.18 if depth <= 1 else .92))
    if depth <= 1: tips += [(pts[i], unit(pts[i] - pts[i - 1])) for i in range(1, n + 1)]
    if depth > 0:
        for k in range(r.integers(*forks, endpoint=True) + 1):
            i = n if k == 0 else r.integers(1, n + 1); side = unit(r.normal(0, 1, 3) * [1, .55, .75]); grow(p, pts[i], unit(d * .95 + side * r.uniform(.45, .85)), l * r.uniform(.58, .80), w * r.uniform(.56, .70), depth - 1, bare, tips, gnarl, up, forks, shade)

def twigs(seed, stems=5, spread=.95, depth=4, w=.0105, l=.30, leaves=0, long=.09, tall=1., gnarl=.16):
    """a shrub's shoots from the ground up: bare, or with leaves on the young wood"""
    p = Plant(seed); r = p.r; tips = []
    for i in range(stems): a = ((i + .5) / stems - .5) * spread * 1.7 + r.normal(0, .08); grow(p, [a * .05, 0, r.uniform(-.03, .03)], unit(np.array([math.sin(a), math.cos(a) * tall, r.uniform(-.15, .25)])), l * r.uniform(.85, 1.12), w * r.uniform(.75, 1.1), depth, not leaves, tips, gnarl)
    if leaves:
        r.shuffle(tips)
        for q, d in tips[:leaves]:
            b = unit(d * .5 + unit(r.normal(0, 1, 3)) + [0, .1, .25]); p.leaf(q, b, unit(np.array([0, .5, 1.]) + r.normal(0, .5, 3)), long * r.uniform(.7, 1.2), long * r.uniform(.24, .34), green(r, .2, .2), .25, .3, 1.35, .12)
    return p

def heads(seed):
    """hydrangea in winter: stiff stems, each with a dry head of papery flowers"""
    p = Plant(seed); r = p.r
    for i in range(6):
        a = (i - 2.5) * .24 + r.normal(0, .05); q = np.array([a * .06, 0, r.uniform(-.03, .03)]); e = np.array([math.sin(a) * .62, r.uniform(.56, .80), r.uniform(-.08, .14)]); m = (q + e) / 2 + r.normal(0, .02, 3); p.stick(q, m, .009, .007, BARK * .75); p.stick(m, e, .007, .005, BARK * .85); R = r.uniform(.085, .125)
        for _ in range(260):
            v = unit(r.normal(0, 1, 3) + [0, .25, .35]); c = e + v * [R * 1.1, R * .82, R]; k = np.array([1.45, 1.22, .92]) * r.uniform(.7, 1.15); s = unit(np.cross(v, r.normal(0, 1, 3)))
            for j in range(2): t = unit(s * math.cos(j * 1.6) + np.cross(v, s) * math.sin(j * 1.6)); p.leaf(c - t * R * .16, t, v, R * .34, R * .13, k, .15, -.2, 1., .02)
        for k in range(4): f = r.uniform(.25, .8); c = q + (e - q) * f; b = unit(np.array([(-1) ** k * r.uniform(.4, 1.), -.35, .5]) + r.normal(0, .3, 3)); p.leaf(c, b, [0, .3, 1.], r.uniform(.06, .10), .020, np.array([.80, .62, .42]) * r.uniform(.6, .9), .7, 1.0)
    return p

def grass(seed, n=260, tall=.95, lean=.42, plumes=10, short=.5):
    """a tuft that stands up out of the ground and bows over; in winter straw, with what is left of its plumes"""
    p = Plant(seed); r = p.r; t = np.linspace(0, 1, 9)[:, None]
    for i in range(n + plumes):
        ear = i >= n; a = float(np.clip(r.normal(0, .45 if ear else .62) * lean * 1.5, -.62, .62)); l = tall * (r.uniform(.86, 1.02) if ear else r.uniform(short, .92)); z = r.normal(0, .22); bow = (.08 if ear else r.uniform(.1, .55)) * np.sign(a) * abs(a) ** .5; x0 = r.normal(0, .045)
        line = np.concatenate([x0 + l * (math.sin(a) * t + bow * .55 * t ** 2.6), l * (math.cos(a) * t - abs(bow) * .42 * t ** 3.2), z * .2 + z * .35 * t], 1); k = r.uniform(.72, 1.2); p.blade(line, r.uniform(.0032, .0062) * (.6 if ear else 1), np.array([.78, .70, .56]) * k, np.array([1.22, 1.08, .82]) * k)
        if ear:
            for j in range(70): f = r.uniform(.80, 1.0); c = np.array([np.interp(f, t[:, 0], line[:, q]) for q in range(3)]); d = unit(line[-1] - line[-3]); b = unit(d + unit(r.normal(0, 1, 3)) * .42); p.leaf(c, b, [0, 0, 1.], .042 * (1.25 - f * .8) * 1.3, .0032, np.array([1.5, 1.36, 1.12]) * r.uniform(.8, 1.15), .1, .2, 1., 0)
    return p


# ---------------------------------------------------------------- the sheet; garden.js names them by these numbers
KINDS = ['box', 'yew', 'holly', 'laurel', 'cedar', 'juniper', 'leafy', 'leafy2', 'bare', 'bare2', 'heads', 'crown', 'grass', 'tuft', 'branch', 'green']
MAKE = [lambda: clipped(1), lambda: clipped(2, .080, 1100, 130), lambda: broad(3), lambda: broad(4, 11, .135), lambda: conifer(5), lambda: conifer(6), lambda: twigs(7, 6, 1.1, 3, .0100, .33, 420, .098), lambda: twigs(8, 8, 1.25, 3, .0095, .31, 560, .080),
        lambda: twigs(9, 6, 1.0, 5, .0100, .235), lambda: twigs(10, 7, 1.25, 5, .0090, .225, gnarl=.22), lambda: heads(11), lambda: twigs(12, 4, 1.0, 4, .0120, .28, 620, .060), lambda: grass(13), lambda: grass(14, 300, .80, .62, 0, .45), lambda: twigs(15, 3, .75, 5, .0110, .235, gnarl=.20), lambda: grass(16, 340, .90, .55, 0, .55)]


def sheet():
    import bpy
    V, C, F, n = [], [], [], 0
    for i, make in enumerate(MAKE):
        p = make(); v, c, f = np.concatenate(p.V), np.concatenate(p.C), np.concatenate(p.F); lo, hi = v[:, :2].min(0), v[:, :2].max(0); grounded = i not in (0, 1); k = min(.95 / max(hi[0] - lo[0], 1e-6), (.965 if grounded else .95) / max(hi[1] - (0 if grounded else lo[1]), 1e-6), 1.25)
        v = v * k if grounded else (v - [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, 0]) * k + [0, .5, 0]
        if grounded: v[:, 0] = np.clip(v[:, 0], -.487, .487)
        v[:, 1] = np.clip(v[:, 1], .006, .988); print('LOG', KINDS[i], len(v), 'corners', len(f), 'triangles', 'scale %.2f' % k, flush=True); V.append(v + [i % 4 + .5, i // 4, 0]); C.append(c); F.append(f + n); n += len(v)
    V, C, F = np.concatenate(V).astype(np.float32), np.concatenate(C).astype(np.float32), np.concatenate(F).astype(np.int32)
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = 8; sc.cycles.use_denoising = False; sc.render.film_transparent = True
    me = bpy.data.meshes.new('twig'); me.vertices.add(len(V)); me.vertices.foreach_set('co', V.ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(len(F), dtype=np.int32) * 3); me.update(calc_edges=True); me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
    me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.concatenate([C, np.ones((len(C), 1), np.float32)], 1).ravel()); sc.collection.objects.link(bpy.data.objects.new('twig', me))
    mat = bpy.data.materials.new('m'); mat.use_nodes = True; nt = mat.node_tree; nt.nodes.clear(); new, link = nt.nodes.new, nt.links.new; me.materials.append(mat); em, out, geo, col, ao, flip, sign, by = (new(k) for k in ('ShaderNodeEmission', 'ShaderNodeOutputMaterial', 'ShaderNodeNewGeometry', 'ShaderNodeVertexColor', 'ShaderNodeAmbientOcclusion', 'ShaderNodeVectorMath', 'ShaderNodeMath', 'ShaderNodeMath'))
    col.layer_name = 'col'; ao.samples = 16; ao.inputs['Distance'].default_value = .16; link(em.outputs[0], out.inputs[0]); sign.operation = 'MULTIPLY'; sign.inputs[1].default_value = -2.; by.operation = 'ADD'; by.inputs[1].default_value = 1.; link(geo.outputs['Backfacing'], sign.inputs[0]); link(sign.outputs[0], by.inputs[0]); flip.operation = 'SCALE'; link(geo.outputs['Normal'], flip.inputs[0])
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 4; co = bpy.data.objects.new('c', cam); co.location = (2, 2, 4); sc.collection.objects.link(co); sc.camera = co; cam.clip_start = .01; cam.clip_end = 9
    r = sc.render; r.resolution_x = r.resolution_y = PX; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '32'; r.image_settings.color_mode = 'RGBA'; sc.view_settings.view_transform = 'Raw'; r.filter_size = 1.1; got = {}
    for ch, sock in (('tone', col.outputs['Color']), ('form', geo.outputs['Normal']), ('open', ao.outputs['AO'])):
        for l in list(em.inputs[0].links): nt.links.remove(l)
        link(sock, em.inputs[0]); sc.cycles.samples = SAMPLES; f = os.path.join(WORK, f'twig-{ch}.exr'); r.filepath = f; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(f); a = np.empty(PX * PX * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im); os.remove(f); got[ch] = a.reshape(PX, PX, 4).astype(float)
    return got


def spread(a, w, turns=40):
    """what lies beside a leaf takes the colour of its neighbours, so that no smaller picture of it gets a dark rim"""
    out, k = a * w[..., None], w.copy()
    for _ in range(turns):
        s, n = out.copy(), k.copy()
        for d in ((0, 1), (0, -1), (1, 0), (-1, 0)): s += np.roll(out, d, (0, 1)); n += np.roll(k, d, (0, 1))
        hole = k < 1e-3; out[hole] = (s / np.maximum(n, 1e-9)[..., None])[hole] * np.minimum(1, n[hole])[..., None]; k[hole] = np.minimum(1, n[hole])
    return np.where((k > 1e-3)[..., None], out / np.maximum(k, 1e-9)[..., None], a.mean((0, 1)))


def save(path, a):
    import bpy
    h, w = a.shape[:2]; im = bpy.data.images.new('o', w, h, alpha=True); im.alpha_mode = 'CHANNEL_PACKED'; im.colorspace_settings.name = 'Non-Color'; b = np.ones((h, w, 4), np.float32); b[..., :a.shape[2]] = np.clip(a, 0, 1); im.pixels.foreach_set(b[::-1].ravel()); im.filepath_raw = path; im.file_format = 'PNG'; im.save(); bpy.data.images.remove(im)


got = sheet(); cover = np.clip(got['tone'][..., 3], 0, 1); part = lambda ch: got[ch][..., :3] / np.maximum(got[ch][..., 3:4], 1e-3)  # what the camera saw of a leaf, not of the air beside it
tone = part('tone') * np.clip(part('open')[..., :1], 0, 1) ** .8; form = part('form'); form[..., 2] = np.abs(form[..., 2]); form = unit(form * [1, 1, 1]); cell = PX // 4
for i in range(16): j, k = (i // 4) * cell, (i % 4) * cell; w = cover[j:j + cell, k:k + cell]; t = tone[j:j + cell, k:k + cell]; mean = (t * w[..., None]).sum((0, 1)) / max(1e-6, w.sum()); t *= .92 / max(1e-6, mean @ [.2126, .7152, .0722]); print('LOG', KINDS[i], 'covers %.2f' % (w > .5).mean(), flush=True)
solid = np.where(cover > .5, cover, 0); tone = spread(tone, solid); form = spread(form, solid); form = unit(form)
save(os.path.join(WORK, 'twig-tone.png'), np.concatenate([srgb(np.clip(tone * .5, 0, 1)), cover[..., None]], -1)); save(os.path.join(WORK, 'twig-form.png'), form * .5 + .5)
told = os.path.join(WORK, 'stuff.json'); meta = json.load(open(told)) if os.path.exists(told) else {}; meta['twig'] = dict(span=(1., 1.), low=0., high=0.); json.dump(meta, open(told, 'w'), indent=1); print('LOG twig done', flush=True)
