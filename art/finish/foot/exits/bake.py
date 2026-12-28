"""A set of the ways out: put together, laid out flat, its light baked, written for the game.

    blender --background --factory-startup --python-exit-code 1 -t 8 --python art/finish/foot/exits/bake.py -- liner look      a few pictures of it (art/finish/foot/work/exits/liner-*.png), nothing is written for the game
    ... -- liner [samples]                                                                                              public/finish/foot/exits/liner.bin

Every corner knows three lights: the sky and the land that come in by the open door, and the lamps of the cabin with the door shut; large faces are cut up first, so that there are corners enough. What the
sun does is the game's (set-glsl.js)."""
import gzip, importlib, json, os, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..', '..', '..'); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
from shapes import *
argv = sys.argv[sys.argv.index('--') + 1:]; NAME = argv[0]; LOOK = argv[1:2] == ['look']; SPP = int(argv[1]) if len(argv) > 1 and argv[1].isdigit() else 128
WORK = os.path.join(HERE, '..', 'work', 'exits'); OUT = os.path.join(ROOT, 'public', 'finish', 'foot', 'exits'); os.makedirs(WORK, exist_ok=True); os.makedirs(OUT, exist_ok=True); T0 = time.time()
log = lambda *a: print('LOG %.0fs' % (time.time() - T0), *a, flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = 8
L = importlib.import_module(NAME); K = L.build(); EYE = np.array(L.EYE); import mathutils.bvhtree

# ---------------------------------------------------------------- join: corners as they are, faces, what each is made of
V, F, mat, part, wear, n0 = [], [], [], [], [], 0
for p in K.pieces:
    v = p['V']
    for f in p['F']:
        if p['sheet'] and not p.get('exact'):                                     # an open sheet turns its face to the eye
            a, b, c = v[f[0]], v[f[1]], v[f[2]]; n = np.cross(b - a, c - a)
            if len(f) > 3: n = n + np.cross(c - a, v[f[3]] - a)
            if np.dot(n, EYE - v[f].mean(0)) < 0: f = f[::-1]
        F.append([i + n0 for i in f]); mat.append(p['mat']); part.append(p['part'])
    w = p['wear'] if np.ndim(p['wear']) else np.full(len(v), float(p['wear'])); wear.append(np.asarray(w, float)); V.append(v); n0 += len(v)
V, wear = np.concatenate(V).astype(float), np.concatenate(wear); names = list(K.parts); USED = sorted(set(mat)); STUFF = [list(MATERIALS)[k] for k in USED]; mat = [USED.index(k) for k in mat]       # only what it is made of, counted anew
bm = bmesh.new(); lay = bm.verts.layers.float.new('w'); fm, fp = bm.faces.layers.int.new('m'), bm.faces.layers.int.new('p'); vs = [bm.verts.new(p) for p in V]
for v, w in zip(vs, wear): v[lay] = w
for f, m, p in zip(F, mat, part):
    try: q = bm.faces.new([vs[i] for i in f])
    except ValueError: continue
    q[fm], q[fp] = int(m), int(p)
GRAIN = getattr(L, 'GRAIN', lambda p: .12 + .10 * max(0, (p - Vector(EYE)).length - 1.6))                 # m between corners, at most, by where it is
THIN = {STUFF.index(s) for s in ('rail', 'rib', 'steel', 'yellow', 'alloy', 'black', 'hull', 'seal', 'scuff') if s in STUFF}                             # rails and ribs: their light changes slowly along them
for _ in range(0 if argv[1:2] == ['count'] and argv[2:] else 7):
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3]); long = [e for e in bm.edges if e.calc_length() > (6 if e.link_faces and all(f[fm] in THIN for f in e.link_faces) else 1.5) * GRAIN((e.verts[0].co + e.verts[1].co) / 2)]
    if not long: break
    bmesh.ops.subdivide_edges(bm, edges=long, cuts=1)
