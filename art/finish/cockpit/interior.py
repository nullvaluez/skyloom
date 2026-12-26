"""Build one interior: join, find what the pilot can see, lay it out flat, bake the light, write work/<id>.*
blender --background --factory-startup --python interior.py -- vector [samples]     then: node pack.mjs vector     (look: shapes only; mend: what a finished bake has left out)
Sky, edges and creases go to a picture (a millimetre a texel); direction of the sky, bounced sun and lamps to the vertices."""
import gc, importlib, json, os, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
from kit import *
from islands import charts, pack
from sight import covered_but_seen, not_there_yet
from mathutils.kdtree import KDTree
argv = sys.argv[sys.argv.index('--') + 1:]; ID = argv[0]; LOOK = argv[1:2] == ['look']; MEND = argv[1:2] == ['mend']; SPP = int(argv[1]) if len(argv) > 1 and not LOOK and not MEND else 64; MAP = (16, 8) if LOOK else (4096, 2048)
if not LOOK and ID in ('bane', 'shrike'): MAP = (2048, 1024)
WORK = os.path.join(HERE, 'work'); os.makedirs(WORK, exist_ok=True)
T0 = time.time()


def held():
    """Memory this process has asked Windows for, GB: the PC is shared, and what counts is the highest number."""
    try:
        import ctypes; from ctypes import wintypes; C = type('C', (ctypes.Structure,), {'_fields_': [('cb', wintypes.DWORD), ('faults', wintypes.DWORD)] + [(n, ctypes.c_size_t) for n in ('peak', 'now', 'a', 'b', 'c', 'd', 'page', 'pagepeak', 'private')]}); c = C(); c.cb = ctypes.sizeof(C)
        k = ctypes.WinDLL('kernel32'); k.GetCurrentProcess.restype = wintypes.HANDLE; f = k.K32GetProcessMemoryInfo; f.argtypes = [wintypes.HANDLE, ctypes.c_void_p, wintypes.DWORD]; f(k.GetCurrentProcess(), ctypes.byref(c), c.cb); return '%.1f GB, most %.1f' % (c.private / 2 ** 30, c.pagepeak / 2 ** 30)
    except Exception as e: return str(e)


