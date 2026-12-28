"""What the houses of lib/fly/finish/doorstep/ are made of, built as real pieces and looked at from straight above: shingles, shakes, ashlar, ledge stone, brick;
stucco, wood and concrete as a surface of their own. Every picture repeats: what crosses an edge comes in again on the other side. All of it is ours, nothing is photographed.

  blender --background --factory-startup -t 8 --python art/finish/doorstep/stuff.py -- [name,name] [pixels] [samples]

Leaves in work/stuff: <name>-tone.png  the colour as shades round a paint (half = the paint itself, sRGB), alpha = height; <name>-form.png  the normal, +y up; stuff.json  metres and heights.
Row 0 is the lowest row of the wall. x along the wall, y up it, z towards the eye, metres."""
import json, math, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); WORK = os.path.join(HERE, 'work', 'stuff'); os.makedirs(WORK, exist_ok=True)
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
BUILT = ('shingle', 'shakes', 'ashlar', 'ledge', 'brick', 'leaf'); PLAIN = ('stucco', 'wood', 'concrete')
WANT = (A[0].split(',') if A and A[0] != 'all' else BUILT + PLAIN); PX = int(A[1]) if len(A) > 1 else 1024; SAMPLES = int(A[2]) if len(A) > 2 else 40
rgb = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]); lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)


# ---------------------------------------------------------------- noise that repeats
def noise(u, v, per, seed):
    """gradient noise, about -1..1; u, v in cells, the pattern comes again after per = (cells, cells)"""
    r = np.random.default_rng(seed); pu, pv = per if isinstance(per, tuple) else (per, per); g = r.uniform(0, 2 * math.pi, (pv, pu)); gx, gy = np.cos(g), np.sin(g)
    i, j = np.floor(u).astype(int), np.floor(v).astype(int); a, b = u - i, v - j; f = lambda t: t * t * t * (t * (t * 6 - 15) + 10); out = 0
    for di in (0, 1):
        for dj in (0, 1):
            q = (j + dj) % pv, (i + di) % pu; w = (f(a) if di else 1 - f(a)) * (f(b) if dj else 1 - f(b)); out = out + w * (gx[q] * (a - di) + gy[q] * (b - dj))
    return out * 1.5
def fbm(u, v, per, seed, octaves=4, gain=.5):
    out, k, a = 0, 1, 1.
    for o in range(octaves): pu, pv = per if isinstance(per, tuple) else (per, per); out = out + a * noise(u * k, v * k, (pu * k, pv * k), seed + 101 * o); k *= 2; a *= gain
    return out


# ---------------------------------------------------------------- pieces
class Pieces:
    """grids of corners with a colour each; what crosses the edge of the tile comes in again on the other side"""
    def __init__(self, w, h): self.w, self.h, self.V, self.C, self.F, self.n = w, h, [], [], [], 0
    def grid(self, P, C):
        n, m = P.shape[:2]; i = np.arange(n * m).reshape(n, m); f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0)
        for dx in (-self.w, 0, self.w):
            for dy in (-self.h, 0, self.h):
                if hi[0] + dx < -.05 or lo[0] + dx > self.w + .05 or hi[1] + dy < -.05 or lo[1] + dy > self.h + .05: continue
                self.V.append((P + [dx, dy, 0]).reshape(-1, 3)); self.C.append(np.broadcast_to(C, P.shape).reshape(-1, 3)); self.F.append(f + self.n); self.n += n * m
    def block(self, x, y, w, h, face, colour, r=.004, res=.004, skirt=.03, wobble=0, seed=0):
        """a piece with a face z = face(x, y) from its lower left corner, edges rounded by r, sides going down; colour(x, y, z) -> n x m x 3"""
        nx, ny = max(5, int(w / res)), max(5, int(h / res)); s = lambda n, l: np.unique(np.concatenate([np.linspace(0, l, n), r * np.array([.12, .3, .6]), l - r * np.array([.12, .3, .6])]).clip(0, l)); X, Y = np.meshgrid(s(nx, w), s(ny, h))
        d = np.minimum(np.minimum(X, w - X), np.minimum(Y, h - Y)); e = np.clip(1 - d / r, 0, 1); Z = face(X, Y) - r * (1 - np.sqrt(np.maximum(0, 1 - e * e))); P = np.stack([X, Y, Z], -1)
        if wobble: k = np.clip(1 - d / .02, 0, 1); P[..., 0] += k * wobble * fbm(X * 18 + 3, Y * 18, 64, seed, 2); P[..., 1] += k * wobble * fbm(X * 18, Y * 18 + 9, 64, seed + 7, 2)
        C = colour(X, Y, Z); P = np.pad(P, ((1, 1), (1, 1), (0, 0)), 'edge'); C = np.pad(C, ((1, 1), (1, 1), (0, 0)), 'edge'); P[0, :, 2] = P[-1, :, 2] = -skirt; P[:, 0, 2] = P[:, -1, 2] = -skirt
        P[..., 0] += x; P[..., 1] += y; self.grid(P, C)


