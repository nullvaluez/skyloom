"""WILD EARTH FOREST: the first-party foliage atlas, modelled leaf by leaf and rendered in Cycles.

  blender --background --python scripts/wild/build-foliage-atlas.py -- <out dir>

Eight 512 px cells (4 x 2). Row 0 (top): oak-like spray, fine-leaved spray, spruce branch, pine tuft.
Row 1: tropical spray, palm frond, bare twigs, bark | fern (each half a cell). Every spray grows from
the bottom centre of its cell. Output is one colour PNG (alpha = coverage) and one normal PNG;
scripts/wild/pack-foliage-atlas.cjs normalises and packs them.
"""
import bpy, sys, math, random
from mathutils import Vector, Matrix, Euler
OUT = sys.argv[sys.argv.index('--') + 1]
S = 512
random.seed(4177)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.samples = 48
sc.cycles.use_denoising = False
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'NONE'
except Exception:
    pass
sc.cycles.device = 'CPU'
sc.render.film_transparent = True
sc.render.resolution_x = S
sc.render.resolution_y = S
sc.view_settings.view_transform = 'Raw'
world = bpy.data.worlds.new('w'); sc.world = world
world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (.62, .66, .72, 1)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.0
cam.location = (0, 1, 5)
sc.collection.objects.link(cam); sc.camera = cam
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy = 2.1; sun.data.angle = .35; sun.rotation_euler = (math.radians(28), math.radians(-18), 0)
sc.collection.objects.link(sun)

def material(name, kind, rough=.7):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    if kind == 'normal':
        geo = nt.nodes.new('ShaderNodeNewGeometry')
        mul = nt.nodes.new('ShaderNodeVectorMath'); mul.operation = 'MULTIPLY_ADD'
        mul.inputs[1].default_value = (.5, .5, .5); mul.inputs[2].default_value = (.5, .5, .5)
        em = nt.nodes.new('ShaderNodeEmission')
        nt.links.new(geo.outputs['Normal'], mul.inputs[0]); nt.links.new(mul.outputs[0], em.inputs[0]); nt.links.new(em.outputs[0], out.inputs[0])
    else:
        at = nt.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'col'
        dif = nt.nodes.new('ShaderNodeBsdfDiffuse'); tr = nt.nodes.new('ShaderNodeBsdfTranslucent'); mx = nt.nodes.new('ShaderNodeMixShader')
        mx.inputs[0].default_value = .28
        nt.links.new(at.outputs[0], dif.inputs[0]); nt.links.new(at.outputs[0], tr.inputs[0])
        nt.links.new(dif.outputs[0], mx.inputs[1]); nt.links.new(tr.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], out.inputs[0])
    return m
LEAF, NORM = material('leaf', 'leaf'), material('norm', 'normal')

class Build:
    def __init__(self): self.v, self.f, self.c = [], [], []
    def poly(self, pts, faces, col):
        b = len(self.v); self.v += [tuple(p) for p in pts]
        for fc in faces: self.f.append(tuple(b + i for i in fc)); self.c.append(col)
    def tube(self, a, b, r0, r1, col, n=5):
        d = (b - a); L = d.length
        if L < 1e-6: return
        d.normalize(); u = d.orthogonal().normalized(); w = d.cross(u)
        ring = lambda p, r: [p + (u * math.cos(t) + w * math.sin(t)) * r for t in [i / n * math.tau for i in range(n)]]
        self.poly(ring(a, r0) + ring(b, r1), [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], col)
    def leaf(self, base, direc, up, length, width, col, profile, fold=.18, curl=.12):
        """profile: [(t, half width)] from base to tip; a folded, curled blade."""
        d = direc.normalized(); s = d.cross(up)
        if s.length < 1e-4: s = d.orthogonal()
        s.normalize(); n = s.cross(d).normalized()
        L, M, R = [], [], []
        for t, w in profile:
            c = base + d * (t * length) - n * (curl * length * t * t)
            M.append(c); L.append(c - s * (w * width) + n * (fold * w * width)); R.append(c + s * (w * width) + n * (fold * w * width))
        k = len(profile); pts = L + M + R; fs = []
        for i in range(k - 1): fs += [(i, i + 1, k + i + 1, k + i), (k + i, k + i + 1, 2 * k + i + 1, 2 * k + i)]
        self.poly(pts, fs, col)
    def make(self):
        me = bpy.data.meshes.new('m'); me.from_pydata(self.v, [], self.f)
        ca = me.color_attributes.new('col', 'FLOAT_COLOR', 'CORNER'); i = 0
        for p, c in zip(me.polygons, self.c):
            for _ in p.loop_indices: ca.data[i].color = (*c, 1); i += 1
        ob = bpy.data.objects.new('m', me); sc.collection.objects.link(ob); me.materials.append(LEAF); return ob

