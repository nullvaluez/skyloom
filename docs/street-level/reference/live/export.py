"""Step 1 of the live proof: the scene of ../look as plain arrays for a WebGL page, with the light of the sky and every bounce traced and stored on its points.
  python export.py <folder> view=kerb grass=1 spp=48 lean=1 threads=4      then smooth.py, mortar.py and tone.py on the same folder"""
import bpy, sys, os, json, time, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); SC = os.path.join(HERE, '..', 'look'); ARGS = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:]; OUTDIR = os.path.abspath(ARGS[0]); os.makedirs(OUTDIR, exist_ok=True)
sys.path.insert(0, SC); os.chdir(SC); __file__ = os.path.join(SC, 'scene.py'); src = open('scene.py').read(); cut_at = src.index("exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'shot.py')"); exec(compile(src[:cut_at], 'scene', 'exec'))
from mathutils import Matrix, Vector
TT = time.time(); say = lambda *a: print(*a, round(time.time()-TT, 1), 's', flush=True)

# ---- light: the sky with and without the sun's disc
sun_el, sun_az = opt('sun', 21.), opt('turn', 238.); D = math.pi/180
wd = bpy.data.worlds.new('w'); S.world = wd; wd.use_nodes = True; t = wd.node_tree; t.nodes.clear(); sky = t.nodes.new('ShaderNodeTexSky'); sky.sky_type = 'MULTIPLE_SCATTERING'; sky.sun_disc = True; sky.sun_size = .53*D; sky.sun_elevation = sun_el*D; sky.sun_rotation = sun_az*D; sky.altitude = 280
for k, v in (('air_density', 1.), ('aerosol_density', .9), ('ozone_density', 1.4)):
    if hasattr(sky, k): setattr(sky, k, v)
bg = t.nodes.new('ShaderNodeBackground'); bg.inputs[1].default_value = opt('light', .11); o = t.nodes.new('ShaderNodeOutputWorld'); t.links.new(sky.outputs[0], bg.inputs[0]); t.links.new(bg.outputs[0], o.inputs[0])
r = S.render; r.engine = 'CYCLES'; c = S.cycles; c.device = 'GPU' if opt('gpu', 0) else 'CPU'; c.samples = opt('spp', 48); c.use_adaptive_sampling = False; c.max_bounces = 6; c.diffuse_bounces = 4; c.caustics_reflective = c.caustics_refractive = False; r.threads_mode = 'FIXED'; r.threads = opt('threads', 4)

# ---- what is drawn: one record a mesh, one a placing
class Rec: pass
meshes, places = {}, []
def split_long(co, tri, extra, most):
    """Cuts triangles until no edge is longer than `most` (m), so that light on their corners is fine enough."""
    for _ in range(12):
        a, b, d = co[tri[:, 0]], co[tri[:, 1]], co[tri[:, 2]]; L = np.stack([np.linalg.norm(b-a, axis=1), np.linalg.norm(d-b, axis=1), np.linalg.norm(a-d, axis=1)], 1); k = L.argmax(1); long = L.max(1) > most
        if not long.any(): break
        q = tri[long]; r = k[long]; i = np.arange(len(q)); p0, p1, p2 = q[i, r], q[i, (r+1) % 3], q[i, (r+2) % 3]; m = len(co) + i; co = np.concatenate([co, (co[p0]+co[p1])/2]); extra = np.concatenate([extra, (extra[p0]+extra[p1])/2])
        tri = np.concatenate([tri[~long], np.stack([p0, m, p2], 1), np.stack([m, p1, p2], 1)])
    return co, tri, extra