def packing(r, W, H, sizes, crosses=.7):
    """rectangles that fill a torus of W x H cells: [(x, y, w, h)]"""
    full = np.zeros((H, W), bool); out = []
    for y in range(H):
        for x in range(W):
            if full[y, x]: continue
            run = 0
            while run < W and not full[y, (x + run) % W]: run += 1
            pick = [s for s in sizes if s[0] <= run and run - s[0] not in (1,) and not any(full[(y + j) % H, (x + i) % W] for j in range(s[1]) for i in range(s[0]))] or [(run, 1, 1)]
            p = np.array([s[2] for s in pick], float); w, h, _ = pick[r.choice(len(pick), p=p / p.sum())]
            for j in range(h):
                for i in range(w): full[(y + j) % H, (x + i) % W] = True
            out.append((x, y, w, h))
    return out


def chisel(r, w, h, deep, tilt=.2, facets=7):
    """a face as a mason's hammer leaves it: the lowest of some planes, and rough"""
    q = [(r.uniform(0, w), r.uniform(0, h), r.normal(0, tilt), r.normal(0, tilt * 1.2), r.uniform(0, deep)) for _ in range(facets)]; s = int(r.integers(1 << 30))
    soft = .0022; low = lambda X, Y: -soft * np.log(sum(np.exp(-(c + a * (X - x) + b * (Y - y)) / soft) for x, y, a, b, c in q)); floor_ = lambda z: -deep * .3 + .004 * np.logaddexp(0, (z + deep * .3) / .004)   # planes that meet in worn edges; never as deep as the joint
    return lambda X, Y: np.minimum(floor_(low(X, Y)), deep) + .0018 * fbm(X * 22 + 5, Y * 22, 128, s, 3) + .0006 * noise(X * 150, Y * 150, 512, s + 1)


