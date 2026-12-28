"""Sews the body together: glove, sleeves, trousers, jacket, boots and gear -> one mesh and one page of paint.   python skin.py [mesh: without the paint]
Writes work/body/page-*.png for scripts/finish/pack-textures.mjs, and public/finish/foot/body.bin (read by lib/fly/finish/foot/kit/skin.js).

Every garment is there twice: as it fell (folds.py, glove_sew.py), and as a coarse net that carries it. The net goes into the file, in the space of its bones, with a way to each other shape it is known in; what is left
between the two goes on the page: how the cloth leans against the net, how much of the light round about gets there, which of its two stuffs it is, thread, wear. The colours and the weave are the game's.
From nothing: hand.py, boot.py, limbs.py in Blender; then glove_sew.py, folds.py, loop.py; then this; then pack-textures.mjs pages.json."""
import gzip, json, os, struct, sys, time
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, '../../aircraft')]; sys.dont_write_bytecode = True
from uvraster import dilate, fbm, lerp, raster
from glove import Hand, bell, ss
from glove_cut import cut, grain, stitch
from hand_poses import BIND, BONES as HAND, FIST, OPEN, carried, frames, skinned
from limbs_of import BENT, LONG, ROLL, STRAP, ZIP, roll_share
from sew import daylight, nearest
import gear
WORK = os.path.join(HERE, '..', 'work', 'body'); OUT = os.path.join(HERE, '../../../../public/finish/foot/body.bin'); W, H = 2048, 2048; t0 = time.time()
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
log = lambda *a: print('[%.0fs]' % (time.time() - t0), *a, flush=True)
SIDE = ['upper', 'fore', 'twist', 'cuff', 'palm', *HAND[1:], 'toggle', 'thigh', 'shin', 'foot', 'front', 'back', 'trunk']      # as in arms.js; trunk stands for itself
bone = SIDE.index
PAGE = dict(fist=(0, 0, 1024, 1024), open=(1024, 0, 1024, 1024), bent=(0, 1024, 448, 1024), long=(448, 1024, 448, 1024), leg=(896, 1024, 384, 1024), boot=(1280, 1024, 768, 640), jacket=(1280, 1664, 512, 384)); PAD = 5      # texels: x, y, wide, high (PAGE in body-glsl.js)
HALF, U = .05, 1 / 20000      # m that are 1 where the file tells how far it is from the middle of a strap to its edge (HALF in body-glsl.js); m of its unit


def spot(name, a, b):
    """0..1 of a piece of the page -> 0..1 of the page"""
    x, y, w, h = PAGE[name]; return np.stack([(x + PAD + np.asarray(a) * (w - 2 * PAD)) / W, (y + PAD + np.asarray(b) * (h - 2 * PAD)) / H], -1)


def within(name, idx):
    """texels -> 0..1 of their piece"""
    x, y, w, h = PAGE[name]; j, i = np.divmod(idx, W); return (i + .5 - x - PAD) / (w - 2 * PAD), (j + .5 - y - PAD) / (h - 2 * PAD)


# ---- nets ----
def rows_of(n, m, closed=False): k = m if closed else m - 1; return np.array([t for i in range(n - 1) for j in range(k) for a, b, c, d in [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j)] for t in ((a, b, c), (a, c, d))])


def ways_out(V, F):
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); return unit(np.stack([sum(np.bincount(F[:, i], n[:, a], len(V)) for i in range(3)) for a in range(3)], 1))


def eased(V, F, n):
    """without its small folds: every corner n times half way to the middle of its neighbours"""
    E = np.unique(np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1), axis=0); c = np.bincount(E.ravel(), minlength=len(V))[:, None]
    for _ in range(n): V = .5 * V + .5 * np.stack([np.bincount(E[:, 0], V[E[:, 1], a], len(V)) + np.bincount(E[:, 1], V[E[:, 0], a], len(V)) for a in range(V.shape[1])], 1) / c
    return V


def pick(A, i, j):
    """bilinear on a grid that is closed round"""
    ns, na = A.shape[:2]; i0 = np.clip(np.floor(i).astype(int), 0, ns - 2); j0 = np.floor(j).astype(int); f, g = (i - i0)[..., None], (j - j0)[..., None]; j0 %= na; j1 = (j0 + 1) % na; return (A[i0, j0] * (1 - g) + A[i0, j1] * g) * (1 - f) + (A[i0 + 1, j0] * (1 - g) + A[i0 + 1, j1] * g) * f