log = lambda *a: print('LOG %.0fs' % (time.time() - T0), *a, '[' + held() + ']', flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.render.threads_mode = 'FIXED'; sc.render.threads = 4; sc.cycles.use_denoising = False
try:                                                       # the graphics card bakes in seconds what four threads take ten minutes for
    assert not os.environ.get('BAKE_CPU'), 'asked for the processor'
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices(); [setattr(d, 'use', d.type == 'OPTIX') for d in pr.devices]
    sc.cycles.device = 'GPU' if any(d.use for d in pr.devices) else 'CPU'
except Exception as e: sc.cycles.device = 'CPU'; log('no graphics card:', e)
L = importlib.import_module('layout_' + ID); K = L.build(); PAGES = sorted({p['page'] for p in K.pieces if 'page' in p})
log('pieces', len(K.pieces), 'labels', len(K.labels), 'faces', sum(len(p['F']) for p in K.pieces), sc.cycles.device)
if SPP == 0: sys.exit()                                   # only a check that the layout builds

# ---------------------------------------------------------------- join
V, F, U, mat, part, page, wear, bend, rgb, n0 = [], [], [], [], [], [], [], [], [], 0; COLOR = [m[0] for m in MATERIALS.values()]
for p in K.pieces:
    v = p['V']; allu = np.concatenate([np.asarray(u, float) for u in p['U']]); base = np.floor(allu.min(0) / 8) * 8 if 'page' not in p else 0      # the file keeps 0..8 m
    w0 = len(wear)
    for f, u in zip(p['F'], p['U']):
        if p['sheet']:                                     # an open sheet turns its face to the eye, or up
            a, b, c = v[f[0]], v[f[1]], v[f[2]]; n = np.cross(b - a, c - a)
            if len(f) > 3: n = n + np.cross(c - a, v[f[3]] - a)
            if (n[2] if p['sheet'] == 'up' else np.dot(n, -v[f].mean(0))) < 0: f, u = f[::-1], u[::-1]
        F.append([i + n0 for i in f]); U.extend(np.asarray(u, float) - base); mat.append(p['mat']); part.append(p['part']); page.append(PAGES.index(p['page']) + 1 if 'page' in p else 0); wear.append(p['wear'][len(wear) - w0] if np.ndim(p['wear']) else p['wear'])
    bend.append(np.ones(len(v)) if p.get('bend') is None else p['bend']); rgb.append(np.tile(COLOR[p['mat']], (len(v), 1)) if p.get('rgb') is None else p['rgb']); V.append(v); n0 += len(v)
V, bend, rgb = np.concatenate(V), np.concatenate(bend), np.concatenate(rgb); me = bpy.data.meshes.new('i'); me.from_pydata(V.tolist(), [], F); me.update()
me.polygons.foreach_set('use_smooth', [True] * len(F)); me.set_sharp_from_angle(angle=R(50))
ob = bpy.data.objects.new('i', me); sc.collection.objects.link(ob); w = ob.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = True; w.weight = 60
m2 = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
N = np.empty(len(m2.loops) * 3, np.float32); m2.corner_normals.foreach_get('vector', N); N = N.reshape(-1, 3); bpy.data.objects.remove(ob)
log('joined verts', len(V), 'faces', len(F))

bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
Lu, Lm = (bm.loops.layers.uv.new(q) for q in ('uv', 'map')); Ln, Lw, Lc = (bm.loops.layers.float_vector.new(q) for q in 'nwc'); Fm, Fp, Fg, Fo = (bm.faces.layers.int.new(q) for q in 'mpgo')
i = 0
for f in bm.faces:
    k = f.index; f[Fm], f[Fp], f[Fg], f[Fo] = mat[k], part[k], page[k], k
    for l in f.loops: l[Lu].uv = U[i]; l[Ln] = N[i]; l[Lw] = (wear[k], bend[l.vert.index], 0); l[Lc] = rgb[l.vert.index]; i += 1


def split(edges):
    bmesh.ops.subdivide_edges(bm, edges=edges, cuts=1, use_grid_fill=True); big = [f for f in bm.faces if len(f.verts) > 4]
    if big: bmesh.ops.triangulate(bm, faces=big)


near = lambda e: (e.verts[0].co + e.verts[1].co).length < 2.4      # the nose stays coarse
for th in (.24, .12, .06, .032): split([e for e in bm.edges if e.calc_length() > th * (1 if near(e) else 6)])
log('30 mm verts', len(bm.verts))


def corners():
    """Unique vertices (x y z, normal, u v, map u v, wear, bend, material, part, page, colour) and triangles."""
    b2 = bm.copy(); bmesh.ops.triangulate(b2, faces=b2.faces); u, q = (b2.loops.layers.uv[x] for x in ('uv', 'map')); n, w, c = (b2.loops.layers.float_vector[x] for x in 'nwc'); m, p, g, o = (b2.faces.layers.int[x] for x in 'mpgo')
    rows = np.array([(*l.vert.co, *l[n], *l[u].uv, *l[q].uv, *l[w][:2], f[m], f[p], f[g], *l[c]) for f in b2.faces for l in f.loops], np.float32); of = np.array([f[o] for f in b2.faces]); b2.free()
    rows[:, 3:6] /= np.maximum(np.linalg.norm(rows[:, 3:6], axis=1, keepdims=True), 1e-6)
    key = np.round(rows * np.array([2e4] * 3 + [120] * 3 + [4e3] * 2 + [2e4] * 2 + [60, 100, 1, 1, 1] + [200] * 3, np.float32)).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); return rows[first], inv.reshape(-1, 3), of


FLAT, TREES = [], []
for nm, m in MATERIALS.items():
    q = bpy.data.materials.new(nm); q.use_nodes = True; nt = q.node_tree; nt.nodes.clear(); d = nt.nodes.new('ShaderNodeBsdfDiffuse'); o = nt.nodes.new('ShaderNodeOutputMaterial'); d.name, o.name = 'd', 'o'
    d.inputs[0].default_value = (*[c * (.6 if m[2] > 0 else 1) for c in m[0]], 1); nt.links.new(d.outputs[0], o.inputs[0]); FLAT.append(q)


def place(P, T, hidden=False):
    """Put triangles T of vertices P in the scene with their own normals, ready to bake to."""
    used = np.unique(T); at = np.full(len(P), -1); at[used] = np.arange(len(used)); Q, T = P[used], at[T]
    m = bpy.data.meshes.new('b'); m.from_pydata(Q[:, :3].tolist(), [], T.tolist()); m.update(); [m.materials.append(x) for x in FLAT]
    m.polygons.foreach_set('material_index', Q[T[:, 0], 12].astype(np.int32)); m.polygons.foreach_set('use_smooth', [True] * len(T)); m.normals_split_custom_set_from_vertices(Q[:, 3:6].tolist())
    if not hidden: m.uv_layers.new(name='map').data.foreach_set('uv', Q[T.ravel(), 8:10].ravel())
    o = bpy.data.objects.new('b', m); sc.collection.objects.link(o); m.color_attributes.active_color = m.color_attributes.new('b', 'FLOAT_COLOR', 'POINT'); return o, used


