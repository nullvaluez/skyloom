"""Small mesh kit: metres, x along the street, y into the lot, z up."""
import bpy, numpy as np

class Geo:
    def __init__(s): s.v, s.f, s.t, s.h = [], [], [], []
    def pts(s, P, tone=.5, h=1.):
        i = len(s.v); s.v += [tuple(map(float, p)) for p in P]; s.t += [tone] * len(P); s.h += list(h) if hasattr(h, '__len__') else [h] * len(P); return i
    def poly(s, P, tone=.5, h=1.): i = s.pts(P, tone, h); s.f.append(tuple(range(i, i + len(P))))
    def quad(s, a, b, c, d, tone=.5, h=1.): s.poly([a, b, c, d], tone, h)
    def outward(s, first, whole=False):
        """The faces since `first` belong to one solid part: they look away from its middle. A path tracer does not mind a face the wrong way round, light stored on it does."""
        P = np.array([s.v[i] for f in s.f[first:] for i in f]); mid = P.mean(0); side = []
        for f in s.f[first:]:
            q = np.array([s.v[i] for i in f]); n = np.cross(q-np.roll(q, 1, 0), np.roll(q, -1, 0)-q).sum(0); side.append(float(n @ (q.mean(0)-mid)))
        if whole: side = [sum(side)]*len(side)
        for k, a in enumerate(side):
            if a < 0: s.f[first+k] = tuple(s.f[first+k])[::-1]
    def box(s, x0, x1, y0, y1, z0, z1, tone=.5, bevel=0.):
        if bevel <= 0:
            i = s.pts([(x, y, z) for z in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))], tone)
            s.f += [(i, i+3, i+2, i+1), (i+4, i+5, i+6, i+7), (i, i+1, i+5, i+4), (i+1, i+2, i+6, i+5), (i+2, i+3, i+7, i+6), (i+3, i, i+4, i+7)]
            return
        b = min(bevel, (x1-x0)*.45, (y1-y0)*.45, (z1-z0)*.45); first = len(s.f)      # chamfered box: 24 points
        X, Y, Z = (x0, x1), (y0, y1), (z0, z1); sg = (1, -1); idx = {}
        for a in (0, 1):
            for c in (0, 1):
                for e in (0, 1):
                    k = s.pts([(X[a], Y[c]+sg[c]*b, Z[e]+sg[e]*b), (X[a]+sg[a]*b, Y[c], Z[e]+sg[e]*b), (X[a]+sg[a]*b, Y[c]+sg[c]*b, Z[e])], tone)
                    idx[a, c, e] = (k, k+1, k+2)
        F = s.f; I = idx
        for a in (0, 1): F.append(tuple(I[a, c, e][0] for c, e in ((0,0),(1,0),(1,1),(0,1))))
        for c in (0, 1): F.append(tuple(I[a, c, e][1] for a, e in ((0,0),(1,0),(1,1),(0,1))))
        for e in (0, 1): F.append(tuple(I[a, c, e][2] for a, c in ((0,0),(1,0),(1,1),(0,1))))
        for a in (0, 1):
            for c in (0, 1): F.append((I[a,c,0][0], I[a,c,0][1], I[a,c,1][1], I[a,c,1][0]))
            for e in (0, 1): F.append((I[a,0,e][0], I[a,0,e][2], I[a,1,e][2], I[a,1,e][0]))
        for c in (0, 1):
            for e in (0, 1): F.append((I[0,c,e][1], I[0,c,e][2], I[1,c,e][2], I[1,c,e][1]))
        for a in (0, 1):
            for c in (0, 1):
                for e in (0, 1): F.append(I[a, c, e])
        s.outward(first)
    def loft(s, rows, tone=.5, close=False, sure=False):
        """rows: lists of points of one length; quads between neighbours."""
        n = len(rows[0]); base = [s.pts(r, tone) for r in rows]; first = len(s.f)
        for a, b in zip(base, base[1:]):
            for j in range(n if close else n - 1): s.f.append((a+j, a+(j+1) % n, b+(j+1) % n, b+j))
        if close and not sure: s.outward(first, True)
        return base
    def tube(s, path, rad, sides=8, tone=.5, cap=True):
        path = [np.array(p, float) for p in path]; rows = []
        for i, p in enumerate(path):
            d = path[min(i+1, len(path)-1)] - path[max(i-1, 0)]; d /= np.linalg.norm(d) + 1e-9
            a = np.cross(d, (0, 0, 1.) if abs(d[2]) < .9 else (1., 0, 0)); a /= np.linalg.norm(a); b = np.cross(d, a)
            r = rad[i] if hasattr(rad, '__len__') else rad
            rows.append([p + r*(np.cos(q)*a + np.sin(q)*b) for q in np.arange(sides)*2*np.pi/sides])
        base = s.loft(rows, tone, True, True)
        if cap: s.f.append(tuple(range(base[0]+sides-1, base[0]-1, -1))); s.f.append(tuple(range(base[-1], base[-1]+sides)))
    def lathe(s, at, prof, sides=20, tone=.5):
        s.loft([[(at[0]+r*np.cos(q), at[1]+r*np.sin(q), at[2]+z) for q in np.arange(sides)*2*np.pi/sides] for r, z in prof], tone, True)
    def build(s, name, mat, smooth=False, at=(0, 0, 0), flip=False):
        if not s.v: return None
        v = np.array(s.v)
        if flip: v[:, 0] *= -1
        me = bpy.data.meshes.new(name); me.from_pydata(v.tolist(), [], [f[::-1] for f in s.f] if flip else s.f); me.materials.append(mat)
        for key, val in (('tone', s.t), ('h', s.h)):
            me.attributes.new(key, 'FLOAT', 'POINT').data.foreach_set('value', np.array(val, np.float32))
        if smooth: me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
        me.update(); o = bpy.data.objects.new(name, me); o.location = at; bpy.context.scene.collection.objects.link(o); return o

def big(name, V, F, mat, tone=None, h=None, smooth=False):
    """V (n,3), F (m,k) arrays, straight into Blender."""
    me = bpy.data.meshes.new(name); m, k = F.shape
    me.vertices.add(len(V)); me.vertices.foreach_set('co', V.astype(np.float32).ravel())
    me.loops.add(m*k); me.loops.foreach_set('vertex_index', F.astype(np.int32).ravel())
    me.polygons.add(m); me.polygons.foreach_set('loop_start', np.arange(0, m*k, k, dtype=np.int32))
    if smooth: me.polygons.foreach_set('use_smooth', np.ones(m, bool))
    for key, val in (('tone', tone), ('h', h)):
        if val is not None: me.attributes.new(key, 'FLOAT', 'POINT').data.foreach_set('value', val.astype(np.float32))
    me.materials.append(mat); me.update(calc_edges=True)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o

def cut(a, b, holes):
    """[a, b] minus the holes, as a list of intervals."""
    out = [(a, b)]
    for h0, h1 in holes:
        nxt = []
        for x, y in out:
            if h1 <= x or h0 >= y: nxt.append((x, y)); continue
            if h0 > x: nxt.append((x, h0))
            if h1 < y: nxt.append((h1, y))
        out = nxt
    return [(x, y) for x, y in out if y - x > .004]
