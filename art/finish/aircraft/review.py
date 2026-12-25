"""Review pictures of a built aircraft, painted as the game paints it.
blender -b --factory-startup --python review.py -- <work dir> <view,view,...> [width] [samples] [clay]"""
import bpy, json, math, os, sys
import numpy as np
from mathutils import Matrix, Vector
WORK, VIEWS, W, SPP, CLAY = (sys.argv[sys.argv.index('--') + 1:] + [None] * 5)[:5]
info = json.load(open(os.path.join(WORK, 'model.json'))); slug = info['slug']; bpy.ops.wm.open_mainfile(filepath=os.path.join(WORK, slug + '.blend')); sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = 4; sc.cycles.samples = int(SPP or 24); sc.cycles.use_denoising = True; sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = .03
sc.cycles.max_bounces = 5; sc.cycles.transparent_max_bounces = 12; sc.cycles.caustics_reflective = sc.cycles.caustics_refractive = False
C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1))); g2b = lambda p: C @ Vector(p); HDRI = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/hdri/')

# ---------------------------------------------------------------- the paint, as the game's shader mixes it
sk = bpy.data.materials['skin']; nt = sk.node_tree; b = nt.nodes['Principled BSDF']; link = nt.links.new
def tex(f, cs):
    im = bpy.data.images.load(os.path.join(WORK, f)); im.colorspace_settings.name = cs; im.alpha_mode = 'CHANNEL_PACKED'; n = nt.nodes.new('ShaderNodeTexImage'); n.image = im; return n
def mix(f, a, c, mode='MIX'):
    n = nt.nodes.new('ShaderNodeMix'); n.data_type = 'RGBA'; n.blend_type = mode; n.clamp_result = False
    for i, v in ((0, f), (6, a), (7, c)):
        if isinstance(v, (int, float)): n.inputs[i].default_value = v if i == 0 else (v, v, v, 1)
        elif isinstance(v, (list, tuple)): n.inputs[i].default_value = (*v, 1)
        else: link(v, n.inputs[i])
    return n.outputs[2]
if CLAY: b.inputs['Base Color'].default_value = (.42, .43, .45, 1); b.inputs['Roughness'].default_value = .28; b.inputs['Coat Weight'].default_value = .5
else:
    col, orm, nrm = tex('col.png', 'sRGB'), tex('orm.png', 'Non-Color'), tex('nrm.png', 'Non-Color'); sep = nt.nodes.new('ShaderNodeSeparateColor'); link(orm.outputs[0], sep.inputs[0]); hull, trim, accent = info['house']
    role = mix(sep.outputs[2], mix(orm.outputs[1], mix(col.outputs[1], hull, trim), accent), info['metal']); link(mix(1., mix(1., col.outputs[0], role, 'MULTIPLY'), 2., 'MULTIPLY'), b.inputs['Base Color'])
    link(sep.outputs[1], b.inputs['Roughness']); bare = nt.nodes.new('ShaderNodeMath'); bare.operation = 'MULTIPLY_ADD'; inv = nt.nodes.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1; inv.use_clamp = True; add = nt.nodes.new('ShaderNodeMath'); link(col.outputs[1], add.inputs[0]); link(orm.outputs[1], add.inputs[1]); link(add.outputs[0], inv.inputs[1])
    link(inv.outputs[0], bare.inputs[0]); bare.inputs[1].default_value = info.get('bare', 0.); link(sep.outputs[2], bare.inputs[2]); link(bare.outputs[0], b.inputs['Metallic'])      # bare sheet where neither trim nor accent covers it
    nm = nt.nodes.new('ShaderNodeNormalMap'); nm.uv_map = 'UVMap'; link(nrm.outputs[0], nm.inputs[1]); link(nm.outputs[0], b.inputs['Normal']); b.inputs['Coat Weight'].default_value = .25; b.inputs['Coat Roughness'].default_value = .16

# ---------------------------------------------------------------- pose: k per drive, the same numbers the game sends
def pose(**k):
    m = []
    for r in info['parts']:
        d = r['drive']; q = k.get(d, k.get(d.split('-')[0], 0.)); p = Matrix.Translation(r['pivot']); a = p @ Matrix.Rotation(q * r['range'], 4, Vector(r['axis'])) @ p.inverted() @ Matrix.Translation(Vector(r['travel']) * q); m.append(m[r['parent']] @ a if r['parent'] >= 0 else a)
        ob = sc.objects.get(r['name'])
        if ob: ob.matrix_world = C @ m[-1] @ Matrix.Translation(r["pivot"]) @ C.inverted(); ob.hide_render = d in ("gear", "steer", "oleo", "wheel") and k.get("gear") == 1

