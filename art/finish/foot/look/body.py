"""One's own body through a path tracer: the mesh of the game at a moment of a jump (body-moment.mjs), its own page of paint, cloth and steel as Cycles knows them, one sun and a sky.
What is wrong with it here is wrong with its form or its paint; what is only wrong in the game is wrong with the light of body-glsl.js.

  slot.cjs blender -- ecores.sh blender --background --factory-startup -t 8 --python body.py -- IN OUT name,name [wide high samples] [left,top,width,height in shares of the picture]"""
import json, os, sys
import bpy
import numpy as np
from mathutils import Matrix, Vector
HERE = os.path.dirname(os.path.abspath(__file__)); WORK = os.path.join(HERE, '..', 'work', 'body')
IN, OUT, names, *more = sys.argv[sys.argv.index('--') + 1:]; W, H, S = [int(x) for x in more[:3]] if len(more) > 2 else (2560, 720, 48); cut = [float(x) for x in more[3].split(',')] if len(more) > 3 else None
# kinds as in body-glsl.js: colour, how rough
KIND = {0: ((.066, .072, .051), .9), 1: ((.093, .099, .072), .9), 2: ((.098, .092, .068), .94), 3: ((.020, .032, .11), .8), 4: ((.62, .37, .045), .8), 5: ((.018, .018, .018), .42), 6: ((.55, .55, .55), .25), 7: ((.02, .02, .02), .3), 8: ((.56, .022, .014), .8), 9: ((.017, .017, .019), .85), 10: ((.017, .017, .019), .85), 11: ((.62, .37, .045), .8), 12: ((.62, .58, .48), .9), 13: ((.56, .40, .19), .3)}


def picture(name): im = bpy.data.images.load(os.path.join(WORK, f'page-{name}.png')); im.colorspace_settings.name = 'Non-Color'; return im


