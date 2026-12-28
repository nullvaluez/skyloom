"""The same house under the same sky, as a path tracer sees it: what the game's program is held against, and what it is fitted to.

  node art/finish/doorstep/truth.mjs SHEET.mjs work/truth/NAME                                  the house, its laps and battens as boards
  ... doorstep-stand.cjs OUT shots.json      with "dump": true                                  the sky and the light of a picture (NAME.sky.f32, NAME.light.json)
  blender --background --factory-startup -t 8 --python art/finish/doorstep/truth.py -- HOUSE SKYSTEM OUT.f32 [samples] [bare]

Leaves OUT.f32 (rgba floats, lowest row first): the stand shows it with "through". bare: everything a grey of a half, for the light alone. Cycles on the processor.
Axes: the house's x stays, its z (to the street) becomes -y, its height z."""
import json, math, os, sys
import bpy, mathutils
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); STUFF = os.path.join(HERE, 'work', 'stuff'); A = sys.argv[sys.argv.index('--') + 1:]; HOUSE, SKY, OUT = A[:3]; SAMPLES = int(A[3]) if len(A) > 3 else 64; BARE = 'bare' in A
J = json.load(open(HOUSE + '.json')); raw = open(HOUSE + '.bin', 'rb').read(); L = json.load(open(SKY + '.light.json')); META = json.load(open(os.path.join(STUFF, 'stuff.json')))
part = lambda k, t: np.frombuffer(raw, t, J['parts'][k][1], J['parts'][k][0]); at = part('at', np.float32).reshape(-1, 3); nor = part('nor', np.float32).reshape(-1, 3); aux = part('aux', np.float32).reshape(-1, 2); tag = part('tag', np.uint32); idx = part('idx', np.uint32).reshape(-1, 3)
turn = lambda a: np.stack([a[..., 0], -a[..., 2], a[..., 1]], -1); lin = lambda c: tuple((v / 255 / 12.92 if v / 255 <= .04045 else ((v / 255 + .055) / 1.055) ** 2.4) for v in c)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = 8; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 8; sc.cycles.diffuse_bounces = 6; sc.cycles.sample_clamp_indirect = 6; sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = .02

# ---- stuffs
def node(nt, kind, **inputs):
    n = nt.nodes.new('ShaderNode' + kind)
    for k, v in inputs.items():
        s = n.inputs[k.replace('_', ' ')] if isinstance(k, str) and not k.startswith('i') else n.inputs[int(k[1:])]
        if isinstance(v, bpy.types.NodeSocket): nt.links.new(v, s)
        else: s.default_value = v
    return n
def picture(nt, name, ch, uv, colour):
    im = bpy.data.images.get(f'{name}-{ch}.png') or bpy.data.images.load(os.path.join(STUFF, f'{name}-{ch}.png')); im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'; im.alpha_mode = 'CHANNEL_PACKED'; t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; nt.links.new(uv, t.inputs[0]); return t
def stuff(p):
    m = bpy.data.materials.new(p['name']); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); out = nt.nodes.new('ShaderNodeOutputMaterial'); c = (.5, .5, .5, 1) if BARE else (*lin(p['rgb']), 1); k = p['kind']; rough = dict(paint=.42, siding=.58, boards=.6, metal=.4, shakes=.66, wood=.55).get(k, .93)
    if k == 'glass' and not BARE: g = node(nt, 'BsdfGlossy', Roughness=.0); d = node(nt, 'BsdfDiffuse', Color=(.012, .014, .016, 1)); f = node(nt, 'Fresnel', IOR=2.33); nt.links.new(node(nt, 'MixShader', i0=f.outputs[0], i1=d.outputs[0], i2=g.outputs[0]).outputs[0], out.inputs[0]); return m
    if k == 'dark': c = (.01, .01, .01, 1)
    b = node(nt, 'BsdfPrincipled', Base_Color=c, Roughness=1. if BARE else rough, Metallic=.85 if k == 'metal' and not BARE else 0.); b.inputs['Specular IOR Level'].default_value = 0. if BARE else .5; nt.links.new(b.outputs[0], out.inputs[0])
    if k in META and not BARE and os.path.exists(os.path.join(STUFF, k + '-tone.png')):
        uv = nt.nodes.new('ShaderNodeUVMap'); uv.uv_map = 'uv'; sx, sy = META[k]['span']; s = node(nt, 'VectorMath', i0=uv.outputs[0], i1=(1 / sx, -1 / sy, 1)); s.operation = 'MULTIPLY'; t = picture(nt, k, 'tone', s.outputs[0], True); mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs[0].default_value = 1.; mix.inputs[6].default_value = tuple(min(4., 2 * v) for v in c[:3]) + (1,); nt.links.new(t.outputs[0], mix.inputs[7]); nt.links.new(mix.outputs[2], b.inputs['Base Color'])
        q = node(nt, 'NormalMap', Strength=1., Color=picture(nt, k, 'form', s.outputs[0], False).outputs[0]); q.uv_map = 'uv'; nt.links.new(q.outputs[0], b.inputs['Normal'])
    return m