# ---------------------------------------------------------------- light
world = bpy.data.worlds.new('w2'); sc.world = world; world.use_nodes = True; wt = world.node_tree; lamp = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sc.collection.objects.link(lamp)
def light(sky, strength, turn, d, e, col, ang, ev):
    wt.nodes.clear(); out, bg, env, mp, tc = (wt.nodes.new('ShaderNode' + n) for n in ('OutputWorld', 'Background', 'TexEnvironment', 'Mapping', 'TexCoord')); env.image = bpy.data.images.load(HDRI + sky, check_existing=True); mp.inputs['Rotation'].default_value = (0, 0, math.radians(turn))
    for a, c in ((tc.outputs['Generated'], mp.inputs[0]), (mp.outputs[0], env.inputs[0]), (env.outputs[0], bg.inputs[0]), (bg.outputs[0], out.inputs[0])): wt.links.new(a, c)
    bg.inputs[1].default_value = strength; lamp.data.energy, lamp.data.color, lamp.data.angle = e, col, math.radians(ang); lamp.rotation_euler = (-g2b(d)).to_track_quat('-Z', 'Y').to_euler(); sc.view_settings.exposure = ev
LIGHT = dict(golden=('qwantani_dusk_1_puresky_1k.hdr', .75, 150, (-.72, .30, .40), 5.2, (1, .72, .46), 1.2, .15), noon=('kloofendal_48d_partly_cloudy_puresky_2k.hdr', .85, 40, (-.45, .72, -.30), 3.4, (1, .95, .86), .6, 0))
me = bpy.data.meshes.new('g'); me.from_pydata([(-400, -400, 0), (400, -400, 0), (400, 400, 0), (-400, 400, 0)], [], [(0, 1, 2, 3)]); ground = bpy.data.objects.new('ground', me); gm = bpy.data.materials.new('g'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.13, .125, .12, 1); me.materials.append(gm); sc.collection.objects.link(ground); ground.location.z = -info['clearance']

# view: eye and target in fractions of (span / 14, height, length / 20), width of the picture in degrees, on the ground?, light, pose
FLY = dict(gear=1.); PULL = dict(gear=1., stab=-.6, flap=.25, slat=1.)
V = dict(hangar=((-12.4, 1.05, -16.2), (.5, -.35, -.2), 33, 1, 'golden', dict(door=1., canopy=.8)), front=((-6.2, .55, -15.5), (0, -.2, -3), 34, 1, 'golden', dict(door=1.)), rear=((-9.5, 3.2, 17.5), (.2, .1, 2.), 36, 0, 'noon', FLY), chase=((0, 5.4, 30.), (0, .9, 0), 34, 0, 'noon', FLY),
         chaseg=((0, 5.4, 30.), (0, .9, 0), 34, 0, 'golden', FLY), top=((0, 60, .01), (0, 0, 0), 22, 0, 'noon', FLY), side=((-60, .3, 0), (0, .3, 0), 21, 1, 'noon', dict(door=1.)), nose=((-4.3, 1.9, -9.6), (.1, .15, -5.1), 36, 0, 'noon', FLY), intake=((-6., -.9, -8.2), (-1.2, -.35, -1.6), 34, 0, 'noon', FLY),
         duct=((-2.6, -.55, -5.2), (-1.35, -.35, -1.), 34, 0, 'noon', FLY), root=((-5.2, 2.6, -4.2), (-1.7, .1, .2), 38, 0, 'noon', FLY), nozzle=((-4.2, 1.7, 13.4), (-.4, .05, 7.6), 34, 0, 'noon', dict(gear=1., nozzle=.6)), fin=((-7.6, 3.6, 9.2), (-2.4, 1.1, 5.), 36, 0, 'noon', PULL),
         pilot=((-1.9, 1.55, -6.6), (0, .55, -4.4), 38, 0, 'noon', FLY), gear=((-5.4, -1.2, -5.8), (-.4, -1.35, .6), 44, 1, 'golden', dict(door=1.)), belly=((-9, -7.5, -9), (0, 0, 0), 40, 0, 'noon', FLY))
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; sc.render.resolution_x = int(W or 1600); sc.render.resolution_y = int(sc.render.resolution_x * 9 / 16); sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; k = Vector((info['span'] / 14, 1, info['length'] / 20))
NAMED = set(V)
for v in VIEWS.split(','):
    if '/' in v: e, t, fv = v.split('/'); v = 'detail%d' % len(V); V[v] = (*(tuple(float(q) for q in p.split(':')) for p in (e, t)), float(fv), 0, 'noon', FLY)      # eye/target/degrees, as x:y:z in metres
    eye, tgt, fov, on, li, ps = V[v]; light(*LIGHT[li]); pose(**ps); ground.hide_render = not (on and li == 'golden'); eye, tgt = (g2b(Vector(p) * (k if v in NAMED else Vector((1, 1, 1)))) for p in (eye, tgt)); cam.location = eye; cam.data.angle = math.radians(fov); cam.data.clip_start = .05; cam.data.clip_end = 2000
    cam.rotation_euler = (0, 0, math.pi / 2) if v == 'top' else (tgt - eye).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = os.path.join(WORK, 'view', ('clay-' if CLAY else '') + v + '.png'); bpy.ops.render.render(write_still=True); print('rendered', v, flush=True)
