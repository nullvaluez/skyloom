"""Light for the hall, baked into four channels that the game mixes: R lamps, G the sky through the rear door, B through the
front door, A through the glazing. 1 is what a surface sees under a whole sky of brightness 1 (the lamps have their own scale).
  blender --background hall-s.blend --python bake-hangar.py -- <out dir> <map size> <samples> [gpu]
Writes hall-<size>-light.png (sqrt of value / scale, 8 bit, on the shell's second UV), hall-<size>.bin and hall-<size>.json:
every group as plain vertex streams with a surface index and, off the shell, the same four channels a vertex."""
import bpy, bmesh, json, math, os, sys, time
import numpy as np

ARG = sys.argv[sys.argv.index('--') + 1:]
OUT, RES, SPP = ARG[0], int(ARG[1]), int(ARG[2])
sc = bpy.context.scene
NAME = os.path.splitext(os.path.basename(bpy.data.filepath))[0]  # hall-s
BIG = NAME.endswith('l')
DOOR, DOORH, Y0, Y1 = (84, 19.5, -48, 52) if BIG else (36, 8.8, -20, 22)
LEAF = DOOR / 8
SURF = ['concrete', 'ribbed', 'steel', 'plinth', 'deck', 'door', 'yellow', 'red', 'dark', 'rubber', 'bright', 'wood', 'white', 'lamp', 'paper', 'glass']
sc.render.engine = 'CYCLES'
sc.cycles.max_bounces = sc.cycles.diffuse_bounces = 6
sc.cycles.caustics_reflective = sc.cycles.caustics_refractive = False
sc.cycles.sample_clamp_indirect = 4
sc.cycles.device = 'CPU'
if ARG[3:4] == ['gpu']:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'OPTIX'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'OPTIX'
    sc.cycles.device = 'GPU'
else:
    sc.render.threads_mode, sc.render.threads = 'FIXED', 4

# ---- meshes as the game will draw them: a vertex a corner of the shading, long pieces cut so that light can vary along them
for name in ('steel', 'props'):
    me = bpy.data.objects[name].data
    bm = bmesh.new()
    bm.from_mesh(me)
    for _ in range(6):
        # A flank of a cart is darker at the foot than halfway up: what stands on the floor needs points between.
        long = [e for e in bm.edges if e.calc_length() > ((5 if BIG else 3) if name == 'steel' else .55)]
        if not long:
            break
        bmesh.ops.subdivide_edges(bm, edges=long, cuts=1, use_grid_fill=True)
    bmesh.ops.split_edges(bm, edges=[e for e in bm.edges if len(e.link_faces) != 2 or not all(f.smooth for f in e.link_faces) or e.calc_face_angle(4) > .7])
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(me)
    me.color_attributes.new('light', 'FLOAT_COLOR', 'POINT')
    me.color_attributes.active_color = me.color_attributes['light']
shell, ribs = bpy.data.objects['shell'], bpy.data.objects['ribs']
ribs.hide_render = True  # its flat stand-ins in the shell take the light for it
shell.data.uv_layers.active = shell.data.uv_layers['light']
shell.data.uv_layers['light'].active_render = True

# ---- lights ------------------------------------------------------------------------------------------------------------------
glass = bpy.data.materials['glass'].node_tree
glass.nodes.clear()
o, t = glass.nodes.new('ShaderNodeOutputMaterial'), glass.nodes.new('ShaderNodeBsdfTransparent')
t.inputs[0].default_value = (.86, .86, .86, 1)
glass.links.new(t.outputs[0], o.inputs[0])
lamp = bpy.data.materials['lamp'].node_tree.nodes['Principled BSDF']
lamp.inputs['Emission Color'].default_value = (1, 1, 1, 1)
# The pendants are real lamps for the bake, just under their bells: a glowing bulb would find its way by luck only and leave sparks.
bulbs = []
P = list(sc['lamps'])
for i in range(0, len(P), 3):
    b = bpy.data.lights.new('bulb', 'SPOT')
    b.shadow_soft_size, b.spot_size, b.spot_blend = .09, 2.7, .55
    b.energy = 1000 * (4 if BIG else 1)
    ob = bpy.data.objects.new('bulb', b)
    ob.location = (P[i], P[i + 1], P[i + 2] - .1)
    sc.collection.objects.link(ob)
    bulbs.append(ob)
