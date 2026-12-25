"""peek.py <aircraft> <work dir | shape> <view,view,...> <out.jpg> [width] [golden|noon] : a look at an aircraft without Blender, GPU or slot.

`shape` draws the bare geometry straight from <aircraft>.py; a work dir draws the built model in its paint, mixed as hero-material.js mixes it.
Sun with a shadow map, 26 more shadow maps for sky and ground light, reflections from a plain sky. Back faces are culled like in the game,
so a hole or a wrong winding shows. A view is one of review.py's names or x:y:z/x:y:z/degrees[/gear] in metres. ONLY=cabin draws the parts with that in their name. Numpy only, about 1 GB."""
import importlib, json, math, os, sys, time
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from uvraster import spans
LIGHT = dict(noon=dict(d=(-.45, .72, .42), sun=(3.3, 3.1, 2.8), zenith=(.13, .27, .58), horizon=(.62, .73, .84), ground=(.17, .18, .17), haze=(.40, .45, .48)),
             golden=dict(d=(-.80, .17, -.42), sun=(3.3, 1.75, .85), zenith=(.12, .19, .36), horizon=(.92, .62, .42), ground=(.13, .115, .12), haze=(.42, .32, .28)))
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def zbuffer(S, near, F, W, H, cull=True, best=None, coarse=False):
    """S = pixels (n, 2), near = what grows towards the eye and is linear on the screen (1/w or -depth). Triangle, b and c of the nearest hit.
    `coarse` puts triangles of up to two pixels down as points: enough for light maps, many times faster."""
    T = S[F]; e1, e2 = T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]; area = e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]; lo, hi = T.min(1), T.max(1); ok = (hi[:, 0] > 0) & (hi[:, 1] > 0) & (lo[:, 0] < W) & (lo[:, 1] < H) & np.isfinite(area) & (area > 1e-7 if cull else np.abs(area) > 1e-7)
    D = np.full(W * H, -np.inf, np.float32) if best is None else best; tid, B, C = np.full(W * H, -1, np.int32), np.zeros(W * H, np.float32), np.zeros(W * H, np.float32); n0, n1, n2 = near[F[:, 0]], near[F[:, 1]], near[F[:, 2]]
    if coarse: small = ok & ((hi - lo).max(1) <= 2); q = np.flatnonzero(small); g = np.clip(T[q].mean(1).astype(int), 0, [W - 1, H - 1]); np.maximum.at(D, g[:, 1] * W + g[:, 0], ((n0[q] + n1[q] + n2[q]) / 3).astype(np.float32)); ok &= ~small
    sel = np.flatnonzero(ok)
    for t, x, y, v, w in spans(T[sel], W, H):
        t = sel[t]; k = y * W + x; z = (n0[t] * (1 - v - w) + n1[t] * v + n2[t] * w).astype(np.float32); np.maximum.at(D, k, z); f = z >= D[k]; k = k[f]; tid[k], B[k], C[k] = t[f], v[f], w[f]
    return tid, B, C, D


