"""
SKYLOOM facade kit, feasibility spike (first-party, no downloaded assets).

Models one facade family as real geometry (piers, reveals, sashes, sills, cornices), then renders it
orthographically into the map set the game would sample from a texture array:

  albedo (linear, tintable parts normalised to 0.5), tint mask, tangent normal, roughness, glass mask,
  height (metres, + = towards the street) and ambient occlusion.

A SHEET is 4 bays wide (it repeats in u) and 4 storeys tall (the shader picks a storey row):
  shaft: typical A, typical B, typical C, belt / mechanical storey
  trim : ground storey, second storey, top storey with cornice, blank (party) wall

blender --background --factory-startup --python facade_kit.py -- <out dir> <family,...> [size]
"""
import bpy, sys, os, math, json, random
import numpy as np

COLS, ROWS = 4, 4

# ---------------------------------------------------------------- mesh builder
class Build:
    """Boxes and prisms, grouped by material. x along the wall, z up, y into the building (street at -y)."""
    def __init__(self):
        self.g = {}; self.n = 0
    def _m(self, mat):
        return self.g.setdefault(mat, ([], []))
    def box(self, mat, x0, x1, y0, y1, z0, z1):
        if x1 <= x0 or y1 <= y0 or z1 <= z0: return
        self.n += 1; y0 -= self.n % 61*.0002                                     # two faces in one plane would each lie in the other's full shade
        v, f = self._m(mat); b = len(v)
        v += [(x0,y0,z0),(x1,y0,z0),(x1,y1,z0),(x0,y1,z0),(x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1)]
        f += [(b,b+1,b+5,b+4),(b+1,b+2,b+6,b+5),(b+2,b+3,b+7,b+6),(b+3,b,b+4,b+7),(b+4,b+5,b+6,b+7),(b+3,b+2,b+1,b)]
    def prism(self, mat, x0, x1, profile):
        """Extrude a closed (y, z) profile along x (cornices, sills with a slope)."""
        v, f = self._m(mat); b = len(v); n = len(profile)
        v += [(x0,p[0],p[1]) for p in profile] + [(x1,p[0],p[1]) for p in profile]
        for i in range(n):
            j = (i+1) % n
            f.append((b+i, b+j, b+n+j, b+n+i))
        f.append(tuple(b+i for i in reversed(range(n)))); f.append(tuple(b+n+i for i in range(n)))
    def poly(self, mat, pts, y0, y1):
        """A convex (x, z) polygon extruded from y0 (street) to y1."""
        v, f = self._m(mat); b = len(v); n = len(pts)
        v += [(p[0], y0, p[1]) for p in pts] + [(p[0], y1, p[1]) for p in pts]
        f.append(tuple(b+i for i in range(n)))
        for i in range(n):
            j = (i+1) % n; f.append((b+j, b+i, b+n+i, b+n+j))
    def arch_wall(self, mat, x0, x1, y0, y1, z0, z1, cx, r, zs, seg=14):
        """A wall panel x0..x1, z0..z1 with a round-headed hole of radius r springing at zs (above zs only)."""
        pts = [(cx - r*math.cos(math.pi*i/seg), zs + r*math.sin(math.pi*i/seg)) for i in range(seg+1)]
        for i in range(seg):
            (xa,za),(xb,zb) = pts[i], pts[i+1]
            v, f = self._m(mat); b = len(v)
            v += [(xa,y0,za),(xb,y0,zb),(xb,y0,z1),(xa,y0,z1),(xa,y1,za),(xb,y1,zb),(xb,y1,z1),(xa,y1,z1)]
            f += [(b,b+1,b+2,b+3),(b+1,b,b+4,b+5),(b+3,b+2,b+6,b+7)]
        self.box(mat, x0, cx-r, y0, y1, zs, z1); self.box(mat, cx+r, x1, y0, y1, zs, z1)
    def objects(self, mats):
        out = []
        for name, (v, f) in self.g.items():
            me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.validate(); me.update()
            ob = bpy.data.objects.new(name, me); me.materials.append(mats[name]); bpy.context.scene.collection.objects.link(ob); out.append(ob)
        return out

# ---------------------------------------------------------------- channel materials
CHANNELS = ['albedo', 'tint', 'normal', 'rough', 'glass', 'height', 'ao']

def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16)/255 for i in (0, 2, 4)]
    return tuple(x/12.92 if x <= .04045 else ((x+.055)/1.055)**2.4 for x in c)