class Tube:
    """a garment sewn as a tube, in one of the shapes it fell in: its cloth, the coarse net over it, and what the painter asks"""
    def __init__(s, name, V, rows, cols, ease):
        ns, na = V.shape[:2]; F = rows_of(ns, na, True); P = V.reshape(-1, 3); N = ways_out(P, F); F = F if np.sum(N * (P - np.repeat(V.mean(1), na, 0))) > 0 else F[:, ::-1]; soft = eased(P, F, ease); grid = lambda A: A.reshape(ns, na, -1); s.name, s.size = name, (ns, na); s.N, s.soft, s.P, s.F = grid(ways_out(P, F)), grid(soft), P, F
        s.b = rows if np.ndim(rows) else np.linspace(0, 1, rows); i, j = np.meshgrid(s.b * (ns - 1), np.linspace(0, 1, cols + 1) * na, indexing='ij'); s.X = pick(s.soft, i, j).reshape(-1, 3); s.XN = unit(pick(grid(ways_out(soft, F)), i, j).reshape(-1, 3)); s.net = rows_of(len(s.b), cols + 1); f = np.cross(s.X[s.net[:, 1]] - s.X[s.net[:, 0]], s.X[s.net[:, 2]] - s.X[s.net[:, 0]]); s.net = s.net if np.sum(f * s.XN[s.net[:, 0]]) > 0 else s.net[:, ::-1]
        a, b = np.meshgrid(np.linspace(0, 1, cols + 1), s.b); s.uv = spot(name, a.ravel(), b.ravel()); s.round, s.long = np.linalg.norm(np.diff(V[ns // 2], axis=0), axis=1).sum(), np.linalg.norm(np.diff(V.mean(1), axis=0), axis=1).sum()

    def lit(s, reach=.045): s.shut = eased(daylight(s.P, s.F, s.P, s.N.reshape(-1, 3), reach, .0006, 128)[:, None], s.F, 3).reshape(*s.size, 1); return s

    def paint(s, a, b):
        """a, b: 0..1 round and along -> way out, light, stuff, thread, wear, how high it stands out"""
        ns, na = s.size; i, j = np.clip(b, 0, 1) * (ns - 1), (a % 1) * na; x, y = a * s.round, b * s.long; thread, high = np.zeros(len(a)), np.zeros(len(a)); shut = pick(s.shut, i, j)[..., 0]
        for at in (.02, .52):      # its long seams, felled and sewn twice
            e = (((a - at + .5) % 1) - .5) * s.round; high += .00045 * ss(-.0050, -.0042, e) * ss(.0052, .0044, e) - .00050 * bell(e - .0050, .0007); [np.maximum(thread, stitch(e - o, y, .0032), out=thread) for o in (-.0030, .0030)]
        for at in (.030,) if s.name != 'jacket' else (): e = (b - at) * s.long; high -= .0006 * bell(e, .0010); np.maximum(thread, stitch(e + .0040, x, .0032), out=thread)
        return unit(pick(s.N, i, j)), shut, np.zeros(len(a)), thread, np.clip(.5 + .35 * (shut - .85), 0, 1), high


# ---- the parts of the mesh ----
parts, jobs = [], []      # what goes into the file; and what is painted: dict(page, X, XN: the net as it is posed there, uv, F, paint(texels, pick) -> way out, light, stuff, thread, wear, height)
def add(V, N, uv, F, A, B, k, mat, tone=1., pair=True, way1=None, way2=None, n1=None, n2=None, only=0, half=0., metric=False, grain=None):
    n = len(V); full = lambda x: np.broadcast_to(np.asarray(x, float), (n,)).copy(); O = np.zeros((n, 3)); parts.append(dict(V=np.asarray(V, float), N=unit(np.asarray(N, float)), uv=np.asarray(uv, float), F=np.asarray(F), A=np.broadcast_to(A, (n,)).astype(int), B=np.broadcast_to(B, (n,)).astype(int), k=full(k), mat=full(mat), tone=full(tone), half=full(half), pair=pair, metric=metric, way1=O if way1 is None else way1, way2=O if way2 is None else way2, n1=N if n1 is None else n1, n2=N if n2 is None else n2, more=np.stack([full(only), np.zeros(n)], 1) if grain is None else grain))
def paints(page, X, XN, uv, F, paint): jobs.append(dict(page=page, X=X, XN=XN, uv=uv, F=F, paint=paint))
TWICE = 'open', 'long'      # pieces whose stuff, thread and wear stand on the page already, for the other shape of the same cloth


def glove():
    D, fine, worn = (np.load(os.path.join(WORK, f)) for f in ('hand.npz', 'hand-fine.npz', 'glove-worn.npz')); V, F, A, B, k = D['V'], D['F'], D['A'], D['B'], D['k']; bind = frames(Hand(BIND)); FV, FF = fine['V'], fine['F']; t, w, far = nearest(FV, FF, V); c = cut(V); ids = np.array([bone(n) for n in HAND]); uv, there = spot('fist', D['uv'][:, 0], D['uv'][:, 1]), {}
    at = lambda M, t, w: sum(M[FF[t, i]] * w[:, i, None] for i in range(3)); N = unit(at(ways_out(FV, FF), t, w))
    for name, pose in (('fist', FIST), ('open', OPEN)):
        to = frames(Hand(pose)); P = worn[name]; soft = eased(P, FF, 7); X, XN, PN = at(soft, t, w), unit(at(ways_out(soft, FF), t, w)), ways_out(P, FF); there[name] = (carried(X - skinned(V, A, B, k, bind, to), A, B, k, bind, to), unit(carried(XN, A, B, k, bind, to)))
        def paint(idx, look, P=P, PN=PN, page=name):
            q = look(V); t, w, _ = nearest(FV, FF, q); c = cut_of(q); n = unit(at(PN, t, w)); L = at(eased(daylight(P, FF, P, PN, .05, .0005, 128)[:, None], FF, 3), t, w)[:, 0]; return n, L * (1 - .30 * bell(c['seam'] - .0009, .0008)), c['leather'], c['thread'], c['worn'], c['high']
        paints(name, X, XN, uv + (np.array(PAGE[name][:2]) - PAGE['fist'][:2]) / (W, H), F, paint)
    low = (V[:, 1] < .004) & (A == 0); whose = cut(V[F].mean(1))['who']; key = F * 6 + whose[:, None]; q, G = np.unique(key, return_inverse=True); of = q // 6; G = G.reshape(-1, 3)      # every finger has ribs of its own: a corner on the line between two of them is there twice
    add(V[of], N[of], uv[of], G, ids[A][of], np.where(low, bone('cuff'), ids[B])[of], np.where(low, ss(-.022, .004, V[:, 1]), k)[of], gear.GLOVE, way1=there['fist'][0][of], way2=there['open'][0][of], n1=there['fist'][1][of], n2=there['open'][1][of], grain=grain(V[of], q % 6)); log('glove %d, its net is within %.1f mm of the cloth' % (len(F), 1000 * far.max()))


def cut_of(p):
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(8) as pool: r = list(pool.map(cut, np.array_split(p, 40)))
    return {k: np.concatenate([x[k] for x in r]) for k in r[0]}


def about(axis, a): x, y, z = axis; c, s = np.cos(a), np.sin(a); C = 1 - c; return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])


def sleeves():
    D = np.load(os.path.join(WORK, 'sleeve.npz')); b = np.unique(np.concatenate([np.linspace(0, .40, 18), np.linspace(.40, .60, 10), np.linspace(.60, 1, 6)])); COLS = 36; two, one = (Tube(n, v, b, COLS, 8) for n, v in zip(('long', 'bent'), D['V'])); s = np.repeat(np.interp(b * (len(D['at']) - 1), np.arange(len(D['at'])), D['at']), COLS + 1); k, turn = ss(.055, -.055, s), 1 - roll_share(s)      # s: m from the elbow, below 0 toward the hand
    rot = lambda bend: about((1, 0, 0), np.radians(bend)); I = np.eye(3)
    def back(v, bend, roll): fore, twist = rot(bend) @ rot(BENT).T, rot(bend) @ about((0, 1, 0), np.radians(roll)) @ rot(BENT).T; M = k[:, None, None] * (turn[:, None, None] * fore + (1 - turn)[:, None, None] * twist) + (1 - k)[:, None, None] * I; return np.linalg.solve(M, v[..., None])[..., 0]      # off the bones: forearm and turned forearm in front of the elbow, the upper arm behind it
    P, Q = back(one.X, BENT, ROLL), back(two.X, LONG, 0); far = s < -.055; add(P, unit(back(one.XN, BENT, ROLL)), one.uv, one.net, bone('fore'), np.where(far, bone('twist'), bone('upper')), np.where(far, turn, k), gear.SUIT, way1=Q - P, n1=unit(back(two.XN, LONG, 0))); [paints(t.name, t.X, t.XN, t.uv, t.net, lambda idx, look, t=t: t.lit().paint(*within(t.name, idx))) for t in (one, two)]; log('sleeve %d, %.2f m round and %.2f long' % (len(one.net), one.round, one.long))
    # What is worn over it: a black strap that draws it together, and on the zip a slider with a cord one finds with a glove on. Each in both shapes, off the same bones.
    at = lambda s: np.interp(s, D['at'], np.arange(len(D['at']))) / (len(D['at']) - 1)
    def ride(P1, N1, P2, N2, uv, F, mat, s, tone=1., half=0.):
        sh = 1 - float(roll_share(s))
        def off(v, bend, roll): fore, twist = rot(bend) @ rot(BENT).T, rot(bend) @ about((0, 1, 0), np.radians(roll)) @ rot(BENT).T; return np.linalg.solve(sh * fore + (1 - sh) * twist, v.T).T
        V, Q = off(P1, BENT, ROLL), off(P2, LONG, 0); add(V, unit(off(N1, BENT, ROLL)), uv, F, bone('fore'), bone('twist'), sh, mat, tone, way1=Q - V, n1=unit(off(N2, LONG, 0)), half=half, metric=True)
    m = 34; th = np.linspace(0, 2 * np.pi, m + 1); prof = ((-.0102, .0002, -1), (-.0098, .0021, -.4), (0, .0025, 0), (.0098, .0021, .4), (.0102, .0002, 1)); band = []
    for t in (one, two):
        c0, c1 = (pick(t.soft, np.full(64, at(STRAP + d) * (t.size[0] - 1)), np.arange(64) / 64 * t.size[1]) for d in (-.006, .006)); o, w = (c0.mean(0) + c1.mean(0)) / 2, unit(c1.mean(0) - c0.mean(0)); e = c0[0] - o; e = unit(e - w * (e @ w)); g = np.cross(w, e); g = g if g @ (c0[16] - o) > 0 else -g; r = (np.linalg.norm(c0 - c0.mean(0), axis=1).mean() + np.linalg.norm(c1 - c1.mean(0), axis=1).mean()) / 2 + .0010; R = e * np.cos(th)[:, None] + g * np.sin(th)[:, None]; band.append((np.concatenate([o + w * y + R * (r + h) for y, h, _ in prof]), np.concatenate([unit(R * (1 - abs(q)) + w * q + R * .2) for _, _, q in prof])))
    F = rows_of(len(prof), m + 1); V, n = band[0]; f = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); F = F if np.sum(f * n[F[:, 0]]) > 0 else F[:, ::-1]; ride(band[0][0], band[0][1], band[1][0], band[1][1], np.stack([np.repeat([y for y, *_ in prof], m + 1), np.tile(th * .0385, len(prof))], 1), F, gear.ELASTIC, STRAP, half=.0102)
    s0 = ZIP[1] + .010; frame = []
    for t in (one, two):
        i = at(s0) * (t.size[0] - 1); j = ZIP[0] * t.size[1]; g = lambda i, j: pick(t.soft, np.array([i]), np.array([j]))[0]; y = unit(g(i + 4, j) - g(i - 4, j)); z = pick(t.N, np.array([i]), np.array([j]))[0]; z = unit(z - y * (z @ y)); frame.append((g(i, j), np.stack([np.cross(y, z), y, z], 1)))
    for p in gear.slider(): ride(frame[0][0] + p['V'] @ frame[0][1].T, p['N'] @ frame[0][1].T, frame[1][0] + p['V'] @ frame[1][1].T, p['N'] @ frame[1][1].T, p['uv'], p['F'], p['mat'], s0, p['tone'], p['half'])