def stones(kind, w, h, P):
    r = np.random.default_rng(11 if kind == 'ashlar' else 23)
    if kind == 'ashlar':
        cell = .05; list_ = packing(r, round(w / cell), round(h / cell), [(a, b, p) for a, b, p in [(3, 2, 2), (4, 2, 4), (5, 2, 4), (6, 2, 4), (7, 2, 3), (8, 2, 2), (4, 3, 3), (5, 3, 4), (6, 3, 4), (7, 3, 3), (8, 3, 2), (5, 4, 1.2), (6, 4, 1.4), (7, 4, .8), (3, 1, .4), (5, 1, .6), (7, 1, .5)]]); gap, deep, out, rr = .0125, .011, .004, .009
        shades = ['#7f7a79', '#8b837d', '#726e6e', '#968e86', '#857a73', '#9c948b', '#6c6766', '#878082', '#8f8479', '#7a7475', '#a29a8f', '#7f756f']
    else:
        cell = .025; list_ = packing(r, round(w / cell), round(h / cell), [(a, b, p) for a, b, p in [(6, 1, 1.4), (9, 1, 2), (13, 1, 2), (18, 1, 1.4), (6, 2, 2), (9, 2, 4), (12, 2, 5), (16, 2, 4), (21, 2, 2), (7, 3, 1.4), (10, 3, 2.4), (14, 3, 2)]]); gap, deep, out, rr = .0035, .010, .012, .006
        shades = ['#66666a', '#706b65', '#5c5e63', '#7a746a', '#696360', '#807b74', '#56575a', '#6e675f', '#74706d', '#63605b', '#857d72', '#5f6165']
    joint = .0 if kind == 'ledge' else 1.
    for x, y, a, b in list_:
        W, H = a * cell - gap, b * cell - gap; base = lin(rgb(shades[r.integers(len(shades))])) * r.uniform(.90, 1.10); s = int(r.integers(1 << 30)); f0 = chisel(r, W, H, deep, .16 if kind == 'ashlar' else .22, 6 + int(a * b / 3)); lift = r.uniform(-out, out); warm = r.uniform(-1, 1)
        def colour(X, Y, Z, base=base, s=s, H=H, warm=warm):
            m = fbm(X * 14 + 1, Y * 14, 128, s, 4); v = noise(X * 5, Y * 26 + 2, 128, s + 5); g = noise(X * 90, Y * 90, 512, s + 9); k = (1 + .20 * m + .13 * v * (kind == 'ledge') + .10 * g)[..., None]; iron = np.clip(noise(X * 7, Y * 7 + 3, 128, s + 13) - .25, 0, 1)[..., None] * (warm > .2)
            return np.clip(base * k * (1 - iron * [.03, .22, .40]), .008, 1)
        P.block(x * cell + gap / 2, y * cell + gap / 2, W, H, lambda X, Y, f0=f0, lift=lift: f0(X, Y) + lift, colour, rr, .0045, .045, .0028, s)
    # the mortar, or the dark behind the stones
    n = 401; X, Y = np.meshgrid(np.linspace(0, w, n), np.linspace(0, h, n)); Z = (-.0105 if joint else -.030) + .0016 * fbm(X / w * 48, Y / h * 48, 48, 5, 3); g = 1 + .16 * fbm(X / w * 30, Y / h * 30, 30, 8, 3)
    P.grid(np.stack([X, Y, Z], -1), lin(rgb('#a8a196' if joint else '#2c2a28'))[None, None] * g[..., None])


def shingles(w, h, P):
    """laminated shingles: a mat, on it a second one cut into teeth; its colours are poured in drops of some four mixtures"""
    r = np.random.default_rng(5); rows = 14; E = h / rows; drops = [np.array([.82, .81, .81]), np.array([.94, .93, .92]), np.array([1.05, 1.03, 1.0]), np.array([1.18, 1.14, 1.09]), np.array([.89, .90, .92])]
    for c in range(rows):
        y = c * E; tilt = lambda Y, top: top * (1 - np.clip(Y / E, 0, 1.2)); x, off = 0., r.uniform(0, w); s = int(r.integers(1 << 30))
        def mat(X, Y, Z, s=s): f = Y / E; band = np.clip((f - .42) / .5, 0, 1) ** .7; return (np.array([.84, .83, .82]) * (1 - .46 * band)[..., None]) * (1 + .10 * fbm(X * 10, Y * 10, 256, s, 3))[..., None]
        for k in range(2): P.block(off + k * w / 2 + .0008, y - .0012 + r.uniform(-.0008, .0008), w / 2 - .0016, E + .03, lambda X, Y: .0016 + tilt(Y, .0052), mat, .0008, .012, .012)
        last = -1
        while x < w - .02:                                       # teeth and gaps, never two alike side by side
            t = min(r.choice([.075, .10, .125, .155, .19, .24], p=[.14, .22, .24, .2, .13, .07]) * r.uniform(.9, 1.1), w - x); g = 0 if r.random() < .30 else r.choice([.035, .055, .08, .115], p=[.28, .34, .26, .12]) * r.uniform(.9, 1.1)
            if w - x - t - g < .06: t, g = w - x, 0
            i = r.choice(len(drops), p=[.22, .27, .24, .13, .14]); i = (i + 1) % len(drops) if i == last else i; last = i; base = drops[i] * r.uniform(.94, 1.06); j = drops[(i + r.integers(1, 5)) % 5]; s = int(r.integers(1 << 30)); drop = r.uniform(0, t)
            def tooth(X, Y, Z, base=base, j=j, s=s, drop=drop, t=t): m = np.clip(.5 + 2.2 * ((X - drop) / t + .35 * fbm(X * 14, Y * 14, 256, s, 2)), 0, 1)[..., None]; return (base * m + (base * .55 + j * .45) * (1 - m)) * (1 + .07 * fbm(X * 24, Y * 24, 256, s + 3, 3))[..., None]
            low = -.0018 + r.uniform(-.0022, .0012); P.block(off + x, y + low, t - .0008, E + .03 - low, lambda X, Y, t=t: .0052 + tilt(Y, .0058) + .0006 * np.cos(X / t * math.pi), tooth, .0011, .009, .012); x += t + g


