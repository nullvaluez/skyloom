"""The wing as a path tracer sees it from under it, in four lights: what the closed formula of lib/fly/finish/foot/kit/cloth-glsl.js is fitted to (fit.mjs).
Takes the first picture of plain flight and the cloth's dyes from ../work (node art/finish/foot/films.mjs) and leaves in ../work/look: up-<light>.png to look at, up-<light>.npy
(linear light, 720 x 480) and light.json, the light of every sky as white cloth in it would measure it. Cycles on the processor.

  blender --background --factory-startup -t 8 --python art/finish/foot/look/wing.py -- [noon,low,ahead,behind] [samples]
Axes of Blender here: x right, y ahead, z up, metres; origin between the shoulders."""
import json, math, os, sys
import bpy, mathutils
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); WORK = os.path.join(HERE, '..', 'work'); OUT = os.path.join(WORK, 'look'); os.makedirs(OUT, exist_ok=True)
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; WANT = (A[0] if A else 'noon,low,ahead,behind').split(','); SAMPLES = int(A[1]) if len(A) > 1 else 64
LIGHTS = dict(noon=(52, 25, -4.6), low=(8, -62, -3.2), ahead=(9, 8, -3.4), behind=(30, 200, -4.2))   # height and bearing of the sun from ahead, degrees; exposure of the picture
TOP = [.055, .10, .17, .27, .39, .52, .65, .78, .90, 1.]; LOW = [.02, .12, .25, .38, .52, .66, .84]; COLS, ROWS, TAIL, LIP, HALVES, CHORD, HALF = 37, 17, 9, 10, 18, 2.52, .40   # pattern.js
PORTS = ((.20, .52, .10, .085), (.40, .52, .115, .075), (.60, .50, .10, .050)); STRAIGHT = .38   # of what cloth lets through goes straight on
D = json.load(open(os.path.join(WORK, 'dyes.json'))); NYLON, RAMP, UNDER = D['nylon'], np.array(D['ramp']['top']), np.array(D['ramp']['low']); PALE, DARK = RAMP[0], RAMP[4]   # dyes.js

J = json.load(open(os.path.join(WORK, 'films.json'))); X = np.fromfile(os.path.join(WORK, 'films.f32'), np.float32, J['nodes'] * 3).reshape(-1, 3).astype(float); X = np.stack([X[:, 0], -X[:, 2], X[:, 1]], 1)
node = lambda c, r: X[c * ROWS + r]; CHAIN = [LIP + i for i in range(len(LOW))] + [TAIL]; STAB = COLS * ROWS
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = 8


def spline(P, x, t):
    """Catmull and Rom through rows P at uneven places x"""
    x = np.array(x); i = np.clip(np.searchsorted(x, t, 'right') - 1, 0, len(x) - 2); h = x[i + 1] - x[i]; u = ((t - x[i]) / h)[:, None, None]; m = np.gradient(P, x, axis=0); k = h[:, None, None]
    return (2 * u ** 3 - 3 * u ** 2 + 1) * P[i] + (u ** 3 - 2 * u ** 2 + u) * m[i] * k + (-2 * u ** 3 + 3 * u ** 2) * P[i + 1] + (u ** 3 - u ** 2) * m[i + 1] * k


def mesh(name, V, F, mat, uv, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata(np.asarray(V).reshape(-1, 3).tolist(), [], F); me.update(); idx = np.array([l.vertex_index for l in me.loops])
    me.uv_layers.new(name='uv').data.foreach_set('uv', np.asarray(uv).reshape(-1, 2)[idx].astype(np.float32).ravel()); me.polygons.foreach_set('use_smooth', [smooth] * len(F)); me.materials.append(mat)
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)


grid = lambda n, m, first=0: [(first + i * m + j, first + i * m + j + 1, first + (i + 1) * m + j + 1, first + (i + 1) * m + j) for i in range(n - 1) for j in range(m - 1)]
back = lambda c: NYLON[0] * np.asarray(c) ** NYLON[1] + .010
through = lambda c: NYLON[2] * np.asarray(c) ** NYLON[3] + .004


