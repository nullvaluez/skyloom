"""The small wrinkles of nylon under pressure, blown up as cloth instead of being drawn (some ten minutes a cell):

    blender --background --factory-startup -t 8 --python art/finish/foot/look/crinkle.py -- OUT.npz [seed]

One half cell of the lower skin of the parachute, .40 m from rib to rib and 2.52 m from nose to tail, is sewn to its two ribs. The air presses it out between them; the ribs stand
closer than the cloth is wide, and they are shorter than it, for every line pulls them into an arch: so the cloth has too much of itself along the chord and lays itself in wrinkles from
rib to rib, close and fine at the seams, fewer and longer in the middle. The air must press hard: with a weak one the width that is too much goes into folds along the cell instead of
into its bulge. At every row of lines a seam runs across, sewn shorter than the cloth: between two of them stands a pillow. What is kept are the points, on the even grid of the flat cloth.
"""
import sys
import bpy
import numpy as np

ARGS = sys.argv[sys.argv.index('--') + 1:]
OUT, SEED = ARGS[0], int(ARGS[1]) if len(ARGS) > 1 else 1
rng = np.random.default_rng(SEED)
WIDE, LONG, STEP = .40, 2.52, .0036  # m; STEP: from point to point of the cloth
NX, NY = int(round(WIDE / STEP)) + 1, int(round(LONG / STEP)) + 1
LINES = [.12, .38, .66, .84]          # share of the chord where lines are sewn to every other rib
NARROW, SHORT, SEWN = .94, .055, .08  # the ribs stand so close; so much shorter than the cloth they are behind the first lines, hardly at all before them; and so much the seams across
FRAMES = 60

scene = bpy.context.scene
scene.frame_start, scene.frame_end = 1, FRAMES
bpy.ops.wm.read_homefile(use_empty=True)
scene = bpy.context.scene; scene.frame_start, scene.frame_end = 1, FRAMES; scene.gravity = (0, 0, 0)

x, y = np.meshgrid(np.linspace(-WIDE / 2, WIDE / 2, NX), np.linspace(0, LONG, NY))
co = np.stack([x, y, np.zeros_like(x)], -1).reshape(-1, 3); co[:, 2] += rng.normal(0, .0004, len(co))
idx = np.arange(NX * NY).reshape(NY, NX); quads = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1, 4)
mesh = bpy.data.meshes.new('cloth'); mesh.from_pydata(co.tolist(), [], quads.tolist()); mesh.update()
ob = bpy.data.objects.new('cloth', mesh); scene.collection.objects.link(ob)

# The seams, and where they go: closer together, shorter, and pulled down at the lines (only at the rib that carries them: x < 0).
pins = np.concatenate([idx[:, 0], idx[:, -1]]); group = ob.vertex_groups.new(name='sewn'); group.add(pins.tolist(), 1., 'REPLACE')
basis = ob.shape_key_add(name='Basis'); to = ob.shape_key_add(name='to'); there = co.copy(); v = co[:, 1] / LONG
def short(v): # how much of the cloth's length the rib has lost on the way here
    s = np.linspace(0, 1, 400); a = 1 / (1 + np.exp(-(s - .13) / .03)) * (1 + .35 * np.sin(s * 21 + first) + .25 * np.sin(s * 47 + second)); return np.interp(v, s, np.cumsum(a) / 400)
first, second = rng.uniform(0, 6, 2)
there[:, 0] *= NARROW; there[:, 1] = LONG * (v - SHORT * (short(v) - .5 * short(1.)))
arch = sum(np.exp(-((v - a) / .035) ** 2) for a in LINES)
there[:, 2] = np.where(co[:, 0] < 0, .010 - .022 * arch, .016 + .006 * np.sin(v * 14 + 1))
to.data.foreach_set('co', there.astype(np.float32).ravel())
to.value = 0; to.keyframe_insert('value', frame=1); to.value = 1; to.keyframe_insert('value', frame=34)

pull = np.clip(sum(np.exp(-((v - a) * LONG / .006) ** 2) for a in LINES), 0, 1); across = ob.vertex_groups.new(name='across')
for i in np.nonzero(pull > .02)[0]: across.add([int(i)], float(pull[i]), 'REPLACE')

cloth = ob.modifiers.new('cloth', 'CLOTH'); s = cloth.settings
s.quality = 11; s.time_scale = 1.; s.mass = .045 * STEP * STEP * 40; s.air_damping = 2.2 # 38 g a square metre; heavier here, or the springs would sing
s.tension_stiffness = s.compression_stiffness = 230; s.shear_stiffness = 45; s.bending_model = 'ANGULAR'; s.bending_stiffness = .00006
s.tension_damping = s.compression_damping = 8; s.shear_damping = 6; s.bending_damping = .05
s.vertex_group_mass = 'sewn'; s.pin_stiffness = 1.; s.use_dynamic_mesh = False; s.vertex_group_shrink = 'across'; s.shrink_min, s.shrink_max = 0., SEWN
s.use_pressure = True; s.uniform_pressure_force = 15.; s.use_pressure_volume = False
cloth.collision_settings.use_collision = False; cloth.collision_settings.use_self_collision = False
cloth.point_cache.frame_start, cloth.point_cache.frame_end = 1, FRAMES

deps = bpy.context.evaluated_depsgraph_get()
for f in range(1, FRAMES + 1):
    scene.frame_set(f)
    if f % 10 == 0:
        me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); p = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', p); p = p.reshape(NY, NX, 3)
        rough = p[:, :, 2] - np.stack([np.convolve(np.pad(p[:, i, 2], 24, mode='edge'), np.ones(49) / 49, 'valid') for i in range(NX)], 1); print(f'frame {f}: bulge {p[:, NX // 2, 2].mean() * 1000:.0f} mm, wrinkles {rough.std() * 1000:.2f} mm', flush=True)
np.savez_compressed(OUT, p=p, wide=WIDE, long=LONG); print('saved', OUT)