world = bpy.data.worlds.new('w'); sc.world = world; world.use_nodes = True; wn, wl = world.node_tree.nodes, world.node_tree.links; bg = wn['Background']


def sky(kind):
    """one: uniform white. x y z: brighter to that side, .5 + .5 * direction. off: black."""
    for q in list(wl):
        if q.to_node == bg: wl.remove(q)
    bg.inputs[0].default_value = (0, 0, 0, 1) if kind == 'off' else (1, 1, 1, 1); bg.inputs[1].default_value = 1
    if kind in 'xyz':
        g, d, a = wn.new('ShaderNodeTexCoord'), wn.new('ShaderNodeVectorMath'), wn.new('ShaderNodeMath'); d.operation = 'DOT_PRODUCT'; d.inputs[1].default_value = [float(kind == c) for c in 'xyz']
        a.operation = 'MULTIPLY_ADD'; a.inputs[1].default_value = a.inputs[2].default_value = .5; wl.new(g.outputs['Generated'], d.inputs[0]); wl.new(d.outputs['Value'], a.inputs[0]); wl.new(a.outputs[0], bg.inputs[0])


def bake(o, passes, spp):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; sc.cycles.samples = spp
    bpy.ops.object.bake(type='DIFFUSE', pass_filter=passes, target='VERTEX_COLORS'); a = np.empty(len(o.data.vertices) * 4, np.float32); o.data.color_attributes['b'].data.foreach_get('color', a); return a.reshape(-1, 4)[:, :3].mean(1)


def lamp_box(P, T):
    """The head box as the only lamp lights what the pilot can see."""
    o, used = place(P, T, True); sky('off'); e = bmesh.new(); bmesh.ops.create_cube(e, size=1); bmesh.ops.scale(e, vec=L.SEAT['head'], verts=e.verts); em = bpy.data.meshes.new('e'); e.to_mesh(em); eo = bpy.data.objects.new('e', em); eo.location = L.SEAT.get('eye', (0, 0, 0)); sc.collection.objects.link(eo)
    lm = bpy.data.materials.new('e'); lm.use_nodes = True; b = lm.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value = (1, 1, 1, 1); b.inputs['Emission Strength'].default_value = 60; em.materials.append(lm)
    lit = np.zeros(len(P), bool); lit[used] = bake(o, {'DIRECT'}, 256) > 0; bpy.data.objects.remove(eo); bpy.data.objects.remove(o)
    ring = np.zeros(len(P), bool); ring[T[lit[T].any(1)]] = True; seen = ring[T].any(1)
    # A plate can show between the keys that cover all its corners: keep what faces the eye close to anything seen.
    c, n = P[T, :3].mean(1), np.cross(P[T[:, 1], :3] - P[T[:, 0], :3], P[T[:, 2], :3] - P[T[:, 0], :3]); L2 = np.flatnonzero(lit); kd = KDTree(len(L2)); [kd.insert(P[i, :3], i) for i in L2]; kd.balance()
    reach = np.where(np.linalg.norm(c, axis=1) < 1.3, .035, .4)
    for i in np.flatnonzero(~seen & ((n * -c).sum(1) > 0)): seen[i] = kd.find(c[i])[2] < reach[i]
    more = covered_but_seen(P, T, ~seen, L.SEAT.get('eye', (0, 0, 0)), L.SEAT['head']); log('in sight with all corners covered', int(more.sum())); return seen | more


def write(Q, I, light):
    np.concatenate([Q, light], 1).astype('<f4').tofile(os.path.join(WORK, ID + '.vert')); I.astype('<u4').tofile(os.path.join(WORK, ID + '.index'))
    json.dump(dict(id=ID, vertices=len(Q), triangles=len(I), pages=PAGES, parts=K.parts, labels=K.labels, rubs=K.rubs, clear=K.clear, materials=MATERIALS, map=MAP, seat=L.SEAT, reach=K.notes.get('reach'), grip=K.notes.get('throttle'), wiper=K.notes.get('wiper')), open(os.path.join(WORK, ID + '.json'), 'w')); log('WROTE vertices', len(Q), 'triangles', len(I))