def leg():
    D = np.load(os.path.join(WORK, 'leg.npz')); b = np.unique(np.concatenate([np.linspace(0, .38, 12), np.linspace(.38, .60, 11), np.linspace(.60, 1, 9)])); t = Tube('leg', D['V'][0], b, 24, 12); s = np.repeat(np.interp(b * (len(D['at']) - 1), np.arange(len(D['at'])), D['at']), 25); paints('leg', t.X, t.XN, t.uv, t.net, lambda idx, look: t.lit().paint(*within('leg', idx))); add(t.X, t.XN, t.uv, t.net, bone('shin'), bone('thigh'), ss(.070, -.070, s), gear.SUIT); log('leg %d, %.2f m round and %.2f long' % (len(t.net), t.round, t.long))


def jacket():
    """told with y from the hips to the neck"""
    t = Tube('jacket', gear.worn_jacket(np.load(os.path.join(WORK, 'jacket.npy')).astype(float)), 15, 30, 3); add(t.X, t.XN, t.uv, t.net, bone('trunk'), bone('trunk'), 1, gear.SUIT, pair=False); paints('jacket', t.X, t.XN, t.uv, t.net, lambda idx, look: t.lit().paint(*within('jacket', idx))); log('jacket %d, %.2f m round and %.2f long' % (len(t.net), t.round, t.long))