me = bpy.data.meshes.new('house'); me.vertices.add(len(at)); me.vertices.foreach_set('co', turn(at).astype(np.float32).ravel()); me.loops.add(idx.size); me.loops.foreach_set('vertex_index', idx.astype(np.int32).ravel()); me.polygons.add(len(idx)); me.polygons.foreach_set('loop_start', np.arange(len(idx), dtype=np.int32) * 3)
slot = (tag & 31)[idx[:, 0]]; order = {p['slot']: i for i, p in enumerate(J['paints'])}; [me.materials.append(stuff(p)) for p in J['paints']]; me.polygons.foreach_set('material_index', np.array([order.get(int(s), 0) for s in slot], np.int32)); me.update(calc_edges=True)
kind = np.zeros(32, int); [kind.__setitem__(p['slot'], p['id']) for p in J['paints']]; own = np.isin(kind[tag & 31], [7, 13, 16]); up = np.abs(nor[:, 1]) > .97; T = np.where(up[:, None], [1., 0, 0], np.stack([nor[:, 2], 0 * nor[:, 0], -nor[:, 0]], 1)); T /= np.linalg.norm(T, axis=1, keepdims=True); B = np.cross(nor, T); uv = np.where(own[:, None], aux, np.stack([(at * T).sum(1), (at * B).sum(1)], 1))
me.uv_layers.new(name='uv').data.foreach_set('uv', uv[idx.ravel()].astype(np.float32).ravel()); me.polygons.foreach_set('use_smooth', np.ones(len(idx), bool)); me.normals_split_custom_set(turn(nor)[idx.ravel()].tolist()); sc.collection.objects.link(bpy.data.objects.new('house', me))

# ---- lawn, walk, street
def ground(name, x0, x1, z0, z1, c, h, k=.25):
    g = bpy.data.meshes.new(name); g.from_pydata([(x0, -z1, h), (x1, -z1, h), (x1, -z0, h), (x0, -z0, h)], [], [(0, 1, 2, 3)]); m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = 1.; b.inputs['Specular IOR Level'].default_value = .1
    n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 2.2; n.inputs['Detail'].default_value = 9.; r = nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .32; r.color_ramp.elements[1].position = .68; r.color_ramp.elements[0].color = (*[v * (1 - k) for v in c], 1); r.color_ramp.elements[1].color = (*[v * (1 + k) for v in c], 1); geo = nt.nodes.new('ShaderNodeNewGeometry'); nt.links.new(geo.outputs['Position'], n.inputs['Vector']); nt.links.new(n.outputs[0], r.inputs[0]); nt.links.new(r.outputs[0], b.inputs['Base Color']); g.materials.append(m); sc.collection.objects.link(bpy.data.objects.new(name, g))
ground('lawn', -300, 300, -300, 300, (.075, .096, .033), 0., .15); ground('walk', -300, 300, 13.2, 14.6, (.36, .345, .315), .004, .12); ground('street', -300, 300, 17.16, 25.52, (.125, .125, .127), .004, .15)

# ---- sky, sun, eye
W, H = L['sky']; dome = np.frombuffer(open(SKY + '.sky.f32', 'rb').read(), np.float32).reshape(H, W, 4); u, v = np.meshgrid((np.arange(W) + .5) / W, (np.arange(H) + .5) / H); el = (v - .5) * math.pi; a = (u - .5) * 2 * math.pi; dx, dy, dz = np.cos(a) * np.cos(el), -np.sin(a) * np.cos(el), np.sin(el)      # where Blender looks for that texel: the middle of the picture is +x
az = np.arctan2(dx, -dy); px = np.clip(((az / (2 * math.pi) + .5) * W).astype(int), 0, W - 1); im = bpy.data.images.new('sky', W, H, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; q = dome[np.arange(H)[:, None], px].copy(); q[..., 3] = 1; im.pixels.foreach_set(q.ravel())
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; e = w.node_tree.nodes.new('ShaderNodeTexEnvironment'); e.image = im; w.node_tree.links.new(e.outputs[0], w.node_tree.nodes['Background'].inputs[0])
if max(L['sun']) > 1e-4 and L.get('shine', 1): s = bpy.data.lights.new('sun', 'SUN'); s.energy = max(L['sun']); s.color = [v / s.energy for v in L['sun']]; s.angle = math.radians(.533); o = bpy.data.objects.new('sun', s); d = L['dir']; o.rotation_euler = mathutils.Vector((d[0], -d[2], d[1])).to_track_quat('Z', 'Y').to_euler(); sc.collection.objects.link(o)
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; cam.sensor_fit = 'VERTICAL'; cam.angle = math.radians(L['fov']); cam.clip_start = .05; cam.clip_end = 2000; P, Q = [mathutils.Vector((p[0], -p[2], p[1])) for p in (L['eye'], L['at'])]; co.location = P; co.rotation_euler = (Q - P).to_track_quat('-Z', 'Y').to_euler()
r = sc.render; r.resolution_x, r.resolution_y = L['size']; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '32'; sc.view_settings.view_transform = 'Raw'; f = OUT + '.exr'; r.filepath = f; bpy.ops.render.render(write_still=True)
im = bpy.data.images.load(f); out = np.empty(r.resolution_x * r.resolution_y * 4, np.float32); im.pixels.foreach_get(out); out[3::4] = 1; bpy.data.images.remove(im); os.remove(f); out.tofile(OUT); print('LOG', OUT, 'mean', out.reshape(-1, 4)[:, :3].mean(0), flush=True)