if LOOK:                                                   # shapes, colours, letters and sun, the shade only guessed from the way a face points
    P, T, of = corners(); n = P[:, 3:6]; one = np.full(len(P), .22); near_lamp = np.full(len(P), .12); n = n * .13; b = np.full(len(P), .02)
    write(P, T, np.stack([one, n[:, 0], n[:, 1], n[:, 2], b, b * 0, b * 0, b * 0, near_lamp, near_lamp, near_lamp], 1)); np.tile(np.array([.24, 0, 1], '<f4'), (MAP[1], MAP[0], 1)).tofile(os.path.join(WORK, ID + '.map')); sys.exit()

if MEND:                                                   # what a finished bake has left out although it is in sight; `node pack.mjs <id>` adds it with the light of the surfaces beside it
    P, T, of = corners(); q = np.fromfile(os.path.join(WORK, ID + '.vert'), '<f4').reshape(-1, 29)[:, :3]; I = np.fromfile(os.path.join(WORK, ID + '.index'), '<u4').reshape(-1, 3)
    near_to = lambda m: [tuple(k) for k in np.round(m * 2e3).astype(int)]; have = set(near_to(q[I].mean(1))); miss = np.array([k not in have for k in near_to(P[T][:, :, :3].mean(1))])
    log('left out', int(miss.sum()), 'of', len(T)); miss = covered_but_seen(P, T, miss, L.SEAT.get('eye', (0, 0, 0)), L.SEAT['head']); miss = not_there_yet(P, T, miss, q, I); P[T[miss]].reshape(-1, P.shape[1]).astype('<f4').tofile(os.path.join(WORK, ID + '.mend')); log('MENDED', int(miss.sum())); sys.exit()

# ---------------------------------------------------------------- what is seen gets its own patch of the picture
P, T, of = corners(); seen = lamp_box(P, T); shown = np.zeros(len(F), bool); shown[of[seen]] = True; keep = np.flatnonzero(shown); log('faces seen', len(keep), 'of', len(F))
first = np.cumsum([0] + [len(f) for f in F]); sub = [F[i] for i in keep]; su = np.concatenate([np.asarray(U[first[i]:first[i + 1]]) for i in keep]); pv = np.array([page[i] for i in keep])
rows = np.repeat(pv, [len(f) for f in sub]) > 0; su[rows] = V[np.concatenate(sub)][rows][:, [0, 2]]      # a display's own uv is its page; here it needs metres
chart = charts(sub, su); at2, texel = pack(sub, su, V, chart, *MAP); log('charts', len(np.unique(chart)), 'texels a metre', round(texel))
spot = {k: at2[a:b] for k, a, b in zip(keep, np.cumsum([0] + [len(f) for f in sub]), np.cumsum([len(f) for f in sub]))}
# New vertices of a split edge got interpolated corners, so the layout is worked out for the original corners and spread the same way.
b0 = bmesh.new(); b0.from_mesh(me); b0.faces.ensure_lookup_table()


def inside(p, a, b, c):
    """barycentric coordinates of p dropped onto a triangle"""
    u, v, w = b - a, c - a, p - a; uu, uv, vv, wu, wv = u.dot(u), u.dot(v), v.dot(v), w.dot(u), w.dot(v); d = uu * vv - uv * uv
    if d < 1e-18: return -9, 5, 5
    q, r = (vv * wu - uv * wv) / d, (uu * wv - uv * wu) / d; return 1 - q - r, q, r


for f in bm.faces:
    q = spot.get(f[Fo])
    if q is None: continue
    src = b0.faces[f[Fo]]; uv0 = [l.vert.co for l in src.loops]; tris = [(0, j, j + 1) for j in range(1, len(uv0) - 1)]
    for l in f.loops:
        best, val = 9e9, None
        for a, b, c in tris:                               # the triangle of the original face this corner lies in
            r = inside(l.vert.co, uv0[a], uv0[b], uv0[c]); out = -min(r)
            if out < best: best, val = out, r[0] * q[a] + r[1] * q[b] + r[2] * q[c]
        l[Lm].uv = val
b0.free(); log('laid out')

# ---------------------------------------------------------------- refine where the reach of the sky changes
if len(bm.verts) < 200000:                                 # the decks are divided so finely that this adds one vertex in a hundred, for six minutes
    P, T, of = corners(); o, used = place(P, T, True); sky('one'); s = np.zeros(len(P)); s[used] = bake(o, {'DIRECT'}, 32); bpy.data.objects.remove(o)
    kd = KDTree(len(P)); [kd.insert(c, i) for i, c in enumerate(P[:, :3])]; kd.balance()
    split([e for e in bm.edges if e.calc_length() > .015 and near(e) and abs(s[kd.find(e.verts[0].co)[1]] - s[kd.find(e.verts[1].co)[1]]) > .14]); log('refined verts', len(bm.verts))