def boots():
    D = np.load(os.path.join(WORK, 'boot.npz')); V, N, F, of = gear.normals(D['V'], D['F'], 58); uv = spot('boot', D['uv'][of, 0], D['uv'][of, 1]); add(V, N, uv, F, bone('foot'), bone('foot'), 1, gear.BOOT)
    def paint(idx, look):
        from concurrent.futures import ProcessPoolExecutor
        P, n = look(V), unit(look(N))
        with ProcessPoolExecutor(8) as pool: r = list(pool.map(boot_at, [(P[j], n[j]) for j in np.array_split(np.arange(len(P)), 40)]))
        return [np.concatenate([x[i] for x in r]) for i in range(6)]
    paints('boot', V, N, uv, F, paint)


def boot_at(job):
    from boot import boot
    p, N = job; grad = lambda p, e: unit(np.stack([boot(p + np.eye(3)[i] * e) - boot(p - np.eye(3)[i] * e) for i in range(3)], 1))
    for _ in range(4): p = p - grad(p, .0006) * np.clip(boot(p), -.0012, .0012)[:, None]
    g = grad(p, .0005); d, kind, seam, crease, beside, run = boot(p, True); hollow = np.clip(sum((boot(p + g * r_) - r_) / r_ * w_ for r_, w_ in ((.002, .35), (.006, .35), (.014, .30))) + 1, 0, 1); big = fbm(p * 26 + 3, 3); th = np.maximum(stitch(beside - .0032, run, .0034, .00060), stitch(beside - .0064, run, .0034, .00060)) * (kind == 0)
    return np.where((np.sum(g * N, 1) > .1)[:, None], g, N), hollow * (1 - .5 * seam), np.array([0., .45, .75])[kind], th, np.clip(.5 + .5 * (big - .5) - .22 * crease + .26 * ss(-.02, -.06, p[:, 2]) * (kind == 0) * big + .10 * ss(.150, .215, p[:, 1]), 0, 1), np.zeros(len(p))