def rnd(a, b): return random.uniform(a, b)
def tone(base, dv=.28, dh=.12):
    v = 1 + rnd(-dv, dv); h = rnd(-dh, dh)
    return (base[0] * v * (1 + h), base[1] * v, base[2] * v * (1 - h))
OVAL = [(0, .02), (.14, .55), (.36, 1), (.62, .86), (.84, .45), (1, .02)]
LOBED = [(0, .03), (.12, .42), (.24, .86), (.32, .58), (.46, 1), (.56, .62), (.70, .82), (.80, .42), (.92, .34), (1, .03)]
LANCE = [(0, .02), (.2, .8), (.45, 1), (.75, .6), (1, .02)]
BARKC = (.10, .072, .052)

def spray(b, reach, wide, twigs, leaves, size, prof, green, lean=.35, zspread=.28, aspect=.5, tipdrop=0.0, stem=.02, cling=.062):
    """A branch end: a forked twig fan from (0,0,0) toward +y, filled with leaves."""
    ends = []
    for i in range(twigs):
        t = (i + .5) / twigs; ang = (t - .5) * wide + rnd(-.10, .10); L = reach * rnd(.56, 1.0) * (1 - .30 * abs(t - .5) * 2 * lean * 2)
        p = Vector((rnd(-.02, .02), 0, rnd(-.03, .03))); d = Vector((math.sin(ang), math.cos(ang), rnd(-zspread, zspread) * .6))
        segs = 6
        for s in range(segs):
            q = p + d.normalized() * (L / segs); b.tube(p, q, stem * (1 - s / segs * .8), stem * (1 - (s + 1) / segs * .8), BARKC, 4)
            ends.append((q.copy(), d.copy(), (s + 1) / segs)); p = q
            d = d + Vector((rnd(-.22, .22), rnd(-.05, .10), rnd(-.18, .18) - tipdrop * .1))
            if 1 <= s <= 4 and random.random() < .8:  # side shoots break the outline
                e = Vector((d.x + random.choice((-1, 1)) * rnd(.6, 1.1), d.y * .7, d.z + rnd(-.4, .4))).normalized(); a = p.copy()
                for k in range(3):
                    c = a + e * (L * .085); b.tube(a, c, stem * .35, stem * .22, BARKC, 3); ends.append((c.copy(), e.copy(), .5 + k * .2)); a = c
    for i in range(leaves):
        q, d, t = random.choice(ends)
        if t < .3 and random.random() < .6: continue
        off = Vector((rnd(-1, 1), rnd(-.7, 1), rnd(-1, 1))) * cling * reach
        out = (d.normalized() * .7 + Vector((rnd(-1, 1), rnd(-.55, .95), rnd(-.5, .5)))).normalized()
        up = Vector((rnd(-.55, .55), rnd(-.35, .55), 1)).normalized()
        L = size * rnd(.7, 1.2); c = tone(green)
        b.leaf(q + off, out, up, L, L * aspect, c, prof, rnd(.05, .3), rnd(-.05, .28))

