"""NATURE: renders the sprays (sprays.py) into the leaf atlas.

  blender --background --factory-startup --python leaves.py -- <work dir> [cell ...]

One PNG a cell and pass, 512 px, 16 bit: colour (relative albedo, alpha = cover), normal,
number (0 wood, else the leaf's own), sky (share of open sky inside the spray).
atlas.py then assembles and packs them.
"""
import os, sys, time
import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sprays

args = sys.argv[sys.argv.index('--') + 1:]
OUT, only = args[0], args[1:]
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.device = 'CPU'
sc.cycles.use_denoising = False
sc.cycles.pixel_filter_type = 'BLACKMAN_HARRIS'
sc.cycles.filter_width = 1.3
sc.cycles.max_bounces = 4
sc.cycles.transparent_max_bounces = 4
sc.render.threads_mode = 'FIXED'
sc.render.threads = 4
sc.render.film_transparent = True
sc.render.resolution_x = sc.render.resolution_y = 512
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGBA'
sc.render.image_settings.color_depth = '16'
sc.view_settings.view_transform = 'Raw'
world = bpy.data.worlds.new('sky')
sc.world = world
world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
cam.data.type = 'ORTHO'
cam.data.ortho_scale = 2.
cam.location = (0, 1, 5)
sc.collection.objects.link(cam)
sc.camera = cam


def material(kind):
    m = bpy.data.materials.new(kind)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    out = t.nodes.new('ShaderNodeOutputMaterial')
    link = t.links.new
    if kind == 'sky':
        d, l, x = t.nodes.new('ShaderNodeBsdfDiffuse'), t.nodes.new('ShaderNodeBsdfTranslucent'), t.nodes.new('ShaderNodeMixShader')
        d.inputs[0].default_value = l.inputs[0].default_value = (.5, .5, .5, 1)
        x.inputs[0].default_value = .4
        link(d.outputs[0], x.inputs[1])
        link(l.outputs[0], x.inputs[2])
        link(x.outputs[0], out.inputs[0])
        return m
    e = t.nodes.new('ShaderNodeEmission')
    link(e.outputs[0], out.inputs[0])
    if kind == 'normal':  # turned to the camera on either side of a leaf
        g, v = t.nodes.new('ShaderNodeNewGeometry'), t.nodes.new('ShaderNodeVectorMath')
        v.operation = 'MULTIPLY_ADD'
        v.inputs[1].default_value = v.inputs[2].default_value = (.5, .5, .5)
        link(g.outputs['Normal'], v.inputs[0])
        link(v.outputs[0], e.inputs[0])
    else:
        a = t.nodes.new('ShaderNodeVertexColor')
        a.layer_name = 'col' if kind == 'colour' else 'num'
        link(a.outputs[0], e.inputs[0])
    return m


PASSES = {'colour': 48, 'normal': 32, 'number': 32, 'sky': 96}
MATS = {k: material(k) for k in PASSES}
for i, (name, _) in enumerate(sprays.CELLS):
    if only and name not in only:
        continue
    t0 = time.time()
    v, f, c, number = sprays.build(name)
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(v))
    me.vertices.foreach_set('co', v.astype(np.float32).ravel())
    me.loops.add(f.size)
    me.loops.foreach_set('vertex_index', f.astype(np.int32).ravel())
    me.polygons.add(len(f))
    me.polygons.foreach_set('loop_start', np.arange(0, f.size, 3, dtype=np.int32))
    me.update(calc_edges=True)
    for layer, value in (('col', c * .5), ('num', np.repeat(number[:, None], 3, 1))):
        a = me.color_attributes.new(layer, 'FLOAT_COLOR', 'POINT')
        a.data.foreach_set('color', np.c_[value, np.ones(len(v))].astype(np.float32).ravel())
    ob = bpy.data.objects.new(name, me)
    sc.collection.objects.link(ob)
    for kind, spp in PASSES.items():
        me.materials.clear()
        me.materials.append(MATS[kind])
        sc.cycles.samples = spp
        sc.render.filepath = os.path.join(OUT, f'{name}-{kind}.png')
        bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    print(f'[leaves] {name}: {len(f)} triangles, {time.time() - t0:.1f} s', flush=True)