def shoulder():
    """what closes the sleeve at its upper end: it turns with the arm, inside the shoulder of the jacket"""
    a, b = np.linspace(0, np.pi / 2, 5), np.linspace(0, 2 * np.pi, 19)[:-1]; V = np.array([(.0735 * np.cos(t) * np.cos(s), -.272 - .058 * np.sin(t), .0735 * np.cos(t) * np.sin(s)) for t in a for s in b]); F = rows_of(5, 18, True); return gear.part(V, gear.outward_from(V, F, np.array([0, -.25, 0])), gear.SUIT, 'upper', np.array([(.1 + .2 * j / 18, .3 + .05 * i) for i in range(5) for j in range(18)]))


def worn():
    from boot import laces
    for p in gear.ALL() + laces() + [shoulder()]:
        b = bone(p['bone']); suit = p['mat'][0] == gear.SUIT; more = dict(mat=p['mat'], tone=p['tone'], half=p['half'], only=p.get('only', 0), metric=not suit)      # the collar borrows the cloth of the jacket
        if suit: p = {**p, 'uv': spot('jacket', p['uv'][:, 0], .70 + .26 * p['uv'][:, 1])}
        if p['side'] == 9: [add(p['V'] * (s, 1, 1), p['N'] * (s, 1, 1), p['uv'] * (s, 1), p['F'] if s > 0 else p['F'][:, ::-1], b, b, 1, pair=False, **more) for s in (1, -1)]
        else: add(p['V'], p['N'], p['uv'], p['F'], b, b, 1, pair=p['side'] == 0 and not p.get('once'), **more)