world = sc.world or bpy.data.worlds.new('w')
sc.world = world
world.use_nodes = True
wt = world.node_tree
wt.nodes.clear()
wo, bg, tex, sep, ramp = (wt.nodes.new(n) for n in ('ShaderNodeOutputWorld', 'ShaderNodeBackground', 'ShaderNodeTexCoord', 'ShaderNodeSeparateXYZ', 'ShaderNodeMath'))
ramp.operation = 'GREATER_THAN'
ramp.inputs[1].default_value = 0
mix = wt.nodes.new('ShaderNodeMix')
mix.data_type = 'FLOAT'
mix.inputs[2].default_value, mix.inputs[3].default_value = .3, 1  # ground, sky
wt.links.new(tex.outputs['Generated'], sep.inputs[0])
wt.links.new(sep.outputs['Z'], ramp.inputs[0])
wt.links.new(ramp.outputs[0], mix.inputs[0])
wt.links.new(mix.outputs[0], bg.inputs['Strength'])
wt.links.new(bg.outputs[0], wo.inputs[0])
bright = bpy.data.materials.new('opening')
bright.use_nodes = True
nt = bright.node_tree
nt.nodes.clear()
em, eo = nt.nodes.new('ShaderNodeEmission'), nt.nodes.new('ShaderNodeOutputMaterial')
nt.links.new(em.outputs[0], eo.inputs[0])
panes = {}
for end, y in (('rear', Y0 - .4), ('front', Y1 + .4)):
    me = bpy.data.meshes.new(end)
    me.from_pydata([(-DOOR / 2, y, 0), (DOOR / 2, y, 0), (DOOR / 2, y, DOORH), (-DOOR / 2, y, DOORH)], [], [(0, 1, 2, 3)])
    me.materials.append(bright)
    panes[end] = bpy.data.objects.new(end, me)
    sc.collection.objects.link(panes[end])
leaves = [(ob, ob.location.x) for ob in sc.objects if ob.name.startswith(('door-', 'glass-r', 'glass-f'))]


def light(kind):
    lamp.inputs['Emission Strength'].default_value = 5 if kind == 'lamps' else 0  # the office and the bench
    sc.cycles.sample_clamp_indirect = .5 if kind == 'lamps' else 4
    for ob in bulbs:
        ob.hide_render = kind != 'lamps'
    sky = kind == 'glazing'
    bg.inputs['Color'].default_value = (1, 1, 1, 1) if sky else (0, 0, 0, 1)
    for end, ob in panes.items():
        ob.hide_render = end != kind
    for ob, x in leaves:  # the sky comes through shut doors' glazing, everything else through open ones
        i = int(ob.name[-1])
        side, k = (-1, i) if i < 4 else (1, 7 - i)
        ob.location.x = x if sky else side * (DOOR / 2 - LEAF * .55 - k * LEAF * .2)


img = bpy.data.images.new('light', RES, RES, float_buffer=True, alpha=False)
img.colorspace_settings.name = 'Non-Color'
for m in shell.data.materials:
    n = m.node_tree.nodes.new('ShaderNodeTexImage')
    n.image = img
    m.node_tree.nodes.active = n