def shakes(w, h, P):
    """fibre cement shakes: boards with a pressed grain, straight below, a gap between two"""
    r = np.random.default_rng(8); rows = 11; E = h / rows
    for c in range(rows):
        y, x, off = c * E, 0., r.uniform(0, w)
        while x < w - .01:
            t = r.choice([.09, .13, .17, .21, .26, .31], p=[.13, .2, .22, .2, .15, .1]) * r.uniform(.92, 1.08); t = w - x if w - x - t < .07 else t; s = int(r.integers(1 << 30)); k = r.uniform(.90, 1.09); lean = r.uniform(-.006, .006); low = r.uniform(-.004, .003)
            grain = lambda X, Y, s=s: .55 * noise(X * 110 + .6 * noise(X * 9, Y * 7, 128, s + 4), Y * 5, (1024, 128), s) + .45 * noise(X * 240, Y * 9, (2048, 128), s + 1)
            def colour(X, Y, Z, k=k, s=s, grain=grain): f = np.clip(Y / E, 0, 1); return np.repeat((k * (1 + .085 * grain(X, Y) + .06 * fbm(X * 8, Y * 5, 128, s + 2, 3)) * (1 - .10 * np.clip(f - .8, 0, 1) / .2))[..., None], 3, -1) * [1.0, .995, .985]
            P.block(off + x + .002, y + low, t - .004, E + .035 - low, lambda X, Y, grain=grain, lean=lean, t=t: .0105 * (1 - Y / E * .92) + .0008 * grain(X, Y) + lean * (X / t - .5) * .4, colour, .0016, .0042, .02); x += t
    X, Y = np.meshgrid(np.linspace(0, w, 3), np.linspace(0, h, 3)); P.grid(np.stack([X, Y, X * 0 - .008], -1), np.full((3, 3, 3), .30))


def bricks(w, h, P):
    r = np.random.default_rng(3); cols, rows = 8, 24; mw, mh = w / cols, h / rows; shades = [1.0, .92, 1.08, .82, 1.15, .74, 1.02, .96]
    for c in range(rows):
        for i in range(cols):
            k = shades[r.integers(8)] * r.uniform(.94, 1.06); warm = r.normal(0, .035) + (k - 1) * .12; hue = np.array([1 + warm, 1, 1 - 1.3 * warm + r.normal(0, .02)]); s = int(r.integers(1 << 30)); a, b, z = r.uniform(-.004, .004), r.uniform(-.008, .008), r.uniform(-.0009, .0009)
            def colour(X, Y, Z, k=k, hue=hue, s=s): m = fbm(X * 22, Y * 22, 256, s, 4); fire = np.clip(noise(X * 6, Y * 11, 128, s + 3) - .1, 0, 1); return (k * hue)[None, None] * (1 + .16 * m + .10 * noise(X * 160, Y * 160, 1024, s + 6) - .5 * fire * (k < .8))[..., None]
            P.block((i + .5 * (c % 2)) * mw + .005, c * mh + .005, mw - .010, mh - .010, lambda X, Y, a=a, b=b, z=z, s=s: z + a * (X - mw / 2) + b * (Y - mh / 2) + .0006 * fbm(X * 40, Y * 40, 256, s, 3), colour, .0028, .0034, .02, .0012, s)
    n = 561; X, Y = np.meshgrid(np.linspace(0, w, n), np.linspace(0, h, n)); P.grid(np.stack([X, Y, -.0048 + .0009 * fbm(X / w * 90, Y / h * 90, 90, 5, 3)], -1), np.array([1.55, 1.75, 1.95])[None, None] * (1 + .12 * fbm(X / w * 40, Y / h * 40, 40, 8, 3))[..., None])