bmesh.ops.triangulate(bm, faces=bm.faces); bm.verts.index_update(); V, wear = np.array([v.co[:] for v in bm.verts]), np.array([v[lay] for v in bm.verts]); F = [[v.index for v in f.verts] for f in bm.faces]; mat, part = np.array([f[fm] for f in bm.faces]), np.array([f[fp] for f in bm.faces]); bm.free()
me = bpy.data.meshes.new('i'); me.from_pydata(V.tolist(), [], F); me.update(); me.polygons.foreach_set('use_smooth', [True] * len(F)); me.set_sharp_from_angle(angle=R(38))
ob = bpy.data.objects.new('i', me); sc.collection.objects.link(ob); w = ob.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = True; w.weight = 60
m2 = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); N = np.empty(len(m2.loops) * 3, np.float32); m2.corner_normals.foreach_get('vector', N); N = N.reshape(-1, 3); bpy.data.objects.remove(ob)
log('pieces', len(K.pieces), 'faces', len(F), 'corners', len(V), 'parts', names)

# ---------------------------------------------------------------- where each part stands with the door open
def moved(open_):
    P, how = V.copy(), {**(L.OPEN if open_ else getattr(L, 'SHUT', {})), **{n: dict(gone=1) for n in ('papers', 'arm')}}                                         # drawn shut or drawn open: the other one is told
    if how:
        of = np.zeros(len(V), int)
        for f, q in zip(F, part): of[f] = q
        for n, o in how.items():
            if n not in names: continue
            i = of == names.index(n); at = np.array(K.parts[n][:3]); m = np.eye(4)
            if 'turn' in o: a, axis = o['turn']; m = np.array(Matrix.Rotation(R(a), 4, Vector(axis)))
            P[i] = (P[i] - at) @ m[:3, :3].T + at + np.array(o.get('move', (0, 0, 0)))
            if o.get('gone'): P[i] = at + (0, 0, -50)
    return P


def stuff(k):
    m = bpy.data.materials.new(str(k)); m.use_nodes = True; b = m.node_tree.nodes.get('Principled BSDF'); c, rough, metal, *_, glow = MATERIALS[STUFF[k]]
    b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = max(0, metal) if LOOK else 0
    if glow and LOOK: b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = {1: 5., 2: 2.}.get(glow, .8)
    return m


def turned(open_):
    """the way every corner looks then: a part that has turned has turned its light too"""
    M, face = N.copy(), np.repeat(part, 3)
    for n, o in (L.OPEN if open_ else getattr(L, 'SHUT', {})).items():
        if 'turn' in o and n in names: i = face == names.index(n); M[i] = M[i] @ np.array(Matrix.Rotation(R(o['turn'][0]), 3, Vector(o['turn'][1]))).T
    return M


def place(P, N):
    m = bpy.data.meshes.new('o'); m.from_pydata(P.tolist(), [], F); used = sorted(set(mat.tolist()))
    for k in used: m.materials.append(stuff(k))
    m.polygons.foreach_set('material_index', [used.index(k) for k in mat]); m.polygons.foreach_set('use_smooth', [True] * len(F)); m.update()
    m.normals_split_custom_set([tuple(n) for n in N]); o = bpy.data.objects.new('o', m); sc.collection.objects.link(o); return o


def world(kind, k=1.):
    """light from outside: 'sky' from above the horizon, 'land' from below, None"""
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; t = w.node_tree; bg = t.nodes['Background']
    if not kind: bg.inputs[0].default_value = (0, 0, 0, 1); return
    g, s, c = t.nodes.new('ShaderNodeTexCoord'), t.nodes.new('ShaderNodeSeparateXYZ'), t.nodes.new('ShaderNodeMath'); c.operation = 'GREATER_THAN' if kind == 'sky' else 'LESS_THAN'; c.inputs[1].default_value = 0
    t.links.new(g.outputs['Generated'], s.inputs[0]); t.links.new(s.outputs[2], c.inputs[0]); t.links.new(c.outputs[0], bg.inputs[1]); bg.inputs[0].default_value = (k, k, k, 1)