class Scene:
    def __init__(s, light):
        s.L = {k: np.array(v, np.float32) for k, v in LIGHT[light].items()}; s.L['d'] = unit(s.L['d']); s.maps = {}

    def load(s, slug, work, pose):
        """triangles in the pose, with material numbers; the paint only for a built model"""
        if work == 'shape':
            from model import MATERIALS, PALETTE, Model
            v = importlib.import_module(slug); M = Model(slug, v.L); v.build(M); s.info = dict(length=M.L, parts=M.rig, **M.info); ids = {r['name']: i for i, r in enumerate(M.rig)}; s.tex = None; pal = [[*MATERIALS[m][0], *MATERIALS[m][1:]] for m in PALETTE]
            sets = [(t.V, t.N, np.zeros((len(t.V), 2)), np.full(len(t.V), ids[p]), np.full(len(t.V), PALETTE.index(m)), t.F) for p, m, _k, _i, t in M.parts if os.environ.get('ONLY', p) in p]
        else:
            s.info = json.load(open(os.path.join(work, 'model.json'))); raw = open(os.path.join(work, 'raw.bin'), 'rb').read(); get = lambda q: np.frombuffer(raw, q[1], int(np.prod(q[2])), q[0]).reshape(q[2]); pal = s.info['palette']; sets = []
            for m in s.info['meshes'].values(): rig = get(m['rig']); sets.append((get(m['position']), get(m['normal']), get(m['uv']), rig[:, 0], rig[:, 1], get(m['index']).reshape(-1, 3)))
            s.tex = [np.asarray(Image.open(os.path.join(work, f))) for f in ('col.png', 'orm.png', 'nrm.png')]
        off = np.cumsum([0] + [len(q[0]) for q in sets]); s.V, s.N, s.UV, part, s.mat = (np.concatenate([q[i] for q in sets]) for i in range(5)); s.F = np.concatenate([q[5].astype(np.int64) + o for q, o in zip(sets, off)]); s.V, s.N = s.V.astype(np.float64), s.N.astype(np.float64); s.pal = np.array(pal, np.float32); part = part.astype(int); mats = []
        for r in s.info['parts']:                                  # the same product as solveParts in hero-rig.js
            d = r['drive']; k = pose.get(d, pose.get(d.split('-')[0], 0.)); a = np.array(r['axis'], float); th = k * r['range']; c, z = math.cos(th), math.sin(th); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]]); R = np.eye(3) * c + z * K + (1 - c) * np.outer(a, a); p = np.array(r['pivot'], float)
            A = np.eye(4); A[:3, :3] = R; A[:3, 3] = p + R @ (np.array(r['travel']) * k - p); m = mats[r['parent']] @ A if r['parent'] >= 0 else A; mats.append(m)
        gone = np.array([(r['drive'] in ('gear', 'steer', 'wheel') or r['drive'].startswith('oleo')) and pose.get('gear') == 1 for r in s.info['parts']]); X = np.array(mats)
        s.V = np.einsum('nij,nj->ni', X[part][:, :3, :3], s.V) + X[part][:, :3, 3]; s.N = np.einsum('nij,nj->ni', X[part][:, :3, :3], s.N); s.F = s.F[~gone[part[s.F[:, 0]]]]; bad = ~np.isfinite(s.V).all(1); s.V[bad] = 0; s.F = s.F[~bad[s.F].any(1)]; print('%d broken vertices' % bad.sum()) if bad.any() else None
        s.glass = pal_index(s.info, 'glass') == s.mat[s.F[:, 0]]; s.c, s.r = (s.V.max(0) + s.V.min(0)) / 2, np.linalg.norm(np.ptp(s.V, axis=0)) / 2
        if s.tex:                                                  # tangents a triangle, as three's derivatives give them
            a, b, c = (s.V[s.F[:, i]] for i in range(3)); u, v, w = (s.UV[s.F[:, i]] for i in range(3)); d1, d2, q1, q2 = b - a, c - a, v - u, w - u; det = q1[:, 0] * q2[:, 1] - q2[:, 0] * q1[:, 1]; det = np.where(np.abs(det) < 1e-14, 1e-14, det)[:, None]; s.T, s.B = unit((d1 * q2[:, 1:] - d2 * q1[:, 1:]) / det), unit((d2 * q1[:, :1] - d1 * q2[:, :1]) / det)

    def seen(s, P, N, d, R, soft):
        """how much of the direction d reaches the points P: one shadow map, kept for the next view"""
        key = tuple(np.round(d, 4)); d = np.asarray(d, float); up = np.array([0, 1, 0.]) if abs(d[1]) < .9 else np.array([1, 0, 0.]); x = unit(np.cross(up, d)); y = np.cross(d, x); q = R / (2 * s.r); to = lambda V: np.stack([(V - s.c) @ x * q + R / 2, (V - s.c) @ y * q + R / 2], 1)
        if key not in s.maps: F = s.F[~s.glass]; s.maps[key] = zbuffer(to(s.V), ((s.V - s.c) @ d).astype(np.float32), F, R, R, cull=False, coarse=not soft)[3].reshape(R, R)
        D = s.maps[key]; g = to(P + N * (1.2 / q)); z = (P - s.c) @ d + 1.0 / q; out = np.zeros(len(P), np.float32); taps = [(i, j) for i in (-1, 0, 1) for j in (-1, 0, 1)] if soft else [(0, 0)]
        for i, j in taps: h = np.clip((g + [i * .7, j * .7]).astype(int), 0, R - 1); out += z > D[h[:, 1], h[:, 0]] - 1e-3
        return out / len(taps)

    def sky(s, d, rough):
        L, y = s.L, d[:, 1:2]; w = .04 + .5 * rough[:, None]; up = L['horizon'] + (L['zenith'] - L['horizon']) * ss(0, .55, y); dn = L['haze'] + (L['ground'] - L['haze']) * ss(0, .5, -y); t = ss(-1, 1, y / w); glow = np.maximum(d @ s.L['d'], 0)[:, None]; return dn + (up - dn) * t + L['sun'] * .10 * glow ** (2 + 14 * (1 - rough[:, None])) * t

    def paint(s, F, bc):
        """base colour, roughness, metal, normal of the visible points"""
        w = np.stack([1 - bc[:, 0] - bc[:, 1], bc[:, 0], bc[:, 1]], 1)[..., None]; mix = lambda A: (A[s.F[F]] * w).sum(1); P, N = mix(s.V), unit(mix(s.N)); k = s.mat[s.F[F, 0]]; c = s.pal[k, :3] * np.where(s.pal[k, 5:6] > 6.5, .03, 1); r, m = s.pal[k, 3].copy(), s.pal[k, 4].copy(); skin = k == pal_index(s.info, 'skin'); ao = np.ones(len(k), np.float32); coat = skin * .3
        if not s.tex: c[skin] = (.42, .43, .45); r[skin] = .32; return P, N, c, r, m, ao, coat
        h = s.tex[0].shape[0]; u = mix(s.UV)[skin] * h - .5; i = np.clip(u.astype(int), 0, h - 2); u = np.clip(u - i, 0, 1).astype(np.float32); col, orm, nrm = (sum(t[i[:, 1] + b, i[:, 0] + a].astype(np.float32) / 255 * ((u[:, :1] if a else 1 - u[:, :1]) * (u[:, 1:] if b else 1 - u[:, 1:])) for a in (0, 1) for b in (0, 1)) for t in s.tex); d = np.where(col[:, :3] <= .04045, col[:, :3] / 12.92, ((col[:, :3] + .055) / 1.055) ** 2.4); H = np.array(s.info['house'], np.float32)
        texel = np.linalg.norm(P[skin] - s.eye, axis=1) / s.focal * s.info['ppm'] * h / 4096; crisp = np.clip(1.6 / np.maximum(texel, .2), 1, 8)[:, None]; trim, acc = (np.clip((a - .5) * crisp + .5, 0, 1) for a in (col[:, 3:], orm[:, 3:]))
        c[skin] = d * 2 * ((H[0] * (1 - trim) + H[1] * trim) * (1 - acc) + H[2] * acc + (np.array(s.info['metal'], np.float32) - ((H[0] * (1 - trim) + H[1] * trim) * (1 - acc) + H[2] * acc)) * orm[:, 2:3]); r[skin] = orm[:, 1]; m[skin] = np.maximum(orm[:, 2] * .55, s.info.get('bare', 0) * (1 - np.maximum(trim, acc)[:, 0]) * (1 - ss(.04, .10, orm[:, 2]) * (orm[:, 2] < .3))); ao[skin] = orm[:, 0]
        t = nrm * 2 - 1; q = F[skin]; N[skin] = unit(s.T[q] * t[:, :1] - s.B[q] * t[:, 1:2] + N[skin] * t[:, 2:3]); return P, N, c, r, m, ao, coat

    def light(s, P, N, E, c, r, m, ao, coat):
        V = unit(E - P); d = s.L['d'].astype(np.float64); nv = np.clip((N * V).sum(1), .02, 1); nl = np.clip(N @ d, 0, 1); lit = s.seen(P, N, d, 3000, True); H = unit(V + d); nh, vh = np.clip((N * H).sum(1), 0, 1), np.clip((V * H).sum(1), 0, 1); F0 = .04 + (c - .04) * m[:, None]; diff = c * (1 - m[:, None])
        def ggx(rough, f0): a = np.maximum(rough, .08) ** 4; g = np.maximum(rough, .08) ** 2 / 2; return (a / (np.pi * (nh * nh * (a - 1) + 1) ** 2) / (4 * (nl * (1 - g) + g) * (nv * (1 - g) + g)))[:, None] * (f0 + (1 - f0) * (1 - vh)[:, None] ** 5)
        out = (diff / np.pi + ggx(r, F0) + ggx(np.full(len(r), .2), np.full((len(r), 1), .04)) * coat[:, None]) * s.L['sun'] * (nl * lit * np.minimum(ao * 2.4, 1))[:, None]; i = np.arange(26) + .5; ph, el = i * np.pi * (1 + 5 ** .5), 1 - 2 * i / 26; amb, open_ = np.zeros_like(out), np.zeros(len(P))      # an even sphere of small lights
        for q in np.stack([np.sqrt(1 - el * el) * np.cos(ph), el, np.sqrt(1 - el * el) * np.sin(ph)], 1): w = np.clip(N @ q, 0, 1) * s.seen(P, N, q, 700, False); amb += w[:, None] * s.sky(q[None], np.ones(1)); open_ += w
        open_ = np.clip(open_ * 4 / 26, 0, 1); R = 2 * (N * V).sum(1)[:, None] * N - V; fr = F0 + (np.maximum(1 - r[:, None], F0) - F0) * (1 - nv)[:, None] ** 5
        return out + diff * amb * (4 / 26) * ao[:, None] + (s.sky(R, r) * fr + s.sky(R, np.full(len(r), .15)) * coat[:, None] * (.04 + .96 * (1 - nv)[:, None] ** 5)) * (open_ * ao)[:, None]

    def shot(s, eye, tgt, fov, W, H, q=2):
        w, h = W * q, H * q; E = np.asarray(eye, float); f = unit(np.asarray(tgt, float) - E); r = unit(np.cross(f, [0, 1, 0] if abs(f[1]) < .999 else [0, 0, -1])); u = np.cross(r, f); k = w / 2 / math.tan(math.radians(fov) / 2); s.eye, s.focal = E, k; D = s.V - E; z = D @ f; near = z > .05; iz = np.where(near, 1 / np.maximum(z, .05), 0); S = np.stack([w / 2 + D @ r * k * iz, h / 2 - D @ u * k * iz], 1)
        F = s.F[near[s.F].all(1)]; g = s.glass[near[s.F].all(1)]; ids = np.flatnonzero(near[s.F].all(1)); y, x = np.mgrid[0:h, 0:w]; ray = unit(((x.ravel() + .5 - w / 2)[:, None] * r - (y.ravel() + .5 - h / 2)[:, None] * u) + f * k); img = s.sky(ray, np.full(w * h, .35)).astype(np.float32)
        def layer(sel, D0=None):
            tid, B, C, D_ = zbuffer(S * [1, -1] + [0, h], iz.astype(np.float32), F[sel], w, h, best=D0); hit = np.flatnonzero(tid >= 0); hit = hit[D_[hit] > -np.inf]; t = F[sel][tid[hit]]; b, c = B[hit], C[hit]; a = iz[t] * np.stack([1 - b - c, b, c], 1); a /= a.sum(1, keepdims=True); return (h - 1 - hit // w) * w + hit % w, ids[sel][tid[hit]], a[:, 1:], D_
        px, t, bc, D0 = layer(np.flatnonzero(~g))
        for i in range(0, len(px), 400000): j = slice(i, i + 400000); P, N, *mat = s.paint(t[j], bc[j]); img[px[j]] = s.light(P, N, E, *mat)
        if g.any():
            px, t, bc, _ = layer(np.flatnonzero(g), D0.copy()); P, N, *_r = s.paint(t, bc); V = unit(E - P); nv = np.clip((N * V).sum(1), 0, 1)[:, None]; fr = .04 + .96 * (1 - nv) ** 5; R = 2 * nv * N - V; H_ = unit(V + s.L['d']); sun = np.minimum(6e-4 / (np.clip((N * H_).sum(1), 0, 1) ** 2 * (6e-4 - 1) + 1) ** 2 * .3, 30)[:, None] * s.L['sun']; img[px] = img[px] * (.60 * (1 - fr) * (.6 + .4 * nv)) + (s.sky(R, np.full(len(px), .02)) + sun * .08) * fr
        im = img.reshape(h, w, 3); im = im.reshape(H, q, W, q, 3).mean((1, 3)); return tone(im * .92)


def pal_index(info, name):
    from model import PALETTE
    return PALETTE.index(name)


def tone(c):
    """AgX, as the game shows it"""
    M = np.array([[.856627153315983, .0951212405381588, .0482516061458583], [.137318972929847, .761241990602591, .101439036467562], [.11189821299995, .0767994186031903, .811302368396859]]); I = np.linalg.inv(M); v = np.clip((np.log2(np.maximum(c @ M.T, 1e-10)) + 12.47393) / 16.5, 0, 1); v = 15.5 * v ** 6 - 40.14 * v ** 5 + 31.96 * v ** 4 - 6.868 * v ** 3 + .4298 * v ** 2 + .1191 * v - .00232
    v = np.clip(v, 0, 1) ** 1.15; l = (v @ [.2126, .7152, .0722])[..., None]; v = np.clip(l + (v - l) * 1.18, 0, 1); return (np.clip(np.clip(v @ I.T, 0, 1) ** 2.2, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)


# as in review.py: eye, target (fractions of span / 14, height, length / 20), degrees across, gear down?
V = dict(hangar=((-12.4, 1.05, -16.2), (.5, -.35, -.2), 33, 1), front=((-6.2, .55, -15.5), (0, -.2, -3), 34, 1), rear=((-9.5, 3.2, 17.5), (.2, .1, 2.), 36, 0), chase=((5.2, 5.2, 24.), (.6, .9, 0), 40, 0), top=((0, 60, .01), (0, 0, 0), 22, 0), side=((60, .3, 0), (0, .3, 0), 21, 1), nose=((-4.3, 1.9, -9.6), (.1, .15, -5.1), 36, 0),
         belly=((-9, -7.5, -9), (0, 0, 0), 40, 0), ahead=((0, 0, -60), (0, 0, 0), 18, 1), low=((-14, -1.2, 9), (0, 0, 1), 40, 0))

if __name__ == '__main__':
    slug, work, views, out = sys.argv[1:5]; W = int(sys.argv[5]) if len(sys.argv) > 5 else 800; T0 = time.time(); shots = []; scenes = {}
    for v in views.split(','):
        light = 'golden' if v.endswith('@golden') else 'noon'; v = v.split('@')[0]
        if '/' in v: p = v.split('/'); eye, tgt = (tuple(float(q) for q in e.split(':')) for e in p[:2]); fov, gear, k = float(p[2]), len(p) > 3, np.ones(3)
        else: eye, tgt, fov, gear = V[v]; k = None
        if (light, gear) not in scenes: s = scenes[light, gear] = Scene(light); s.load(slug, work, dict(door=1.) if gear else dict(gear=1.))
        s = scenes[light, gear]; k = np.array([s.info['span'] / 14, 1, s.info['length'] / 20]) if k is None else k; k = k if v != 'chase' else np.array([1, 1, 1]) * max(s.info['span'] / 14, s.info['length'] / 20); shots.append(s.shot(np.array(eye) * k, np.array(tgt) * k, fov, W, W * 9 // 16)); print('%s %.1fs' % (v, time.time() - T0), flush=True)
    n = 1 if len(shots) == 1 else 2; H = shots[0].shape[0]; sheet = np.zeros((H * math.ceil(len(shots) / n), W * n, 3), np.uint8)
    for i, a in enumerate(shots): sheet[i // n * H:i // n * H + H, i % n * W:i % n * W + W] = a
    Image.fromarray(sheet).save(out, quality=90)