def stuff(kind, pages):
    colour, rough = KIND[kind]; m = bpy.data.materials.new(f'k{kind}'); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; link = t.links.new; new = t.nodes.new
    b.inputs['Base Color'].default_value = (*colour, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = float(kind in (6, 13))
    if kind in (0, 1, 2, 3, 4, 8, 9, 10, 11, 12): b.inputs['Sheen Weight'].default_value = .25; b.inputs['Sheen Roughness'].default_value = .5
    tone = new('ShaderNodeAttribute'); tone.attribute_name = 'tone'; base = new('ShaderNodeRGB'); base.outputs[0].default_value = (*colour, 1); mul = new('ShaderNodeVectorMath'); mul.operation = 'MULTIPLY'; link(base.outputs[0], mul.inputs[0]); link(tone.outputs['Fac'], mul.inputs[1]); last = mul.outputs[0]
    if kind <= 2:
        def tex(n): x = new('ShaderNodeTexImage'); x.image = pages[n]; x.interpolation = 'Cubic'; return x.outputs[0]
        grain = new('ShaderNodeMapRange'); link(tex('tone'), grain.inputs[0]); grain.inputs[3].default_value = .55; grain.inputs[4].default_value = 1.45; g = new('ShaderNodeVectorMath'); g.operation = 'MULTIPLY'; link(last, g.inputs[0]); link(grain.outputs[0], g.inputs[1]); last = g.outputs[0]
        if kind == 1: mix = new('ShaderNodeMix'); mix.data_type = 'RGBA'; r = new('ShaderNodeMapRange'); link(tex('stuff'), r.inputs[0]); r.inputs[1].default_value, r.inputs[2].default_value = .35, .65; link(r.outputs[0], mix.inputs[0]); link(last, mix.inputs[6]); mix.inputs[7].default_value = (.115, .110, .096, 1); last = mix.outputs[2]; q = new('ShaderNodeMapRange'); link(r.outputs[0], q.inputs[0]); q.inputs[3].default_value, q.inputs[4].default_value = .9, .5; link(q.outputs[0], b.inputs['Roughness'])
        mix = new('ShaderNodeMix'); mix.data_type = 'RGBA'; link(tex('thread'), mix.inputs[0]); link(last, mix.inputs[6]); mix.inputs[7].default_value = (.215, .215, .170, 1); last = mix.outputs[2]
        n = new('ShaderNodeNormalMap'); n.uv_map = 'u'; link(tex('lean'), n.inputs['Color']); link(n.outputs[0], b.inputs['Normal'])
    link(last, b.inputs['Base Color']); return m


def scene(name):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; M = json.load(open(os.path.join(IN, name + '.json'))); raw = open(os.path.join(IN, name + '.bin'), 'rb').read(); n, t = M['corners'], M['triangles']; at = 0
    def take(shape, kind=np.float32): nonlocal at; a = np.frombuffer(raw, kind, int(np.prod(shape)), at).reshape(shape); at += a.nbytes; return a
    V, N, uv, kt, F = take((n, 3)), take((n, 3)), take((n, 2)), take((n, 2)), take((t, 3), np.uint32); F = F[np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1) > 1e-10]
    me = bpy.data.meshes.new('body'); me.from_pydata(V.tolist(), [], F.tolist()); u = me.uv_layers.new(name='u'); u.data.foreach_set('uv', np.stack([uv[F.ravel(), 0], 1 - uv[F.ravel(), 1]], 1).astype(np.float32).ravel()); a = me.attributes.new('tone', 'FLOAT', 'POINT'); a.data.foreach_set('value', kt[:, 1].copy()); me.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); me.normals_split_custom_set_from_vertices((N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)).tolist())
    pages = {k: picture(k) for k in ('lean', 'shut', 'stuff', 'thread', 'tone')}
    kinds = sorted(set(kt[:, 0].astype(int))); [me.materials.append(stuff(k, pages)) for k in kinds]; me.polygons.foreach_set('material_index', np.array([kinds.index(int(k)) for k in kt[F[:, 0], 0]], np.int32)); o = bpy.data.objects.new('body', me); sc.collection.objects.link(o)
    for c in M['cords']:      # the brake lines
        P = np.array(c).reshape(-1, 3); cu = bpy.data.curves.new('cord', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = .0017; s = cu.splines.new('POLY'); s.points.add(len(P) - 1); s.points.foreach_set('co', np.concatenate([P, np.ones((len(P), 1))], 1).ravel()); q = bpy.data.objects.new('cord', cu); m = bpy.data.materials.new('cord'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.66, .62, .52, 1); m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .8; cu.materials.append(m); sc.collection.objects.link(q)
    # The light: a sun, a blue sky over a land that sends back a tenth, in his own frame.
    up, sun = np.array(M['up']), np.array(M['sun']); L = bpy.data.lights.new('sun', 'SUN'); L.energy = 4.2; L.angle = .0093; L.color = (1, .955, .87); so = bpy.data.objects.new('sun', L); so.rotation_mode = 'QUATERNION'; so.rotation_quaternion = Vector(sun).to_track_quat('Z', 'Y'); sc.collection.objects.link(so)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; t_ = w.node_tree; g = t_.nodes.new('ShaderNodeTexCoord'); d = t_.nodes.new('ShaderNodeVectorMath'); d.operation = 'DOT_PRODUCT'; d.inputs[1].default_value = up; t_.links.new(g.outputs['Generated'], d.inputs[0]); r = t_.nodes.new('ShaderNodeMapRange'); r.inputs[1].default_value, r.inputs[2].default_value = -1, 1; t_.links.new(d.outputs['Value'], r.inputs[0]); c = t_.nodes.new('ShaderNodeValToRGB'); e = c.color_ramp.elements; e[0].position, e[0].color = .47, (.115, .125, .085, 1); e[1].position, e[1].color = .505, (.62, .74, .95, 1); x = e.new(1.); x.color = (.10, .22, .55, 1); t_.links.new(r.outputs[0], c.inputs[0]); t_.links.new(c.outputs[0], t_.nodes['Background'].inputs['Color']); t_.nodes['Background'].inputs['Strength'].default_value = 1.15
    ahead, right, top = (np.array(M[k]) for k in ('ahead', 'right', 'top')); cam = bpy.data.cameras.new('c'); cam.sensor_fit = 'HORIZONTAL'; cam.sensor_width = 36; cam.lens = 18 / np.linalg.norm(right); cam.clip_start = .03; co = bpy.data.objects.new('c', cam); x, y = right / np.linalg.norm(right), top / np.linalg.norm(top); m = Matrix.Identity(4)
    for i in range(3): m[i][0], m[i][1], m[i][2], m[i][3] = x[i], y[i], -ahead[i], M['eye'][i]
    co.matrix_world = m; sc.collection.objects.link(co); sc.camera = co
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = S; sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPENIMAGEDENOISE'; sc.cycles.max_bounces = 5; sc.render.resolution_x, sc.render.resolution_y = W, H; sc.render.film_transparent = False; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
    if cut: r = sc.render; r.use_border = r.use_crop_to_border = True; r.border_min_x, r.border_max_x, r.border_max_y, r.border_min_y = cut[0], cut[0] + cut[2], 1 - cut[1], 1 - cut[1] - cut[3]
    sc.render.image_settings.file_format = 'PNG'; sc.render.filepath = os.path.join(OUT, name + '.png'); os.makedirs(OUT, exist_ok=True); bpy.ops.render.render(write_still=True); print('LOG', name, flush=True)


for name in names.split(','): scene(name)