# ---- the page ----
def paint():
    im, full = np.zeros((W * H, 6), np.float32), np.zeros(W * H, bool); im[:, :2] = .5
    for q in jobs:
        X, XN, uv, F = q['X'], q['XN'], q['uv'] * (W, H), q['F']; idx, tid, b, c = raster(uv, F, W); keep = idx < W * H; idx, tid, b, c = idx[keep], tid[keep], b[keep], c[keep]; look = lambda A: lerp(A, F, tid, b, c); N = unit(look(XN)); G, shut, stuff, thread, wear, high = q['paint'](idx, look)
        e1, e2 = X[F[:, 1]] - X[F[:, 0]], X[F[:, 2]] - X[F[:, 0]]; n = np.cross(e1, e2); d = np.maximum((n * n).sum(1, keepdims=True), 1e-24); ga, gb = np.cross(e2, n) / d, np.cross(n, e1) / d; q1, q2 = uv[F[:, 1]] - uv[F[:, 0]], uv[F[:, 2]] - uv[F[:, 0]]; gu, gv = (ga * q1[:, :1] + gb * q2[:, :1])[tid], (ga * q1[:, 1:] + gb * q2[:, 1:])[tid]      # which way the page runs on the skin
        Z = np.zeros((W * W, 1), np.float32); Z[idx, 0] = high; cov = np.zeros(W * W, bool); cov[idx] = True; Z = dilate(Z.reshape(W, W, 1), cov.reshape(W, W), 2)[..., 0]; dx, dy = ((np.roll(Z, -1, 1) - np.roll(Z, 1, 1)) / 2).ravel()[idx], ((np.roll(Z, -1, 0) - np.roll(Z, 1, 0)) / 2).ravel()[idx]
        n = unit(G - gu * dx[:, None] - gv * dy[:, None]); dot = lambda a, b: (a * b).sum(1); up = np.maximum(dot(n, N), .2)[:, None]; t = n / up; t -= N * dot(t, N)[:, None]; gu -= N * dot(gu, N)[:, None]; gv -= N * dot(gv, N)[:, None]; k = 1 / np.sqrt(np.maximum(np.maximum(dot(gu, gu), dot(gv, gv)), 1e-9)); gu *= k[:, None]; gv *= k[:, None]; a, b, c, e, f = dot(gu, gu), dot(gu, gv), dot(gv, gv), dot(t, gu), dot(t, gv); m = np.maximum(a * c - b * b, 1e-3); nx, ny = np.clip((c * e - b * f) / m, -2.2, 2.2), np.clip((a * f - b * e) / m, -2.2, 2.2); l = 1 / np.sqrt(nx * nx + ny * ny + 1)
        again = q['page'] in TWICE; im[idx] = np.stack([nx * l * .5 + .5, ny * l * .5 + .5, shut, *((0 * shut, 0 * shut, 0 * shut + .5) if again else (stuff, thread, wear))], 1); full[idx] = True; log('%s, %d texels, %.0f %% of the light' % (q['page'], len(idx), 100 * shut.mean()))
    im = dilate(im.reshape(H, W, 6), full.reshape(H, W), PAD + 3); from PIL import Image; put = lambda a, name: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(os.path.join(WORK, f'page-{name}.png'))
    put(np.stack([im[..., 0], im[..., 1], np.ones((H, W), np.float32)], -1), 'lean'); [put(a, name) for name, a in (('shut', np.sqrt(np.clip(im[..., 2], 0, 1))), ('stuff', im[..., 3]), ('thread', im[..., 4]), ('tone', im[..., 5]))]; log('page')


def neighbours(F, n):
    """triangles in the order one walks over them, and the corners in the order they are met: what lies side by side lies side by side in the file"""
    of = {}; [of.setdefault((min(a, b), max(a, b)), []).append(i) for i, f in enumerate(F) for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0]))]; seen = np.zeros(len(F), bool); order = []
    for first in range(len(F)):
        if seen[first]: continue
        line = [first]; seen[first] = True
        while line:
            i = line.pop(); order.append(i); f = F[i]
            for a, b in ((f[2], f[0]), (f[1], f[2]), (f[0], f[1])):
                for k in of[(min(a, b), max(a, b))]:
                    if not seen[k]: seen[k] = True; line.append(k)
    G = F[order]; _, at = np.unique(G.ravel(), return_index=True); met = G.ravel()[np.sort(at)]; new = np.zeros(n, int); new[met] = np.arange(len(met)); return new[G], met