def cell_oak(b): spray(b, 1.66, 1.44, 13, 3300, .083, LOBED, (.20, .31, .09), aspect=.42)
def cell_fine(b): spray(b, 1.70, 1.36, 14, 4200, .055, OVAL, (.22, .31, .10), aspect=.36, zspread=.34, stem=.012)
def cell_tropic(b): spray(b, 1.60, 1.44, 12, 1300, .150, LANCE, (.17, .33, .08), aspect=.28, zspread=.25, stem=.018)

def needles(b, p, d, n, L, w, col, spread, flat=.35):
    d = d.normalized(); u = d.orthogonal().normalized(); v = d.cross(u)
    for i in range(n):
        a = rnd(0, math.tau); r = u * math.cos(a) + v * math.sin(a); r.z *= flat
        out = (d * rnd(.35, .8) + r * spread).normalized(); l = L * rnd(.75, 1.15); s = out.cross(Vector((0, 0, 1)))
        if s.length < 1e-3: continue
        s = s.normalized() * w; c = tone(col, .30, .10); q = p + d * rnd(-.012, .012)
        b.poly([q - s, q + s, q + out * l + s * .25, q + out * l - s * .25], [(0, 1, 2, 3)], c)

def cell_spruce(b):
    """A flat, drooping spruce branch: a leader with side twigs that shorten to the tip."""
    G = (.115, .20, .105)
    def twig(p, d, L, depth):
        segs = max(3, int(L / .05)); r = .012 if depth == 0 else .006
        for s in range(segs):
            q = p + d.normalized() * (L / segs); b.tube(p, q, r * (1 - .7 * s / segs), r * (1 - .7 * (s + 1) / segs), BARKC, 4)
            needles(b, (p + q) / 2, d, 17 if depth else 13, .080 if depth else .085, .0052, G if random.random() < .82 else (.17, .27, .12), 1.0)
            t = (s + 1) / segs
            if depth < 2 and s % (2 if depth == 0 else 3) == 1:
                for side in (-1, 1):
                    l = (.70 if depth == 0 else .20) * (1.02 - t) ** .75 * rnd(.75, 1.08) * (1 if depth else min(1, .45 + t * 2.2))
                    if l < .05: continue
                    a = side * rnd(.72, .98); dd = Vector((d.x * math.cos(a) + d.y * math.sin(a), -d.x * math.sin(a) + d.y * math.cos(a), rnd(-.18, .06)))
                    twig(q, dd, l, depth + 1)
            p = q; d = d + Vector((rnd(-.05, .05), 0, rnd(-.05, .03)))
    twig(Vector((0, 0, 0)), Vector((0, 1, 0)), 1.86, 0)

def cell_pine(b):
    G = (.15, .235, .095)
    ends = []
    for i in range(12):
        ang = (i + .5) / 12 * 1.5 - .75 + rnd(-.08, .08); L = 1.50 * rnd(.55, 1); p = Vector((0, 0, 0)); d = Vector((math.sin(ang), math.cos(ang), rnd(-.2, .2)))
        for s in range(6):
            q = p + d.normalized() * (L / 6); b.tube(p, q, .02 * (1 - s / 7), .02 * (1 - (s + 1) / 7), (.16, .095, .055), 5)
            if s > 1: ends.append((q.copy(), d.copy()))
            p = q; d = d + Vector((rnd(-.3, .3), rnd(0, .25), rnd(-.2, .2)))
    for q, d in ends:
        for k in range(3):
            p = q + Vector((rnd(-.10, .10), rnd(-.06, .12), rnd(-.12, .12)))
            needles(b, p, (d + Vector((rnd(-.6, .6), rnd(0, .8), rnd(-.4, .4)))), 60, .155, .0046, G, .95, .8)

def cell_palm(b):
    """One pinnate frond along +y."""
    G = (.19, .30, .085); p = Vector((0, 0, 0)); N = 74; L = 1.95
    for i in range(N):
        t = i / N; q = Vector((math.sin(t * 2.4) * .035, (i + 1) / N * L, -.22 * t * t)); b.tube(p, q, .017 * (1 - .8 * t), .017 * (1 - .8 * (t + 1 / N)), (.24, .26, .10), 4)
        w = .47 * math.sin(math.pi * min(1, .12 + t * .92)) ** .7
        if t > .05:
            for side in (-1, 1):
                d = Vector((side * 1.0, .75 + t * .7, rnd(-.45, .12))); b.leaf(q, d, Vector((0, 0, 1)), w * rnd(.86, 1.1) * 1.18, .032, tone(G, .22, .08), LANCE, .3, rnd(.05, .3))
        p = q