def lamps(k=1.):
    out = []
    for g, m, sx, sy, power in K.lamps:
        l = bpy.data.lights.new('l', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y, l.energy = sx, sy, power * k; o = bpy.data.objects.new('l', l); o.matrix_world = Matrix(m); sc.collection.objects.link(o); out.append(o)
    return out


if argv[1:2] == ['count']:                                  # which stuff costs how many triangles, before and after the large ones are cut
    log('drawn', {n: sum(len(f) - 2 for p in K.pieces if p['mat'] == MAT[n] for f in p['F']) for n in STUFF}); log('cut', {n: int((mat == i).sum()) for i, n in enumerate(STUFF)}); sys.exit()
if LOOK:
    views = getattr(L, 'VIEWS', [('in', EYE, (-90, -2), 60, False), ('open', EYE, (-90, -8), 60, True)]); sc.cycles.samples = int(os.environ.get('SPP', 12)); sc.cycles.max_bounces = 5; sc.cycles.diffuse_bounces = 3; sc.cycles.use_adaptive_sampling = True; sc.cycles.use_denoising = True; sc.view_settings.view_transform = 'AgX'; sc.render.resolution_x, sc.render.resolution_y = 1200, 600
    for name, at, (yaw, pitch), lens, open_ in views:
        if len(argv) > 2 and name not in argv[2].split(','): continue
        o = place(moved(open_), turned(open_)); ls = lamps(8.); world('sky', 1.2 if open_ else .4); c = bpy.data.cameras.new('c'); c.angle = R(lens * 1.5); c.clip_start = .02; q = bpy.data.objects.new('c', c); q.location = at; q.rotation_euler = (R(90 + pitch), 0, R(-yaw)); sc.collection.objects.link(q); sc.camera = q
        sc.render.filepath = os.path.join(WORK, '%s-%s.png' % (NAME, name)); bpy.ops.render.render(write_still=True); log('picture', name)
        for x in [o, q, *ls]: bpy.data.objects.remove(x)
    sys.exit()

# ---------------------------------------------------------------- the light of every corner
sc.cycles.use_denoising = False; sc.cycles.max_bounces = 8; sc.cycles.diffuse_bounces = 6; corner = np.concatenate(F)


def light(o, spp):
    """of every corner of every face, as a white surface there would send it on"""
    if 'b' not in o.data.color_attributes: o.data.color_attributes.new('b', 'FLOAT_COLOR', 'CORNER')
    o.data.color_attributes.active_color = o.data.color_attributes['b']; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; sc.cycles.samples = spp
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS'); a = np.empty(len(corner) * 4, np.float32); o.data.color_attributes['b'].data.foreach_get('color', a); return a.reshape(-1, 4)[:, :3].mean(-1)


# Corners that stand at one place and look one way share what they have seen: the noise goes, the edges stay.
key = np.concatenate([np.round(V[corner] * 2000), np.round(N * 6), part[np.repeat(np.arange(len(F)), 3)][:, None]], 1).astype(np.int64); _, same = np.unique(key, axis=0, return_inverse=True); same = same.ravel()
share = lambda a: (np.bincount(same, a) / np.bincount(same))[same]
n = same.max() + 1; e = np.concatenate([same.reshape(-1, 3)[:, [0, 1]], same.reshape(-1, 3)[:, [1, 2]], same.reshape(-1, 3)[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
def hidden(P, N, reach=.030):
    """corners something else lies on: they have seen nothing, and would throw a dark star over the whole plate"""
    tree = mathutils.bvhtree.BVHTree.FromPolygons(P.tolist(), F); first = np.unique(same, return_index=True)[1]; out = np.zeros(n, bool)
    for i, c in enumerate(first): q = Vector(N[c]); out[i] = tree.ray_cast(Vector(P[corner[c]]) + q * .0012, q, reach)[0] is not None
    return out
def calm(a, lost, rounds=2):
    """neighbours on one smooth face lean on each other; who has seen nothing is told by those beside him"""
    x = np.bincount(same, a) / np.bincount(same); known = ~lost
    for _ in range(24):
        if known.all(): break
        k = known[e[:, 1]]; s, w = np.bincount(e[:, 0], k * x[e[:, 1]], n), np.bincount(e[:, 0], k.astype(float), n); new = ~known & (w > 0); x[new] = s[new] / w[new]; known = known | new
    for _ in range(rounds): r = np.sqrt(np.maximum(x, 0)); w = np.exp(-((r[e[:, 0]] - r[e[:, 1]]) / .05) ** 2); x = (x + np.bincount(e[:, 0], w * x[e[:, 1]], n)) / (1 + np.bincount(e[:, 0], w, n))
    return x[same]


got = {}; o = place(moved(True), turned(True)); lost = hidden(moved(True), turned(True)); log('covered corners', int(lost.sum()), 'of', n)
LIFT, GAIN = getattr(L, 'LIFT', 1.), getattr(L, 'GAIN', 1.)                              # below 1: a dark room as eyes see it that have been in there for a while; photographs from inside show it so
for kind in ('sky', 'land'): world(kind); got[kind] = np.clip(GAIN * np.clip(calm(light(o, SPP), lost), 0, 1) ** LIFT, 0, 1); log('lit by the', kind, 'mean', round(float(got[kind].mean()), 4), 'most', round(float(got[kind].max()), 2))
bpy.data.objects.remove(o); o = place(moved(False), turned(False)); world(None); ls = lamps(); got['lamp'] = calm(light(o, SPP), hidden(moved(False), turned(False))); full = float(np.percentile(got['lamp'][got['lamp'] > 0], 95)); got['lamp'] /= max(full, 1e-6); log('lit by its lamps')        # 1: as bright as the best lit wall

# ---------------------------------------------------------------- the file: corners that are the same become one. x into the cabin, y up, z aft
face = np.repeat(np.arange(len(F)), 3); turn = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
if getattr(L, 'REST', '') == 'shut':                      # drawn open, but told shut: only so can the game bend it with the hull it belongs to
    V = V.copy(); of = np.zeros(len(V), int)
    for f, q in zip(F, part): of[f] = q
    for n, o in L.SHUT.items():
        if 'turn' in o: q, at = names.index(n), np.array(K.parts[n][:3]); m = np.array(Matrix.Rotation(R(o['turn'][0]), 3, Vector(o['turn'][1]))); V[of == q] = (V[of == q] - at) @ m.T + at; N[part[face] == q] = N[part[face] == q] @ m.T
P = turn(V[corner]); unit = float(np.abs(P).max() / 32700); lit = np.stack([np.round(np.sqrt(np.clip(got[k], 0, 1)) * 255) for k in ('sky', 'land', 'lamp')], 1)
rows = np.concatenate([np.round(P / unit), (mat[face] * 32 + part[face])[:, None], np.round(turn(N) * 127), np.round(np.clip(wear[corner], 0, 2) * 63)[:, None], lit, np.full((len(corner), 1), 255)], 1).astype(np.int64)
keep, index = np.unique(rows, axis=0, return_inverse=True); index = index.ravel().reshape(-1, 3); big = len(keep) > 65535
info = dict(v=1, name=NAME, unit=unit, corners=len(keep), triangles=len(index), wide=big, lamp=full, parts=[dict(name=n, at=[round(x, 5) for x in (K.parts[n][0], K.parts[n][2], -K.parts[n][1])] if K.parts[n] else [0, 0, 0]) for n in names],
            stuffs=[dict(name=n, rgb=[round(x, 4) for x in m[0]], rough=m[1], metal=m[2], layer=m[3], bump=m[4], worn=[round(x, 3) for x in m[5]], wear=m[6], glow=m[7]) for n, m in ((n, MATERIALS[n]) for n in STUFF)], **getattr(L, 'INFO', {}))
head = json.dumps(info).encode(); head += b' ' * (-len(head) % 4)
planes = [keep[:, :4].astype('<i2'), keep[:, 4:8].astype('<i1'), keep[:, 8:12].astype('<u1')]
body = b''.join(p.T.tobytes() for p in planes); body += b'\0' * (-len(body) % 4) + np.diff(index.ravel(), prepend=0).astype('<i4').tobytes()                           # columns, and steps: they pack better
with open(os.path.join(OUT, NAME + '.bin'), 'wb') as f: f.write(gzip.compress(np.uint32(len(head)).tobytes() + head + body, 9))
log('corners', len(keep), 'triangles', len(index), 'file', os.path.getsize(os.path.join(OUT, NAME + '.bin')) // 1024, 'KB')