FINE = dict(walk=.5, drive=.6, kerb=.8, soil=0, road=1.6, bed=0, post=.3, mat=.3, fence=.5)
def record(me, fine=None):
    n, m = len(me.vertices), len(me.loops); co = np.empty(n*3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); me.calc_loop_triangles(); T = np.empty(len(me.loop_triangles)*3, np.int32); me.loop_triangles.foreach_get('loops', T)
    lv = np.empty(m, np.int32); me.loops.foreach_get('vertex_index', lv); nor = np.empty(m*3, np.float32); me.corner_normals.foreach_get('vector', nor); nor = nor.reshape(-1, 3)
    at = {}
    for k in ('tone', 'h'):
        a = me.attributes.get(k); v = np.full(n, .5 if k == 'tone' else 1., np.float32)
        if a: a.data.foreach_get('value', v)
        at[k] = v
    # corners that share place, normal and tone are one point
    key = np.concatenate([np.round(co[lv]*20000).astype(np.int64), np.round(nor*100).astype(np.int64), np.round(at['tone'][lv]*250).astype(np.int64)[:, None]], 1); _, first, inv = np.unique(key.view([('', np.int64)]*7).ravel(), return_index=True, return_inverse=True)
    P, E = co[lv][first], np.concatenate([nor[first], at['tone'][lv][first][:, None], at['h'][lv][first][:, None]], 1); tri = inv.ravel()[T].reshape(-1, 3)
    if fine: P, tri, E = split_long(P, tri, E, fine)
    return P.astype(np.float32), E.astype(np.float32), tri.astype(np.uint32)
dg = bpy.context.evaluated_depsgraph_get(); by = {}
for o in list(S.objects):
    if o.type not in ('MESH', 'FONT'): continue
    me = o.data if o.type == 'MESH' else bpy.data.meshes.new_from_object(o.evaluated_get(dg)); key = o.data.name; mat = o.material_slots[0].material.name if o.material_slots else 'none'; hero = o.name.startswith('hero-') and '.' not in o.name
    if key not in by:
        x = Rec(); x.name = key; x.P, x.E, x.T = record(me, .30 if key.startswith('hero-') else FINE.get(key.split('.')[0]) or None); by[key] = x
    places.append(dict(mesh=key, mat=mat, at=[round(v, 5) for row in o.matrix_world.transposed() for v in row], first=len(places)))
say('meshes', len(by), 'placings', len(places), 'points', sum(len(x.P) for x in by.values()), 'triangles', sum(len(x.T) for x in by.values()))

