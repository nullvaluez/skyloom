"""Cockpit kit. The pilot's eye is the origin, +X right, +Y forward, +Z up, metres.
Pieces are plain arrays until mesh.py joins them, so a whole interior builds in seconds."""
import math, random
import bmesh, bpy
import numpy as np
from mathutils import Matrix, Vector, Euler

R = math.radians
rng = random.Random(7)

# name: albedo (linear), roughness, metalness, detail layer, bump, wear colour, wear amount, glow group
#   glow: 0 none, 1 flood lamp, 2 always lit, 3 display
MATERIALS = {
    'wall':    ((.150, .157, .160), .50, 0, 0, 1.0, (.27, .28, .265), .7, 0),
    'frame':   ((.112, .118, .122), .46, 0, 0, 1.0, (.40, .40, .38), .8, 0),
    'panel':   ((.036, .037, .039), .64, 0, 1, 1.0, (.23, .23, .22), .5, 0),
    'black':   ((.024, .024, .026), .50, 0, 1, .6, (.12, .12, .12), .4, 0),
    'key':     ((.060, .061, .064), .52, 0, 6, .7, (.15, .15, .15), .3, 0),
    'rubber':  ((.020, .020, .020), .80, 0, 6, 1.0, (.05, .05, .05), .2, 0),
    'alloy':   ((.520, .520, .505), .34, 1, 5, 1.0, (.80, .80, .78), .3, 0),
    'steel':   ((.200, .200, .205), .42, 1, 5, 1.0, (.60, .60, .58), .5, 0),
    'vinyl':   ((.034, .033, .033), .66, 0, 2, 1.0, (.07, .068, .064), .3, 0),
    'cloth':   ((.060, .066, .050), .92, 0, 3, 1.0, (.10, .11, .09), .3, 0),
    'webbing': ((.085, .092, .070), .88, 0, 4, 1.0, (.16, .16, .13), .3, 0),
    'yellow':  ((.600, .360, .022), .46, 0, 0, 1.0, (.10, .10, .10), .7, 0),
    'red':     ((.420, .024, .017), .44, 0, 0, 1.0, (.30, .28, .27), .6, 0),
    'primer':  ((.098, .128, .052), .58, 0, 0, 1.0, (.42, .43, .40), .9, 0),
    'paint':   ((.300, .325, .340), .40, 0, 0, .5, (.45, .45, .44), .1, 0),
    'glove':   ((.090, .082, .062), .74, 0, 7, 1.0, (.20, .19, .14), .2, 0),
    'suit':    ((.052, .057, .040), .92, 0, 3, 1.0, (.11, .12, .08), .1, 0),
    'display': ((.010, .010, .011), .22, 0, 9, 0., (0, 0, 0), 0, 3),
    'flood':   ((.500, .520, .500), .50, 0, 9, 0., (0, 0, 0), 0, 1),
    'lamp':    ((.050, .300, .110), .30, 0, 9, 0., (0, 0, 0), 0, 2),
    'quilt':   ((.050, .052, .046), .94, 0, 3, 1.0, (.10, .10, .09), .2, 0),
    'leather': ((.040, .036, .032), .56, 0, 2, 1.0, (.09, .08, .07), .4, 0),
    'canvas':  ((.088, .092, .058), .90, 0, 3, 1.0, (.16, .16, .12), .4, 0),
    'paper':   ((.360, .350, .305), .80, 0, 6, .3, (.40, .40, .36), .0, 0),
    'olive':   ((.040, .052, .036), .74, 0, 0, 1.0, (.42, .43, .42), .6, 0),
    'trim':    ((.205, .198, .184), .60, 0, 6, .8, (.30, .29, .27), .3, 0),
    'sand':    ((.112, .102, .088), .58, 0, 1, .7, (.26, .25, .23), .4, 0),
    'fleece':  ((.340, .315, .265), .96, 0, 7, 1.6, (.30, .28, .24), .0, 0),
    'edge':    ((.220, .420, .330), .18, 0, 9, 0., (0, 0, 0), 0, 0),
    'white':   ((.560, .555, .520), .58, 0, 0, 1.0, (.30, .30, .30), .2, 0),
    'skin':    ((.400, .235, .165), .52, -1, 10, 1.0, (.40, .24, .17), .0, 0),            # metalness below 0: light runs on under it (material.js)
    'mirror':  ((.800, .820, .830), .03, 1, 9, 0., (0, 0, 0), 0, 0),
}
MAT = {n: i for i, n in enumerate(MATERIALS)}