P, T, of = corners(); log('corners', len(P), 'triangles', len(T)); seen = lamp_box(P, T) & shown[of]; log('seen', int(seen.sum()), 'of', len(T))
o, used = place(P, T[seen]); place(P, T[~seen], True)      # hidden faces still block and bounce light
bm.free(); bpy.data.meshes.remove(me); bpy.data.meshes.remove(m2); del F, U, N, V, mat, part, page, wear, bend, rgb, spot, sub, su, rows, chart, at2; gc.collect(); log('cleared')      # the light needs all the room there is

# ---------------------------------------------------------------- the picture: sky, worn edges, creases
D = {'DIRECT', 'INDIRECT'}; W, H_ = MAP; im = bpy.data.images.new('map', W, H_, float_buffer=True)
for q in FLAT: t = q.node_tree.nodes.new('ShaderNodeTexImage'); t.image = im; t.name = 't'; q.node_tree.nodes.active = t


def picture(spp, **kw):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; sc.cycles.samples = spp; bpy.ops.object.bake(target='IMAGE_TEXTURES', margin=4, margin_type='EXTEND', **kw)
    a = np.empty(W * H_ * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(H_, W, 4)[:, :, :3].copy()      # row 0 is v = 0, as the loader wants it


sky('one'); full = picture(SPP * 20, type='DIFFUSE', pass_filter=D).mean(-1); log('picture: sky')
for q in FLAT:
    nt = q.node_tree; e, c, a, b, i = (nt.nodes.new('ShaderNode' + x) for x in ('Emission', 'CombineColor', 'AmbientOcclusion', 'AmbientOcclusion', 'Invert')); a.inside = True; a.samples = b.samples = 12
    a.inputs['Distance'].default_value = .0024; b.inputs['Distance'].default_value = .014; nt.links.new(a.outputs['AO'], c.inputs[1]); nt.links.new(b.outputs['AO'], c.inputs[2]); nt.links.new(c.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], nt.nodes['o'].inputs[0])
sky('off'); marks = picture(max(8, SPP // 2), type='EMIT'); log('picture: edges and creases')
for q in FLAT: q.node_tree.links.new(q.node_tree.nodes['d'].outputs[0], q.node_tree.nodes['o'].inputs[0])
np.stack([full, 1 - marks[..., 1], marks[..., 2]], -1).astype('<f4').tofile(os.path.join(WORK, ID + '.map'))

# ---------------------------------------------------------------- the vertices: direction of the sky, bounced sun, lamps
A, B, G = {}, {}, {}
for k in ('one', 'x', 'y', 'z'): sky(k); A[k] = bake(o, D, SPP * 2); B[k] = bake(o, {'INDIRECT'}, SPP * 2)
for q in (A, B):
    for k in 'xyz': q[k] = 2 * q[k] - q['one']
sky('off'); GROUPS = ('flood', 'glow', 'console'); log('light')
for g in GROUPS:
    lamps = []
    for _, m, sx, sy, power in [q for q in K.lamps if q[0] == g]:
        a = bpy.data.lights.new('a', 'AREA'); a.shape = 'RECTANGLE'; a.size, a.size_y, a.energy = sx, sy, power; x = bpy.data.objects.new('a', a); x.matrix_world = Matrix(m); sc.collection.objects.link(x); lamps.append(x)
    G[g] = bake(o, D, SPP * 4); [bpy.data.objects.remove(x) for x in lamps]
log('lamps')

# ---------------------------------------------------------------- two smoothing steps between coplanar neighbours take the last grain out
at = np.full(len(P), -1); at[used] = np.arange(len(used)); Q, I = P[used], at[T[seen]]; ed = np.unique(np.sort(np.concatenate([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]), 1), axis=0)
d = np.linalg.norm(Q[ed[:, 0], :3] - Q[ed[:, 1], :3], axis=1); w = np.where((Q[ed[:, 0], 3:6] * Q[ed[:, 1], 3:6]).sum(1) > .97, np.exp(-(d / .016) ** 2), 0)
raw = np.stack([*(A[k] for k in ('one', 'x', 'y', 'z')), *(B[k] for k in ('one', 'x', 'y', 'z')), *(G[g] for g in GROUPS)], 1)
for _ in range(2):
    acc, ws = raw.copy(), np.ones(len(raw)); np.add.at(acc, ed[:, 0], raw[ed[:, 1]] * w[:, None]); np.add.at(acc, ed[:, 1], raw[ed[:, 0]] * w[:, None]); np.add.at(ws, ed[:, 0], w); np.add.at(ws, ed[:, 1], w); raw = acc / ws[:, None]
write(Q, I, raw)