# ---- bake: only what stands near the eye; a mesh goes back into Blender as it will be drawn
LIT = lambda k: k.startswith('hero-') or k.split('.')[0] in ('walk', 'drive', 'kerb', 'road', 'soil', 'bed', 'pumpkin', 'stalk', 'pots', 'mat', 'post', 'flag', 'no', 'plate', 'tar', 'wreath', 'berries', 'fence', 'box', 'thuja', 'clump', 'mums')
hide = [o for o in S.objects if o.name.split('.')[0] in ('grass', 'leaves')]
for o in hide: o.hide_render = True
far = [o for o in S.objects if o.data and o.data.name.split('.')[0] in ('tree', 'tree2', 'crown') and '.' in o.name and abs(o.location.y) > 13]
for o in far: o.hide_render = True
def bake(keys, spp, at=None):
    """at: the x of the placing that is meant, for a mesh that stands in several places. Each house gets its own light: its neighbours and its side of the sun are its own."""
    c.samples = spp; objs2 = []; print({k: len(by[k].P) for k in keys if len(by[k].P) > 20000}, sum(len(by[k].P) for k in keys), flush=True)
    for k in keys:
        x = by[k]; same = [o for o in S.objects if o.type in ('MESH', 'FONT') and o.data.name == k]; src = same[0] if at is None else next(o for o in same if abs(o.matrix_world.translation.x-at) < .01); W = np.array(src.matrix_world); turned = np.linalg.det(W[:3, :3]) < 0; P, F = (x.P @ W[:3, :3].T.astype(np.float32) + W[:3, 3].astype(np.float32), x.T[:, ::-1]) if turned else (x.P, x.T)
        me = bpy.data.meshes.new('b-'+k); me.vertices.add(len(x.P)); me.vertices.foreach_set('co', P.astype(np.float32).ravel()); m = len(x.T); me.loops.add(m*3); me.loops.foreach_set('vertex_index', F.astype(np.int32).ravel()); me.polygons.add(m); me.polygons.foreach_set('loop_start', np.arange(0, m*3, 3, dtype=np.int32)); me.update(calc_edges=True)
        for a, col in (('tone', 3), ('h', 4)): me.attributes.new(a, 'FLOAT', 'POINT').data.foreach_set('value', x.E[:, col].copy())
        me.color_attributes.new('light', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color_index = 0; me.attributes.active_color_name = 'light'
        me.materials.append(src.material_slots[0].material); o = bpy.data.objects.new('b-'+k, me); S.collection.objects.link(o); o.matrix_world = Matrix.Identity(4) if turned else src.matrix_world; src.hide_render = True; objs2.append((k, o, src))
    out = {}
    for name, disc, direct in (('sky', False, True), ('all', True, False)):
        sky.sun_disc = disc; c.samples = spp if direct else spp*3//2; bpy.ops.object.select_all(action='DESELECT')
        for _, o, _ in objs2: o.select_set(True)
        bpy.context.view_layer.objects.active = objs2[0][1]; b = r.bake; b.use_pass_direct = direct; b.use_pass_indirect = not direct; b.use_pass_color = False; b.target = 'VERTEX_COLORS'; b.margin = 0
        bpy.ops.object.bake(type='DIFFUSE'); say('baked', name, len(objs2), 'meshes')
        for k, o, _ in objs2: v = np.empty(len(o.data.vertices)*4, np.float32); o.data.color_attributes['light'].data.foreach_get('color', v); out.setdefault(k, {})[name] = v.reshape(-1, 4)[:, :3]
    for k, o, src in objs2: bpy.data.objects.remove(o); src.hide_render = False
    return out
# two bakes: what comes straight from the sky without the sun's disc; then every bounce, the sun's and the sky's. Their sum is all a point gets but the sun itself.
# Where points lie close (bricks, laps, leaves) smooth.py takes the mean of many, few rays are enough; wide smooth faces show every blotch and get six times as many.
DENSE = lambda k: k in ('hero-side', 'hero-brick', 'hero-mortar', 'hero-roof', 'hero-room', 'hero-curtain', 'hero-blind', 'hero-shutter') or k.split('.')[0] in ('box', 'thuja', 'clump', 'mums', 'wreath', 'berries', 'bed', 'fence')
spp = opt('spp', 48); keys = [k for k in by if LIT(k)]; ours = [k for k in keys if k.startswith('hero-')]; NEXT = -7.5; L, L2 = {}, {}
for dense in (True, False):
    n = max(4, spp//6) if dense else spp; L |= bake([k for k in keys if DENSE(k) == dense], n); L2 |= bake([k for k in ours if DENSE(k) == dense], max(4, n*2//3), NEXT)     # and the house next door, which stands in the picture too
# the sun's own strength: a white card that faces it, with and without the disc
card = bpy.data.meshes.new('card'); d = Vector((math.sin(sun_az*D)*math.cos(sun_el*D), math.cos(sun_az*D)*math.cos(sun_el*D), math.sin(sun_el*D))); u = d.cross(Vector((0, 0, 1))).normalized(); v = d.cross(u); p0 = Vector((0, 0, 300)); card.from_pydata([tuple(p0+u*a+v*b) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [], [(0, 1, 2, 3)]); card.update()
if card.polygons[0].normal.dot(d) < 0: card.flip_normals()
card.color_attributes.new('light', 'FLOAT_COLOR', 'POINT'); card.attributes.active_color_name = 'light'; card.materials.append(plain('white', (.8, .8, .8), 1., spec=0.)); oc = bpy.data.objects.new('card', card); S.collection.objects.link(oc); got = {}
for disc in (True, False):
    sky.sun_disc = disc; c.samples = 4096; bpy.ops.object.select_all(action='DESELECT'); oc.select_set(True); bpy.context.view_layer.objects.active = oc; r.bake.use_pass_direct = r.bake.use_pass_indirect = True; r.bake.use_pass_color = False; r.bake.target = 'VERTEX_COLORS'; bpy.ops.object.bake(type='DIFFUSE'); q = np.empty(16, np.float32); card.color_attributes['light'].data.foreach_get('color', q); got[disc] = q.reshape(-1, 4)[:, :3].mean(0)
sun_rgb = got[True]-got[False]; say('sun', sun_rgb, 'sky on the card', got[False], 'direction', tuple(d))

# ---- the sky as a picture: behind the roofs, and in every gloss
bpy.data.objects.remove(oc); sky.sun_disc = False
for o in S.objects: o.hide_render = True
cam = bpy.data.cameras.new('sky'); co = bpy.data.objects.new('sky', cam); S.collection.objects.link(co); S.camera = co; co.location = (0, 0, 300); co.rotation_euler = (math.pi/2, 0, 0); cam.type = 'PANO'
try: cam.panorama_type = 'EQUIRECTANGULAR'
except AttributeError: cam.cycles.panorama_type = 'EQUIRECTANGULAR'
r.resolution_x, r.resolution_y = 1024, 512; c.samples = 4; S.view_settings.view_transform = 'Raw'; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '32'; r.filepath = os.path.join(OUTDIR, 'sky.exr'); bpy.ops.render.render(write_still=True)
im = bpy.data.images.load(r.filepath); px = np.empty(1024*512*4, np.float32); im.pixels.foreach_get(px); px.reshape(512, 1024, 4)[..., :3].astype(np.float32).tofile(os.path.join(OUTDIR, 'sky.bin'))

# ---- write
buf = open(os.path.join(OUTDIR, 'scene.bin'), 'wb'); info = {}
def put(a): at = buf.tell(); a.tofile(buf); pad = (-buf.tell()) % 4; buf.write(b'\0'*pad); return [at, int(a.size)]
for k, x in by.items():
    n = np.clip(np.round(x.E[:, :3]*127), -127, 127).astype(np.int8); td = np.clip(np.round(x.E[:, 3:5]*255), 0, 255).astype(np.uint8); e = dict(points=len(x.P), pos=put(x.P), nor=put(np.concatenate([n, np.zeros((len(n), 1), np.int8)], 1)), tone=put(np.concatenate([td, np.zeros_like(td)], 1)), tri=put(x.T))
    if k in L: e['sky'] = put(L[k]['sky'].astype(np.float16)); e['bounce'] = put(L[k]['all'].astype(np.float16))
    info[k] = e
    if k in L2: info['next-'+k[5:]] = dict(e, sky=put(L2[k]['sky'].astype(np.float16)), bounce=put(L2[k]['all'].astype(np.float16)))
for p in places:
    if p['mesh'] in L2 and abs(p['at'][12]-NEXT) < .01: p['mesh'] = 'next-'+p['mesh'][5:]
ex, ey = EYE; ez = float(gz(ex, ey, False)) + 1.65; aim, lens = dict(kerb=((6.55, 0, 2.35), 26), door=((7.62, 0, 1.40), 31), wide=((5.6, 0, 2.1), 20), window=((2.6, -.7, 1.75), 32))[VIEW]
json.dump(dict(meshes=info, places=places, sun=dict(dir=list(d), rgb=[float(v) for v in sun_rgb]), eye=[ex, ey, ez], aim=list(aim), lens=lens, view=VIEW, profile=[Y, Z]), open(os.path.join(OUTDIR, 'scene.json'), 'w')); say('written', buf.tell())