class Kit:
    """A drawing frame. frame() gives a child frame that shares the parts list."""
    def __init__(self):
        self.M = Matrix(); self.pieces = []; self.labels = []; self.lamps = []; self.rubs = []; self.clear = []; self.hands = []; self.tints = {}; self.notes = {}; self.parts = {'fixed': None}; self.part = 0; self.slack = None      # tints: another colour for a material in this one cabin; notes: places others look up (hold)

    def frame(self, loc, rot=(0, 0, 0), part=None, pivot=(0, 0, 0)):
        k = Kit.__new__(Kit); k.__dict__.update(self.__dict__)
        k.M = self.M @ Matrix.Translation(loc) @ Euler(rot).to_matrix().to_4x4()
        if part:
            if part not in self.parts:
                self.parts[part] = [*(k.M @ Vector(pivot)), *[c for r in k.M.to_3x3().transposed() for c in r]]
            k.part = list(self.parts).index(part)
        return k

    def hold(self, name, p):
        """where a hand takes hold of the throttle or the gear lever: the pilot's hand goes from one to the other (pilot.crew)"""
        self.notes[name] = tuple(self.M @ Vector(p)); return self

    def light(self, name, loc, rot=(0, 0, 0)):
        """a frame whose things can glow: a part of its own named lamp-<name> (interior.js decides when)"""
        return self.frame(loc, rot, part='lamp-' + name)

    def loose(self, k=1.):
        """what hangs free and swings with the loads of the flight: k 0 held .. 1 in the middle of its slack"""
        f = self.frame((0, 0, 0)); self.parts.setdefault('sway', [0., 0., 0., 1., 0., 0., 0., 1., 0., 0., 0., 1.]); f.part = list(self.parts).index('sway'); f.slack = k; return f

    def on(self, o, x, y):
        """a frame at o whose x and y axes run along two given directions"""
        x = Vector(x).normalized(); z = x.cross(Vector(y)).normalized(); y = z.cross(x); k = self.frame((0, 0, 0)); k.M = self.M @ Matrix.Translation(o) @ Matrix((x, y, z)).transposed().to_4x4(); return k

    # ---------------------------------------------------------------- primitives
    def add(self, bm, mat, sheet=False, wear=1., edge=None):
        """sheet: True turns the faces to the eye, 'up' turns them upward. edge: wear per vertex; without it interior.py finds bevels."""
        off = (rng.random(), rng.random())
        bm.normal_update()
        V = np.array([v.co[:] for v in bm.verts], np.float32).reshape(-1, 3)
        F, U = [], []
        for v in bm.verts: v.index = -1
        bm.verts.index_update()
        layer = bm.loops.layers.uv.active
        for f in bm.faces:
            F.append([l.vert.index for l in f.loops])
            if layer: U.append([l[layer].uv[:] for l in f.loops])
            else:
                n = f.normal; a = max(range(3), key=lambda i: abs(n[i])); i, j = [(1, 2), (0, 2), (0, 1)][a]
                U.append([(l.vert.co[i] + off[0], l.vert.co[j] + off[1]) for l in f.loops])
        bm.free()
        M = np.array(self.M); V = V @ M[:3, :3].T + M[:3, 3]
        if mat in ('glass', 'canopy', 'smoke', 'caster'): self.clear.append(dict(kind=mat, V=V.tolist(), F=F, U=[[float(a) for a in u] for f in U for u in f])); return      # drawn over the finished picture, takes no part in the bake
        self.pieces.append(dict(V=V, F=F, U=U, mat=MAT[mat], part=self.part, sheet=sheet, wear=wear, edge=None if edge is None else np.array(edge) * wear))
        if self.slack is not None: self.pieces[-1]['bend'] = np.full(len(V), float(self.slack))
        if mat in self.tints: self.pieces[-1]['rgb'] = np.tile(self.tints[mat], (len(V), 1))

    def box(self, mat, c, size, bevel=.0015, rot=None, seg=2, wear=1.):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.scale(bm, vec=size, verts=bm.verts)
        b = min(bevel, min(size) * .45)
        if b > 0: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
        m = Matrix.Translation(c) @ (Euler(rot).to_matrix().to_4x4() if rot else Matrix())
        bmesh.ops.transform(bm, matrix=m, verts=bm.verts); self.add(bm, mat, wear=wear)

    def lathe(self, mat, c, prof, n=24, axis=(0, 0, 1), arc=(0, 360), wear=1.):
        """prof: (radius, height) from the bottom up; closes on the axis when a radius is 0."""
        bm = bmesh.new(); full = arc[1] - arc[0] >= 360; k = n if full else n + 1
        q = Vector((0, 0, 1)).rotation_difference(Vector(axis)).to_matrix().to_4x4(); m = Matrix.Translation(c) @ q
        rows = []; edge = []; P = [Vector(p) for p in prof]
        for j, (r, h) in enumerate(prof):
            # wear only where the profile itself turns outward, not round the barrel
            a = (P[j] - P[j - 1]).angle_signed(P[j + 1] - P[j], 0) if 0 < j < len(P) - 1 and (P[j] - P[j - 1]).length > 1e-9 and (P[j + 1] - P[j]).length > 1e-9 else 0
            edge += [min(1, max(0, -a - .30) / .5)] * (1 if r < 1e-6 else k)
            if r < 1e-6: rows.append([bm.verts.new(m @ Vector((0, 0, h)))]); continue
            rows.append([bm.verts.new(m @ Vector((r * math.cos(R(arc[0] + (arc[1] - arc[0]) * i / n)), r * math.sin(R(arc[0] + (arc[1] - arc[0]) * i / n)), h))) for i in range(k)])
        for a, b in zip(rows, rows[1:]):
            for i in range(n):
                j = (i + 1) % k
                if len(a) == 1 and len(b) == 1: continue
                if len(a) == 1: bm.faces.new((a[0], b[j], b[i]))
                elif len(b) == 1: bm.faces.new((a[i], a[j], b[0]))
                else: bm.faces.new((a[i], a[j], b[j], b[i]))
        self.add(bm, mat, wear=wear, edge=edge)

    def cyl(self, mat, c, r, h, n=20, axis=(0, 0, 1), bevel=.0006, r2=None, wear=1.):
        r2 = r if r2 is None else r2; b = min(bevel, h * .4, r * .4)
        self.lathe(mat, c, [(0, -h / 2), (r - b, -h / 2), (r, -h / 2 + b), (r2, h / 2 - b), (r2 - b * .4, h / 2 - b * .3), (r2 - b, h / 2), (0, h / 2)], n, axis, wear=wear)

    def ring(self, mat, w, h, iw, ih, z0, z1, rad=.008, irad=.003, b=.0012, n=5):
        def loop(W, H, r):
            return [(sx * (W / 2 - r) + r * math.cos(R(a0 + 90 * i / n)), sy * (H / 2 - r) + r * math.sin(R(a0 + 90 * i / n)))
                    for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)) for i in range(n + 1)]
        bm = bmesh.new()
        rows = [(loop(w, h, rad), z0), (loop(w, h, rad), z1 - b), (loop(w - .6 * b, h - .6 * b, rad), z1 - .3 * b), (loop(w - 2 * b, h - 2 * b, rad), z1),
                (loop(iw + 2 * b, ih + 2 * b, irad), z1), (loop(iw + .6 * b, ih + .6 * b, irad), z1 - .3 * b), (loop(iw, ih, irad), z1 - b), (loop(iw, ih, irad), z0)]
        V = [[bm.verts.new((*p, z)) for p in L] for L, z in rows]; N = len(V[0])
        for a, c in zip(V, V[1:]):
            for i in range(N): bm.faces.new((a[i], a[(i + 1) % N], c[(i + 1) % N], c[i]))
        self.add(bm, mat)

    def loft(self, mat, rows, close=False, sheet=False, wear=1., caps=False):
        """Rows of points; u runs along a row and v along the rows, both in metres."""
        bm = bmesh.new(); V = [[bm.verts.new(p) for p in r] for r in rows]; n = len(rows[0]); lay = bm.loops.layers.uv.new('u')
        P = np.array(rows, float); mid = P[len(P) // 2]; us = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.vstack([mid, mid[:1]]), axis=0), axis=1))])
        c = P.mean(1); vs = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2).mean(1))])
        for r in range(len(rows) - 1):
            for i in range(n if close else n - 1):
                j = (i + 1) % n; q = [(r, i, us[i]), (r, j, us[i + 1]), (r + 1, j, us[i + 1]), (r + 1, i, us[i])]
                if len({tuple(np.round(P[a, b], 6)) for a, b, _ in q}) < 3: continue
                try: f = bm.faces.new([V[a][b] for a, b, _ in q])
                except ValueError: continue
                for l, (a, b, u) in zip(f.loops, q): l[lay].uv = (u, vs[a])
        if caps and close:
            for row in (V[0], V[-1]):
                f = bm.faces.new(row)
                for l in f.loops: l[lay].uv = (l.vert.co[0], l.vert.co[2])
        if not sheet: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        self.add(bm, mat, sheet=sheet, wear=wear)

    def sweep(self, mat, path, prof, up=(0, 0, 1), caps=True, wear=1.):
        rows = []
        for i, p in enumerate(path):
            t = (Vector(path[min(i + 1, len(path) - 1)]) - Vector(path[max(i - 1, 0)])).normalized(); x = t.cross(Vector(up)).normalized(); y = x.cross(t)
            rows.append([tuple(Vector(p) + x * a + y * b) for a, b in prof])
        self.loft(mat, rows, True, False, wear, caps)

    def tube(self, mat, path, r, n=10, wear=1., up=(0, 0, 1), slack=None):
        """slack(t), t 0..1 along the path: how far that spot swings"""
        k = self if slack is None else self.loose(); k.sweep(mat, path, [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n)) for i in range(n)], up, True, wear)
        if slack: self.pieces[-1]['bend'] = np.repeat([float(slack(t)) for t in np.linspace(0, 1, len(path))], n)

    def screen(self, page, c, w, h):
        """A display surface; its UV is local 0..1 on the named page."""
        bm = bmesh.new(); lay = bm.loops.layers.uv.new('u'); q = ((-1, -1), (1, -1), (1, 1), (-1, 1))
        f = bm.faces.new([bm.verts.new((c[0] + x * w / 2, c[1] + y * h / 2, c[2])) for x, y in q])
        for l, (x, y) in zip(f.loops, q): l[lay].uv = ((x + 1) / 2, (y + 1) / 2)
        self.add(bm, 'display', wear=0); self.pieces[-1]['page'] = page

    def text(self, s, c, size, rot=0, align='center', ink='ink'):
        """Engraved lettering; pack.mjs lays it out with the game's own font. size: cap height in metres."""
        m = self.M @ Matrix.Translation(c) @ Matrix.Rotation(rot, 4, 'Z')
        self.labels.append(dict(s=s, m=[round(x, 6) for r in m for x in r][:12], h=size, align=align, ink=ink, part=self.part))

    def rub(self, c, r, k=1.):
        """Hands or boots polish and chip what lies within r of c."""
        self.rubs.append((tuple(round(x, 4) for x in self.M @ Vector(c)), r, k))

    def lamp(self, group, c, sx, sy, power, rot=(0, 0, 0)):
        self.lamps.append((group, [list(r) for r in self.M @ Matrix.Translation(c) @ Euler(rot).to_matrix().to_4x4()], sx, sy, power))

    # ---------------------------------------------------------------- parts, z = toward the pilot
    def screw(self, x, y, z, r=.0030, mat='steel'):
        self.lathe(mat, (x, y, z), [(r * 1.25, -.0002), (r * 1.15, .0009), (r * .92, .0013), (0, .0014)], 12)
        self.text('+', (x, y, z + .0016), r * 1.35, rng.random() * 3, ink='shade')

    def knob(self, x, y, z, r=.009, h=.013, a=.4, mat='black', n=32):
        self.lathe('panel', (x, y, z), [(r * 1.3, 0), (r * 1.25, .0016), (r * 1.0, .0018)], n)
        bm = bmesh.new(); rows = []
        for hh, rr, g in ((.0014, 1, 1), (h * .84, .95, 1), (h * .93, .90, .4), (h, .80, 0)):
            rows.append([bm.verts.new((x + r * rr * (1 - .07 * g * (i % 2)) * math.cos(2 * math.pi * i / n), y + r * rr * (1 - .07 * g * (i % 2)) * math.sin(2 * math.pi * i / n), z + hh)) for i in range(n)])
        for p, q in zip(rows, rows[1:]):
            for i in range(n): bm.faces.new((p[i], p[(i + 1) % n], q[(i + 1) % n], q[i]))
        bm.faces.new(rows[-1]); self.add(bm, mat)
        self.box('white', (x + math.sin(a) * r * .42, y + math.cos(a) * r * .42, z + h + .0001), (r * .13, r * .62, .0005), 0, (0, 0, -a), wear=0)

    def toggle(self, x, y, z, up=1, guard=None, r=.0032):
        self.lathe('steel', (x, y, z), [(r * 1.95, 0), (r * 1.95, .0022), (r * 1.7, .0028), (r * 1.35, .0029), (r * 1.35, .0052), (r * 1.0, .0056)], 12)
        t = Vector((0, up * .42, 1)).normalized(); o = Vector((x, y, z + .0045)); l = .62 if guard else 1
        self.lathe('alloy', o, [(r * .52, 0), (r * .60, .010 * l), (r * .95, .0165 * l), (r * .98, .0185 * l), (r * .7, .0200 * l), (0, .0203 * l)], 12, t)
        if guard:                                          # a hinged cap: two cheeks and a roof bent over the lever
            w = r * 6.2; roof = [(-.0125, .0095), (-.0085, .0165), (.0030, .0205), (.0095, .0180), (.0115, .0105)]; k = self.frame((x, y, z)); inner = [(a * .90, b - .0013) for a, b in roof]
            k.sweep(guard, [(-w / 2, 0, 0), (w / 2, 0, 0)], roof + inner[::-1]); [k.sweep(guard, [(q * w / 2 - .0007, 0, 0), (q * w / 2 + .0007, 0, 0)], [(-.0118, .0012), *roof, (.0060, .0050), (-.0020, .0012)]) for q in (-1, 1)]
            k.lathe('steel', (-w / 2 - .0012, .0112, .0046), [(.0013, 0), (.0013, w + .0024), (0, w + .0025)], 8, (1, 0, 0), wear=0)

    def button(self, x, y, z, w=.011, h=.009, t=None, mat='key', d=.0040, size=None):
        self.box('black', (x, y, z + .0003), (w + .0022, h + .0022, .0012), .0003, wear=0)
        self.box(mat, (x, y, z + d / 2), (w, h, d), .0010)
        if t: self.text(t, (x, y, z + d + .0002), size or min(h * .42, w * .85 / max(1, len(t)) * 1.15))

    def plate(self, x, y, w, h, title=None, d=.0045, mat='panel', screws=True):
        k = self.frame((x, y, 0)); k.box('black', (0, 0, .0004), (w + .003, h + .003, .0014), .0004, wear=0); k.box(mat, (0, 0, d / 2 + .0006), (w, h, d), .0013, None, 2)
        kk = k.frame((0, 0, d + .0006))
        if screws:
            for q in (-1, 1):
                for r in (-1, 1): kk.screw(q * (w / 2 - .0062), r * (h / 2 - .0062), 0, .0027)
        if title: kk.text(title, (0, h / 2 - .0070, .0002), .0040)
        return kk

    def mfd(self, x, y, w, h, page, keys=5):
        k = self.frame((x, y, 0)); b = .019
        k.ring('black', w + 2 * b + .004, h + 2 * b + .004, w - .01, h - .01, 0, .004, .010, .004)
        k.ring('panel', w + 2 * b, h + 2 * b, w + .001, h + .001, .003, .0150, .009, .004, .0018)
        k.ring('black', w + .003, h + .003, w - .002, h - .002, .0035, .0100, .004, .003, .0008); k.screen(page, (0, 0, .0062), w, h)
        for i in range(keys):
            t = (i - (keys - 1) / 2) * w / keys * .98
            for q in (-1, 1):
                k.button(q * (w / 2 + b * .52), t * h / w, .0148, .0090, .0125, None, 'key'); k.button(t, q * (h / 2 + b * .52), .0148, .0125, .0090, None, 'key')
                k.box('white', (q * (w / 2 + b * .52), t * h / w, .0189), (.0040, .0008, .0004), 0, wear=0); k.box('white', (t, q * (h / 2 + b * .52), .0189), (.0008, .0040, .0004), 0, wear=0)
        for q in (-1, 1):
            for r in (-1, 1): k.screw(q * (w / 2 + b * .58), r * (h / 2 + b * .58), .0150, .0024)
        return k

    def gauge(self, x, y, r, page):
        k = self.frame((x, y, 0)); k.box('black', (0, 0, .002), (2.3 * r, 2.3 * r, .004), r * .32, None, 3)
        k.lathe('panel', (0, 0, .004), [(r * 1.08, 0), (r * 1.08, .0075), (r * 1.04, .0090), (r * .99, .0088), (r * .96, .0050), (r * .95, .0012)], 40)
        k.screen(page, (0, 0, .0052), 1.92 * r, 1.92 * r)
        for q in (-1, 1):
            for t in (-1, 1): k.screw(q * r * .96, t * r * .96, .004, .0022)

    def breakers(self, x, y, cols, rows, title, pulled=(), far=False):
        """far: on a wall behind the crew, a third of the triangles"""
        n = 8 if far else 14; w, h = cols * .0165 + .012, rows * .0195 + .018; k = self.plate(x, y, w, h, title)
        for j in range(rows):
            for i in range(cols):
                a, b = (i - (cols - 1) / 2) * .0165, (rows - 1) / 2 * .0195 - j * .0195 - .004; up = .0035 if j * cols + i in pulled else 0
                k.lathe('black', (a, b, 0), [(.0058, 0), (.0046, .0018), (.0044, .0054 + up), (0, .0057 + up)] if far else [(.0058, 0), (.0056, .0016), (.0046, .0018), (.0046, .0050 + up), (.0042, .0057 + up), (0, .0058 + up)], n)
                k.lathe('white', (a, b, .0018), [(.00470, 0), (.00470, .0011)], n, wear=0) if not up else k.lathe('white', (a, b, .0018), [(.00475, .0010), (.00475, .0040)], n, wear=0)
                k.text(rng.choice('5 5 10 3 15 20 2'.split()), (a, b, .0061 + up), .0032)
        return k

    def cable(self, path, r=.0048, clamps=(), mat='black'):
        self.tube(mat, path, r, 8)
        for i in clamps:
            p, q = Vector(path[i]), Vector(path[min(i + 1, len(path) - 1)]); d = (q - p).normalized(); self.cyl('steel', p, r * 1.28, .010, 12, d)


def bez(pts, n=24):
    """Catmull-Rom through points."""
    P = [np.array(p, float) for p in pts]; P = [2 * P[0] - P[1], *P, 2 * P[-1] - P[-2]]; out = []
    for i in range(1, len(P) - 2):
        k = max(2, round(n / (len(P) - 3)))
        for j in range(k):
            t = j / k; a, b, c, d = P[i - 1:i + 3]
            out.append(tuple(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    return [*out, tuple(P[-2])]
