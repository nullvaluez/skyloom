"""Look at a part before it goes into a cabin: blender --background --factory-startup --python preview.py -- out.png "python that fills K" "ex,ey,ez@tx,ty,tz:fov;..." [w h spp]"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
argv = sys.argv[sys.argv.index('--') + 1:]
import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)
from kit import *
import parts, pilot
out, code, cams = argv[:3]; w, h, spp = [int(a) for a in argv[3:6]] if len(argv) > 5 else (900, 700, 24); sc = bpy.context.scene; K = Kit()
exec(code, {**globals(), **vars(parts), **vars(pilot)})
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = 4; sc.cycles.samples = spp; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = w, h; sc.view_settings.view_transform = 'AgX'
mats = {}
for p in K.pieces:
    if p['V'].size == 0: continue
    F = p['F']; me = bpy.data.meshes.new('p'); me.from_pydata(p['V'].tolist(), [], F); me.polygons.foreach_set('use_smooth', [True] * len(F)); me.update(); me.set_sharp_from_angle(angle=R(50)); o = bpy.data.objects.new('p', me); sc.collection.objects.link(o); tint = p.get('rgb') is not None; key = (p['mat'], tint)
    if key not in mats:
        n = list(MATERIALS)[p['mat']]; m = mats[key] = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*MATERIALS[n][0], 1); b.inputs['Roughness'].default_value = MATERIALS[n][1]; b.inputs['Metallic'].default_value = MATERIALS[n][2]
        if tint: a = m.node_tree.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'c'; m.node_tree.links.new(a.outputs[0], b.inputs['Base Color'])
    me.materials.append(mats[key])
    if tint: c = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', np.concatenate([p['rgb'], np.ones((len(p['V']), 1))], 1).astype(np.float32).ravel())
wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[0].default_value = (.55, .62, .72, 1); wd.node_tree.nodes['Background'].inputs[1].default_value = .8
s = bpy.data.lights.new('s', 'SUN'); s.energy = 3.5; s.angle = .01; so = bpy.data.objects.new('s', s); so.rotation_euler = (R(50), R(-25), 0); sc.collection.objects.link(so)
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; cam.clip_start = .01
for i, c in enumerate(cams.split(';')):
    a, b = c.split('@'); b, fov = b.split(':'); e, t = Vector([float(x) for x in a.split(',')]), Vector([float(x) for x in b.split(',')]); co.location = e; co.rotation_euler = (t - e).to_track_quat('-Z', 'Y').to_euler(); cam.angle = R(float(fov)); sc.render.filepath = out.replace('.png', '%d.png' % i); bpy.ops.render.render(write_still=True)
print('PREVIEW', len(K.pieces), 'pieces', sum(len(p['F']) for p in K.pieces), 'faces')
