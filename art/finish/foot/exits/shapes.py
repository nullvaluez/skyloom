"""What the sets of the ways out are drawn with: the cockpit's Kit (art/finish/cockpit/kit.py), with stuffs of its own and a few shapes more.
A set stands in the frame of its door: X into the cabin, Y forward, Z up, metres; the middle of the sill on the outer skin is the origin."""
import math, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'cockpit'))
from kit import *
from mathutils.geometry import delaunay_2d_cdt

# as in kit.py: albedo (linear), roughness, metalness, detail layer, bump, wear colour, wear, glow (0 none, 1 cabin lamp, 2 red sign, 3 small screen, 4 jump light)
OWN = {
    'lining':  ((.560, .560, .550), .52, 0, 0, .7, (.36, .35, .33), .15, 0),
    'lining2': ((.330, .335, .335), .55, 0, 0, .8, (.24, .24, .24), .2, 0),
    'pack':    ((.440, .435, .415), .58, 0, 2, .6, (.30, .30, .29), .3, 0),
    'carpet':  ((.050, .058, .080), .96, 0, 3, 1.3, (.07, .07, .08), .1, 0),
    'floor':   ((.120, .122, .124), .62, 0, 6, .9, (.20, .20, .20), .5, 0),
    'seat':    ((.028, .050, .105), .78, 0, 2, 1.0, (.07, .08, .11), .3, 0),
    'cover':   ((.600, .595, .570), .92, 0, 3, .9, (.50, .50, .48), .1, 0),
    'curtain': ((.055, .062, .090), .94, 0, 3, 1.2, (.09, .09, .11), .1, 0),
    'hull':    ((.560, .565, .570), .30, 0, 0, .3, (.30, .30, .30), .1, 0),
    'seal':    ((.022, .022, .023), .72, 0, 6, 1.0, (.05, .05, .05), .3, 0),
    'scuff':   ((.420, .420, .410), .38, 1, 5, 1.0, (.62, .62, .60), .6, 0),
    'grip':    ((.480, .018, .012), .36, 0, 2, .5, (.30, .05, .04), .3, 0),
    'printred': ((.520, .012, .010), .55, 0, 9, 0., (0, 0, 0), 0, 0),
    'print':   ((.050, .050, .052), .60, 0, 9, 0., (0, 0, 0), 0, 0),
    'printblue': ((.040, .115, .240), .50, 0, 9, 0., (0, 0, 0), 0, 0),
    'printwarm': ((.340, .150, .060), .50, 0, 9, 0., (0, 0, 0), 0, 0),
    'plate':   ((.660, .655, .640), .48, 0, 0, .3, (.4, .4, .4), .1, 0),
    'lampface': ((.900, .895, .870), .60, 0, 9, 0., (0, 0, 0), 0, 1),
    'exit':    ((.700, .040, .030), .50, 0, 9, 0., (0, 0, 0), 0, 2),
    'screen':  ((.100, .300, .260), .30, 0, 9, 0., (0, 0, 0), 0, 3),
    'jumpred': ((.900, .030, .018), .30, 0, 9, 0., (0, 0, 0), 0, 4),
    'jumpgreen': ((.040, .800, .180), .30, 0, 9, 0., (0, 0, 0), 0, 5),
    'paper':   ((.640, .635, .610), .85, 0, 6, .2, (0, 0, 0), 0, 0),
    'mask':    ((.720, .470, .030), .46, 0, 2, .4, (.5, .4, .1), 0, 0),
    'clearbag': ((.500, .510, .500), .30, 0, 1, .8, (.5, .5, .5), 0, 0),
}
MATERIALS.update(OWN); MAT.update({n: i for i, n in enumerate(MATERIALS)})


def rrect(w, h, r=.10, rb=None, n=7, cy=None):
    """a round-cornered rectangle, bottom edge at 0 unless cy says where its middle is; from the lower left corner on, against the clock"""
    rb = r if rb is None else rb; y0 = 0 if cy is None else cy - h / 2; out = []
    for sx, sy, a0, q in ((-1, -1, 180, rb), (1, -1, 270, rb), (1, 1, 0, r), (-1, 1, 90, r)):
        cx, c = sx * (w / 2 - q), y0 + (q if sy < 0 else h - q)
        out += [(cx + q * math.cos(R(a0 + 90 * i / n)), c + q * math.sin(R(a0 + 90 * i / n))) for i in range(n + 1)]
    return out


