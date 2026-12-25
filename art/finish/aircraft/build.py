"""blender -b --factory-startup --python build.py -- <aircraft> <out dir> [shape]   parts -> atlas, occlusion, raw meshes, review scene.
`shape` stops after the scene, for quick clay pictures (review.py ... clay)."""
import bpy, importlib, json, os, sys, time
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from model import MATERIALS, Model
slug, OUT, QUICK = (sys.argv[sys.argv.index('--') + 1:] + [None])[:3]; os.makedirs(OUT, exist_ok=True); T0 = time.time(); log = lambda *a: print('[%s %.1fs]' % (slug, time.time() - T0), *a, flush=True)
air = importlib.import_module(slug); M = Model(slug, air.L); air.build(M); log(sum(len(p[4].F) for p in M.parts), 'triangles,', len(M.rig), 'moving parts'); 
if QUICK:
    for p in M.parts: p[4].UVN = np.zeros((len(p[4].V), 2))
else: log(M.pack(), 'islands at %.0f px/m' % M.ppm)

bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = 4
B = lambda a: np.stack([a[:, 0], -a[:, 2], a[:, 1]], 1).astype(np.float32); mats = {}
for n, (c, r, m, _e) in MATERIALS.items():
    q = bpy.data.materials.new(n); q.use_nodes = True; b = q.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = m; mats[n] = q
    if n == 'glass':
        for k, v in {'Transmission Weight': 1, 'IOR': 1., 'Coat Weight': 1., 'Coat Roughness': .015, 'Coat IOR': 1.62, 'Coat Tint': (1, .93, .80, 1)}.items(): b.inputs[k].default_value = v
AO = [None] * len(M.parts); objs = []
for r in M.rig:
    idx = [i for i, p in enumerate(M.parts) if p[0] == r['name']]
    if not idx: continue
    ts = [M.parts[i][4] for i in idx]; off = np.cumsum([0] + [len(t.V) for t in ts]); V, N, U = (np.concatenate([getattr(t, k) for t in ts]) for k in ('V', 'N', 'UVN')); F = np.concatenate([t.F + o for t, o in zip(ts, off)])
    me = bpy.data.meshes.new(r['name']); me.vertices.add(len(V)); me.vertices.foreach_set('co', (B(V) - B(np.array([r['pivot']]))).ravel()); me.loops.add(len(F) * 3); me.loops.foreach_set('vertex_index', F.astype(np.int32).ravel())
    me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, len(F) * 3, 3, dtype=np.int32)); names = list(dict.fromkeys(M.parts[i][1] for i in idx)); [me.materials.append(mats[n]) for n in names]
    me.polygons.foreach_set('material_index', np.concatenate([np.full(len(t.F), names.index(M.parts[i][1]), np.int32) for i, t in zip(idx, ts)])); me.update(); me.uv_layers.new(name='UVMap').data.foreach_set('uv', (U[F.ravel()] * [1, -1] + [0, 1]).astype(np.float32).ravel())
    me.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); me.normals_split_custom_set_from_vertices(B(N).tolist()); ob = bpy.data.objects.new(r['name'], me); ob.location = B(np.array([r['pivot']]))[0]; sc.collection.objects.link(ob)
    ob['drive'], ob['range'], ob['axis'] = r['drive'], r['range'], [float(v) for v in B(np.array([r['axis']]))[0]]; objs.append((ob, idx, off))
if QUICK: json.dump(dict(slug=slug, length=M.L, parts=M.rig, **M.info), open(os.path.join(OUT, 'model.json'), 'w')); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, slug + '.blend')); log('scene'); sys.exit()
# Occlusion per vertex with the doors shut and the wheels away: the state the aircraft flies in.
sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = 2.2; hidden = lambda o: o.name.startswith(('gear', 'wheel', 'canopy')); [setattr(o, 'hide_render', hidden(o)) for o, _, _ in objs]; sc.cycles.samples = 48; sc.render.bake.target = 'VERTEX_COLORS'
for ob, idx, off in objs:
    me = ob.data; me.color_attributes.active_color = me.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT'); a = np.ones(len(me.vertices) * 4, np.float32)
    if not hidden(ob): bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob; bpy.ops.object.bake(type='AO', target='VERTEX_COLORS'); me.color_attributes['ao'].data.foreach_get('color', a)
    a = a.reshape(-1, 4)[:, 0]
    for i, o in zip(idx, off):
        k, t = M.parts[i][2], M.parts[i][4]; AO[i] = np.maximum(a[o:o + len(t.V)], .06)
        # An intake is a dark hole from every side: light is gone within a stride of the lip, the fan is a gleam.
        if k == M.kinds.get('duct'): AO[i] = np.minimum(AO[i], .80 * np.exp(-np.abs(t.UV[:, 0] - t.UV[:, 0].min()) / M.info.get('duct', .30)) + .012)
        elif k == M.kinds.get('fan'): AO[i] = np.full(len(t.V), M.info.get('fan', .10))
        elif k == M.kinds.get('crew'): AO[i] = np.maximum(AO[i], .30)      # a flight deck has light of its own
[setattr(o, 'hide_render', False) for o, _, _ in objs]; log('occlusion'); M.write(OUT, AO); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, slug + '.blend')); log('written')