def cell_bare(b):
    C = (.24, .195, .155)
    def twig(p, d, L, r, depth):
        segs = 5
        for s in range(segs):
            q = p + d.normalized() * (L / segs); b.tube(p, q, r * (1 - .5 * s / segs), r * (1 - .5 * (s + 1) / segs), tone(C, .22, .06), 4)
            if depth < 4 and s >= 1:
                for _ in range(1):
                    if random.random() < (.10 if depth < 2 else .22): continue
                    a = random.choice((-1, 1)) * rnd(.35, .85)
                    dd = Vector((d.x * math.cos(a) + d.y * math.sin(a), -d.x * math.sin(a) + d.y * math.cos(a), d.z + rnd(-.35, .35)))
                    twig(q, dd, L * rnd(.40, .66), r * .58, depth + 1)
            p = q; d = d + Vector((rnd(-.16, .16), rnd(-.02, .14), rnd(-.1, .1)))
    for a in (-.62, -.25, .08, .36, .70): twig(Vector((0, 0, 0)), Vector((math.sin(a), math.cos(a), 0)), 1.12 * rnd(.8, 1.05), .017, 0)

def cell_bark_fern(b):
    """Left half: bark plates (opaque, tiles vertically). Right half: a fern / grass tuft."""
    for j in range(420):
        x = -1 + rnd(-.01, 1.01); y = rnd(-.2, 2.2); w = rnd(.014, .034); h = rnd(.07, .24); a = rnd(-.05, .05)
        v = rnd(.5, 1.3); c = (.17 * v, .135 * v, .105 * v); z = rnd(.0, .05)
        q = lambda u, t, k: Vector((max(-1, min(0, x + u * w + t * a)), y + t * h, z + k))
        for dy in (0, 2, -2):
            p = [q(-1, -.8, 0), q(0, -1, .018), q(1, -.8, 0), q(1, .8, 0), q(0, 1, .018), q(-1, .8, 0)]
            b.poly([v2 + Vector((0, dy, 0)) for v2 in p], [(0, 1, 4, 5), (1, 2, 3, 4)], c)
    b.poly([Vector((-1.0, -.1, -.05)), Vector((0, -.1, -.05)), Vector((0, 2.1, -.05)), Vector((-1.0, 2.1, -.05))], [(0, 1, 2, 3)], (.05, .038, .03))
    for i in range(130):
        a = rnd(-.95, .95); L = rnd(.8, 1.85) * (1 - .35 * abs(a)); d = Vector((math.sin(a) * .5, math.cos(a), rnd(-.35, .35)))
        b.leaf(Vector((.5 + rnd(-.06, .06), 0, 0)), d, Vector((rnd(-.4, .4), 0, 1)), L, .022, tone((.24, .29, .11), .3, .18), LANCE, .2, rnd(.05, .35))

cells = [cell_oak, cell_fine, cell_spruce, cell_pine, cell_tropic, cell_palm, cell_bare, cell_bark_fern]
for i, fn in enumerate(cells):
    b = Build(); fn(b); ob = b.make()
    for pas, mat in (('color', LEAF), ('normal', NORM)):
        ob.data.materials[0] = mat
        sun.hide_render = pas == 'normal'
        sc.cycles.samples = 64 if pas == 'color' else 24
        sc.render.image_settings.file_format = 'OPEN_EXR' if False else 'PNG'
        sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '16'
        sc.render.filepath = f'{OUT}/cell{i}-{pas}.png'
        bpy.ops.render.render(write_still=True)
    print('CELL', i, len(b.f)); bpy.data.objects.remove(ob)