def tunnel(k, mat, rows, face='out', wear=1.):
    """a closed skin through loops of the same count: [(loop, height)], heights along the frame's z; it looks away from its middle, or toward it ('in')"""
    bm = bmesh.new(); V = [[bm.verts.new((x, y, z)) for x, y in loop] for loop, z in rows]; n, turned = len(V[0]), 0.
    for a, b in zip(V, V[1:]):
        for i in range(n):
            j = (i + 1) % n
            if (a[i].co - b[i].co).length < 1e-7 and (a[j].co - b[j].co).length < 1e-7: continue
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.normal_update(); cx, cy = (sum(p[c] for loop, _ in rows for p in loop) / (n * len(rows)) for c in (0, 1))
    for f in bm.faces: c = f.calc_center_median(); turned += f.calc_area() * (f.normal.x * (c.x - cx) + f.normal.y * (c.y - cy))
    if (turned < 0) == (face == 'out'): bmesh.ops.reverse_faces(bm, faces=bm.faces)
    k.add(bm, mat, wear=wear)


def bin_(k, mat, prof, y0, y1, wear=1.):
    """a closed profile in x and z, drawn along y, both ends shut"""
    bm = bmesh.new(); A, B = ([bm.verts.new((x, y, z)) for x, z in prof] for y in (y0, y1)); n = len(prof)
    for i in range(n): bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]))
    bm.faces.new(A); bm.faces.new(B); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); k.add(bm, mat, wear=wear)


def within(loop, x, y):
    n, c = len(loop), False
    for i in range(n):
        (a, b), (d, e) = loop[i], loop[i - 1]
        if (b > y) != (e > y) and x < (d - a) * (y - b) / (e - b) + a: c = not c
    return c


NET = .11                                                 # m between the corners of a large plate: the light is told corner by corner (bake.py)
def sheet(k, mat, outer, holes=(), z=0., t=0., bevel=.0, wear=1., grain=None):
    """a plate with holes, its face at z, t thick downward; edges broken by bevel. Inside it stands an even net of corners"""
    g = grain or NET; pts, edges = [], []
    for loop in (outer, *holes):
        i0 = len(pts)
        for a, b in zip(loop, [*loop[1:], loop[0]]): n = max(1, math.ceil(math.hypot(b[0] - a[0], b[1] - a[1]) / (1.4 * g))); pts += [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n)]
        edges += [(i, i + 1 if i + 1 < len(pts) else i0) for i in range(i0, len(pts))]
    rim = np.array(pts); xs, ys = rim[:, 0], rim[:, 1]; rows = int((ys.max() - ys.min()) / (g * .87)) + 1
    for j in range(rows):
        y = ys.min() + (j + .5) * g * .87
        for i in range(int((xs.max() - xs.min()) / g) + 1):
            x = xs.min() + (i + (.25 if j % 2 else .75)) * g
            if np.hypot(xs - x, ys - y).min() > .5 * g and within(outer, x, y) and not any(within(h, x, y) for h in holes): pts.append((x, y))
    v2, _, tris, *_ = delaunay_2d_cdt([Vector(p) for p in pts], edges, [], 1, 1e-7); bm = bmesh.new(); vs = [bm.verts.new((p[0], p[1], z)) for p in v2]
    for f in tris:
        c = [sum(v2[i][a] for i in f) / len(f) for a in (0, 1)]
        if within(outer, *c) and not any(within(h, *c) for h in holes):
            try: bm.faces.new([vs[i] for i in f])
            except ValueError: pass
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    for f in bm.faces:
        f.normal_update()
        if f.normal.z < 0: f.normal_flip()
    if t:
        rim = [e for e in bm.edges if e.is_boundary]; r = bmesh.ops.extrude_edge_only(bm, edges=rim)
        bmesh.ops.translate(bm, vec=(0, 0, -t), verts=[v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)])
        if bevel: bmesh.ops.bevel(bm, geom=rim, offset=bevel, segments=2, profile=.5, affect='EDGES', clamp_overlap=True)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        top = max(bm.faces, key=lambda f: f.calc_center_median().z)
        if top.normal.z < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    k.add(bm, mat, wear=wear)