class Mats:
    def __init__(self):
        self.m = {}
    def make(self, name, albedo=(.5,.5,.5), tint=0., rough=.8, glass=0., brick=None, noise=.0, ashlar=None, bump=.0, stain=0.):
        """brick=(w, h, mortar, colour spread) ; ashlar=(w, h, joint) ; noise = value grain ; stain = vertical streaks."""
        mat = bpy.data.materials.new(name); mat.use_nodes = True; nt = mat.node_tree; nt.nodes.clear()
        N, L = nt.nodes.new, nt.links.new
        out = N('ShaderNodeOutputMaterial'); em = N('ShaderNodeEmission'); L(em.outputs[0], out.inputs[0])
        geo = N('ShaderNodeNewGeometry'); sep = N('ShaderNodeSeparateXYZ'); L(geo.outputs['Position'], sep.inputs[0])
        xz = N('ShaderNodeCombineXYZ'); L(sep.outputs['X'], xz.inputs[0]); L(sep.outputs['Z'], xz.inputs[1])
        base = N('ShaderNodeRGB'); base.outputs[0].default_value = (*albedo, 1); col = base.outputs[0]; hgt = None
        if brick or ashlar:
            bw, bh, mort, spread = brick if brick else (*ashlar, .10)
            b = N('ShaderNodeTexBrick'); L(xz.outputs[0], b.inputs['Vector'])
            b.offset = .5; b.squash = 1.
            b.inputs['Scale'].default_value = 1.; b.inputs['Brick Width'].default_value = bw; b.inputs['Row Height'].default_value = bh
            b.inputs['Mortar Size'].default_value = mort; b.inputs['Mortar Smooth'].default_value = .25; b.inputs['Bias'].default_value = 0.
            lo = tuple(a*(1-spread) for a in albedo); hi = tuple(min(1, a*(1+spread)) for a in albedo)
            b.inputs['Color1'].default_value = (*lo, 1); b.inputs['Color2'].default_value = (*hi, 1)
            mc = tuple(min(1, a*1.22+.03) for a in albedo) if brick else tuple(a*.62 for a in albedo)
            b.inputs['Mortar'].default_value = (*mc, 1); col = b.outputs['Color']; hgt = b.outputs['Fac']
        if noise or stain:
            k = N('ShaderNodeMix'); k.data_type = 'RGBA'; k.blend_type = 'MULTIPLY'; k.inputs['Factor'].default_value = 1.
            t = N('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = 1.1; t.inputs['Detail'].default_value = 6.
            vec = N('ShaderNodeVectorMath'); vec.operation = 'MULTIPLY'; vec.inputs[1].default_value = (3.2, .35, 0) if stain else (1.7, 1.7, 0); L(xz.outputs[0], vec.inputs[0]); L(vec.outputs[0], t.inputs['Vector'])
            r = N('ShaderNodeMapRange'); r.inputs['From Min'].default_value = .3; r.inputs['From Max'].default_value = .7; a = max(noise, stain)
            r.inputs['To Min'].default_value = 1-a; r.inputs['To Max'].default_value = 1+a*.7; L(t.outputs[0], r.inputs['Value'])
            L(col, k.inputs['A']); L(r.outputs[0], k.inputs['B']); col = k.outputs['Result']
        nrm = geo.outputs['Normal']
        if hgt is not None:
            bp = N('ShaderNodeBump'); bp.inputs['Strength'].default_value = .55 if brick else .8; bp.inputs['Distance'].default_value = .012 if brick else .02; bp.invert = True
            L(hgt, bp.inputs['Height']); nrm = bp.outputs[0]
        ns = N('ShaderNodeSeparateXYZ'); L(nrm, ns.inputs[0]); neg = N('ShaderNodeMath'); neg.operation = 'MULTIPLY'; neg.inputs[1].default_value = -1; L(ns.outputs['Y'], neg.inputs[0])
        nc = N('ShaderNodeCombineXYZ'); L(ns.outputs['X'], nc.inputs[0]); L(ns.outputs['Z'], nc.inputs[1]); L(neg.outputs[0], nc.inputs[2])
        hy = N('ShaderNodeMath'); hy.operation = 'MULTIPLY'; hy.inputs[1].default_value = -1; L(sep.outputs['Y'], hy.inputs[0])
        ao = N('ShaderNodeAmbientOcclusion'); ao.samples = 24; ao.inputs['Distance'].default_value = 1.6
        def val(x):
            v = N('ShaderNodeValue'); v.outputs[0].default_value = x; return v.outputs[0]
        self.m[name] = dict(mat=mat, em=em, nt=nt, sock=dict(albedo=col, tint=val(tint), normal=nc.outputs[0], rough=val(rough), glass=val(glass), height=hy.outputs[0], ao=ao.outputs['AO']))
        return mat
    def channel(self, ch):
        for d in self.m.values():
            s = d['em'].inputs[0]
            for l in list(s.links): d['nt'].links.remove(l)
            d['nt'].links.new(d['sock'][ch], s)
    def __getitem__(self, k): return self.m[k]['mat']

# ---------------------------------------------------------------- parts
def sash_window(B, x0, x1, z0, z1, depth=.24, frame='frame', two=True, split=1, muntin=False, ac=False):
    """Double-hung sashes set back in a reveal. split = side by side pairs."""
    y = depth; fw = .055
    n = split; W = (x1-x0-(n-1)*.14)/n
    for i in range(n):
        a = x0+i*(W+.14); b = a+W
        if i: B.box(frame, a-.14, a, y-.05, y+.06, z0, z1)
        B.box(frame, a, a+fw, y, y+.05, z0, z1); B.box(frame, b-fw, b, y, y+.05, z0, z1)
        B.box(frame, a, b, y, y+.05, z1-fw, z1); B.box(frame, a, b, y, y+.05, z0, z0+.08)
        zm = z0+(z1-z0)*.5
        if two:
            B.box(frame, a, b, y+.005, y+.075, zm-.035, zm+.035)
            B.box('glass', a+fw, b-fw, y+.03, y+.035, zm, z1-fw)
            B.box('glass', a+fw, b-fw, y+.065, y+.07, z0+.08, zm)
        else:
            B.box('glass', a+fw, b-fw, y+.03, y+.035, z0+.08, z1-fw)
        if muntin:
            xm = (a+b)/2; B.box(frame, xm-.013, xm+.013, y+.02, y+.05, zm, z1)
        if ac and i == 0:
            B.box('metal', a+.12, min(b-.12, a+.82), -.18, y+.02, z0+.02, z0+.46); B.box('louver', a+.15, min(b-.15, a+.79), -.19, -.18, z0+.05, z0+.43)

def wall_with_openings(B, mat, x0, x1, z0, z1, holes, thick=.42, y=0.):
    """Wall plate x0..x1, z0..z1 with rectangular holes [(xa, xb, za, zb)] sorted in x (one row)."""
    x = x0
    for (xa, xb, za, zb) in holes:
        B.box(mat, x, xa, y, thick, z0, z1); B.box(mat, xa, xb, y, thick, z0, za); B.box(mat, xa, xb, y, thick, zb, z1); x = xb
    B.box(mat, x, x1, y, thick, z0, z1)

def dentils(B, mat, x0, x1, y0, y1, z0, z1, pitch, duty=.5):
    n = max(1, round((x1-x0)/pitch)); p = (x1-x0)/n
    for i in range(n): B.box(mat, x0+i*p+p*(1-duty)/2, x0+(i+1)*p-p*(1-duty)/2, y0, y1, z0, z1)

# ---------------------------------------------------------------- family: 1920s Manhattan masonry loft / office
def ny_masonry(M):
    w, h = 3.2, 3.6
    M.make('brick', albedo=(.5,.5,.5), tint=1., rough=.86, brick=(w/15, h/52, .0095, .20), noise=.10)
    M.make('brick2', albedo=(.44,.44,.44), tint=1., rough=.86, brick=(w/30, h/52, .0095, .18), noise=.10)
    M.make('common', albedo=(.46,.44,.43), tint=1., rough=.9, brick=(w/15, h/52, .011, .30), noise=.18, stain=.22)
    M.make('stone', albedo=srgb('#c9bfa9'), tint=.25, rough=.72, noise=.10, stain=.10)
    M.make('ashlar', albedo=srgb('#cfc6b2'), tint=.2, rough=.7, ashlar=(w/2, h/6, .014), noise=.09, stain=.10)
    M.make('terra', albedo=srgb('#c4b696'), tint=.3, rough=.55, noise=.08)
    M.make('frame', albedo=srgb('#2f3a35'), rough=.5)
    M.make('metal', albedo=srgb('#a9aaa4'), rough=.45); M.make('louver', albedo=srgb('#4a4c4b'), rough=.6)
    M.make('sign', albedo=srgb('#3d2a22'), rough=.5); M.make('glass', albedo=(.02,.022,.024), rough=.06, glass=1.)
    def typical(B, X, Z, c, r):
        # A pier every second bay stands 0.16 m proud and runs unbroken: the vertical rhythm of the period.
        op = (X+.46, X+w-.46, Z+.86, Z+2.92)
        wall_with_openings(B, 'brick', X, X+w, Z, Z+h, [op])
        if c % 2 == 0: B.box('brick', X-.36, X+.36, -.16, .02, Z, Z+h)
        else: B.box('brick', X-.15, X+.15, -.06, .02, Z, Z+h)
        sash_window(B, op[0], op[1], op[2], op[3], split=2, ac=(c, r) in ((1, 0), (2, 2), (3, 1)))
        B.prism('stone', op[0]-.08, op[1]+.08, [(-.10, op[2]-.13), (-.10, op[2]-.03), (.0, op[2]), (.26, op[2]+.01), (.26, op[2]-.13)])
        B.box('stone', op[0]-.10, op[1]+.10, -.025, .05, op[3], op[3]+.22)
        if r % 2 == 0: B.box('brick2', op[0]+.12, op[1]-.12, -.035, .02, Z+.16, Z+.56)   # raised header panel in the spandrel
        else:
            B.box('terra', X+w/2-.28, X+w/2+.28, -.05, .02, Z+.12, Z+.60); B.box('terra', X+w/2-.18, X+w/2+.18, -.09, -.05, Z+.22, Z+.50)
    def belt(B, X, Z, c, r):
        typical(B, X, Z, c, 1)
        B.prism('stone', X-.01, X+w+.01, [(-.26, Z+3.18), (-.30, Z+3.30), (-.18, Z+3.46), (.02, Z+3.50), (.02, Z+3.10), (-.12, Z+3.10)])
        dentils(B, 'stone', X, X+w, -.18, .02, Z+2.98, Z+3.10, .27)
    def ground(B, X, Z, c, r):
        op = (X+.42, X+w-.42, Z+.0, Z+3.0)
        wall_with_openings(B, 'ashlar', X, X+w, Z, Z+h, [op], thick=.6)
        B.box('ashlar', X-.42, X+.42, -.12, .02, Z, Z+3.15)
        y = .42
        if c == 2:   # entrance: doors, transom, canopy
            B.box('frame', op[0], op[1], y, y+.08, Z+2.35, Z+2.47); B.box('glass', op[0], op[1], y+.03, y+.04, Z+2.47, Z+3.0)
            for i in range(3):
                a = op[0]+i*(op[1]-op[0])/3; b = op[0]+(i+1)*(op[1]-op[0])/3
                B.box('frame', a, a+.09, y, y+.07, Z, Z+2.35); B.box('frame', b-.09, b, y, y+.07, Z, Z+2.35); B.box('glass', a+.09, b-.09, y+.03, y+.04, Z+.25, Z+2.35); B.box('frame', a, b, y, y+.07, Z, Z+.25)
            B.box('metal', op[0]-.2, op[1]+.2, -1.1, .1, Z+2.62, Z+2.80)
        else:        # shop window over a bulkhead, sign band above
            B.box('sign', op[0], op[1], y-.06, y+.06, Z, Z+.45); B.box('frame', op[0], op[1], y, y+.08, Z+2.25, Z+2.33)
            for i in range(4):
                a = op[0]+i*(op[1]-op[0])/3; B.box('frame', a-.03, a+.03, y, y+.08, Z+.45, Z+3.0)
            B.box('glass', op[0], op[1], y+.03, y+.04, Z+.45, Z+3.0)
            B.box('sign', op[0], op[1], -.02, y, Z+2.50, Z+3.0)
        B.prism('stone', X-.01, X+w+.01, [(-.18, Z+3.22), (-.24, Z+3.36), (.02, Z+3.44), (.02, Z+3.16), (-.10, Z+3.16)])
    def second(B, X, Z, c, r):
        op = (X+.52, X+w-.52, Z+.62, Z+3.0)
        wall_with_openings(B, 'ashlar', X, X+w, Z, Z+h, [op], thick=.5)
        B.box('ashlar', X-.42, X+.42, -.12, .02, Z, Z+h)
        sash_window(B, op[0], op[1], op[2], op[3], split=3, depth=.30)
        B.prism('stone', op[0]-.08, op[1]+.08, [(-.12, op[2]-.15), (-.12, op[2]-.03), (0, op[2]), (.3, op[2]), (.3, op[2]-.15)])
        B.prism('stone', X-.01, X+w+.01, [(-.24, Z+3.30), (-.30, Z+3.44), (.02, Z+3.56), (.02, Z+3.22), (-.12, Z+3.22)])
    def top(B, X, Z, c, r):
        op = (X+.55, X+w-.55, Z+.45, Z+1.75); r0 = (op[1]-op[0])/2; cx = X+w/2; zs = op[3]-.55
        B.box('brick', X, op[0], 0, .42, Z, zs); B.box('brick', op[1], X+w, 0, .42, Z, zs); B.box('brick', op[0], op[1], 0, .42, Z, op[2])
        B.arch_wall('brick', X, X+w, 0., .42, 0, Z+2.62, cx, min(r0, 1.05), zs) if r0 <= 1.05 else B.arch_wall('brick', X, X+w, 0., .42, 0, Z+2.62, cx, r0, zs)
        B.box('frame', cx-.05, cx+.05, .22, .30, op[2], zs+r0); B.box('frame', op[0], op[1], .22, .30, zs-.04, zs+.04)
        B.box('glass', op[0], op[1], .27, .28, op[2], zs+r0+.02)
        for i in range(13):   # terracotta voussoirs, a proud keystone
            a0 = math.pi*(i+.04)/13; a1 = math.pi*(i+.96)/13; R0, R1 = r0, r0+(.40 if i == 6 else .27)
            B.poly('terra', [(cx-R*math.cos(t), zs+R*math.sin(t)) for R, t in ((R0, a0), (R1, a0), (R1, a1), (R0, a1))], -.10 if i == 6 else -.045, .02)
        B.prism('stone', op[0]-.1, op[1]+.1, [(-.12, op[2]-.14), (-.12, op[2]-.03), (0, op[2]), (.26, op[2]), (.26, op[2]-.14)])
        if c % 2 == 0: B.box('brick', X-.36, X+.36, -.16, .02, Z, Z+2.55)
        # cornice: frieze, dentils, brackets, corona, cyma
        B.box('terra', X-.01, X+w+.01, -.06, .3, Z+2.55, Z+2.78); dentils(B, 'terra', X, X+w, -.18, .0, Z+2.78, Z+2.92, .23, .55)
        for i in range(4): B.prism('terra', X+w*(i+.5)/4-.09, X+w*(i+.5)/4+.09, [(-.70, Z+3.12), (-.66, Z+3.0), (-.26, Z+2.80), (0, Z+2.76), (0, Z+3.12)])
        B.prism('terra', X-.01, X+w+.01, [(-.78, Z+3.12), (-.80, Z+3.26), (-.92, Z+3.42), (-.92, Z+3.50), (.1, Z+3.58), (.1, Z+3.10)])
    def blank(B, X, Z, c, r):
        B.box('common', X, X+w, 0, .3, Z, Z+h)
    return dict(name='ny_masonry', w=w, h=h, shaft=[typical, typical, typical, belt], trim=[ground, second, top, blank], recess=.24, back='terra')

# ---------------------------------------------------------------- family: modern unitised curtain wall
def curtain(M):
    w, h = 3.0, 4.0
    M.make('glass', albedo=(.02,.024,.026), rough=.05, glass=1.)
    M.make('glass_lo', albedo=(.020,.022,.024), rough=.07, glass=.96)
    M.make('spandrel', albedo=srgb('#49545a'), tint=1., rough=.12, glass=.55)      # opaque back-painted glass
    M.make('mull', albedo=srgb('#9ea3a4'), tint=.15, rough=.38); M.make('mull_dk', albedo=srgb('#3b4043'), rough=.45)
    M.make('slab', albedo=srgb('#8d9091'), rough=.6); M.make('louver', albedo=srgb('#6f7576'), rough=.5); M.make('stone', albedo=srgb('#8c8a84'), tint=.2, rough=.35, ashlar=(1.5, 1., .008), noise=.05)
    M.make('panel', albedo=(.5,.5,.5), tint=1., rough=.42, ashlar=(1.5, 1.33, .02), noise=.05); M.make('metal', albedo=srgb('#b8bcbc'), rough=.3)
    def typical(B, X, Z, c, r):
        for i in range(2):
            a = X+i*w/2; b = a+w/2
            B.box('spandrel', a, b, .10, .12, Z, Z+.55); B.box('spandrel', a, b, .10, .12, Z+3.38, Z+h)
            g = 'glass' if (c*3+i+r*5) % 7 else 'glass_lo'
            B.box(g, a, b, .075, .085, Z+.55, Z+3.38)
            B.box('mull', a-.032, a+.032, -.13, .10, Z, Z+h)                  # vertical cap, 0.13 m proud: it shades the glass beside it
            B.box('mull', a, b, -.045, .10, Z+.52, Z+.585); B.box('mull', a, b, -.045, .10, Z+3.35, Z+3.415)
        B.box('mull_dk', X, X+w, .085, .10, Z-.02, Z+.02)
    def mech(B, X, Z, c, r):
        for i in range(2):
            a = X+i*w/2; B.box('mull', a-.032, a+.032, -.13, .10, Z, Z+h)
        for k in range(22):
            z = Z+.12+k*(h-.24)/22; B.prism('louver', X, X+w, [(-.02, z), (.12, z+.11), (.13, z+.125), (-.01, z+.015)])
        B.box('mull_dk', X, X+w, .13, .2, Z, Z+h)
    def lobby(B, X, Z, c, r):
        B.box('stone', X-.35, X+.35, -.05, .7, Z, Z+h); B.box('stone', X, X+w, -.05, .7, Z+3.72, Z+h)
        B.box('glass', X+.35, X+w-.35, .62, .63, Z, Z+3.72)
        for t in (0, 1/3, 2/3, 1): B.box('metal', X+.35+t*(w-.7)-.03, X+.35+t*(w-.7)+.03, .55, .66, Z, Z+3.72)
        B.box('metal', X+.35, X+w-.35, .55, .66, Z+2.35, Z+2.45)
        if c == 1: B.box('metal', X+.1, X+w-.1, -1.2, .6, Z+2.75, Z+2.92)
    def second(B, X, Z, c, r):
        typical(B, X, Z, c, r); B.box('stone', X, X+w, -.05, .2, Z, Z+.30)
    def top(B, X, Z, c, r):
        for i in range(4):
            a = X+i*w/4; B.box('mull', a-.05, a+.05, -.22, .08, Z, Z+h)
        for k in range(9): B.box('louver', X, X+w, .02, .10, Z+.15+k*.42, Z+.15+k*.42+.22)
        B.box('mull_dk', X, X+w, .3, .32, Z, Z+h); B.box('metal', X, X+w, -.24, .3, Z+h-.16, Z+h)
    def blank(B, X, Z, c, r): B.box('panel', X, X+w, 0, .2, Z, Z+h)
    return dict(name='curtain', w=w, h=h, shaft=[typical, typical, typical, mech], trim=[lobby, second, top, blank], recess=.09, back='mull_dk')

# ---------------------------------------------------------------- family: art deco limestone, continuous piers and metal spandrels
def deco(M):
    w, h = 2.9, 3.65
    M.make('lime', albedo=(.5,.5,.5), tint=1., rough=.74, ashlar=(w/2, h/4, .010), noise=.08, stain=.12)
    M.make('lime2', albedo=(.47,.47,.47), tint=1., rough=.74, noise=.08); M.make('common', albedo=(.45,.44,.42), tint=1., rough=.88, brick=(w/14, h/53, .011, .24), noise=.16, stain=.2)
    M.make('alu', albedo=srgb('#5e6262'), rough=.40, noise=.10); M.make('alu2', albedo=srgb('#8c9090'), rough=.36)
    M.make('frame', albedo=srgb('#5b2f27'), rough=.5); M.make('glass', albedo=(.02,.022,.024), rough=.06, glass=1.); M.make('bronze', albedo=srgb('#6b5333'), rough=.35); M.make('metal', albedo=srgb('#a9aaa4'), rough=.4); M.make('louver', albedo=srgb('#4a4c4b'), rough=.6)
    def typical(B, X, Z, c, r):
        p = .52 if c % 2 == 0 else .30
        B.box('lime', X-p, X+p, -.10 if c % 2 == 0 else -.02, .5, Z, Z+h); B.box('lime2', X-p-.09, X+p+.09, .08, .5, Z, Z+h)   # stepped pier
        q = .30 if c % 2 == 0 else .52
        a, b = X+p+.09, X+w-q-.09
        B.box('alu', a, b, .24, .5, Z, Z+1.0)                                                             # cast spandrel with fluting
        n = 7
        for i in range(n): B.box('alu2', a+(i+.3)*(b-a)/n, a+(i+.7)*(b-a)/n, .20, .26, Z+.14, Z+.86)
        B.box('alu2', a, b, .19, .26, Z+.93, Z+1.02)
        sash_window(B, a, b, Z+1.02, Z+h, depth=.30, frame='frame', split=1, ac=(c, r) == (1, 2))
    def belt(B, X, Z, c, r):
        typical(B, X, Z, c, r); B.box('lime2', X, X+w, -.06, .4, Z+3.0, Z+h)
        for i in range(5): B.box('lime', X+w*(i+.25)/5, X+w*(i+.75)/5, -.12, 0, Z+3.05, Z+3.5)
    def ground(B, X, Z, c, r):
        B.box('lime', X-.5, X+.5, -.18, .7, Z, Z+h); B.box('lime', X, X+w, -.12, .7, Z+2.95, Z+h)
        B.box('glass', X+.5, X+w-.5, .5, .51, Z+.3, Z+2.95); B.box('bronze', X+.5, X+w-.5, .44, .54, Z, Z+.35); B.box('bronze', X+.5, X+w-.5, .44, .54, Z+2.2, Z+2.32)
        for t in (0, .5, 1): B.box('bronze', X+.5+t*(w-1)-.04, X+.5+t*(w-1)+.04, .44, .54, Z, Z+2.95)
        for i in range(6): B.box('lime2', X+w*(i+.2)/6, X+w*(i+.8)/6, -.17, -.1, Z+3.05, Z+3.5)
    def second(B, X, Z, c, r):
        op = (X+.6, X+w-.6, Z+.4, Z+3.1); wall_with_openings(B, 'lime', X, X+w, Z, Z+h, [op], thick=.55); sash_window(B, *op, depth=.36, split=1); B.box('lime2', op[0]-.12, op[1]+.12, -.06, .02, op[3], op[3]+.2)
    def top(B, X, Z, c, r):
        typical(B, X, Z, c, r); B.box('lime2', X, X+w, -.04, .4, Z+2.4, Z+h)
        for i in range(4): B.box('lime', X+w*(i+.2)/4, X+w*(i+.8)/4, -.2+.05*(i % 2), 0, Z+2.5, Z+h)
        p = .52 if c % 2 == 0 else .30; B.box('lime', X-p, X+p, -.26, .2, Z+1.6, Z+h)   # as wide as the pier below, so it never covers a window
    def blank(B, X, Z, c, r): B.box('common', X, X+w, 0, .3, Z, Z+h)
    return dict(name='deco', w=w, h=h, shaft=[typical, typical, typical, belt], trim=[ground, second, top, blank], recess=.30, back='lime2')

# ---------------------------------------------------------------- family: Haussmann, Paris
def haussmann(M):
    w, h = 2.55, 3.25
    M.make('lime', albedo=(.5,.5,.5), tint=1., rough=.8, ashlar=(w/2, h/8, .008), noise=.08, stain=.10); M.make('mould', albedo=(.53,.53,.53), tint=1., rough=.76, noise=.05)
    M.make('iron', albedo=srgb('#1c1e20'), rough=.45); M.make('frame', albedo=srgb('#d9d8d0'), rough=.5); M.make('glass', albedo=(.02,.022,.024), rough=.05, glass=1.); M.make('shop', albedo=srgb('#26352f'), rough=.4); M.make('render', albedo=(.5,.49,.47), tint=1., rough=.92, noise=.14, stain=.22); M.make('awning', albedo=srgb('#7a2a22'), rough=.8)
    def casement(B, X, Z, z0, z1, hw=.60, depth=.24):
        a, b = X+w/2-hw, X+w/2+hw
        wall_with_openings(B, 'lime', X, X+w, Z, Z+h, [(a, b, z0, z1)], thick=.45)
        for s in (a, b-.05): B.box('frame', s, s+.05, depth, depth+.06, z0, z1)
        B.box('frame', a, b, depth, depth+.06, z1-.06, z1); B.box('frame', X+w/2-.05, X+w/2+.05, depth-.02, depth+.05, z0, z1); B.box('frame', a, b, depth, depth+.05, z0+(z1-z0)*.72, z0+(z1-z0)*.72+.05); B.box('frame', a, b, depth, depth+.05, z0, z0+.28)
        for t in (.33, .55): B.box('frame', a, b, depth+.01, depth+.04, z0+(z1-z0)*t, z0+(z1-z0)*t+.025)
        B.box('glass', a, b, depth+.03, depth+.035, z0, z1)
        for s, e in ((a-.20, a), (b, b+.20)): B.box('mould', s, e, -.05, .02, z0, z1)             # surround: stops under the head, no shared faces (they baked as black AO corners)
        B.box('mould', a-.20, b+.20, -.05, .02, z1, z1+.2); B.box('mould', X+w/2-.11, X+w/2+.11, -.10, .02, z1-.02, z1+.28)
        return a, b
    def rail(B, a, b, z0, y, top=.95, n=9):
        B.box('iron', a, b, y-.02, y+.02, z0+top-.04, z0+top); B.box('iron', a, b, y-.012, y+.012, z0+.10, z0+.13); B.box('iron', a, b, y-.012, y+.012, z0+top-.24, z0+top-.215)
        for i in range(n+1): x = a+(b-a)*i/n; B.box('iron', x-.011, x+.011, y-.011, y+.011, z0, z0+top)
        for i in range(n): x = a+(b-a)*(i+.5)/n; B.box('iron', x-.045, x+.045, y-.008, y+.008, z0+.30, z0+.56)
    def typical(B, X, Z, c, r):
        a, b = casement(B, X, Z, Z+.35, Z+2.62); B.prism('mould', a-.24, b+.24, [(-.16, Z+.20), (-.16, Z+.30), (0, Z+.34), (.2, Z+.34), (.2, Z+.20)])
        rail(B, a-.02, b+.02, Z+.34, -.10)
        if r == 1: B.prism('mould', a-.24, b+.24, [(-.24, Z+2.92), (-.28, Z+3.02), (.02, Z+3.08), (.02, Z+2.84), (-.08, Z+2.84)])
    def balcony(B, X, Z, c, r):   # etage noble and fifth floor: the running balcony
        a, b = casement(B, X, Z, Z+.12, Z+2.70); B.box('mould', X, X+w, -.78, .1, Z-.02, Z+.13)
        for t in (.12, .88): B.prism('mould', X+w*t-.10, X+w*t+.10, [(-.66, Z-.02), (-.60, Z-.14), (-.12, Z-.46), (0, Z-.50), (0, Z-.02)])
        rail(B, X, X+w, Z+.13, -.72, n=19); B.prism('mould', X, X+w, [(-.10, Z+2.98), (-.16, Z+3.12), (.02, Z+3.18), (.02, Z+2.94)])
    def ground(B, X, Z, c, r):
        op = (X+.26, X+w-.26, Z, Z+2.75); wall_with_openings(B, 'lime', X, X+w, Z, Z+h, [op], thick=.6); y = .16
        B.box('shop', op[0], op[1], y-.10, y+.1, Z+2.25, Z+2.75); B.box('shop', op[0], op[1], y-.04, y+.1, Z, Z+.5); B.box('glass', op[0], op[1], y+.05, y+.055, Z+.5, Z+2.25)
        for t in (0, .5, 1): B.box('shop', op[0]+t*(op[1]-op[0])-.06, op[0]+t*(op[1]-op[0])+.06, y-.04, y+.1, Z+.5, Z+2.25)
        if c in (0, 3): B.prism('awning', op[0]-.05, op[1]+.05, [(-1.0, Z+2.06), (-1.0, Z+2.22), (y, Z+2.72), (y, Z+2.66)])
        B.prism('mould', X, X+w, [(-.14, Z+3.0), (-.20, Z+3.14), (.02, Z+3.22), (.02, Z+2.94)])
    def top(B, X, Z, c, r):
        a, b = casement(B, X, Z, Z+.25, Z+2.15); rail(B, a, b, Z+.25, -.06, top=.8)
        dentils(B, 'mould', X, X+w, -.22, 0, Z+2.62, Z+2.78, .21, .55); B.prism('mould', X, X+w, [(-.42, Z+2.78), (-.46, Z+2.94), (-.54, Z+3.08), (-.54, Z+3.14), (.1, Z+3.24), (.1, Z+2.70), (-.05, Z+2.70)])
    def blank(B, X, Z, c, r): B.box('render', X, X+w, 0, .3, Z, Z+h)
    return dict(name='haussmann', w=w, h=h, shaft=[typical, typical, typical, balcony], trim=[ground, typical, top, blank], recess=.24, back='mould')

# ---------------------------------------------------------------- family: American house, clapboard and white trim
def house_us(M):
    w, h = 3.6, 2.9
    M.make('siding', albedo=(.5,.5,.5), tint=1., rough=.72, noise=.05, stain=.06); M.make('lap', albedo=(.40,.40,.40), tint=1., rough=.8)
    M.make('white', albedo=srgb('#e4e2da'), rough=.55, noise=.04); M.make('shutter', albedo=srgb('#2f3b42'), rough=.55); M.make('door', albedo=srgb('#6b2a24'), rough=.45)
    M.make('found', albedo=srgb('#8d8578'), rough=.9, brick=(w/16, h/38, .010, .22), noise=.10); M.make('glass', albedo=(.02,.022,.024), rough=.06, glass=1.); M.make('step', albedo=srgb('#a8a49a'), rough=.85)
    def clad(B, X, Z, z0, z1, holes):
        wall_with_openings(B, 'siding', X, X+w, z0, z1, holes, thick=.3)
        n = 13
        for i in range(n+1):    # the shadow line under every board
            z = Z+h*i/n
            if z0-.001 <= z <= z1-.02:
                x = X
                for a, b, c0, c1 in [q for q in holes if q[2] < z < q[3]]+[(X+w, X+w, 0, 0)]:
                    B.box('lap', x, a, -.018, .01, z, z+.035); x = b
    def window(B, a, b, z0, z1, shut):
        sash_window(B, a, b, z0, z1, depth=.10, frame='white', muntin=True)
        for q0, q1, r0, r1 in ((a-.12, a, z0-.10, z1+.14), (b, b+.12, z0-.10, z1+.14), (a, b, z1, z1+.14), (a, b, z0-.12, z0)): B.box('white', q0, q1, -.05, .06, r0, r1)
        B.box('white', a-.16, b+.16, -.10, .02, z0-.14, z0-.08)
        if shut:
            for q in (a-.52, b+.14):
                B.box('shutter', q, q+.38, -.05, .02, z0-.04, z1+.06)
                for i in range(8): B.box('shutter', q+.05, q+.33, -.075, -.05, z0+.04+i*(z1-z0-.02)/8, z0+.10+i*(z1-z0-.02)/8)
    def typical(B, X, Z, c, r):
        a, b = X+w/2-.50, X+w/2+.50; clad(B, X, Z, Z, Z+h, [(a, b, Z+.80, Z+2.25)]); window(B, a, b, Z+.80, Z+2.25, r == 0 or c % 2 == 0)
    def pair(B, X, Z, c, r):
        a, b = X+w/2-.98, X+w/2+.98; clad(B, X, Z, Z, Z+h, [(a, b, Z+.80, Z+2.25)]); window(B, a, a+.92, Z+.80, Z+2.25, False); window(B, b-.92, b, Z+.80, Z+2.25, False)
        B.box('white', a+.92, b-.92, -.05, .1, Z+.70, Z+2.39)
    def ground(B, X, Z, c, r):
        if c == 1:
            a, b = X+w/2-.52, X+w/2+.52; clad(B, X, Z, Z+.45, Z+h, [(a, b, Z+.45, Z+2.62)])
            B.box('door', a+.06, b-.06, .08, .12, Z+.45, Z+2.32); B.box('glass', a+.06, b-.06, .09, .095, Z+2.38, Z+2.62); B.box('white', a, b, .04, .12, Z+2.31, Z+2.38)
            for i, j in ((0, 0), (1, 0), (0, 1), (1, 1)): B.box('door', a+.14+i*.42, a+.48+i*.42, .055, .08, Z+.62+j*.85, Z+1.32+j*.85)
            for q in (a-.18, b): B.box('white', q, q+.18, -.10, .06, Z+.45, Z+2.70)
            B.prism('white', a-.32, b+.32, [(-.55, Z+2.70), (-.55, Z+2.80), (.02, Z+2.88), (.02, Z+2.70)])
            for i in range(3): B.box('step', a-.25, b+.25, -.95+.28*i, .02, Z+.15*i, Z+.15*(i+1))
            B.box('found', X, a-.25, -.04, .3, Z, Z+.45); B.box('found', b+.25, X+w, -.04, .3, Z, Z+.45)
        else:
            q = .95 if c == 2 else .50; a, b = X+w/2-q, X+w/2+q; clad(B, X, Z, Z+.45, Z+h, [(a, b, Z+.95, Z+2.35)]); B.box('found', X, X+w, -.04, .3, Z, Z+.45)
            if c == 2: window(B, a, X+w/2-.04, Z+.95, Z+2.35, False); window(B, X+w/2+.04, b, Z+.95, Z+2.35, False); B.box('white', X+w/2-.04, X+w/2+.04, -.05, .1, Z+.85, Z+2.49)
            else: window(B, a, b, Z+.95, Z+2.35, True)
        B.box('white', X, X+w, -.05, .02, Z+.45, Z+.56)
    def top(B, X, Z, c, r):
        a, b = X+w/2-.50, X+w/2+.50; clad(B, X, Z, Z, Z+h-.42, [(a, b, Z+.72, Z+2.10)]); window(B, a, b, Z+.72, Z+2.10, c % 2 == 0)
        B.box('white', X, X+w, -.06, .3, Z+h-.46, Z+h-.30); B.prism('white', X, X+w, [(-.55, Z+h-.24), (-.62, Z+h-.20), (-.62, Z+h-.04), (.1, Z+h), (.1, Z+h-.30), (-.1, Z+h-.30)])
    def attic(B, X, Z, c, r):
        if c % 2: a, b = X+w/2-.35, X+w/2+.35; clad(B, X, Z, Z, Z+h, [(a, b, Z+.9, Z+1.9)]); window(B, a, b, Z+.9, Z+1.9, False)
        else: clad(B, X, Z, Z, Z+h, [])
    def blank(B, X, Z, c, r): clad(B, X, Z, Z, Z+h, [])
    return dict(name='house_us', w=w, h=h, shaft=[typical, typical, pair, attic], trim=[ground, typical, top, blank], recess=.10, back='siding')

# ---------------------------------------------------------------- family: walk-up tenement, brick with stone lintels and fire escapes
def tenement(M):
    w, h = 2.7, 3.2
    M.make('brick', albedo=(.5,.5,.5), tint=1., rough=.88, brick=(w/13, h/46, .010, .24), noise=.12, stain=.08); M.make('common', albedo=(.46,.45,.44), tint=1., rough=.9, brick=(w/13, h/46, .011, .30), noise=.18, stain=.22)
    M.make('stone', albedo=srgb('#b8ab95'), tint=.30, rough=.75, noise=.12, stain=.14); M.make('iron', albedo=srgb('#23282a'), rough=.6); M.make('cornice', albedo=srgb('#6f6a5c'), tint=.35, rough=.6, noise=.10)
    M.make('frame', albedo=srgb('#3c4442'), rough=.55); M.make('glass', albedo=(.02,.022,.024), rough=.06, glass=1.); M.make('metal', albedo=srgb('#a9aaa4'), rough=.45); M.make('louver', albedo=srgb('#4a4c4b'), rough=.6)
    M.make('shop', albedo=srgb('#2c4038'), rough=.45); M.make('sign', albedo=srgb('#7c3a26'), rough=.5); M.make('sign2', albedo=srgb('#c4bca6'), rough=.55); M.make('awning', albedo=srgb('#35506a'), rough=.85)
    def escape(B, X, Z, c):      # bays 1 and 2 share a balcony and its ladder at every floor
        if c not in (1, 2): return
        a, b = (X+.35, X+w) if c == 1 else (X, X+w-.35)
        B.box('iron', a, b, -.92, .02, Z+.60, Z+.66); B.box('iron', a, b, -.94, -.88, Z+1.50, Z+1.55); B.box('iron', a, b, -.94, -.89, Z+1.05, Z+1.08)
        n = 8
        for i in range(n+1): x = a+(b-a)*i/n; B.box('iron', x-.014, x+.014, -.93, -.90, Z+.62, Z+1.52)
        e = a if c == 1 else b
        B.box('iron', e-.03, e+.03, -.92, .02, Z+1.49, Z+1.55); B.box('iron', e-.03, e+.03, -.92, .02, Z+.58, Z+.66)
        if c == 1:               # the stair climbs to the next landing
            for i in range(11): t = i/11; B.box('iron', X+w-.2-t*1.7, X+w+.14-t*1.7, -.78, -.30, Z+.66+t*(h-.06), Z+.72+t*(h-.06))
            for q in (0, .92): B.poly('iron', [(X+w+.10, Z+.62+q), (X+w-1.66, Z+h+.56+q), (X+w-1.66, Z+h+(.72 if q == 0 else .61)+q), (X+w+.10, Z+(.78 if q == 0 else .67)+q)], -.82, -.76)
    def typical(B, X, Z, c, r):
        op = (X+w/2-.52, X+w/2+.52, Z+.78, Z+2.68); wall_with_openings(B, 'brick', X, X+w, Z, Z+h, [op]); sash_window(B, *op, depth=.20, ac=(c, r) in ((0, 1), (3, 2), (2, 0)))
        B.prism('stone', op[0]-.12, op[1]+.12, [(-.12, op[2]-.14), (-.12, op[2]-.03), (0, op[2]), (.22, op[2]), (.22, op[2]-.14)])
        B.box('stone', op[0]-.14, op[1]+.14, -.07, .04, op[3], op[3]+.26)
        if r % 2: B.prism('stone', op[0]-.20, op[1]+.20, [(-.07, op[3]+.26), (-.20, op[3]+.34), (-.20, op[3]+.40), (.02, op[3]+.44), (.02, op[3]+.26)])
        escape(B, X, Z, c)
    def belt(B, X, Z, c, r):
        typical(B, X, Z, c, 0); B.prism('stone', X-.01, X+w+.01, [(-.10, Z+.02), (-.14, Z+.12), (.02, Z+.20), (.02, Z-.02)])
    def ground(B, X, Z, c, r):
        B.box('shop', X, X+w, -.06, .5, Z+2.62, Z+h)
        if c == 0:               # the hall door, a step up
            a, b = X+.85, X+w-.85; wall_with_openings(B, 'brick', X, X+w, Z, Z+2.62, [(a, b, Z+.18, Z+2.5)]); B.box('shop', a, b, .18, .24, Z+.18, Z+2.05); B.box('glass', a+.14, b-.14, .17, .175, Z+1.0, Z+1.85); B.box('glass', a, b, .20, .205, Z+2.12, Z+2.5)
            for q in (a-.2, b): B.box('stone', q, q+.2, -.12, .1, Z, Z+2.62)
            B.box('stone', a-.2, b+.2, -.45, .3, Z, Z+.18)
        else:
            B.box('shop', X, X+.14, -.08, .3, Z, Z+2.62); B.box('shop', X+w-.14, X+w, -.08, .3, Z, Z+2.62); B.box('shop', X, X+w, .06, .3, Z, Z+.5)
            B.box('glass', X+.14, X+w-.14, .16, .165, Z+.5, Z+2.62); B.box('shop', X+.14, X+w-.14, .1, .2, Z+2.0, Z+2.08); B.box('shop', X+w/2-.03, X+w/2+.03, .1, .2, Z+.5, Z+2.62)
            if c == 2: B.prism('awning', X+.05, X+w-.05, [(-1.0, Z+2.02), (-1.0, Z+2.20), (0, Z+2.66), (0, Z+2.58)])
        B.box('sign2' if c == 1 else 'sign', X+.10, X+w-.10, -.13, -.05, Z+2.68, Z+3.02) if c else None
        B.prism('stone', X-.01, X+w+.01, [(-.16, Z+3.08), (-.20, Z+3.14), (.02, Z+h), (.02, Z+3.04)])
    def top(B, X, Z, c, r):
        op = (X+w/2-.52, X+w/2+.52, Z+.55, Z+2.02); wall_with_openings(B, 'brick', X, X+w, Z, Z+2.4, [op]); sash_window(B, *op, depth=.20)
        B.prism('stone', op[0]-.12, op[1]+.12, [(-.12, op[2]-.14), (-.12, op[2]-.03), (0, op[2]), (.22, op[2]), (.22, op[2]-.14)]); B.box('stone', op[0]-.14, op[1]+.14, -.07, .04, op[3], op[3]+.2)
        B.box('cornice', X-.01, X+w+.01, -.10, .3, Z+2.36, Z+2.82); dentils(B, 'cornice', X, X+w, -.24, 0, Z+2.70, Z+2.82, .27, .55)
        for i in range(3): B.prism('cornice', X+w*(i+.5)/3-.10, X+w*(i+.5)/3+.10, [(-.62, Z+2.92), (-.58, Z+2.80), (-.20, Z+2.46), (0, Z+2.42), (0, Z+2.92)])
        B.prism('cornice', X-.01, X+w+.01, [(-.70, Z+2.90), (-.72, Z+3.00), (-.82, Z+3.12), (-.82, Z+3.18), (.1, Z+h), (.1, Z+2.86)])
        if c in (1, 2): escape(B, X, Z, c)
    def blank(B, X, Z, c, r): B.box('common', X, X+w, 0, .3, Z, Z+h)
    return dict(name='tenement', w=w, h=h, shaft=[typical, typical, typical, belt], trim=[ground, typical, top, blank], recess=.20, back='cornice')

# ---------------------------------------------------------------- family: precast office grid, 1965 to 1990
def precast_grid(M):
    w, h = 3.2, 3.7
    M.make('cast', albedo=(.5,.5,.5), tint=1., rough=.82, noise=.07, stain=.12); M.make('cast2', albedo=(.44,.44,.44), tint=1., rough=.85, noise=.08, stain=.14)
    M.make('frame', albedo=srgb('#3a3d3e'), rough=.4); M.make('glass', albedo=(.02,.022,.024), rough=.05, glass=1.); M.make('metal', albedo=srgb('#8f9392'), rough=.4); M.make('louver', albedo=srgb('#5c605f'), rough=.55); M.make('stone', albedo=srgb('#77736b'), rough=.4, ashlar=(1.6, .92, .010), noise=.06)
    def cell(B, X, Z, z0, z1, mat='cast'):
        # An egg crate: ribs and slabs 0.45 m proud with splayed cheeks, the glass far behind them.
        B.box(mat, X-.20, X+.20, -.45, .5, Z, Z+h); B.box(mat, X, X+w, -.38, .5, Z, z0-.30); B.box(mat, X, X+w, -.38, .5, z1+.02, Z+h)
        B.prism(mat, X, X+w, [(-.38, z0-.30), (.16, z0), (.5, z0), (.5, z0-.32)])
        for s in (0, 1):
            x0 = X+.20 if s == 0 else X+w-.20; x1 = x0+(.24 if s == 0 else -.24)
            B.poly(mat, [(x0, z0-.3), (x1, z0), (x1, z1), (x0, z1+.02)] if s == 0 else [(x1, z0), (x0, z0-.3), (x0, z1+.02), (x1, z1)], .02, .5)
        a, b = X+.44, X+w-.44
        B.box('glass', a, b, .20, .21, z0, z1); B.box('frame', a, b, .14, .22, z1-.06, z1); B.box('frame', a, b, .14, .22, z0, z0+.06); B.box('frame', a, b, .14, .22, z0+.62, z0+.67)
        for x in (a, X+w/2-.03, b-.06): B.box('frame', x, x+.06, .14, .22, z0, z1)
    def typical(B, X, Z, c, r):
        cell(B, X, Z, Z+.95, Z+3.05)
        if r == 1: B.box('cast2', X+.20, X+w-.20, -.42, -.36, Z+.12, Z+.50)
        if r == 2: B.box('metal', X+.50, X+w-.50, -.42, -.36, Z+.14, Z+.46); dentils(B, 'louver', X+.52, X+w-.52, -.435, -.42, Z+.18, Z+.42, .12, .5)
    def plant(B, X, Z, c, r):
        B.box('cast', X-.20, X+.20, -.45, .5, Z, Z+h); B.box('cast', X, X+w, -.38, .5, Z, Z+.45); B.box('cast', X, X+w, -.38, .5, Z+3.3, Z+h)
        for k in range(14): z = Z+.5+k*.2; B.prism('louver', X+.2, X+w-.2, [(-.02, z), (.14, z+.13), (.16, z+.15), (0, z+.02)])
        B.box('frame', X, X+w, .2, .3, Z, Z+h)
    def lobby(B, X, Z, c, r):
        B.box('cast', X-.34, X+.34, -.45, .6, Z, Z+h); B.box('cast', X, X+w, -.38, .6, Z+3.1, Z+h); B.box('cast2', X, X+w, -.30, .6, Z+3.02, Z+3.1)
        B.box('glass', X+.34, X+w-.34, .52, .53, Z+.12, Z+3.1); B.box('stone', X+.34, X+w-.34, .46, .56, Z, Z+.14)
        for t in (0, 1/3, 2/3, 1): x = X+.34+t*(w-.68); B.box('metal', x-.03, x+.03, .46, .56, Z, Z+3.1)
        B.box('metal', X+.34, X+w-.34, .46, .56, Z+2.3, Z+2.38)
        if c == 2: B.box('stone', X+.1, X+w-.1, -1.0, .5, Z+2.62, Z+2.84)
    def second(B, X, Z, c, r): cell(B, X, Z, Z+.75, Z+3.0)
    def top(B, X, Z, c, r):
        B.box('cast', X-.20, X+.20, -.45, .5, Z, Z+h); B.box('cast', X, X+w, -.38, .5, Z+1.95, Z+h); B.box('cast', X, X+w, -.38, .5, Z, Z+.40)
        B.box('glass', X+.2, X+w-.2, .20, .21, Z+.4, Z+1.95); B.box('frame', X+.2, X+w-.2, .14, .22, Z+1.1, Z+1.16)
        for x in (X+.2, X+w/2-.03, X+w-.26): B.box('frame', x, x+.06, .14, .22, Z+.4, Z+1.95)
        B.box('cast2', X+.20, X+w-.20, -.30, 0, Z+2.12, Z+3.2); B.box('cast', X, X+w, -.52, .5, Z+3.42, Z+h)
    def blank(B, X, Z, c, r): B.box('cast', X+.015, X+w-.015, 0, .3, Z+.015, Z+h-.015); B.box('cast2', X, X+w, .03, .3, Z, Z+h)
    return dict(name='precast_grid', w=w, h=h, shaft=[typical, typical, typical, plant], trim=[lobby, second, top, blank], recess=.45, back='cast')

# ---------------------------------------------------------------- family: shed, corrugated steel with dock doors
def shed(M):
    w, h = 6.0, 6.0
    M.make('sheet', albedo=(.5,.5,.5), tint=1., rough=.5, noise=.04, stain=.12); M.make('rib', albedo=(.54,.54,.54), tint=1., rough=.5, stain=.10); M.make('plinth', albedo=srgb('#9b978d'), rough=.9, ashlar=(1.2, .5, .012), noise=.10, stain=.14)
    M.make('door', albedo=srgb('#c9cbc8'), rough=.5, noise=.04); M.make('dark', albedo=srgb('#25282a'), rough=.8); M.make('trim', albedo=srgb('#55595a'), tint=.25, rough=.5); M.make('glass', albedo=(.05,.055,.055), rough=.2, glass=.9); M.make('yellow', albedo=srgb('#c49a24'), rough=.6); M.make('metal', albedo=srgb('#8f9392'), rough=.45)
    def clad(B, X, Z, z0, z1):
        B.box('sheet', X, X+w, .02, .3, z0, z1); n = 20
        for i in range(n): B.box('rib', X+w*(i+.2)/n, X+w*(i+.75)/n, -.045, .03, z0, z1)
    def strip(B, X, Z, z0, z1):
        B.box('glass', X, X+w, .04, .05, z0, z1); B.box('trim', X, X+w, -.06, .1, z0-.08, z0); B.box('trim', X, X+w, -.06, .1, z1, z1+.08)
        for i in range(5): B.box('trim', X+w*i/5-.03, X+w*i/5+.03, -.03, .08, z0, z1)
    def typical(B, X, Z, c, r):
        if r == 1: clad(B, X, Z, Z, Z+3.6); clad(B, X, Z, Z+4.7, Z+h); strip(B, X, Z, Z+3.6, Z+4.7)
        else: clad(B, X, Z, Z, Z+h)
        if r == 2 and c == 1: B.box('metal', X+2, X+4, -.3, .05, Z+2.2, Z+3.6); [B.box('dark', X+2.1, X+3.9, -.32, -.3, Z+2.35+k*.2, Z+2.45+k*.2) for k in range(6)]
        B.box('trim', X-.10, X+.10, -.08, .05, Z, Z+h)
    def ground(B, X, Z, c, r):
        clad(B, X, Z, Z+4.6, Z+h); B.box('plinth', X, X+w, -.06, .4, Z, Z+1.1)
        if c in (0, 2, 3):       # dock doors with their bumpers and shelters
            for q in ((X+.7, X+2.6), (X+3.4, X+5.3)) if c != 2 else ((X+1.0, X+5.0),):
                z0 = Z+1.1 if c != 2 else Z; z1 = z0+(2.9 if c != 2 else 4.2)
                B.box('sheet', X, X+w, .06, .3, Z+1.1, Z+4.6)
                B.box('door', q[0], q[1], -.02, .1, z0, z1)
                for k in range(8): B.box('dark', q[0], q[1], -.03, -.02, z0+k*(z1-z0)/8, z0+k*(z1-z0)/8+.03)
                for a, b in ((q[0]-.28, q[0]), (q[1], q[1]+.28)): B.box('dark', a, b, -.40, .1, z0, z1+.25)
                B.box('dark', q[0]-.28, q[1]+.28, -.55, .1, z1, z1+.30)
                if c != 2: B.box('yellow', q[0]+.1, q[0]+.35, -.25, 0, Z+.55, Z+1.0); B.box('yellow', q[1]-.35, q[1]-.1, -.25, 0, Z+.55, Z+1.0)
            n = 20
            for i in range(n):
                x = X+w*(i+.2)/n
                if not any(q[0]-.35 < x+.1 < q[1]+.35 for q in (((X+.7, X+2.6), (X+3.4, X+5.3)) if c != 2 else ((X+1.0, X+5.0),))): B.box('rib', x, x+w*.55/n, -.045, .07, Z+1.1, Z+4.6)
        else:
            clad(B, X, Z, Z+1.1, Z+4.6); B.box('dark', X+4.2, X+5.3, -.08, .1, Z, Z+2.3); B.box('door', X+4.28, X+5.22, -.10, -.08, Z, Z+2.2); strip(B, X, Z, Z+3.2, Z+4.2)
            B.box('trim', X+3.9, X+5.6, -1.0, .1, Z+2.6, Z+2.72)
        B.box('trim', X-.10, X+.10, -.08, .05, Z, Z+h)
    def second(B, X, Z, c, r): typical(B, X, Z, c, 0)
    def top(B, X, Z, c, r):
        clad(B, X, Z, Z, Z+2.6); strip(B, X, Z, Z+2.6, Z+3.7); clad(B, X, Z, Z+3.7, Z+5.3); B.box('trim', X-.10, X+.10, -.08, .05, Z, Z+5.3)
        B.box('trim', X, X+w, -.22, .3, Z+5.3, Z+5.62); B.box('rib', X, X+w, -.12, .3, Z+5.62, Z+h)
        B.box('metal', X+.25, X+.41, -.16, 0, Z, Z+5.3)
    def blank(B, X, Z, c, r): clad(B, X, Z, Z, Z+h)
    return dict(name='shed', w=w, h=h, shaft=[typical, typical, typical, typical], trim=[ground, second, top, blank], recess=.05, back='trim')

# ---------------------------------------------------------------- family: brownstone row house
def rowhouse_ny(M):
    w, h = 2.6, 3.4
    M.make('brown', albedo=(.5,.5,.5), tint=1., rough=.86, ashlar=(w/2, h/7, .009), noise=.10, stain=.16); M.make('carved', albedo=(.55,.55,.55), tint=1., rough=.8, noise=.10, stain=.10); M.make('common', albedo=(.44,.43,.42), tint=1., rough=.9, brick=(w/13, h/50, .011, .30), noise=.18, stain=.22)
    M.make('cornice', albedo=srgb('#3a2c26'), tint=.3, rough=.55, noise=.08); M.make('door', albedo=srgb('#4a2a1c'), rough=.4); M.make('iron', albedo=srgb('#17191a'), rough=.5); M.make('frame', albedo=srgb('#d8d2c2'), rough=.5); M.make('glass', albedo=(.02,.022,.024), rough=.06, glass=1.); M.make('metal', albedo=srgb('#a9aaa4'), rough=.45); M.make('louver', albedo=srgb('#4a4c4b'), rough=.6)
    def window(B, X, Z, z0, z1, head, ac=False):
        op = (X+w/2-.54, X+w/2+.54, z0, z1); sash_window(B, *op, depth=.22, frame='frame', ac=ac)
        for q in (op[0]-.22, op[1]): B.box('carved', q, q+.22, -.09, .06, z0, z1)
        B.prism('carved', op[0]-.30, op[1]+.30, [(-.20, z0-.20), (-.20, z0-.08), (0, z0), (.2, z0), (.2, z0-.20)])
        for q in (op[0]-.18, op[1]+.02): B.prism('carved', q, q+.16, [(-.15, z0-.20), (-.05, z0-.48), (0, z0-.50), (0, z0-.20)])
        B.box('carved', op[0]-.26, op[1]+.26, -.10, .06, z1, z1+.24)
        B.prism('carved', op[0]-.34, op[1]+.34, [(-.12, z1+.24), (-.34, z1+.36), (-.36, z1+.44), (.02, z1+.50), (.02, z1+.24)])
        if head: B.poly('carved', [(op[0]-.34, z1+.47), (op[1]+.34, z1+.47), (X+w/2, z1+.80)], -.30, .02)
        return op
    def typical(B, X, Z, c, r):
        op = (X+w/2-.54, X+w/2+.54, Z+.62, Z+2.56); wall_with_openings(B, 'brown', X, X+w, Z, Z+h, [op]); window(B, X, Z, op[2], op[3], r == 1, ac=(c, r) in ((1, 0), (3, 1)))
    def belt(B, X, Z, c, r):
        typical(B, X, Z, c, 1); B.prism('carved', X-.01, X+w+.01, [(-.10, Z+.02), (-.16, Z+.12), (.02, Z+.20), (.02, Z-.02)])
    def ground(B, X, Z, c, r):       # the stoop climbs to the parlour floor in every fourth bay, the garden floor hides beside it
        if c == 0:
            op = (X+.62, X+w-.62, Z+.95, Z+3.2); wall_with_openings(B, 'brown', X, X+w, Z, Z+h, [op], thick=.5)
            for i in range(7): B.box('carved', X+.30, X+w-.30, -.98+.13*i, .1, Z+.135*i, Z+.135*(i+1))
            for q in (X+.10, X+w-.30): B.poly('carved', [(q, Z), (q+.20, Z), (q+.20, Z+1.55), (q, Z+1.55)], -.30, .1); B.box('iron', q+.08, q+.12, -.96, -.30, Z+1.05, Z+1.12)
            B.box('door', op[0], op[1], .26, .32, Z+.95, Z+2.72); B.box('glass', op[0]+.12, X+w/2-.05, .245, .25, Z+1.5, Z+2.55); B.box('glass', X+w/2+.05, op[1]-.12, .245, .25, Z+1.5, Z+2.55); B.box('glass', op[0], op[1], .28, .285, Z+2.78, Z+3.2)
            for q in (op[0]-.26, op[1]): B.box('carved', q, q+.26, -.16, .06, Z+.95, Z+3.2)
        else:
            op = (X+w/2-.50, X+w/2+.50, Z+.62, Z+2.2); wall_with_openings(B, 'brown', X, X+w, Z, Z+h, [op], thick=.5); sash_window(B, *op, depth=.26)
            for i in range(8): x = op[0]+(i+.5)*(op[1]-op[0])/8; B.box('iron', x-.012, x+.012, -.03, 0, op[2], op[3])
            for i in range(14): x = X+(i+.5)*w/14; B.box('iron', x-.012, x+.012, -.97, -.945, Z, Z+1.0)
            B.box('iron', X, X+w, -.98, -.94, Z+.96, Z+1.0)
        B.prism('carved', X-.01, X+w+.01, [(-.14, Z+3.14), (-.20, Z+3.26), (.02, Z+3.36), (.02, Z+3.08)])
    def second(B, X, Z, c, r):       # the parlour floor: the tallest windows, pediments
        op = (X+w/2-.54, X+w/2+.54, Z+.30, Z+2.62); wall_with_openings(B, 'brown', X, X+w, Z, Z+h, [op]); window(B, X, Z, op[2]+.10, op[3], True)
    def top(B, X, Z, c, r):
        op = (X+w/2-.54, X+w/2+.54, Z+.45, Z+1.95); wall_with_openings(B, 'brown', X, X+w, Z, Z+2.55, [op]); window(B, X, Z, op[2], op[3], False)
        B.box('cornice', X-.01, X+w+.01, -.12, .3, Z+2.50, Z+2.96); dentils(B, 'cornice', X, X+w, -.26, 0, Z+2.86, Z+2.98, .22, .55)
        for i in range(3): B.prism('cornice', X+w*(i+.5)/3-.09, X+w*(i+.5)/3+.09, [(-.68, Z+3.08), (-.62, Z+2.94), (-.22, Z+2.58), (0, Z+2.54), (0, Z+3.08)])
        B.prism('cornice', X-.01, X+w+.01, [(-.74, Z+3.06), (-.78, Z+3.18), (-.88, Z+3.30), (-.88, Z+3.37), (.1, Z+h), (.1, Z+3.02)])
    def blank(B, X, Z, c, r): B.box('common', X, X+w, 0, .3, Z, Z+h)
    return dict(name='rowhouse_ny', w=w, h=h, shaft=[typical, typical, typical, belt], trim=[ground, second, top, blank], recess=.22, back='cornice')

# ---------------------------------------------------------------- family: white and pale brick flats with balconies, 1955 to 1975
def postwar(M):
    w, h = 3.4, 2.9
    M.make('brick', albedo=(.52,.52,.52), tint=1., rough=.55, brick=(w/15, h/40, .008, .09), noise=.06, stain=.12); M.make('slab', albedo=srgb('#bdb9af'), tint=.2, rough=.8, noise=.08, stain=.16); M.make('frame', albedo=srgb('#8e9392'), rough=.35); M.make('glass', albedo=(.02,.022,.024), rough=.05, glass=1.)
    M.make('louver', albedo=srgb('#6e7372'), rough=.5); M.make('metal', albedo=srgb('#a9adac'), rough=.4); M.make('panel', albedo=srgb('#8fa2a6'), tint=.3, rough=.5); M.make('dark', albedo=srgb('#1f2325'), rough=.6); M.make('stone', albedo=srgb('#5d5a55'), rough=.3, ashlar=(1.7, 1.2, .008), noise=.06)
    def triple(B, X, Z, z0, z1):
        a, b = X+.42, X+w-.42; wall_with_openings(B, 'brick', X, X+w, Z, Z+h, [(a, b, z0, z1)], thick=.35); B.box('glass', a, b, .13, .135, z0, z1)
        for t in (0, .24, .76, 1): x = a+t*(b-a); B.box('frame', x-.03, x+.03, .06, .15, z0, z1)
        for z in (z0+.03, z1-.03): B.box('frame', a, b, .06, .15, z-.03, z+.03)
        for q in (a, a+.76*(b-a)): B.box('frame', q, q+.24*(b-a), .06, .15, (z0+z1)/2-.02, (z0+z1)/2+.02)
        B.box('slab', a-.04, b+.04, -.05, .1, z0-.07, z0); B.box('louver', X+w/2-.36, X+w/2+.36, -.02, .1, z0-.52, z0-.12)
        for k in range(5): B.box('dark', X+w/2-.33, X+w/2+.33, -.03, -.02, z0-.49+k*.075, z0-.46+k*.075)
    def balcony(B, X, Z, c):
        a, b = (X+.30, X+w) if c == 1 else (X, X+w-.30)
        B.box('brick', X, X+w, 0, .35, Z+2.55, Z+h); B.box('brick', X, a+.02, 0, .35, Z, Z+h) if c == 1 else B.box('brick', b-.02, X+w, 0, .35, Z, Z+h)
        B.box('glass', a, b, .20, .205, Z+.1, Z+2.55); B.box('dark', a, b, .4, .5, Z, Z+h)
        for t in (0, .33, .66, 1): x = a+t*(b-a); B.box('frame', x-.035, x+.035, .13, .22, Z, Z+2.55)
        B.box('slab', a-.02, b+.02, -.98, .4, Z-.10, Z+.10); B.box('panel', a, b, -.97, -.93, Z+.16, Z+.86); B.box('metal', a, b, -.98, -.92, Z+.98, Z+1.03)
        e = a if c == 1 else b; B.box('metal', e-.03, e+.03, -.97, 0, Z+.98, Z+1.03); B.box('panel', e-.02, e+.02, -.95, 0, Z+.16, Z+.86)
        for i in range(5): x = a+(i+.0)*(b-a)/4; B.box('metal', x-.02, x+.02, -.98, -.94, Z+.1, Z+1.0)
    def typical(B, X, Z, c, r): balcony(B, X, Z, c) if c in (1, 2) else triple(B, X, Z, Z+.98, Z+2.42)
    def plain(B, X, Z, c, r): triple(B, X, Z, Z+.98, Z+2.42)
    def ground(B, X, Z, c, r):
        B.box('stone', X-.30, X+.30, -.05, .6, Z, Z+h); B.box('stone', X, X+w, -.05, .6, Z+2.45, Z+h); B.box('glass', X+.30, X+w-.30, .42, .425, Z+.12, Z+2.45); B.box('dark', X, X+w, .55, .6, Z, Z+h)
        for t in (0, .33, .66, 1): x = X+.30+t*(w-.6); B.box('metal', x-.03, x+.03, .36, .45, Z, Z+2.45)
        if c == 2: B.box('metal', X-.1, X+w+.1, -.98, .4, Z+2.5, Z+2.72)
    def second(B, X, Z, c, r): triple(B, X, Z, Z+.98, Z+2.42); B.box('slab', X, X+w, -.06, .1, Z, Z+.12)
    def top(B, X, Z, c, r): typical(B, X, Z, c, r) if c in (1, 2) else triple(B, X, Z, Z+.85, Z+2.2); B.box('slab', X, X+w, -.08, .3, Z+h-.22, Z+h); B.box('brick', X, X+w, -.03, .3, Z+2.55, Z+h-.2)
    def blank(B, X, Z, c, r): B.box('brick', X, X+w, 0, .3, Z, Z+h)
    return dict(name='postwar', w=w, h=h, shaft=[typical, typical, typical, plain], trim=[ground, second, top, blank], recess=.13, back='slab')

# ---------------------------------------------------------------- family: brick towers in the park
def slab_brick(M):
    w, h = 3.3, 2.8
    M.make('brick', albedo=(.5,.5,.5), tint=1., rough=.88, brick=(w/16, h/40, .010, .20), noise=.10, stain=.14); M.make('brick2', albedo=(.40,.40,.40), tint=1., rough=.88, brick=(w/16, h/40, .010, .16), noise=.08, stain=.10); M.make('sill', albedo=srgb('#b9b3a6'), rough=.8, noise=.06, stain=.12)
    M.make('frame', albedo=srgb('#c5c9c8'), rough=.4); M.make('glass', albedo=(.02,.022,.024), rough=.06, glass=1.); M.make('metal', albedo=srgb('#b4b7b5'), rough=.45); M.make('louver', albedo=srgb('#55595a'), rough=.6); M.make('dark', albedo=srgb('#262a2b'), rough=.6)
    def pair(B, X, Z, c, z0, z1, ac=0):
        q = [(X+.38, X+1.42, z0, z1), (X+1.88, X+2.92, z0, z1)] if c % 2 == 0 else [(X+.55, X+2.75, z0, z1)]
        wall_with_openings(B, 'brick', X, X+w, Z, Z+h, q)
        for i, o in enumerate(q): sash_window(B, *o, depth=.14, frame='frame', split=1 if c % 2 == 0 else 2, ac=(ac >> i) & 1); B.box('sill', o[0]-.06, o[1]+.06, -.06, .1, z0-.08, z0)
    def typical(B, X, Z, c, r): pair(B, X, Z, c, Z+.92, Z+2.35, ((1, 0, 2, 1), (0, 1, 0, 2), (3, 0, 1, 0))[r % 3][c])
    def belt(B, X, Z, c, r): typical(B, X, Z, c, 0); B.box('sill', X, X+w, -.04, .1, Z, Z+.14)
    def ground(B, X, Z, c, r):
        if c == 1:
            wall_with_openings(B, 'brick2', X, X+w, Z, Z+h, [(X+.7, X+w-.7, Z, Z+2.3)]); B.box('dark', X+.7, X+w-.7, .3, .36, Z, Z+2.3); B.box('glass', X+.8, X+w/2-.06, .28, .285, Z+.5, Z+2.1); B.box('glass', X+w/2+.06, X+w-.8, .28, .285, Z+.5, Z+2.1); B.box('sill', X+.4, X+w-.4, -.98, .1, Z+2.36, Z+2.56)
        else: pair(B, X, Z, c, Z+1.0, Z+2.25)
    def top(B, X, Z, c, r): pair(B, X, Z, c, Z+.55, Z+1.85); B.box('brick2', X, X+w, -.02, .3, Z+2.1, Z+2.55); B.box('sill', X, X+w, -.09, .3, Z+2.62, Z+h)
    def blank(B, X, Z, c, r): B.box('brick', X, X+w, 0, .3, Z, Z+h)
    return dict(name='slab_brick', w=w, h=h, shaft=[typical, typical, typical, belt], trim=[ground, typical, top, blank], recess=.14, back='brick2')

# ---------------------------------------------------------------- family: polished granite and square windows, 1980 to 1995
def stone_80s(M):
    w, h = 3.0, 3.9
    M.make('gran', albedo=(.5,.5,.5), tint=1., rough=.32, ashlar=(w/2, h/3, .010), noise=.06, stain=.05); M.make('gran2', albedo=(.30,.29,.30), tint=.8, rough=.22, ashlar=(w/2, h/3, .008), noise=.06); M.make('frame', albedo=srgb('#2b2f31'), rough=.35); M.make('glass', albedo=(.02,.024,.026), rough=.05, glass=1.); M.make('metal', albedo=srgb('#b6a684'), rough=.3); M.make('louver', albedo=srgb('#4c5052'), rough=.5)
    def win(B, X, Z, z0, z1, m=.52):
        a, b = X+m, X+w-m; wall_with_openings(B, 'gran', X, X+w, Z, Z+h, [(a, b, z0, z1)], thick=.5); B.box('glass', a, b, .20, .205, z0, z1); B.box('gran2', X, X+w, -.035, .02, Z, Z+.42)
        for q in ((a, a+.05, z0, z1), (b-.05, b, z0, z1), (a, b, z0, z0+.05), (a, b, z1-.05, z1), (X+w/2-.025, X+w/2+.025, z0, z1), (a, b, z0+.58*(z1-z0)-.02, z0+.58*(z1-z0)+.02)): B.box('frame', q[0], q[1], .14, .22, q[2], q[3])
        for q in (X+.02, X+w-.02): B.box('gran2', q-.05, q+.05, -.05, .02, Z+.42, Z+h)
    def typical(B, X, Z, c, r): win(B, X, Z, Z+.95, Z+3.05); r == 2 and B.box('metal', X+w/2-.12, X+w/2+.12, -.10, .02, Z+.12, Z+.34)
    def belt(B, X, Z, c, r):
        B.box('gran2', X, X+w, -.12, .4, Z, Z+.5); B.box('gran2', X, X+w, -.12, .4, Z+3.4, Z+h); B.box('gran', X-.25, X+.25, -.12, .4, Z, Z+h)
        for k in range(14): B.prism('louver', X+.25, X+w-.25, [(-.02, Z+.55+k*.2), (.12, Z+.67+k*.2), (.13, Z+.69+k*.2), (-.01, Z+.57+k*.2)])
        B.box('frame', X, X+w, .2, .3, Z, Z+h)
    def ground(B, X, Z, c, r):
        B.box('gran', X-.42, X+.42, -.16, .7, Z, Z+h); B.box('gran2', X, X+w, -.12, .7, Z+3.3, Z+h); B.box('glass', X+.42, X+w-.42, .50, .505, Z+.3, Z+3.3); B.box('gran2', X+.42, X+w-.42, .40, .6, Z, Z+.32)
        for t in (0, .5, 1): x = X+.42+t*(w-.84); B.box('metal', x-.04, x+.04, .44, .54, Z, Z+3.3)
        B.box('metal', X+.42, X+w-.42, .44, .54, Z+2.4, Z+2.5)
    def second(B, X, Z, c, r): win(B, X, Z, Z+.7, Z+3.2, .42)
    def top(B, X, Z, c, r): win(B, X, Z, Z+.6, Z+2.4); B.box('gran2', X, X+w, -.16, .3, Z+2.75, Z+3.15); B.box('gran', X, X+w, -.24, .3, Z+3.15, Z+h); B.box('metal', X, X+w, -.27, .1, Z+3.72, Z+3.8)
    def blank(B, X, Z, c, r): B.box('gran', X, X+w, 0, .3, Z, Z+h)
    return dict(name='stone_80s', w=w, h=h, shaft=[typical, typical, typical, belt], trim=[ground, second, top, blank], recess=.20, back='gran2')

# ---------------------------------------------------------------- family: bronze and black steel, Seagram's children
def intl_steel(M):
    w, h = 2.9, 3.8
    M.make('steel', albedo=srgb('#2b2a28'), tint=.35, rough=.38, noise=.05); M.make('spandrel', albedo=(.30,.29,.28), tint=.8, rough=.30, noise=.06); M.make('glass', albedo=(.02,.022,.024), rough=.05, glass=1.); M.make('frame', albedo=srgb('#1d1d1c'), rough=.35); M.make('louver', albedo=srgb('#201f1e'), rough=.5); M.make('stone', albedo=srgb('#a9a294'), rough=.25, ashlar=(1.45, 1.2, .006), noise=.07); M.make('panel', albedo=(.36,.35,.34), tint=.8, rough=.4, ashlar=(w/2, h/2, .02), noise=.05)
    def beams(B, X, Z, z0, z1):
        for i in range(2):
            x = X+i*w/2; B.box('steel', x-.075, x+.075, -.17, -.14, z0, z1); B.box('steel', x-.02, x+.02, -.15, .06, z0, z1)
    def typical(B, X, Z, c, r):
        B.box('spandrel', X, X+w, .03, .12, Z, Z+.92); B.box('steel', X, X+w, -.02, .06, Z+.90, Z+.97); B.box('steel', X, X+w, -.02, .06, Z-.03, Z+.03); B.box('glass', X, X+w, .07, .075, Z+.95, Z+h)
        for i in range(2): x = X+i*w/2; B.box('frame', x-.045, x+.045, .02, .10, Z, Z+h)
        beams(B, X, Z, Z, Z+h)
    def plant(B, X, Z, c, r):
        for k in range(20): B.box('louver', X, X+w, .02, .10, Z+.05+k*.19, Z+.15+k*.19)
        B.box('frame', X, X+w, .12, .2, Z, Z+h); beams(B, X, Z, Z, Z+h)
    def lobby(B, X, Z, c, r):
        B.box('stone', X-.38, X+.38, -.05, .8, Z, Z+3.4) if c % 2 == 0 else None; B.box('steel', X, X+w, -.10, .9, Z+3.4, Z+h); B.box('glass', X, X+w, .70, .705, Z, Z+3.4); B.box('steel', X, X+w, .64, .72, Z+2.4, Z+2.48)
        for t in (0, .5): x = X+t*w; B.box('steel', x-.03, x+.03, .62, .72, Z, Z+3.4)
        beams(B, X, Z, Z+3.4, Z+h)
    def second(B, X, Z, c, r): typical(B, X, Z, c, r)
    def top(B, X, Z, c, r): typical(B, X, Z, c, r); B.box('steel', X, X+w, -.19, .3, Z+h-.45, Z+h); B.box('spandrel', X, X+w, -.02, .2, Z+2.55, Z+h-.4)
    def blank(B, X, Z, c, r): B.box('panel', X, X+w, 0, .2, Z, Z+h)
    return dict(name='intl_steel', w=w, h=h, shaft=[typical, typical, typical, plant], trim=[lobby, second, top, blank], recess=.07, back='steel')

# ---------------------------------------------------------------- family: tall glass behind vertical fins
def curtain_fin(M):
    w, h = 3.0, 4.1
    M.make('glass', albedo=(.02,.024,.026), rough=.05, glass=1.); M.make('frit', albedo=srgb('#7d868a'), tint=.7, rough=.10, glass=.6); M.make('fin', albedo=srgb('#c9cccb'), tint=.2, rough=.32); M.make('fin2', albedo=srgb('#8f9697'), tint=.2, rough=.35); M.make('dark', albedo=srgb('#33383b'), rough=.45); M.make('stone', albedo=srgb('#8c8a84'), tint=.2, rough=.35, ashlar=(1.5, 1., .008), noise=.05); M.make('panel', albedo=(.5,.5,.5), tint=1., rough=.42, ashlar=(1.5, 1.37, .02), noise=.05)
    def fins(B, X, z0, z1, step=0):
        for i in range(3):
            x = X+i*w/3; d = (.42, .26, .34)[(i+step) % 3]; B.box('fin', x-.035, x+.035, -d, .06, z0, z1)
    def typical(B, X, Z, c, r):
        B.box('frit', X, X+w, .075, .085, Z, Z+.80); B.box('glass', X, X+w, .075, .085, Z+.80, Z+h); B.box('fin2', X, X+w, -.03, .09, Z-.03, Z+.04); B.box('dark', X, X+w, .03, .09, Z+.77, Z+.81)
        fins(B, X, Z, Z+h, r if r < 3 else 0)
    def mech(B, X, Z, c, r):
        for k in range(24): B.prism('fin2', X, X+w, [(-.02, Z+.1+k*.165), (.10, Z+.2+k*.165), (.11, Z+.215+k*.165), (-.01, Z+.115+k*.165)])
        B.box('dark', X, X+w, .12, .2, Z, Z+h); fins(B, X, Z, Z+h)
    def lobby(B, X, Z, c, r):
        B.box('glass', X, X+w, .60, .605, Z, Z+3.6); B.box('fin', X-.06, X+.06, -.05, .7, Z, Z+3.7); B.box('stone', X, X+w, -.12, .7, Z+3.6, Z+h)
        for t in (1/3, 2/3): x = X+t*w; B.box('fin2', x-.03, x+.03, .52, .62, Z, Z+3.6)
        B.box('fin2', X, X+w, .52, .62, Z+2.5, Z+2.58)
    def top(B, X, Z, c, r): B.box('frit', X, X+w, .075, .085, Z, Z+h); B.box('glass', X, X+w, .075, .08, Z+.8, Z+2.2); fins(B, X, Z, Z+h); B.box('fin', X, X+w, -.44, .3, Z+h-.10, Z+h)
    def blank(B, X, Z, c, r): B.box('panel', X, X+w, 0, .2, Z, Z+h)
    return dict(name='curtain_fin', w=w, h=h, shaft=[typical, typical, typical, mech], trim=[lobby, typical, top, blank], recess=.08, back='dark')

# ---------------------------------------------------------------- family: ribbon windows
def ribbon(M):
    w, h = 6.0, 3.8
    M.make('band', albedo=(.5,.5,.5), tint=1., rough=.6, ashlar=(1.5, h/2, .014), noise=.06, stain=.14); M.make('band2', albedo=(.44,.44,.44), tint=1., rough=.65, noise=.05, stain=.10); M.make('glass', albedo=(.02,.022,.024), rough=.05, glass=1.); M.make('frame', albedo=srgb('#585e60'), rough=.4); M.make('col', albedo=srgb('#3b3f41'), rough=.5); M.make('metal', albedo=srgb('#aeb3b2'), rough=.35); M.make('louver', albedo=srgb('#4c5152'), rough=.5)
    def strip(B, X, Z, z0, z1):
        B.box('band', X, X+w, -.06, .4, Z, z0); B.box('band', X, X+w, -.06, .4, z1, Z+h); B.box('glass', X, X+w, .10, .105, z0, z1); B.box('metal', X, X+w, -.09, .1, z0-.05, z0+.01); B.box('metal', X, X+w, -.09, .02, z1, z1+.05)
        for i in range(8): x = X+i*w/8; B.box('frame', x-.03, x+.03, .02, .12, z0, z1)
        for i in (0, 3, 6): x = X+(i+.5)*w/8; B.box('frame', x-w/16, x+w/16, .02, .12, z0+.58, z0+.62)
        B.box('col', X-.22, X+.22, .115, .3, z0, z1)
    def typical(B, X, Z, c, r): strip(B, X, Z, Z+1.02, Z+3.02); r == 2 and B.box('band2', X+.75, X+w-.75, -.075, 0, Z+.28, Z+.74)
    def plant(B, X, Z, c, r):
        B.box('band', X, X+w, -.06, .4, Z, Z+.5); B.box('band', X, X+w, -.06, .4, Z+3.3, Z+h); B.box('col', X, X+w, .2, .3, Z, Z+h)
        for k in range(14): B.prism('louver', X, X+w, [(-.04, Z+.52+k*.2), (.12, Z+.66+k*.2), (.13, Z+.68+k*.2), (-.03, Z+.54+k*.2)])
    def ground(B, X, Z, c, r):
        B.box('col', X-.3, X+.3, -.02, .7, Z, Z+h); B.box('band', X, X+w, -.06, .7, Z+3.1, Z+h); B.box('glass', X+.3, X+w-.3, .46, .465, Z+.1, Z+3.1)
        for i in range(5): x = X+.3+i*(w-.6)/4; B.box('metal', x-.035, x+.035, .40, .5, Z, Z+3.1)
        B.box('metal', X+.3, X+w-.3, .40, .5, Z+2.3, Z+2.38); c == 1 and B.box('metal', X+1.0, X+w-1.0, -.98, .4, Z+2.7, Z+2.86)
    def second(B, X, Z, c, r): strip(B, X, Z, Z+.9, Z+3.05)
    def top(B, X, Z, c, r): strip(B, X, Z, Z+.8, Z+2.5); B.box('band2', X, X+w, -.10, .3, Z+3.35, Z+h)
    def blank(B, X, Z, c, r): B.box('band', X, X+w, 0, .3, Z, Z+h)
    return dict(name='ribbon', w=w, h=h, shaft=[typical, typical, typical, plant], trim=[ground, second, top, blank], recess=.10, back='col')

# ---------------------------------------------------------------- family: concrete frame, steel sash, brick below: lofts and works
def warehouse(M):
    w, h = 5.0, 4.6
    M.make('conc', albedo=(.52,.51,.50), tint=.75, rough=.88, noise=.10, stain=.22); M.make('brick', albedo=(.46,.46,.46), tint=1., rough=.9, brick=(w/24, h/64, .010, .26), noise=.14, stain=.12); M.make('common', albedo=(.44,.43,.42), tint=1., rough=.9, brick=(w/24, h/64, .011, .30), noise=.18, stain=.22); M.make('sash', albedo=srgb('#2f4038'), rough=.55); M.make('glass', albedo=(.03,.034,.034), rough=.09, glass=.95); M.make('dull', albedo=srgb('#5e6a68'), rough=.35, glass=.35); M.make('door', albedo=srgb('#6d7371'), rough=.5); M.make('dark', albedo=srgb('#1f2323'), rough=.7); M.make('metal', albedo=srgb('#8c908e'), rough=.45)
    def grid(B, X, Z, z0, z1, c, r):
        a, b = X+.34, X+w-.34; B.box('conc', X-.34, X+.34, -.08, .5, Z, Z+h); B.box('conc', X, X+w, -.03, .5, Z+h-.42, Z+h); B.box('brick', a, b, .06, .4, Z, z0); B.prism('conc', a, b, [(-.05, z0-.10), (-.05, z0-.02), (.1, z0), (.2, z0), (.2, z0-.10)])
        nx, nz = 10, 5; B.box('glass', a, b, .17, .175, z0, z1)
        for i in range(nx+1): x = a+(b-a)*i/nx; B.box('sash', x-(.05 if i in (0, 3, 7, nx) else .016), x+(.05 if i in (0, 3, 7, nx) else .016), .11, .2, z0, z1)
        for j in range(nz+1): z = z0+(z1-z0)*j/nz; B.box('sash', a, b, .12, .19, z-.018, z+.018)
        for i, j in (((c*3+r) % nx, (c+r) % nz), ((c*5+r*2+4) % nx, (c*2+r+3) % nz)): B.box('dull', a+(b-a)*i/nx, a+(b-a)*(i+1)/nx, .16, .165, z0+(z1-z0)*j/nz, z0+(z1-z0)*(j+1)/nz)
        if (c+r) % 2: B.prism('sash', a+.3*(b-a), a+.7*(b-a), [(.13, z0+.4*(z1-z0)), (-.22, z0+.42*(z1-z0)), (-.20, z0+.44*(z1-z0)), (.14, z0+.62*(z1-z0))])
    def typical(B, X, Z, c, r): grid(B, X, Z, Z+1.1, Z+4.05, c, r)
    def ground(B, X, Z, c, r):
        B.box('conc', X-.38, X+.38, -.12, .6, Z, Z+h); B.box('conc', X, X+w, -.08, .6, Z+3.7, Z+h); a, b = X+.38, X+w-.38
        if c in (0, 2):
            B.box('conc', a, b, -.5, .4, Z, Z+1.0); B.box('door', a+.25, b-.25, .1, .2, Z+1.0, Z+3.5); B.box('dark', a, b, .15, .3, Z+1.0, Z+3.7); [B.box('dark', a+.25, b-.25, .09, .1, Z+1.0+k*.3, Z+1.03+k*.3) for k in range(9)]; B.prism('metal', a-.1, b+.1, [(-.98, Z+3.5), (-.98, Z+3.56), (.1, Z+3.86), (.1, Z+3.78)])
        else: grid(B, X, Z, Z+1.3, Z+3.6, c, 0)
    def top(B, X, Z, c, r): grid(B, X, Z, Z+.9, Z+3.2, c, r); B.box('brick', X, X+w, -.02, .3, Z+3.35, Z+4.2); B.box('conc', X, X+w, -.14, .4, Z+4.2, Z+h)
    def blank(B, X, Z, c, r): B.box('common', X, X+w, 0, .3, Z, Z+h)
    return dict(name='warehouse', w=w, h=h, shaft=[typical, typical, typical, typical], trim=[ground, typical, top, blank], recess=.17, back='conc')

# ---------------------------------------------------------------- lit signs: roughness .02 marks them, nothing else is that smooth and not glass
SIGNS = dict(sg_red='#c8281e', sg_yel='#e8b71a', sg_blu='#1c5fb0', sg_whi='#eeeae0', sg_grn='#1f8a4c', sg_org='#e06a1a', sg_pnk='#d6457e', sg_blk='#1b1c1f')
def signs(M):
    for k, c in SIGNS.items(): M.make(k, albedo=srgb(c), rough=.02)
def sign_board(B, x0, x1, z0, z1, y, mat, ink, seed):
    """A box sign with a few strokes for letters: no word in any language."""
    B.box(mat, x0, x1, y-.14, y, z0, z1); rnd = random.Random(seed); w, h = x1-x0, z1-z0
    if h > w:                                          # upright: a column of signs
        n = max(2, int(h/w/.95)); s = min(w*.62, h/n*.72)
        for i in range(n):
            cz, cx = z0+h*(i+.5)/n, (x0+x1)/2
            for _ in range(3): a = rnd.uniform(-.5, .32)*s; b = rnd.uniform(-.5, .42)*s; (B.box(ink, cx-s*.5, cx+s*.5, y-.16, y-.14, cz+b, cz+b+s*.12) if rnd.random() < .5 else B.box(ink, cx+a, cx+a+s*.13, y-.16, y-.14, cz-s*.5, cz+s*.45))
    else:
        n = max(2, int(w/h/.85)); s = min(h*.6, w/n*.7)
        for i in range(n):
            cx, cz = x0+w*(i+.5)/n, (z0+z1)/2
            for _ in range(3): a = rnd.uniform(-.5, .32)*s; b = rnd.uniform(-.5, .42)*s; (B.box(ink, cx-s*.5, cx+s*.5, y-.16, y-.14, cz+b, cz+b+s*.12) if rnd.random() < .5 else B.box(ink, cx+a, cx+a+s*.13, y-.16, y-.14, cz-s*.5, cz+s*.45))

# ---------------------------------------------------------------- family: Japanese flats, small tiles and running balconies
def jp_tile(M):
    w, h = 3.0, 3.0
    M.make('tile', albedo=(.52,.52,.52), tint=1., rough=.45, brick=(.095, .045, .006, .12), noise=.05, stain=.10); M.make('slab', albedo=srgb('#c9c6bd'), tint=.35, rough=.8, noise=.07, stain=.20); M.make('rail', albedo=srgb('#9ba2a3'), rough=.35); M.make('board', albedo=srgb('#d6d5cd'), rough=.6); M.make('frost', albedo=srgb('#8ba0a4'), rough=.18, glass=.35)
    M.make('frame', albedo=srgb('#6d7475'), rough=.4); M.make('glass', albedo=(.02,.022,.024), rough=.05, glass=1.); M.make('dark', albedo=srgb('#23282a'), rough=.7); M.make('unit', albedo=srgb('#d3d3cc'), rough=.5); M.make('cloth', albedo=srgb('#c9d2dc'), rough=.9); M.make('shop', albedo=srgb('#5d6668'), rough=.4); M.make('door', albedo=srgb('#6f8088'), rough=.45); signs(M)
    def flat(B, X, Z, c, r):
        B.box('dark', X, X+w, .62, .7, Z, Z+h); B.box('tile', X, X+w, .02, .7, Z+2.62, Z+h)
        B.box('tile', X, X+.42, .02, .7, Z, Z+h); B.box('glass', X+.42, X+w-.05, .50, .505, Z+.12, Z+2.45)
        for x in (X+.42, X+1.28, X+2.12, X+w-.09): B.box('frame', x, x+.05, .44, .52, Z+.08, Z+2.47)
        B.box('slab', X, X+w, -.98, .6, Z-.12, Z+.08)
        if (c+r) % 3 == 0:                                                        # frosted panels, open rails, plain walls: three kinds of front
            for i in range(3): B.box('frost', X+.04+i*w/3, X+(i+1)*w/3-.04, -.95, -.92, Z+.16, Z+1.08)
        elif (c+r) % 3 == 1: [B.box('rail', X+(i+.5)*w/16-.012, X+(i+.5)*w/16+.012, -.96, -.93, Z+.1, Z+1.10) for i in range(16)]
        else: B.box('tile', X, X+w, -.98, -.84, Z+.08, Z+1.06)
        B.box('rail', X, X+w, -.99, -.90, Z+1.08, Z+1.14)
        if c in (0, 2): B.box('board', X-.03, X+.03, -.90, .5, Z+.1, Z+2.35)         # partition between two flats
        if (c*2+r) % 3 == 0: B.box('unit', X+.5, X+1.25, -.62, -.30, Z+.10, Z+.68)
        if (c+r*2) % 5 == 1: [B.box('cloth', X+1.45+i*.32, X+1.70+i*.32, -.80, -.77, Z+1.35, Z+2.0+.1*(i % 2)) for i in range(4)]; B.box('rail', X+1.4, X+2.8, -.80, -.77, Z+2.05, Z+2.08)
    def stairs(B, X, Z, c, r):
        flat(B, X, Z, c, r) if c else (B.box('tile', X, X+w, .02, .6, Z, Z+h), [B.box('frame', X+.7+i*.16, X+.75+i*.16, -.06, .02, Z+.2, Z+h-.2) for i in range(10)], B.box('dark', X+.68, X+2.32, .0, .03, Z+.2, Z+h-.2))
    def corridor(B, X, Z, c, r):                                                  # the side of the front doors: an open walkway on every floor, a door, a barred kitchen window, a boiler
        B.box('slab', X, X+w, -.10, .72, Z-.12, Z+.08); B.box('tile', X, X+w, -.08, .05, Z+.08, Z+1.12); B.box('rail', X, X+w, -.10, .07, Z+1.12, Z+1.17); B.box('slab', X, X+w, .0, .72, Z+2.60, Z+h-.12)
        B.box('board', X, X+w, .62, .72, Z, Z+h); B.box('door', X+.40, X+1.26, .57, .62, Z+.08, Z+2.12); B.box('frame', X+.34, X+.40, .55, .62, Z+.08, Z+2.18); B.box('frame', X+1.26, X+1.32, .55, .62, Z+.08, Z+2.18); B.box('frame', X+.34, X+1.32, .55, .62, Z+2.12, Z+2.18); B.box('rail', X+1.12, X+1.17, .50, .57, Z+.95, Z+1.25)
        B.box('glass', X+1.62, X+2.42, .60, .605, Z+1.05, Z+1.95); [B.box('rail', X+1.62+i*.10-.010, X+1.62+i*.10+.010, .52, .55, Z+1.0, Z+2.0) for i in range(9)]; B.box('unit', X+2.55, X+2.88, .36, .62, Z+.95, Z+1.65)
        if c % 2: B.box('tile', X-.16, X+.16, -.10, .72, Z, Z+h)
    def ground(B, X, Z, c, r):
        B.box('tile', X-.2, X+.2, -.10, .7, Z, Z+h); B.box('tile', X, X+w, -.10, .7, Z+2.35, Z+h)
        if c == 1: B.box('glass', X+.2, X+w-.2, .5, .505, Z, Z+2.35); B.box('shop', X+.2, X+w-.2, .44, .52, Z+2.0, Z+2.08); B.box('shop', X+w/2-.04, X+w/2+.04, .44, .52, Z, Z+2.35); sign_board(B, X+.25, X+w-.25, Z+2.42, Z+2.86, -.10, 'sg_whi', 'sg_blu', 3)
        elif c == 2: B.box('dark', X+.2, X+w-.2, .6, .7, Z, Z+2.35); [B.box('rail', X+.2, X+w-.2, .55, .6, Z+.2+k*.3, Z+.23+k*.3) for k in range(7)]
        else: B.box('glass', X+.2, X+w-.2, .3, .305, Z+.3, Z+2.35); B.box('shop', X+.2, X+w-.2, .24, .34, Z, Z+.32); [B.box('shop', X+.2+t*(w-.4)-.03, X+.2+t*(w-.4)+.03, .24, .34, Z, Z+2.35) for t in (0, .5, 1)]
    def top(B, X, Z, c, r): flat(B, X, Z, c, 1); B.box('tile', X, X+w, -.06, .3, Z+2.55, Z+h); B.box('slab', X, X+w, -.12, .3, Z+h-.1, Z+h)
    def blank(B, X, Z, c, r): B.box('tile', X, X+w, 0, .3, Z, Z+h)
    return dict(name='jp_tile', w=w, h=h, shaft=[flat, flat, stairs, corridor], trim=[ground, flat, top, blank], recess=.5, back='slab')

# ---------------------------------------------------------------- family: narrow Japanese shop houses, a sign for every floor
def jp_lowrise(M):
    w, h = 3.2, 3.1
    M.make('wall', albedo=(.52,.52,.52), tint=1., rough=.7, noise=.06, stain=.11); M.make('tile', albedo=(.48,.48,.48), tint=1., rough=.4, brick=(.2, .062, .006, .14), noise=.05, stain=.10); M.make('frame', albedo=srgb('#4d5456'), rough=.4); M.make('glass', albedo=(.02,.022,.024), rough=.05, glass=1.); M.make('film', albedo=srgb('#5a7f8f'), rough=.15, glass=.4); M.make('unit', albedo=srgb('#d3d3cc'), rough=.5); M.make('metal', albedo=srgb('#9aa0a0'), rough=.4); M.make('dark', albedo=srgb('#23282a'), rough=.7); M.make('shut', albedo=srgb('#a8aca8'), rough=.45); signs(M)
    ink = dict(sg_red='sg_whi', sg_yel='sg_blk', sg_blu='sg_whi', sg_whi='sg_red', sg_grn='sg_whi', sg_org='sg_blk', sg_pnk='sg_whi', sg_blk='sg_yel'); order = ['sg_red', 'sg_whi', 'sg_blu', 'sg_yel', 'sg_grn', 'sg_blk', 'sg_org', 'sg_pnk']
    def front(B, X, Z, c, r):
        m = order[(c*3+r*5) % 8]
        if c == 3:                                                                # the stair column and the upright boards that stand out over the street
            B.box('tile', X, X+w, 0, .4, Z, Z+h); B.box('dark', X+.35, X+1.5, .05, .4, Z+.9, Z+2.4); B.box('glass', X+.4, X+1.45, .10, .105, Z+.95, Z+2.35); [B.box('frame', x-.03, x+.03, .02, .12, Z+.9, Z+2.4) for x in (X+.37, X+.92, X+1.48)]
            sign_board(B, X+1.95, X+2.75, Z+.10, Z+h-.10, -.72, m, ink[m], c*7+r); B.box('metal', X+2.3, X+2.4, -.75, 0, Z+.4, Z+.46); B.box('metal', X+2.3, X+2.4, -.75, 0, Z+2.6, Z+2.66)
            return
        B.box('wall', X, X+w, 0, .4, Z, Z+.82); B.box('wall', X, X+w, 0, .4, Z+2.42, Z+h); B.box('wall', X-.14, X+.14, -.02, .4, Z, Z+h); B.box('glass', X+.14, X+w-.14, .14, .145, Z+.82, Z+2.42)
        for t in (0, .5, 1): x = X+.14+t*(w-.28); B.box('frame', x-.03, x+.03, .08, .16, Z+.82, Z+2.42)
        if (c+r) % 3 == 0: B.box('film', X+.17, X+w/2-.03, .13, .135, Z+.85, Z+1.7)
        if (c*2+r) % 4 == 1: B.box('unit', X+.5, X+1.3, -.42, -.05, Z+.10, Z+.70); B.box('metal', X+.45, X+1.35, -.45, 0, Z+.06, Z+.10)
        if (c+r*3) % 3 != 1: sign_board(B, X+.22, X+w-.22, Z+2.50, Z+h-.06, -.02, m, ink[m], c*11+r*3)
    def plain(B, X, Z, c, r):
        B.box('wall', X, X+w, 0, .4, Z, Z+.9); B.box('wall', X, X+w, 0, .4, Z+2.35, Z+h); B.box('wall', X, X+.6, 0, .4, Z, Z+h); B.box('wall', X+w-.6, X+w, 0, .4, Z, Z+h); B.box('glass', X+.6, X+w-.6, .10, .105, Z+.9, Z+2.35); [B.box('frame', x-.03, x+.03, .04, .12, Z+.9, Z+2.35) for x in (X+.62, X+w/2, X+w-.62)]
        B.box('metal', X+.5, X+w-.5, -.24, .02, Z+.78, Z+.84); [B.box('metal', X+.52+i*.2, X+.55+i*.2, -.24, -.21, Z+.84, Z+1.35) for i in range(12)]; B.box('metal', X+.5, X+w-.5, -.25, -.2, Z+1.35, Z+1.39)
    def ground(B, X, Z, c, r):
        B.box('dark', X, X+w, .5, .6, Z, Z+h); B.box('metal', X-.08, X+.08, -.04, .5, Z, Z+h); m = ('sg_org', 'sg_red', 'sg_yel', 'sg_grn')[c]
        sign_board(B, X+.12, X+w-.12, Z+2.25, Z+3.0, -.30, m, ink[m], c)
        if c == 2: B.box('shut', X+.08, X+w-.08, .08, .12, Z, Z+2.25); [B.box('metal', X+.08, X+w-.08, .07, .08, Z+k*.15, Z+.02+k*.15) for k in range(15)]
        else:
            B.box('glass', X+.08, X+w-.08, .20, .205, Z+.25 if c != 1 else Z, Z+2.25); [B.box('frame', X+t*w-.03, X+t*w+.03, .14, .24, Z, Z+2.25) for t in (.03, .5, .97)]
            if c == 1: [B.box('sg_whi' if i % 2 else 'sg_blu', X+.6+i*.5, X+1.04+i*.5, -.05, 0, Z+1.55, Z+2.2) for i in range(4)]     # the cloth over the door
            if c == 0: B.box('sg_whi', X+.3, X+.85, -.75, -.3, Z, Z+1.2)
    def top(B, X, Z, c, r): front(B, X, Z, c, 2); B.box('wall', X, X+w, -.06, .3, Z+h-.16, Z+h)
    def blank(B, X, Z, c, r): B.box('wall', X, X+w, 0, .3, Z, Z+h)
    return dict(name='jp_lowrise', w=w, h=h, shaft=[front, plain, front, plain], trim=[ground, front, top, blank], recess=.14, back='wall')

# ---------------------------------------------------------------- family: London stock brick over white stucco
def london_stock(M):
    w, h = 2.7, 3.2
    M.make('brick', albedo=(.5,.5,.5), tint=1., rough=.9, brick=(w/12, h/43, .010, .28), noise=.14, stain=.16); M.make('common', albedo=(.45,.44,.43), tint=1., rough=.9, brick=(w/12, h/43, .011, .30), noise=.18, stain=.22); M.make('stucco', albedo=srgb('#e3dfd2'), tint=.10, rough=.55, noise=.05, stain=.08); M.make('rust', albedo=srgb('#ded9ca'), tint=.10, rough=.6, ashlar=(w/2, .42, .02), noise=.05, stain=.10)
    M.make('frame', albedo=srgb('#ecebe4'), rough=.45); M.make('glass', albedo=(.02,.022,.024), rough=.06, glass=1.); M.make('iron', albedo=srgb('#141617'), rough=.5); M.make('door', albedo=srgb('#1d3a4a'), rough=.3); M.make('door2', albedo=srgb('#7a1f1c'), rough=.3); M.make('metal', albedo=srgb('#8c908e'), rough=.4); M.make('louver', albedo=srgb('#4a4c4b'), rough=.6)
    def sash(B, op):
        sash_window(B, *op, depth=.16, frame='frame'); a, b, z0, z1 = op
        for t in (1/3, 2/3): x = a+t*(b-a); B.box('frame', x-.011, x+.011, .17, .24, z0, z1)
        for t in (.25, .75): z = z0+t*(z1-z0); B.box('frame', a, b, .17, .24, z-.011, z+.011)
    def typical(B, X, Z, c, r):
        op = (X+w/2-.50, X+w/2+.50, Z+.78, Z+2.52); wall_with_openings(B, 'brick', X, X+w, Z, Z+h, [op]); sash(B, op); B.prism('stucco', op[0]-.1, op[1]+.1, [(-.10, op[2]-.12), (-.10, op[2]-.02), (0, op[2]), (.16, op[2]), (.16, op[2]-.12)])
        B.poly('brick', [(op[0]-.02, op[3]), (op[1]+.02, op[3]), (op[1]+.14, op[3]+.30), (op[0]-.14, op[3]+.30)], -.012, .02)
        if r == 1: [B.box('stucco', q, q+.13, -.05, .02, op[2], op[3]+.02) for q in (op[0]-.13, op[1])]; B.box('stucco', op[0]-.18, op[1]+.18, -.08, .02, op[3], op[3]+.2)
        if r == 2: B.box('stucco', X, X+w, -.05, .02, Z+.02, Z+.22)
    def balcony(B, X, Z, c, r):
        typical(B, X, Z, c, 1); B.box('stucco', X, X+w, -.55, .1, Z+.02, Z+.14); B.box('iron', X, X+w, -.54, -.50, Z+1.02, Z+1.07); [B.box('iron', X+(i+.5)*w/18-.012, X+(i+.5)*w/18+.012, -.53, -.51, Z+.14, Z+1.05) for i in range(18)]
    def ground(B, X, Z, c, r):
        if c in (0, 2):
            op = (X+w/2-.55, X+w/2+.55, Z+.32, Z+2.75); wall_with_openings(B, 'rust', X, X+w, Z, Z+h, [op], thick=.45); d = 'door' if c == 0 else 'door2'; B.box(d, op[0]+.08, op[1]-.08, .22, .28, Z+.32, Z+2.32); [B.box(d, op[0]+.2+i*.42, op[0]+.5+i*.42, .19, .22, Z+.5+j*.95, Z+1.25+j*.95) for i in (0, 1) for j in (0, 1)]; B.box('glass', op[0]+.05, op[1]-.05, .24, .245, Z+2.38, Z+2.75); B.box('frame', op[0], op[1], .18, .28, Z+2.32, Z+2.38)
            for q in (op[0]-.24, op[1]): B.box('stucco', q, q+.24, -.30, .05, Z+.32, Z+2.80)
            B.prism('stucco', op[0]-.36, op[1]+.36, [(-.62, Z+2.80), (-.68, Z+2.96), (-.68, Z+3.02), (.02, Z+3.06), (.02, Z+2.80)]); [B.box('stucco', op[0]-.25, op[1]+.25, -.9+.3*i, .1, Z+.108*i, Z+.108*(i+1)) for i in range(3)]
        else:
            op = (X+w/2-.62, X+w/2+.62, Z+.75, Z+2.65); wall_with_openings(B, 'rust', X, X+w, Z, Z+h, [op], thick=.45); sash(B, op); B.prism('stucco', op[0]-.1, op[1]+.1, [(-.10, op[2]-.12), (-.10, op[2]-.02), (0, op[2]), (.16, op[2]), (.16, op[2]-.12)])
            [B.box('iron', X+(i+.5)*w/14-.013, X+(i+.5)*w/14+.013, -.97, -.94, Z, Z+1.15) for i in range(14)]; B.box('iron', X, X+w, -.98, -.93, Z+1.02, Z+1.06)
        B.prism('stucco', X-.01, X+w+.01, [(-.12, Z+3.02), (-.18, Z+3.12), (.02, Z+3.18), (.02, Z+2.98)])
    def top(B, X, Z, c, r):
        op = (X+w/2-.46, X+w/2+.46, Z+.45, Z+1.65); wall_with_openings(B, 'brick', X, X+w, Z, Z+h, [op]); sash(B, op); B.prism('stucco', op[0]-.1, op[1]+.1, [(-.10, op[2]-.12), (-.10, op[2]-.02), (0, op[2]), (.16, op[2]), (.16, op[2]-.12)])
        B.prism('stucco', X-.01, X+w+.01, [(-.10, Z+2.12), (-.30, Z+2.26), (-.36, Z+2.36), (.02, Z+2.44), (.02, Z+2.08)]); B.box('stucco', X, X+w, -.05, .3, Z+h-.12, Z+h)
    def blank(B, X, Z, c, r): B.box('common', X, X+w, 0, .3, Z, Z+h)
    return dict(name='london_stock', w=w, h=h, shaft=[typical, typical, typical, balcony], trim=[ground, balcony, top, blank], recess=.16, back='stucco')

# ---------------------------------------------------------------- family: painted render with shutters, the Mediterranean
def med_render(M):
    w, h = 3.0, 3.1
    M.make('render', albedo=(.52,.52,.52), tint=1., rough=.9, noise=.08, stain=.12); M.make('stone', albedo=srgb('#cfc4ac'), tint=.15, rough=.8, noise=.08, stain=.10); M.make('shut', albedo=srgb('#3f5a48'), rough=.6); M.make('shut2', albedo=srgb('#6b4a35'), rough=.6); M.make('frame', albedo=srgb('#e0dccf'), rough=.5); M.make('glass', albedo=(.02,.022,.024), rough=.06, glass=1.); M.make('iron', albedo=srgb('#1c1f20'), rough=.5); M.make('shop', albedo=srgb('#4a3a2c'), rough=.5); M.make('awn', albedo=srgb('#a8402c'), rough=.9); M.make('awn2', albedo=srgb('#d8cba8'), rough=.9); M.make('cloth', albedo=srgb('#d9dde0'), rough=.9); M.make('dark', albedo=srgb('#1d2021'), rough=.8)
    def leaf(B, m, x0, x1, z0, z1, y=-.05): B.box(m, x0, x1, y, .02, z0, z1); [B.box('dark', x0+.06, x1-.06, y-.004, y, z0+.10+k*(z1-z0-.2)/12, z0+.10+(k+.35)*(z1-z0-.2)/12) for k in range(12)]
    def window(B, X, Z, c, r, z0):
        a, b = X+w/2-.50, X+w/2+.50; z1 = Z+2.45; wall_with_openings(B, 'render', X, X+w, Z, Z+h, [(a, b, z0, z1)]); m = 'shut' if r != 1 else 'shut2'; shut = (c*3+r*2) % 5 == 0
        if shut: leaf(B, m, a, X+w/2-.01, z0, z1, .06); leaf(B, m, X+w/2+.01, b, z0, z1, .06)
        else:
            leaf(B, m, a-.52, a-.02, z0, z1); leaf(B, m, b+.02, b+.52, z0, z1); B.box('glass', a, b, .20, .205, z0, z1); [B.box('frame', x-.035, x+.035, .14, .22, z0, z1) for x in (a+.03, X+w/2, b-.03)]; B.box('frame', a, b, .14, .22, z0+(z1-z0)*.66, z0+(z1-z0)*.66+.05)
        B.box('stone', a-.12, b+.12, -.06, .02, z1, z1+.16); B.prism('stone', a-.10, b+.10, [(-.12, z0-.12), (-.12, z0-.03), (0, z0), (.2, z0), (.2, z0-.12)])
        return a, b
    def typical(B, X, Z, c, r):
        if c == 2 or (c == 0 and r == 2):
            a, b = window(B, X, Z, c, r, Z+.14); B.box('stone', a-.35, b+.35, -.75, .1, Z-.04, Z+.10); B.box('iron', a-.33, b+.33, -.74, -.70, Z+1.05, Z+1.10); [B.box('iron', a-.33+i*(b-a+.66)/14-.012, a-.33+i*(b-a+.66)/14+.012, -.73, -.71, Z+.10, Z+1.08) for i in range(15)]
        else:
            window(B, X, Z, c, r, Z+.85)
            if (c+r) % 4 == 3: [B.box('cloth', X+.55+i*.42, X+.85+i*.42, -.42, -.39, Z+.05+.12*(i % 2), Z+.62) for i in range(5)]; B.box('iron', X+.4, X+w-.4, -.42, -.40, Z+.62, Z+.64)
    def belt(B, X, Z, c, r): typical(B, X, Z, c, 0); B.prism('stone', X-.01, X+w+.01, [(-.08, Z+2.92), (-.14, Z+3.02), (.02, Z+3.08), (.02, Z+2.88)])
    def ground(B, X, Z, c, r):
        op = (X+.45, X+w-.45, Z, Z+2.55); wall_with_openings(B, 'stone', X, X+w, Z, Z+h, [op], thick=.5)
        if c == 1: B.box('shop', op[0], op[1], .28, .34, Z, Z+2.55); [B.box('shop', X+w/2+s-.42, X+w/2+s+.42, .25, .28, Z+.3+j*1.1, Z+1.2+j*1.1) for s in (-.5, .5) for j in (0, 1)]
        else: B.box('glass', op[0], op[1], .30, .305, Z+.45, Z+2.55); B.box('shop', op[0], op[1], .22, .34, Z, Z+.45); [B.box('shop', x-.05, x+.05, .22, .34, Z, Z+2.55) for x in (op[0]+.05, X+w/2, op[1]-.05)]
        if c != 1: B.prism('awn' if c != 3 else 'awn2', op[0]-.15, op[1]+.15, [(-.98, Z+1.95), (-.98, Z+2.15), (0, Z+2.72), (0, Z+2.62)])
        B.box('stone', X, X+w, -.08, .02, Z+2.86, Z+3.0)
    def top(B, X, Z, c, r):
        a, b = X+w/2-.42, X+w/2+.42; wall_with_openings(B, 'render', X, X+w, Z, Z+h, [(a, b, Z+.7, Z+1.95)]); B.box('glass', a, b, .20, .205, Z+.7, Z+1.95); [B.box('frame', x-.03, x+.03, .14, .22, Z+.7, Z+1.95) for x in (a+.03, X+w/2, b-.03)]; leaf(B, 'shut', a-.44, a-.02, Z+.7, Z+1.95); leaf(B, 'shut', b+.02, b+.44, Z+.7, Z+1.95)
        B.prism('stone', X-.01, X+w+.01, [(-.10, Z+2.45), (-.26, Z+2.62), (-.42, Z+2.78), (-.42, Z+2.90), (.1, Z+h), (.1, Z+2.40)])
    def blank(B, X, Z, c, r): B.box('render', X, X+w, 0, .3, Z, Z+h)
    return dict(name='med_render', w=w, h=h, shaft=[typical, typical, typical, belt], trim=[ground, typical, top, blank], recess=.20, back='stone')

# ---------------------------------------------------------------- family: Rio and Sao Paulo, deep balconies and pierced screens
def latam_tower(M):
    w, h = 3.6, 2.9
    M.make('wall', albedo=(.54,.54,.54), tint=1., rough=.6, brick=(.10, .10, .004, .06), noise=.05, stain=.16); M.make('slab', albedo=srgb('#d9d5cb'), tint=.25, rough=.75, noise=.06, stain=.16); M.make('screen', albedo=srgb('#b98a63'), tint=.3, rough=.8, noise=.08); M.make('pane', albedo=srgb('#7e9a94'), rough=.12, glass=.45); M.make('frame', albedo=srgb('#3d4344'), rough=.4); M.make('glass', albedo=(.02,.022,.024), rough=.05, glass=1.); M.make('dark', albedo=srgb('#1b1f20'), rough=.8); M.make('green', albedo=srgb('#3f6b35'), rough=.9, noise=.3); M.make('metal', albedo=srgb('#a7acab'), rough=.35); M.make('unit', albedo=srgb('#d3d3cc'), rough=.5)
    def balcony(B, X, Z, c, r):
        B.box('dark', X, X+w, .85, .9, Z, Z+h); B.box('glass', X+.05, X+w-.05, .70, .705, Z+.1, Z+2.5); [B.box('frame', X+t*w-.035, X+t*w+.035, .64, .72, Z, Z+2.55) for t in (.02, .34, .66, .98)]; B.box('slab', X, X+w, -.98, .9, Z-.14, Z+.10)
        if (c+r) % 3: B.box('pane', X+.04, X+w-.04, -.95, -.92, Z+.16, Z+1.05)
        else: B.box('wall', X, X+w, -.98, -.86, Z+.10, Z+1.0)
        B.box('metal', X, X+w, -.98, -.92, Z+1.05, Z+1.10); (c*2+r) % 4 == 0 and [B.box('green', X+.3+i*.5, X+.75+i*.5, -.88, -.55, Z+.12, Z+.95+.25*((i*7) % 3)/2) for i in range(5)]
        if c == 1: B.box('wall', X-.09, X+.09, -.96, .9, Z, Z+h)
    def service(B, X, Z, c, r):
        if c == 3:
            B.box('wall', X, X+w, 0, .4, Z, Z+h); B.box('dark', X+.4, X+2.0, .02, .3, Z+.3, Z+2.6); [B.box('screen', X+.4+i*.2, X+.45+i*.2, -.03, .05, Z+.3, Z+2.6) for i in range(9)]; [B.box('screen', X+.4, X+2.0, -.03, .05, Z+.3+j*.2, Z+.35+j*.2) for j in range(12)]
            B.box('dark', X+2.4, X+3.2, .05, .3, Z+1.3, Z+2.2); B.box('glass', X+2.42, X+3.18, .12, .125, Z+1.32, Z+2.18); (r % 2) and B.box('unit', X+2.45, X+3.15, -.35, .02, Z+.45, Z+.95)
        else: balcony(B, X, Z, c, r)
    def plain(B, X, Z, c, r):
        wall_with_openings(B, 'wall', X, X+w, Z, Z+h, [(X+.55, X+w-.55, Z+.95, Z+2.4)]); B.box('glass', X+.55, X+w-.55, .16, .165, Z+.95, Z+2.4); [B.box('frame', X+.55+t*(w-1.1)-.03, X+.55+t*(w-1.1)+.03, .10, .18, Z+.95, Z+2.4) for t in (0, .5, 1)]; B.box('slab', X, X+w, -.05, .02, Z, Z+.12); (c+r) % 3 == 0 and B.box('unit', X+.7, X+1.4, -.36, .02, Z+.25, Z+.75)
    def ground(B, X, Z, c, r):                                                     # open ground floor on columns behind a railing
        B.box('dark', X, X+w, .9, .95, Z, Z+h); B.box('slab', X, X+w, -.60, .9, Z+2.5, Z+h); B.box('wall', X-.22, X+.22, -.50, .1, Z, Z+2.5); B.box('glass', X+.6, X+w-.6, .7, .705, Z, Z+2.4) if c != 2 else B.box('screen', X+.3, X+w-.3, .5, .6, Z, Z+2.4); [B.box('metal', X+(i+.5)*w/16-.015, X+(i+.5)*w/16+.015, -.98, -.95, Z, Z+2.0) for i in range(16)]; B.box('metal', X, X+w, -.98, -.94, Z+1.96, Z+2.02); B.box('green', X+.3, X+w-.3, -.9, -.6, Z, Z+.55)
    def top(B, X, Z, c, r): balcony(B, X, Z, c, 1); B.box('slab', X, X+w, -.98, .3, Z+h-.24, Z+h); c % 2 or B.box('green', X+.4, X+w-.6, -.85, -.5, Z+.1, Z+1.5)
    def blank(B, X, Z, c, r): B.box('wall', X, X+w, 0, .3, Z, Z+h)
    return dict(name='latam_tower', w=w, h=h, shaft=[service, service, service, plain], trim=[ground, service, top, blank], recess=.7, back='slab')

# ---------------------------------------------------------------- family: Hong Kong, tight windows, coolers and pipes
def hk_tower(M):
    w, h = 2.9, 2.8
    M.make('tile', albedo=(.54,.54,.54), tint=1., rough=.5, brick=(.095, .045, .005, .10), noise=.06, stain=.16); M.make('tile2', albedo=(.38,.38,.38), tint=1., rough=.5, brick=(.095, .045, .005, .10), noise=.06, stain=.20); M.make('frame', albedo=srgb('#8f9797'), rough=.4); M.make('glass', albedo=(.02,.024,.026), rough=.05, glass=1.); M.make('unit', albedo=srgb('#cfcfc8'), rough=.5); M.make('pipe', albedo=srgb('#b9b6ac'), rough=.6, stain=.2); M.make('dark', albedo=srgb('#22272a'), rough=.7); M.make('shop', albedo=srgb('#5b5f60'), rough=.4); M.make('metal', albedo=srgb('#9aa0a0'), rough=.4); signs(M)
    def typical(B, X, Z, c, r):
        if c % 2 == 0:                                                            # a bay window with its own little roof
            wall_with_openings(B, 'tile', X, X+w, Z, Z+h, [(X+.7, X+w-.7, Z+.72, Z+2.2)]); a, b = X+.6, X+w-.6; B.box('tile2', a, b, -.52, .1, Z+.50, Z+.74); B.box('tile2', a, b, -.52, .1, Z+2.18, Z+2.32); B.box('glass', a+.04, b-.04, -.48, -.475, Z+.74, Z+2.18); [B.box('frame', x-.03, x+.03, -.52, -.46, Z+.74, Z+2.18) for x in (a+.03, X+w/2, b-.03)]; [B.box('glass', q, q+.02, -.46, 0, Z+.74, Z+2.18) for q in (a, b-.02)]
            B.box('unit', X+w/2-.36, X+w/2+.36, -.50, -.08, Z+.04, Z+.46)
        else:
            q = [(X+.35, X+1.05, Z+1.15, Z+2.2), (X+1.75, X+2.55, Z+.85, Z+2.2)]; wall_with_openings(B, 'tile', X, X+w, Z, Z+h, q); [(B.box('glass', o[0], o[1], .10, .105, o[2], o[3]), [B.box('frame', x-.025, x+.025, .05, .12, o[2], o[3]) for x in (o[0]+.02, (o[0]+o[1])/2, o[1]-.02)]) for o in q]
            B.box('unit', X+1.78, X+2.50, -.40, 0, Z+.25, Z+.72) if (c+r) % 3 else None; [B.box('pipe', X+x-.05, X+x+.05, -.14, -.02, Z, Z+h) for x in (1.28, 1.48)]
    def belt(B, X, Z, c, r): typical(B, X, Z, c, r); B.box('tile2', X, X+w, -.03, .02, Z, Z+.2)
    def ground(B, X, Z, c, r):
        m, i = (('sg_red', 'sg_yel'), ('sg_yel', 'sg_red'), ('sg_grn', 'sg_whi'), ('sg_whi', 'sg_red'))[c]
        B.box('dark', X, X+w, .6, .7, Z, Z+h); B.box('tile2', X-.15, X+.15, -.05, .6, Z, Z+h); B.box('glass', X+.15, X+w-.15, .25, .255, Z, Z+1.95); [B.box('shop', X+t*w-.03, X+t*w+.03, .18, .3, Z, Z+1.95) for t in (.06, .5, .94)]; sign_board(B, X+.1, X+w-.1, Z+1.98, Z+2.74, -.55, m, i, c+20); c == 1 and sign_board(B, X+.4, X+1.2, Z+.3, Z+1.9, -.80, 'sg_whi', 'sg_grn', 9)
    def second(B, X, Z, c, r):
        typical(B, X, Z, 1, r); m, i = (('sg_grn', 'sg_yel'), ('sg_red', 'sg_whi'), ('sg_blu', 'sg_whi'), ('sg_yel', 'sg_blk'))[c]; sign_board(B, X+.15, X+w-.15, Z+.1, Z+.78, -.45, m, i, c+40)
    def top(B, X, Z, c, r): typical(B, X, Z, c, r); B.box('tile2', X, X+w, -.10, .3, Z+2.42, Z+h)
    def blank(B, X, Z, c, r): B.box('tile', X, X+w, 0, .3, Z, Z+h)
    return dict(name='hk_tower', w=w, h=h, shaft=[typical, typical, typical, belt], trim=[ground, second, top, blank], recess=.10, back='tile2')

# ---------------------------------------------------------------- family: the Gulf and the Levant, pale stone, pierced panels, deep arches
def gulf(M):
    w, h = 3.3, 3.4
    M.make('stone', albedo=(.55,.55,.55), tint=1., rough=.85, ashlar=(w/2, h/6, .008), noise=.08, stain=.12); M.make('render', albedo=(.52,.52,.52), tint=1., rough=.92, noise=.10, stain=.18); M.make('lattice', albedo=(.40,.38,.36), tint=.9, rough=.8); M.make('frame', albedo=srgb('#5a4632'), rough=.5); M.make('glass', albedo=(.02,.022,.024), rough=.05, glass=1.); M.make('dark', albedo=srgb('#1c1a18'), rough=.9); M.make('metal', albedo=srgb('#b09a6a'), rough=.35); M.make('unit', albedo=srgb('#d3d3cc'), rough=.5)
    def arch(B, X, Z, z0, zs, r0, mat='stone', y=.42):
        cx = X+w/2; B.box(mat, X, cx-r0, 0, y, Z, zs); B.box(mat, cx+r0, X+w, 0, y, Z, zs); B.box(mat, cx-r0, cx+r0, 0, y, Z, z0); B.arch_wall(mat, X, X+w, 0., y, 0, Z+h, cx, r0, zs); return cx
    def typical(B, X, Z, c, r):
        if c % 2 == 0:
            cx = arch(B, X, Z, Z+.55, Z+1.95, .72); B.box('glass', cx-.72, cx+.72, .28, .285, Z+.55, Z+2.7); [B.box('frame', cx+d-.035, cx+d+.035, .22, .30, Z+.55, Z+2.6) for d in (-.68, 0, .68)]; B.box('frame', cx-.72, cx+.72, .22, .30, Z+1.92, Z+1.98); B.box('stone', cx-.95, cx+.95, -.10, .02, Z+.40, Z+.55)
        else:                                                                     # a screen of stars before a window
            a, b, z0, z1 = X+.7, X+w-.7, Z+.65, Z+2.75; wall_with_openings(B, 'stone', X, X+w, Z, Z+h, [(a, b, z0, z1)]); B.box('dark', a, b, .3, .34, z0, z1); n = 6; s = (b-a)/n
            for i in range(n+1): B.box('lattice', a+i*s-.025, a+i*s+.025, .02, .10, z0, z1)
            for j in range(int((z1-z0)/s)+1): B.box('lattice', a, b, .02, .10, z0+j*s-.025, z0+j*s+.025)
            for i in range(n):
                for j in range(int((z1-z0)/s)): cx, cz = a+(i+.5)*s, z0+(j+.5)*s; B.poly('lattice', [(cx-.10, cz), (cx, cz-.10), (cx+.10, cz), (cx, cz+.10)], .02, .10)
            B.box('stone', a-.12, b+.12, -.08, .02, z0-.14, z0); B.box('stone', a-.12, b+.12, -.08, .02, z1, z1+.12); (c+r) % 4 == 2 and B.box('unit', X+.05, X+.6, -.36, .02, Z+.4, Z+.85)
    def belt(B, X, Z, c, r): typical(B, X, Z, c, r); B.box('stone', X, X+w, -.10, .02, Z+3.12, Z+3.3)
    def ground(B, X, Z, c, r):
        cx = arch(B, X, Z, Z, Z+1.75, 1.05, y=.6); B.box('dark', X, X+w, .85, .9, Z, Z+h); B.box('glass', cx-1.05, cx+1.05, .62, .625, Z+.3, Z+2.8) if c != 1 else B.box('frame', cx-1.05, cx+1.05, .6, .66, Z, Z+2.8); [B.box('metal', cx+d-.04, cx+d+.04, .55, .64, Z, Z+2.8) for d in (-1, 0, 1)]; B.box('stone', X, X+w, -.12, .02, Z+3.05, Z+3.25)
    def top(B, X, Z, c, r):
        typical(B, X, Z, c, r); B.box('stone', X, X+w, -.14, .3, Z+2.95, Z+3.1)
        for i in range(4): B.poly('stone', [(X+(i+.12)*w/4, Z+3.1), (X+(i+.88)*w/4, Z+3.1), (X+(i+.5)*w/4, Z+3.4)], -.06, .2)
    def blank(B, X, Z, c, r): B.box('render', X, X+w, 0, .3, Z, Z+h)
    return dict(name='gulf', w=w, h=h, shaft=[typical, typical, typical, belt], trim=[ground, typical, top, blank], recess=.28, back='stone')

# ---------------------------------------------------------------- strips one bay wide for tall walls without windows, a kind a column: the windows of a stair, a steel stair, ducts and condensers, drains and bathroom windows
def service(M):
    w, h = 3.0, 3.2
    M.make('wall', albedo=(.5,.5,.5), tint=1., rough=.9, noise=.10, stain=.24); M.make('trim', albedo=(.44,.44,.44), tint=1., rough=.85, noise=.08, stain=.2); M.make('frame', albedo=srgb('#7f8787'), rough=.4); M.make('glass', albedo=(.02,.022,.024), rough=.06, glass=1.); M.make('frost', albedo=srgb('#8ba0a4'), rough=.2, glass=.4)
    M.make('steel', albedo=srgb('#6b6f70'), rough=.5, noise=.12, stain=.25); M.make('duct', albedo=srgb('#a9adad'), rough=.35, noise=.10, stain=.25); M.make('unit', albedo=srgb('#d0d0c8'), rough=.5, stain=.15); M.make('dark', albedo=srgb('#1e2224'), rough=.8); M.make('pipe', albedo=srgb('#8c8a82'), rough=.6, stain=.25)
    def strip(B, X, Z, c, r):
        if c == 0:                                                                # the stair's windows stand between two floors
            wall_with_openings(B, 'wall', X, X+w, Z, Z+h, []); B.box('trim', X+.85, X+.98, -.10, .02, Z, Z+h); B.box('trim', X+w-.98, X+w-.85, -.10, .02, Z, Z+h)
            a, b = X+1.02, X+w-1.02
            for z0, z1 in ((Z-.02, Z+.62), (Z+h-.62, Z+h+.02)): B.box('dark', a, b, -.012, .0, z0, z1); B.box('glass', a+.05, b-.05, -.016, -.012, z0, z1); B.box('frame', (a+b)/2-.02, (a+b)/2+.02, -.05, -.012, z0, z1)
            B.box('trim', a, b, -.14, .02, Z+.62, Z+.74); B.box('frame', a, b, -.05, -.01, Z+h-.68, Z+h-.60)
        elif c == 1:                                                              # a steel stair, two flights a floor
            B.box('wall', X, X+w, 0, .3, Z, Z+h); B.box('dark', X+w-.95, X+w-.15, -.02, .0, Z+.05, Z+2.1)
            m, t = Z+h/2, .16
            B.poly('steel', [(X+.55, Z), (X+w-.75, m), (X+w-.75, m+t), (X+.55, Z+t)], -.55, -.12); B.poly('steel', [(X+w-.75, m), (X+w-.75, m+t), (X+.55, Z+h+t), (X+.55, Z+h)], -.98, -.56)
            B.box('steel', X+w-.80, X+w-.05, -.98, -.02, m-.04, m+.10); B.box('steel', X+.05, X+.60, -.98, -.02, Z-.04, Z+.10)
            for k in range(9): f = (k+.5)/9; x, z = X+w-.75-(w-1.3)*f, m+(h/2)*f; B.box('steel', x-.012, x+.012, -.99, -.97, z+t, z+t+.95)
            B.poly('steel', [(X+w-.75, m+1.06), (X+w-.75, m+1.12), (X+.55, Z+h+1.12), (X+.55, Z+h+1.06)], -.99, -.96)
            for x in (X+.05, X+w-.08): B.box('steel', x-.04, x+.04, -.98, -.90, Z, Z+h)
        elif c == 2:                                                              # the kitchen's duct, and condensers on brackets
            B.box('wall', X, X+w, 0, .3, Z, Z+h); B.box('duct', X+.30, X+1.02, -.62, -.10, Z, Z+h)
            for z in (Z+.05, Z+h/2): B.box('duct', X+.26, X+1.06, -.66, -.08, z, z+.07); B.box('steel', X+.36, X+.96, -.12, 0, z+.1, z+.16)
            for x, z in ((X+1.35, Z+.35), (X+2.15, Z+.35), (X+1.35, Z+1.35)):
                if (r+int(x*7+z*3)) % 4 == 0: continue
                B.box('unit', x, x+.72, -.46, -.08, z, z+.60); B.poly('dark', [(x+.30+.23*math.cos(q*math.pi/5), z+.30+.23*math.sin(q*math.pi/5)) for q in range(10)], -.475, -.46); B.box('steel', x-.02, x+.74, -.46, 0, z-.06, z)
            B.box('pipe', X+2.93, X+2.99, -.10, -.02, Z, Z+h)
        else:                                                                     # drains, and the small windows of the bathrooms
            z0, z1 = Z+1.35, Z+2.05; wall_with_openings(B, 'wall', X, X+w, Z, Z+h, [(X+.35, X+.95, z0, z1), (X+2.05, X+2.65, z0, z1)])
            for a in (X+.35, X+2.05): B.box('frost', a, a+.6, .10, .105, z0, z1); B.box('frame', a+.28, a+.32, .06, .12, z0, z1); B.box('trim', a-.05, a+.65, -.07, .02, z0-.08, z0)
            for x in (X+1.28, X+1.52): B.box('pipe', x-.055, x+.055, -.16, -.03, Z, Z+h); B.box('pipe', x-.085, x+.085, -.19, -.01, Z+.5, Z+.62)
            B.box('pipe', X+.95, X+2.05, -.14, -.05, Z+1.02, Z+1.12)
    return dict(name='service', w=w, h=h, shaft=[strip, strip, strip, strip], trim=[strip, strip, strip, strip], recess=.05, back='wall')

FAMILIES = dict(service=service, ny_masonry=ny_masonry, curtain=curtain, deco=deco, haussmann=haussmann, house_us=house_us, tenement=tenement, precast_grid=precast_grid, shed=shed,
                rowhouse_ny=rowhouse_ny, postwar=postwar, slab_brick=slab_brick, stone_80s=stone_80s, intl_steel=intl_steel, curtain_fin=curtain_fin, ribbon=ribbon, warehouse=warehouse,
                jp_tile=jp_tile, jp_lowrise=jp_lowrise, london_stock=london_stock, med_render=med_render, latam_tower=latam_tower, hk_tower=hk_tower, gulf=gulf)

# ---------------------------------------------------------------- render a sheet
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'
    if os.environ.get('KIT_GPU'):                                                 # through the light-bake line: slot.cjs gpu -- blender ...
        prefs = bpy.context.preferences.addons['cycles'].preferences; prefs.compute_device_type = 'OPTIX'; prefs.get_devices(); [setattr(d, 'use', d.type == 'OPTIX') for d in prefs.devices]; s.cycles.device = 'GPU'
    s.render.threads_mode = 'FIXED'; s.render.threads = int(os.environ.get('KIT_THREADS', '4'))
    s.cycles.use_denoising = False; s.cycles.max_bounces = 0; s.cycles.pixel_filter_type = 'BLACKMAN_HARRIS'; s.cycles.use_adaptive_sampling = False
    s.render.film_transparent = False
    im = s.render.image_settings; im.file_format = 'OPEN_EXR'; im.color_depth = '32'; im.color_mode = 'RGB'
    s.world = bpy.data.worlds.new('w'); s.world.use_nodes = True; s.world.node_tree.nodes['Background'].inputs[0].default_value = (0, 0, 0, 1)
    return s

def sheet(family, kind, size, tmp):
    s = reset(); M = Mats(); F = FAMILIES[family](M); B = Build(); w, h = F['w'], F['h']
    rows = F[kind]
    for r in range(-1, ROWS+1):
        fn = rows[r % ROWS]
        for c in range(-1, COLS+1):
            if kind == 'trim' and not 0 <= r < ROWS: continue
            fn(B, c*w, r*h, c % COLS, r % ROWS)
    back = F.get('back'); B.box(back, -2*w, (COLS+2)*w, .75, .8, -2*h, (ROWS+2)*h)
    for r in range(ROWS):
        if rows[r].__name__ in ('top', 'belt'): B.box(back, -2*w, (COLS+2)*w, .02, .1, r*h+.74*h, (r+1)*h)
    B.objects(M)
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = max(COLS*w, ROWS*h); co = bpy.data.objects.new('c', cam); s.collection.objects.link(co); s.camera = co
    co.location = (COLS*w/2, -20, ROWS*h/2); co.rotation_euler = (math.pi/2, 0, 0)
    # The ortho frame is the exact sheet: non-square pixels carry the sheet's aspect.
    s.render.resolution_x = size; s.render.resolution_y = size; s.render.resolution_percentage = 100
    ax, ay = COLS*w, ROWS*h
    if ax >= ay: s.render.pixel_aspect_x = 1.; s.render.pixel_aspect_y = 1.; cam.ortho_scale = ax; s.render.pixel_aspect_x = ax/ay if ax/ay >= 1 else 1.
    else: cam.ortho_scale = ay; s.render.pixel_aspect_x = 1.; s.render.pixel_aspect_y = ay/ax
    out = {}
    for ch in CHANNELS:
        M.channel(ch); s.cycles.samples = 48 if ch == 'ao' else 24
        s.render.filepath = os.path.join(tmp, f'{family}-{kind}-{ch}.exr'); bpy.ops.render.render(write_still=True)
        img = bpy.data.images.load(s.render.filepath); a = np.empty(size*size*4, np.float32); img.pixels.foreach_get(a); bpy.data.images.remove(img)
        out[ch] = a.reshape(size, size, 4)[:, :, :3].copy()
    tris = sum(len(o.data.loop_triangles) or sum(len(p.vertices)-2 for p in o.data.polygons) for o in s.collection.objects if o.type == 'MESH')
    return F, out, tris

def main():
    argv = sys.argv[sys.argv.index('--')+1:]; outdir = argv[0]; fams = argv[1].split(','); size = int(argv[2]) if len(argv) > 2 else 1024
    tmp = os.path.join(outdir, 'tmp'); os.makedirs(tmp, exist_ok=True); info = {}
    import time
    for f in fams:
        for kind in os.environ.get('KIT_KINDS', 'shaft,trim').split(','):
            t = time.time(); F, out, tris = sheet(f, kind, size, tmp)
            np.savez_compressed(os.path.join(outdir, f'{f}-{kind}.npz'), **{k: v.astype(np.float32) for k, v in out.items()})
            info[f'{f}-{kind}'] = dict(w=F['w'], h=F['h'], recess=F['recess'], tris=tris, sec=round(time.time()-t, 1)); print('SHEET', f, kind, info[f'{f}-{kind}'])
    p = os.path.join(outdir, 'info.json'); old = json.load(open(p)) if os.path.exists(p) else {}; old.update(info); json.dump(old, open(p, 'w'), indent=1)

if __name__ == '__main__': main()