def cloth(name, R, T, sun=STRAIGHT):
    """nylon from pictures: what it sends back, what it lets through spread out, and what goes straight on; a little gloss"""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); new, link = nt.nodes.new, nt.links.new; uv = new('ShaderNodeUVMap'); uv.uv_map = 'uv'; pick = []
    for a in (R, T):
        h, w = a.shape[:2]; im = bpy.data.images.new(name, w, h, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; b = np.ones((h, w, 4), np.float32); b[..., :3] = a; im.pixels.foreach_set(b.ravel()); im.update()
        t = new('ShaderNodeTexImage'); t.image = im; t.extension = 'EXTEND'; link(uv.outputs[0], t.inputs[0]); pick.append(t.outputs[0])
    d, s, g, a1, a2, mx, gl, o = [new('ShaderNode' + n) for n in ('BsdfDiffuse', 'BsdfTranslucent', 'BsdfTransparent', 'AddShader', 'AddShader', 'MixShader', 'BsdfGlossy', 'OutputMaterial')]; k, q = new('ShaderNodeVectorMath'), new('ShaderNodeVectorMath'); k.operation = q.operation = 'SCALE'
    ray, mr = new('ShaderNodeLightPath'), new('ShaderNodeMapRange'); mr.inputs['To Min'].default_value = sun; mr.inputs['To Max'].default_value = sun * .12; link(ray.outputs['Is Camera Ray'], mr.inputs['Value']); link(mr.outputs[0], k.inputs[3]); link(pick[1], k.inputs[0]); q.inputs[3].default_value = 1 - sun; link(pick[1], q.inputs[0])
    gl.inputs['Roughness'].default_value = .34; mx.inputs[0].default_value = .035; link(pick[0], d.inputs[0]); link(q.outputs[0], s.inputs[0]); link(k.outputs[0], g.inputs[0]); link(d.outputs[0], a1.inputs[0]); link(s.outputs[0], a1.inputs[1]); link(a1.outputs[0], a2.inputs[0]); link(g.outputs[0], a2.inputs[1])
    link(a2.outputs[0], mx.inputs[1]); link(gl.outputs[0], mx.inputs[2]); link(mx.outputs[0], o.inputs[0]); return m


def skin(top, w=128, h=1024):
    """a skin as two pictures: its dyes, and what seams, hems, tapes and sewn squares leave of the light (dye() and seams() of the program)"""
    U, V = np.meshgrid((np.arange(HALVES * w) + .5) / w, (np.arange(h) + .5) / h); half = np.floor(U).astype(int); f = U - half; a = np.abs(half // 2 - 4); edge = np.minimum(f, 1 - f) * HALF; loaded = np.where(half % 2 == 0, f, 1 - f) * HALF; tape = lambda d, wide, soft: np.clip((wide - np.abs(d)) / soft + .5, 0, 1); px = HALF / w
    c = np.where(((np.abs(V - .30) < .055) & (a < 4))[..., None], DARK, RAMP[a]) if top else UNDER[a]
    left = (1 - .62 * tape(edge, .0065, px)) * (1 - .50 * tape(V - (TOP if top else LOW)[0], .008, .003)) * (1 - .55 * tape(V - 1, .006, .002))
    if top: left *= (1 - .30 * tape(V - .40, .003, .002)) * (1 - .30 * tape(V - .72, .003, .002))
    else:
        for x in (.12, .38, .66, .84): left *= 1 - .72 * tape(loaded, .024, px) * tape(V - x, .015, .002)
        for x in (.12, .66): left *= 1 - .42 * tape(V - x, .0042, .002)
    return cloth('top' if top else 'low', back(c) * (.55 + .45 * left[..., None]), through(c) * left[..., None])


plain = lambda c, name, sun, lets=1.: cloth(name, np.broadcast_to(back(c), (2, 2, 3)), np.broadcast_to(through(c) * lets, (2, 2, 3)), sun)
AC = 9; u = np.linspace(0, 1, AC); bow = np.stack([(1 - u) * (1 - 2 * u), 4 * u * (1 - u), u * (2 * u - 1)], 1); tt = TOP[0] + (1 - TOP[0]) * np.linspace(0, 1, 44) ** 1.25; tl = LOW[0] + (1 - LOW[0]) * np.linspace(0, 1, 34)
over = np.stack([spline(np.stack([[node(c, r)] for r in range(TAIL + 1)]), TOP, tt)[:, 0] for c in range(COLS)], 1); under = np.stack([spline(np.stack([[node(c, r)] for r in CHAIN]), LOW + [1.], tl)[:, 0] for c in range(COLS)], 1)
for S, t, top in ((over, tt, 1), (under, tl, 0)):
    V, F, Q = [], [], []
    for h in range(HALVES): F += grid(len(t), AC, h * len(t) * AC); V.append(np.einsum('ak,rkc->rac', bow, S[:, [2 * h, 2 * h + 1, 2 * h + 2]])); Q.append(np.stack(np.broadcast_arrays((h + u[None]) / HALVES, t[:, None]), -1))
    mesh('skin', np.stack(V), F, skin(top), np.stack(Q))
n, m = 60, 15; tr = np.linspace(TOP[0] + .004, .992, n); f = np.linspace(0, 1, m); M_RIB = plain(PALE, 'rib', .30, .8)
for c in range(0, COLS, 2):                       # ribs, with their holes; the outermost are closed
    a, b = (np.stack([np.interp(tr, t, S[:, c, k]) for k in range(3)], 1) for S, t in ((over, tt), (under, tl))); tall = np.linalg.norm(a - b, axis=1); F = []
    for q in grid(n, m):
        i, j = np.unravel_index(q[0], (n, m)); x, y = (tr[i] + tr[min(i + 1, n - 1)]) / 2 * CHORD, (f[j] + f[min(j + 1, m - 1)]) / 2 * tall[i]
        if c in (0, COLS - 1) or not any(((x - cx * CHORD) / rx) ** 2 + ((y - cy * np.interp(cx, tr, tall)) / ry) ** 2 < 1 for cx, cy, rx, ry in PORTS): F.append(q)
    mesh('rib', b[:, None] + (a - b)[:, None] * f[None, :, None], F, M_RIB, np.stack(np.broadcast_arrays(tr[:, None], f[None]), -1), False)
for e, c in ((0, 0), (1, COLS - 1)):              # stabilizers
    a, b = np.stack([node(c, LIP + i) for i in (1, 3, 5, 6)]), X[STAB + e * 4: STAB + e * 4 + 4]; w = np.linspace(0, 3, 22); a, b = (np.stack([np.interp(w, range(4), q[:, k]) for k in range(3)], 1) for q in (a, b)); d = np.linspace(0, 1, 7)
    mesh('stabilizer', a[:, None] + (b - a)[:, None] * d[None, :, None], grid(22, 7), plain(DARK, 'stab', .03), np.stack(np.broadcast_arrays(np.linspace(0, 1, 22)[:, None], d[None]), -1))
wing = list(sc.collection.objects)

wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; nt = wd.node_tree; sky = nt.nodes.new('ShaderNodeTexSky'); sky.sky_type = 'MULTIPLE_SCATTERING'; sky.altitude = 600; sky.sun_intensity = 1.; nt.links.new(sky.outputs[0], nt.nodes['Background'].inputs[0])
land = bpy.data.meshes.new('g'); s = 60000.; land.from_pydata([(-s, -s, -600), (s, -s, -600), (s, s, -600), (-s, s, -600)], [], [(0, 1, 2, 3)]); gm = bpy.data.materials.new('g'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.072, .071, .039, 1); gm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1; land.materials.append(gm); sc.collection.objects.link(bpy.data.objects.new('g', land))
white = bpy.data.materials.new('white'); white.use_nodes = True; nt = white.node_tree; nt.nodes.clear(); d, o = nt.nodes.new('ShaderNodeBsdfDiffuse'), nt.nodes.new('ShaderNodeOutputMaterial'); d.inputs[0].default_value = (1, 1, 1, 1); nt.links.new(d.outputs[0], o.inputs[0]); pm = bpy.data.meshes.new('p'); pm.from_pydata([(-.5, -.5, 0), (.5, -.5, 0), (.5, .5, 0), (-.5, .5, 0)], [], [(0, 1, 2, 3)]); pm.materials.append(white); probe = bpy.data.objects.new('p', pm); sc.collection.objects.link(probe)
lens = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', lens); sc.collection.objects.link(cam); sc.camera = cam; lens.clip_start = .01; lens.clip_end = 2e5; lens.sensor_fit = 'VERTICAL'; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.view_settings.view_transform = 'Raw'


def shot(name, w, h, samples, keep=False):
    sc.render.resolution_x, sc.render.resolution_y, sc.cycles.samples, sc.cycles.use_denoising = w, h, samples, keep; f = os.path.join(OUT, name + '.exr'); sc.render.filepath = f; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(f); a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im); os.remove(f); return a.reshape(h, w, 4)[::-1, :, :3]


told = {}
for name in WANT:
    el, az, ev = LIGHTS[name]; sky.sun_elevation, sky.sun_rotation = math.radians(el), math.radians(az)
    for q in wing: q.hide_render = True
    probe.hide_render = False; lens.angle = .2; r = {}                              # white cloth, level from above and below, and upright looking ahead
    for disc in (True, False):
        sky.sun_disc = disc; probe.rotation_euler = (0, 0, 0); r[disc] = []
        for z, look in ((2, (0, 0, 0)), (-2, (math.pi, 0, 0))): cam.location, cam.rotation_euler = (0, 0, z), look; r[disc].append(shot('probe', 16, 16, 64).mean((0, 1)) * math.pi)
    probe.rotation_euler = (math.radians(90), 0, 0); cam.location, cam.rotation_euler = (0, 2, 0), (math.radians(-90), math.radians(180), 0); front = shot('probe', 16, 16, 64).mean((0, 1)) * math.pi
    told[name] = dict(el=el, az=az, sun=((r[True][0] - r[False][0]) / math.sin(math.radians(el))).tolist(), up=r[False][0].tolist(), down=r[True][1].tolist(), front=front.tolist())
    for q in wing: q.hide_render = False
    probe.hide_render = True; sky.sun_disc = True; e = math.radians(82); sc.cycles.max_bounces, sc.cycles.transparent_max_bounces, sc.cycles.transmission_bounces, sc.cycles.diffuse_bounces, sc.cycles.sample_clamp_indirect = 14, 24, 12, 8, 8   # the eye of one who lays his head back
    lens.angle = math.radians(66); d = mathutils.Vector((0, math.cos(e), math.sin(e))); right = mathutils.Vector((1, 0, 0)); cam.location = (0, .115 * math.cos(e) - .11 * math.sin(e), .09 + .115 * math.sin(e) + .11 * math.cos(e)); cam.rotation_euler = mathutils.Matrix((right, right.cross(d), -d)).transposed().to_euler()
    a = shot('up', 720, 480, SAMPLES, True); np.save(os.path.join(OUT, f'up-{name}.npy'), a); im = bpy.data.images.new('see', 720, 480); b = np.ones((480, 720, 4), np.float32); b[..., :3] = np.clip(a[::-1] * 2 ** ev * .8, 0, 1) ** .4545; im.pixels.foreach_set(b.ravel()); im.filepath_raw = os.path.join(OUT, f'up-{name}.png'); im.file_format = 'PNG'; im.save(); print('LOG', name, 'done', flush=True)
f = os.path.join(OUT, 'light.json'); json.dump({**(json.load(open(f)) if os.path.exists(f) else {}), **told}, open(f, 'w'), indent=1)