def write():
    """the mesh, packed: struct of arrays, sixteen and eight bits, every column as steps from one corner to the next"""
    for p in parts:
        p['F'], met = neighbours(p['F'], len(p['V']))
        for k in ('V', 'N', 'n1', 'n2', 'uv', 'A', 'B', 'k', 'mat', 'tone', 'half', 'way1', 'way2', 'more'): p[k] = np.asarray(p[k])[met]
    A = sorted(parts, key=lambda p: not p['pair']); at = 0; pair, once = [], []; both = sum(len(p['V']) for p in A if p['pair'])      # first what there is on both sides
    for p in A: (pair if p['pair'] else once).append(p['F'] + at); at += len(p['V'])
    cat = lambda k: np.concatenate([p[k] for p in A]); octa = lambda n: (lambda q, z: np.where((z < 0)[:, None], (1 - np.abs(q[:, ::-1])) * np.where(q >= 0, 1, -1), q))(n[:, :2] / np.maximum(np.abs(n).sum(1, keepdims=True), 1e-9), n[:, 2]); i16 = lambda x: np.clip(np.round(x / U), -32767, 32767).astype('<i2'); i8 = lambda x: np.clip(np.round(x * 127), -127, 127).astype(np.int8); uv = np.concatenate([np.clip(p['uv'] / 4 + .5 if p['metric'] else p['uv'], 0, 1) for p in A]); idx = np.concatenate([*pair, *once]).astype('<u2'); assert at < 65536
    same = lambda k: np.where((np.abs(cat(k) - cat('N')).max(1) < 1e-9)[:, None], -128, i8(octa(cat(k)))).astype(np.int8)      # -128: looks out as in the shape it is sewn in
    blocks = dict(pos=i16(cat('V')), way1=i16(cat('way1')), way2=i16(cat('way2')), more=i16(cat('more')), n=np.concatenate([i8(octa(cat('N'))), same('n1'), same('n2'), i8(cat('half')[:, None] / HALF)], 1), uv=np.round(uv * 65535).astype('<u2'), bone=np.stack([cat('A'), cat('B'), np.round(cat('k') * 255), cat('mat')], 1).astype(np.uint8), tone=np.round(np.clip(cat('tone'), 0, 1) * 255).astype(np.uint8)[:, None], index=idx.reshape(-1, 1))
    raw, table = b'', {}
    for k, a in blocks.items():      # each column for itself, low bytes and high bytes apart: that is what packs well
        b = np.diff(a.T.astype(np.int32), axis=1, prepend=0); bits = 8 * a.itemsize; b = (b + (1 << bits - 1)) % (1 << bits) - (1 << bits - 1); b = ((b << 1) ^ (b >> 31)).astype(np.uint8 if bits == 8 else '<u2').copy(); raw_ = b.tobytes() if bits == 8 else b.view(np.uint8).reshape(-1, 2).T.tobytes(); table[k] = dict(type=a.dtype.str[1:], n=a.shape[0], per=a.shape[1], at=len(raw)); raw += raw_
    head = json.dumps(dict(v=3, unit=U, bones=SIDE, corners=at, both=both, pair=int(sum(len(f) for f in pair) * 3), once=int(sum(len(f) for f in once) * 3), tables=table), separators=(',', ':')).encode(); z = gzip.compress(struct.pack('<II', 0x4b495432, len(head)) + head + raw, 9, mtime=0); open(OUT, 'wb').write(z); many = {}
    for p in A: n = SIDE[int(p['A'][0])] + ':%d' % p['mat'][0]; many[n] = many.get(n, 0) + len(p['F']) * (2 if p['pair'] else 1)
    log('%d corners, %d triangles in all, %d kB' % (at + both, sum(many.values()), len(z) // 1024)); print(many)


if __name__ == '__main__':
    glove(); sleeves(); leg(); jacket(); boots(); worn(); write()
    if 'mesh' not in sys.argv: paint()