def leaves(w, h, P):
    """the face of a clipped hedge: small stiff leaves over each other, new ones paler, and the dark between them"""
    r = np.random.default_rng(31); X, Y = np.meshgrid(np.linspace(0, w, 3), np.linspace(0, h, 3)); P.grid(np.stack([X, Y, X * 0 - .058], -1), np.full((3, 3, 3), .16)); s, t = np.meshgrid(np.linspace(-1, 1, 5), np.linspace(-1, 1, 7))
    for i in range(7600):
        deep = r.random() ** 1.6; l, b = r.uniform(.0085, .0125), r.uniform(.0048, .0068); x = s * b * np.sqrt(np.maximum(0, 1 - np.abs(t) ** 2.2)); y = t * l; z = -.28 * np.abs(x) * r.uniform(.2, 1.4) - 9 * y * y * r.uniform(.2, 1.1); a, u, v = r.uniform(0, 2 * math.pi), r.normal(0, .52), r.normal(0, .52)
        y, z = y * math.cos(u) - z * math.sin(u), y * math.sin(u) + z * math.cos(u); x, z = x * math.cos(v) + z * math.sin(v), -x * math.sin(v) + z * math.cos(v); x, y = x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a); k = r.uniform(.72, 1.2) * (1 - .45 * deep); young = r.random() < .16; c = np.array([1.30, 1.22, .80] if young else [.95, 1., .95]) * k
        P.grid(np.stack([x + r.uniform(0, w), y + r.uniform(0, h), z - .050 * deep], -1), (c[None, None] * (1 + .10 * np.abs(s) - .16 * (np.abs(s) < .1))[..., None]))


def turf(w, h, P):
    """a mown lawn in winter from right above, for the stand only: blades that lean every way, straw between them"""
    r = np.random.default_rng(77); X, Y = np.meshgrid(np.linspace(0, w, 3), np.linspace(0, h, 3)); P.grid(np.stack([X, Y, X * 0 - .030], -1), np.full((3, 3, 3), 1.) * [.62, .50, .36]); s = np.linspace(0, 1, 5)
    for i in range(17000):
        l, b, a, up = r.uniform(.022, .052), r.uniform(.0011, .0019), r.uniform(0, 2 * math.pi), r.uniform(.25, 1.1); lean = np.stack([l * math.cos(up) * s, np.zeros(5), -.029 + l * math.sin(up) * (s - .45 * s * s) + r.uniform(0, .006)], -1); side = np.array([0, 1., 0]) * b; k = 1 - s ** 3 * .85
        V = np.stack([lean - side * k[:, None], lean + side * k[:, None]], 1); c, d = math.cos(a), math.sin(a); V = np.stack([V[..., 0] * c - V[..., 1] * d + r.uniform(0, w), V[..., 0] * d + V[..., 1] * c + r.uniform(0, h), V[..., 2]], -1); straw = r.random() < .20; col = np.array([1.75, 1.45, .95] if straw else [.86, 1.08, .52]) * r.uniform(.7, 1.25); P.grid(V, (col[None, None] * (.55 + .55 * s[:, None, None])) * np.ones((5, 2, 3)))


SPAN = dict(turf=(1., 1.), leaf=(.8, .8), shingle=(2., 2.), shakes=(2., 2.), ashlar=(2., 2.), ledge=(2., 2.), brick=(1.624, 1.624), stucco=(1.2, 1.2), wood=(1., 1.), concrete=(2., 2.))