def pillow(k, mat, x0, x1, y0, y1, z0, h, r=.03, round_=.018, seg=4, wear=1.):
    """a moulded cover: a box whose corners are round in the plane by r and whose upper edge rolls over by round_"""
    w, d = x1 - x0, y1 - y0; c = ((x0 + x1) / 2, (y0 + y1) / 2); rows = []
    for a, z in [(0, z0), (0, z0 + h - round_)] + [(round_ * (1 - math.cos(R(90 * i / seg))), z0 + h - round_ + round_ * math.sin(R(90 * i / seg))) for i in range(1, seg + 1)]:
        rows.append(([(x + c[0], y + c[1]) for x, y in rrect(w - 2 * a, d - 2 * a, max(.002, r - a), n=5, cy=0)], z))
    tunnel(k, mat, rows, wear=wear); loop = rows[-1][0]; sheet(k, mat, loop, z=rows[-1][1], wear=wear * .4)


def letters(k, s, x, y, z, h, mat='print', rot=0., align='CENTER', font=None):
    """printed words as flat faces, h: height of a capital"""
    c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.size = h / .70; c.align_x = align; c.align_y = 'CENTER'; c.resolution_u = 2; c.fill_mode = 'FRONT'
    o = bpy.data.objects.new('t', c); bpy.context.scene.collection.objects.link(o); m = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bm = bmesh.new(); bm.from_mesh(m); bpy.data.objects.remove(o); bpy.data.curves.remove(c); bpy.data.meshes.remove(m)
    bmesh.ops.transform(bm, matrix=Matrix.Translation((x, y, z)) @ Matrix.Rotation(rot, 4, 'Z'), verts=bm.verts); k.add(bm, mat, wear=0)


def placard(k, x, y, w, h, lines=3, mat='plate', ink='print', z=0., head=None):
    """a small sticker: too small to read, rows of ink as words are from a metre away"""
    sheet(k, mat, rrect(w, h, .004, n=2, cy=0) if x == y == 0 else [(a + x, b + y) for a, b in rrect(w, h, .004, n=2, cy=0)], z=z + .0008, t=.0008, wear=0)
    top = y + h / 2
    if head: letters(k, head, x, top - h * .20, z + .0012, h * .20, 'printred'); top -= h * .34
    for i in range(lines):
        yy = top - (i + .7) * (top - y + h / 2) / (lines + .4); ww = w * (.82 if i < lines - 1 else .55); n = max(3, int(ww / (h * .16))); xx = x - w * .41
        for j in range(n):
            q = ww / n * (.45 + .5 * rng.random()); sheet(k, ink, [(xx, yy - .0016), (xx + q, yy - .0016), (xx + q, yy + .0016), (xx, yy + .0016)], z=z + .0012, wear=0); xx += ww / n


def bar(k, mat, path, r, n=10, feet=None):
    """a grab handle: a tube through points with round corners, and the feet it stands on"""
    pts = [Vector(path[0])]
    for a, b, c in zip(path, path[1:], path[2:]):
        a, b, c = Vector(a), Vector(b), Vector(c); q = min(.03, (a - b).length * .45, (c - b).length * .45); p0, p1 = b + (a - b).normalized() * q, b + (c - b).normalized() * q
        pts += [p0 * (1 - t) ** 2 + b * 2 * t * (1 - t) + p1 * t * t for t in (0, .25, .5, .75, 1)]
    pts.append(Vector(path[-1])); up = (0, 1, 0) if abs((pts[-1] - pts[0]).normalized().dot(Vector((0, 0, 1)))) > .9 else (0, 0, 1); k.tube(mat, [tuple(p) for p in pts], r, n, up=up)
    for p in feet or (): k.cyl(mat, p, r * 1.9, .006, 16)