shot = sc.render.bake
shot.use_pass_direct = shot.use_pass_indirect = True
shot.use_pass_color = False
shot.margin = max(4, RES // 256)


def bake(ob, target):
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    shot.target = target
    bpy.ops.object.bake(type='DIFFUSE')


maps, verts = [], {n: [] for n in ('steel', 'props')}
for kind in ('lamps', 'rear', 'front', 'glazing'):
    t0 = time.time()
    light(kind)
    sc.cycles.samples = SPP
    bake(shell, 'IMAGE_TEXTURES')
    a = np.empty(RES * RES * 4, np.float32)
    img.pixels.foreach_get(a)
    maps.append(a.reshape(RES, RES, 4)[:, :, :3].mean(2))
    sc.cycles.samples = SPP * 4
    for n in verts:
        ob = bpy.data.objects[n]
        bake(ob, 'VERTEX_COLORS')
        c = np.empty(len(ob.data.vertices) * 4, np.float32)
        ob.data.color_attributes['light'].data.foreach_get('color', c)
        verts[n].append(c.reshape(-1, 4)[:, :3].mean(1))
    print('BAKED', kind, f'{time.time() - t0:.0f} s', 'shell mean', f'{maps[-1][maps[-1] > 0].mean():.4f}', 'peak', f'{np.percentile(maps[-1], 99.9):.3f}', flush=True)
M = np.stack(maps, 2)
# The scale is set by the large surfaces; what sits right at a lamp may clip.
scale = [float(np.percentile(M[:, :, c], 99.9)) * (2 if c == 0 else 1.15) for c in range(4)]
enc = lambda a: np.round(np.sqrt(np.clip(a / np.array(scale, np.float32), 0, 1)) * 255).astype(np.uint8)
np.save(os.path.join(OUT, f'{NAME}-light.npy'), M.astype(np.float16))
png = bpy.data.images.new('out', RES, RES, alpha=True)
png.colorspace_settings.name = 'Non-Color'
png.alpha_mode = 'CHANNEL_PACKED'
png.pixels.foreach_set((enc(M) / 255).astype(np.float32).ravel())
png.filepath_raw = os.path.join(OUT, f'{NAME}-light.png')
png.file_format = 'PNG'
png.save()

# ---- plain streams -----------------------------------------------------------------------------------------------------------
# The game's axes: x right, y up, -z the nose. Position float32 x 3, normal int8 x 3 with the surface in the fourth byte,
# then the light: uv as uint16 x 2 on the shell, the four channels as uint8 x 4 elsewhere, none on doors and glass.
blob, parts = bytearray(), []


def stream(ob):
    """Every corner of a mesh as a record, and how its light is kept."""
    me = ob.data
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    loops, face = np.empty(n * 3, np.int32), np.empty(n, np.int32)
    me.loop_triangles.foreach_get('loops', loops)
    me.loop_triangles.foreach_get('polygon_index', face)
    if ob is shell:  # the stand-ins have done their work
        flat = np.empty(len(me.polygons), np.int32)
        me.attributes['flat'].data.foreach_get('value', flat)
        keep = flat[face] == 0
        loops, face, n = loops.reshape(-1, 3)[keep].ravel(), face[keep], int(keep.sum())
    vi = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get('vertex_index', vi)
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    no = np.empty(len(me.loops) * 3, np.float32)
    me.corner_normals.foreach_get('vector', no)
    mi = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get('material_index', mi)
    surf = np.array([SURF.index(m.name) for m in me.materials])[mi[face]].repeat(3)
    v = vi[loops]
    p, q = co.reshape(-1, 3)[v][:, [0, 2, 1]] * (1, 1, -1), no.reshape(-1, 3)[loops][:, [0, 2, 1]] * (1, 1, -1)
    rec = np.zeros(n * 3, [('p', '<f4', 3), ('n', 'i1', 3), ('s', 'i1'), ('l', 'u1', 4)])
    rec['p'], rec['n'], rec['s'] = p, np.round(q * 127), surf
    if ob in (shell, ribs):
        uv = np.empty(len(me.loops) * 2, np.float32)
        me.uv_layers['light'].data.foreach_get('uv', uv)
        rec['l'] = np.round(np.clip(uv.reshape(-1, 2)[loops], 0, 1) * 65535).astype('<u2').view('u1').reshape(-1, 4)
        return rec, 'uv'
    if ob.name in verts:
        rec['l'] = enc(np.stack(verts[ob.name], 1))[v]
        return rec, 'light'
    return rec, 'none'


for ob in sc.objects:
    if ob.type != 'MESH' or ob in panes.values() or ob is ribs:
        continue
    rec, kind = stream(ob)
    if ob is shell:
        rec = np.concatenate([rec, stream(ribs)[0]])
    u, index = np.unique(rec, return_inverse=True)
    wide = len(u) > 65535
    ix = index.reshape(-1).astype('<u4' if wide else '<u2').tobytes()
    parts.append(dict(name=ob.name, light=kind, origin=[round(ob.location.x if not ob.name.startswith(('door-', 'glass-')) else dict((o.name, x) for o, x in leaves)[ob.name], 4), round(ob.location.z, 4), round(-ob.location.y, 4)],
                      vertices=len(u), indices=len(rec), wide=wide, at=len(blob)))
    blob += u.tobytes() + ix
    blob += b'\0' * (-len(blob) % 4)
open(os.path.join(OUT, f'{NAME}.bin'), 'wb').write(blob)
json.dump(dict(door=DOOR, doorHeight=DOORH, y=[Y0, Y1], scale=scale, lamps=[round(v, 3) for v in sc['lamps']], surfaces=SURF, parts=parts), open(os.path.join(OUT, f'{NAME}.json'), 'w'), indent=1)
print('WROTE', NAME, len(blob), 'bytes', sum(p['indices'] for p in parts) // 3, 'triangles', 'scale', [round(s, 3) for s in scale])