# ---------------------------------------------------------------- from straight above, one channel after the other
def look(name):
    import bpy
    w, h = SPAN[name]; P = Pieces(w, h); dict(shingle=shingles, shakes=shakes, brick=bricks, leaf=leaves, turf=turf).get(name, lambda a, b, p: stones(name, a, b, p))(w, h, P)
    V, C, F = np.concatenate(P.V).astype(np.float32), np.concatenate(P.C).astype(np.float32), np.concatenate(P.F).astype(np.int32); print('LOG', name, len(V), 'corners', len(P.F), 'pieces', flush=True)
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = 8; sc.cycles.use_denoising = False
    me = bpy.data.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set('co', V.ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(len(F), dtype=np.int32) * 4); me.update(calc_edges=True); me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
    me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.concatenate([C, np.ones((len(C), 1), np.float32)], 1).ravel()); sc.collection.objects.link(bpy.data.objects.new(name, me))
    mat = bpy.data.materials.new('m'); mat.use_nodes = True; nt = mat.node_tree; nt.nodes.clear(); new, link = nt.nodes.new, nt.links.new; me.materials.append(mat); em, out, geo, col, ao, sep, z = new('ShaderNodeEmission'), new('ShaderNodeOutputMaterial'), new('ShaderNodeNewGeometry'), new('ShaderNodeVertexColor'), new('ShaderNodeAmbientOcclusion'), new('ShaderNodeSeparateXYZ'), new('ShaderNodeCombineXYZ')
    col.layer_name = 'col'; ao.samples = 12; ao.inputs['Distance'].default_value = .09; link(em.outputs[0], out.inputs[0]); link(geo.outputs['Position'], sep.inputs[0]); link(sep.outputs['Z'], z.inputs[0])
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = max(w, h); co = bpy.data.objects.new('c', cam); co.location = (w / 2, h / 2, 1); sc.collection.objects.link(co); sc.camera = co; cam.clip_start = .01; cam.clip_end = 3
    r = sc.render; r.resolution_x = r.resolution_y = PX; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '32'; sc.view_settings.view_transform = 'Raw'; r.filter_size = 1.2; got = {}
    for ch, sock, n in (('tone', col.outputs['Color'], SAMPLES), ('form', geo.outputs['Normal'], SAMPLES), ('high', z.outputs[0], 16), ('open', ao.outputs['AO'], SAMPLES)):
        for l in list(em.inputs[0].links): nt.links.remove(l)
        link(sock, em.inputs[0]); sc.cycles.samples = n; f = os.path.join(WORK, f'{name}-{ch}.exr'); r.filepath = f; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(f); a = np.empty(PX * PX * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im); os.remove(f); got[ch] = a.reshape(PX, PX, 4)[..., :3].astype(float)
    return got['tone'], got['form'], got['high'][..., 0], got['open'][..., 0]


def slopes(z, w, h):
    """the normal of a surface that repeats"""
    dx = (np.roll(z, -1, 1) - np.roll(z, 1, 1)) / (2 * w / PX); dy = (np.roll(z, -1, 0) - np.roll(z, 1, 0)) / (2 * h / PX); n = np.stack([-dx, -dy, np.ones_like(z)], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True)
def surface(name):
    w, h = SPAN[name]; t = (np.arange(PX) + .5) / PX; X, Y = np.meshgrid(t, t); r = np.random.default_rng(17)
    if name == 'stucco':                                          # sand thrown on and floated: grains, the sweep of the trowel, a wall that is never quite flat
        g = np.maximum(0, noise(X * 340, Y * 340, 340, 1)) ** .8 * .0009 + np.maximum(0, noise(X * 190, Y * 190, 190, 2) - .1) * .0011; z = g + .0009 * fbm(X * 26, Y * 26, 26, 3, 3) + .0011 * fbm(X * 5, Y * 5, 5, 4, 2)
        k = 1 + .035 * fbm(X * 6, Y * 6, 6, 5, 4) + .05 * (g / .0012 - .25) + .02 * noise(X * 130, Y * 130, 130, 6); return np.repeat(k[..., None], 3, -1) * [1, .998, .992], slopes(z, w, h), z, 1 - .22 * np.clip(.35 - g / .001, 0, 1)
    if name == 'wood':                                            # a planed board, the grain along x, two boards' width
        warp = .10 * fbm(X * 2, Y * 6, (2, 6), 1, 3); ring = np.sin((Y * 34 + warp * 18 + .6 * fbm(X * 3, Y * 40, (3, 40), 2, 3)) * 2 * math.pi); fine = noise(X * 14, Y * 420, (14, 420), 3) * .6 + noise(X * 40, Y * 700, (40, 700), 4) * .4
        z = .00022 * fine + .00016 * ring; k = 1 + .10 * ring + .16 * fine + .10 * fbm(X * 3, Y * 5, (3, 5), 6, 3); return np.repeat(k[..., None], 3, -1) * [1, .985, .96], slopes(z, w, h), z, np.clip(1 + .3 * np.minimum(0, fine), 0, 1)
    broom = noise(X * 10, Y * 620, (10, 620), 1) * .55 + noise(X * 22, Y * 900, (22, 900), 2) * .45; pits = np.clip(noise(X * 210, Y * 210, 210, 3) - .62, 0, 1); z = .00042 * broom - .0022 * pits + .0008 * fbm(X * 5, Y * 5, 5, 4, 3)   # concrete, broomed across the way one walks
    stain = fbm(X * 4, Y * 4, 4, 5, 5); k = 1 + .06 * broom - .5 * pits + .12 * stain + .06 * fbm(X * 24, Y * 24, 24, 6, 3) + .05 * r.normal(0, 1, X.shape).clip(-2, 2) * .5; return k[..., None] * (1 + np.clip(-stain, 0, 1)[..., None] * [0, -.02, -.06]), slopes(z, w, h), z, np.clip(1 - .6 * pits, 0, 1)


def grains(tone, form, name):
    """what is finer than the corners of the pieces: mineral grains, sand, each pixel its own"""
    r = np.random.default_rng(99); n = r.normal(0, 1, (PX, PX)).clip(-2.4, 2.4); m = (n + np.roll(n, 1, 0) + np.roll(n, 1, 1)) / 1.7; amount = dict(shingle=(.17, .10), ashlar=(.045, .05), ledge=(.05, .05), brick=(.05, .04), shakes=(.012, .012)).get(name, (0, 0))
    tint = 1 + .35 * amount[0] * r.normal(0, 1, (PX, PX, 3)); tone = tone * np.maximum(.2, 1 + amount[0] * n)[..., None] * tint; form = form.copy(); form[..., 0] += amount[1] * r.normal(0, 1, (PX, PX)); form[..., 1] += amount[1] * r.normal(0, 1, (PX, PX)); return tone, form / np.linalg.norm(form, axis=-1, keepdims=True)


def save(path, a):
    import bpy
    h, w = a.shape[:2]; im = bpy.data.images.new('o', w, h, alpha=True); im.alpha_mode = 'CHANNEL_PACKED'; im.colorspace_settings.name = 'Non-Color'; b = np.ones((h, w, 4), np.float32); b[..., :a.shape[2]] = np.clip(a, 0, 1); im.pixels.foreach_set(b[::-1].ravel()); im.filepath_raw = path; im.file_format = 'PNG'; im.save(); bpy.data.images.remove(im)


told = os.path.join(WORK, 'stuff.json'); meta = json.load(open(told)) if os.path.exists(told) else {}
for name in WANT:
    tone, form, high, open_ = look(name) if name in BUILT + ('turf',) else surface(name); tone, form = grains(tone, form, name); lo, hi = np.percentile(high, .05), np.percentile(high, 99.95); mean = tone.mean((0, 1))
    shade = np.clip(open_, 0, 1) ** dict(ledge=.9, ashlar=.75, shingle=.55, shakes=.8, brick=.6).get(name, 1.); t = tone / mean * shade[..., None]; t = t / t.mean((0, 1))   # half stands for the paint: the mean of what one sees from afar is the paint itself
    save(os.path.join(WORK, name + '-tone.png'), np.concatenate([srgb(np.clip(t * .5, 0, 1)), np.clip((high - lo) / (hi - lo), 0, 1)[..., None]], -1)); save(os.path.join(WORK, name + '-form.png'), form * .5 + .5)
    meta[name] = dict(span=SPAN[name], low=round(float(lo), 5), high=round(float(hi), 5), white=round(float((t * .5 > 1).mean()), 5)); json.dump(meta, open(told, 'w'), indent=1); print('LOG', name, meta[name], flush=True)
