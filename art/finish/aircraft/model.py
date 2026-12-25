"""One aircraft: skins and solids with a moving part and a material each, the rig, the atlas, the raw export. Pure numpy."""
import json, os
import numpy as np
from airlib import Patch
from skin import *

# name: base colour (linear), roughness, metalness, glow, grain (1 = ceramic a flame has browned, 2 = the same with rows of cooling holes, drawn in the game). Glow (up to 1: share of the engine's heat; 2 red and 3 green lamp, 4 white lamp, 5 formation strip, 6 sky light deep in a duct, 7 cabin windows, 8 instrument light). The order is the palette the game reads.
MATERIALS = dict(
    skin=((.5, .5, .5), .42, 0, 0), glass=((.50, .455, .36), .02, 0, 0), dark=((.012, .013, .015), .6, 0, 0), primer=((.23, .255, .275), .5, 0, 0),
    bay=((.62, .63, .61), .42, 0, 0), door=((.40, .43, .45), .42, 0, 0), lip=((.10, .115, .13), .42, 0, 0), duct=((.62, .63, .62), .45, 0, 0),
    metal=((.52, .53, .54), .32, 1, 0), blade=((.56, .57, .60), .34, .4, 6), steel=((.36, .33, .30), .38, .55, 0), petal=((.31, .275, .245), .44, .5, 0),
    seal=((.10, .09, .085), .5, .5, 0), inpetal=((.42, .385, .33), .66, 0, .22, 1), liner=((.47, .43, .36), .72, 0, .7, 2), hot=((.10, .085, .075), .6, .8, 1),
    rail=((.055, .06, .066), .45, 0, 0), cockpit=((.020, .021, .023), .7, 0, 0), helmet=((.55, .56, .56), .30, 0, 0), visor=((.01, .011, .013), .06, 0, 0),
    mask=((.03, .034, .03), .6, 0, 0), suit=((.075, .088, .058), .85, 0, 0), seat=((.018, .018, .02), .8, 0, 0), yellow=((.55, .36, .02), .5, 0, 0),
    tyre=((.014, .014, .015), .82, 0, 0), rubber=((.006, .006, .007), .9, 0, 0), wheel=((.70, .71, .70), .35, 0, 0), gear=((.78, .79, .78), .34, 0, 0),
    chrome=((.8, .8, .82), .08, 1, 0), hose=((.02, .02, .02), .5, 0, 0), lampred=((.6, .02, .015), .12, 0, 2), lampgreen=((.01, .45, .15), .12, 0, 3),
    lampwhite=((.8, .8, .8), .12, 0, 4), strip=((.24, .28, .19), .3, 0, 5), eots=((.16, .10, .035), .05, .5, 0), black=((.018, .018, .020), .45, 0, 0),
    face=((.40, .25, .175), .55, 0, 0), hair=((.030, .022, .016), .7, 0, 0), shirt=((.62, .64, .67), .8, 0, 0), panel=((.55, .75, .95), .4, 0, 8), cabin=((.95, .80, .56), .10, 0, 7), titan=((.30, .275, .25), .36, .55, 0), whirl=((.27, .275, .29), .36, .35, 6))
PALETTE = list(MATERIALS)
RES = 4096


class Model:
    def __init__(s, slug, length):
        s.slug, s.L, s.parts, s.kinds, s.rig, s.info = slug, length, [], {}, [dict(name='airframe', parent=-1, drive='', pivot=[0, 0, 0], axis=[1, 0, 0], range=0, travel=[0, 0, 0])], {}

    def part(s, name, drive, pivot, axis=(1, 0, 0), range=0., travel=(0, 0, 0), parent='airframe', mirror='mirror'):
        """a moving part. `mirror`: 'mirror' swings the left one the opposite way (doors), 'same' the same way (rudders), None makes no left one."""
        if drive == 'steer': s.part(name + '-slide', 'oleo-nose', pivot, travel=(0, 1, 0), parent=parent); parent, travel = name + '-slide', (0, 0, 0)      # the strut gives, then the wheel turns
        if drive == 'oleo': drive = 'oleo-right'                    # each main leg stands on its own ground
        ids = [r['name'] for r in s.rig]
        def put(nm, dr, pv, ax, tr, pa): s.rig.append(dict(name=nm, parent=ids.index(pa) if pa in ids else 0, drive=dr, pivot=[float(v) for v in pv], axis=[float(v) for v in ax], range=float(range), travel=[float(v) for v in tr]))
        ax = np.asarray(axis, float); ax = ax / np.linalg.norm(ax); put(name, drive, pivot, ax, travel, parent)
        if name.endswith('-right') and mirror:
            left = lambda q: q.replace('-right', '-left'); f = np.array([-1, 1, 1]); ids = [r['name'] for r in s.rig]
            put(left(name), left(drive), np.asarray(pivot) * f, ax * (-f if mirror == 'mirror' else f), np.asarray(travel) * f, left(parent))

    def add(s, part, mat, kind, t, island=None, mir=False, share=False):
        """`mir` adds the other side; `share` lets both sides use the same texels (no lettering there)"""
        if isinstance(t, Patch): t = tri(t)
        k = s.kinds.setdefault(kind, len(s.kinds) + 1); s.parts.append([part, mat, k, island, t])
        if mir: s.parts.append([part.replace('-right', '-left'), mat, k, island if share or island is None else island + '-L', mirror(t)])

    # ------------------------------------------------------------ atlas
    def pack(s, res=512, pad=2):
        """Islands placed by their real outline: masks on a coarse grid, four turns each, first free spot from the corner."""
        isl = {}
        for i, p in enumerate(s.parts):
            if p[3] is not None: isl.setdefault(p[3], []).append(i)
        box_ = {k: (np.min([s.parts[i][4].UV.min(0) for i in v], 0), np.max([s.parts[i][4].UV.max(0) for i in v], 0)) for k, v in isl.items()}
        def mask(name, cell):
            lo, hi = box_[name]; w, h = np.ceil((hi - lo) / cell).astype(int) + 1; m = np.zeros((h, w), bool)
            for i in isl[name]:
                t = s.parts[i][4]; q = t.UV[t.F]; a = np.linspace(0, 1, 9)
                for u in a:
                    for v in a[a <= 1 - u + 1e-9]: g = ((q[:, 0] * (1 - u - v) + q[:, 1] * u + q[:, 2] * v - lo) / cell).astype(int); m[g[:, 1], g[:, 0]] = True
            m = np.pad(m, pad); d = m.copy()
            for dy in range(-pad, pad + 1):
                for dx in range(-pad, pad + 1): d |= np.roll(m, (dy, dx), (0, 1))
            return d
        def place(cell):
            occ = np.zeros((res, res), bool); out = {}; masks = {k: mask(k, cell) for k in isl}
            for name in sorted(isl, key=lambda k: -masks[k].sum()):
                best = None; fo = np.fft.rfft2(occ, (2 * res, 2 * res))
                for r in range(4):
                    m = np.rot90(masks[name], r); h, w = m.shape
                    if h > res or w > res: continue
                    hit = np.fft.irfft2(fo * np.conj(np.fft.rfft2(m, (2 * res, 2 * res))), (2 * res, 2 * res))[:res - h + 1, :res - w + 1]
                    y, x = np.nonzero(hit < .5)
                    if len(y): c = np.maximum(y + h, x + w) * 4096 + y + x; i = int(np.argmin(c)); best = min(best or (1 << 60,), (int(c[i]), r, int(y[i]), int(x[i]), h, w))
                if best is None: return None
                _, r, y, x, h, w = best; occ[y:y + h, x:x + w] |= np.rot90(masks[name], r); out[name] = (r, y, x, h, w)
            return out
        lo, hi = 30., 420.                                         # texels a metre at RES
        for _ in range(9):
            mid = (lo + hi) / 2; q = place(RES / res / mid)
            if q: lo, best = mid, q
            else: hi = mid
        s.ppm = lo; cell = RES / res / lo
        for p in s.parts:
            if p[3] is None: p[4].UVN = np.full((len(p[4].V), 2), .999); continue
            r, y, x, h, w = best[p[3]]; u = (p[4].UV - box_[p[3]][0]) / cell + pad; H0, W0 = (h, w) if r % 2 == 0 else (w, h)
            u = [u, np.stack([u[:, 1], W0 - u[:, 0]], 1), np.stack([W0 - u[:, 0], H0 - u[:, 1]], 1), np.stack([H0 - u[:, 1], u[:, 0]], 1)][r]
            p[4].UVN = (u + [x, y]) / res
        return len(isl)

    # ------------------------------------------------------------ files
    def arrays(s, ao):
        """the three meshes of the game: textured skin, palette hardware, glass"""
        ids = {r['name']: i for i, r in enumerate(s.rig)}; out = {k: [[] for _ in range(6)] + [0] for k in ('skin', 'hard', 'glass')}
        for (part, mat, k, _i, t), a in zip(s.parts, ao):
            o = out[mat if mat in ('skin', 'glass') else 'hard']; n = len(t.V)
            rig = np.stack([np.full(n, ids[part]), np.full(n, PALETTE.index(mat)), np.clip(a * 255, 0, 255), np.zeros(n)], 1).astype(np.uint8)
            for q, v in zip(o, (t.V, t.N, t.UVN, rig, t.F + o[6], np.full(n, k))): q.append(v)
            o[6] += n
        return {k: dict(position=np.concatenate(o[0]).astype('<f4'), normal=np.concatenate(o[1]).astype('<f4'), uv=np.concatenate(o[2]).astype('<f4'), rig=np.concatenate(o[3]), index=np.concatenate(o[4]).astype('<u4')) for k, o in out.items()}

    def write(s, out, ao):
        sk = [(p, a) for p, a in zip(s.parts, ao) if p[1] == 'skin']; off = np.cumsum([0] + [len(p[4].V) for p, _ in sk]); ids = {r['name']: i for i, r in enumerate(s.rig)}
        cat = lambda f: np.concatenate([f(p, a, o) for (p, a), o in zip(sk, off)])
        np.savez(os.path.join(out, 'skin.npz'), V=cat(lambda p, a, o: p[4].V).astype('f4'), N=cat(lambda p, a, o: p[4].N).astype('f4'), UV=cat(lambda p, a, o: p[4].UVN).astype('f4'), LOC=cat(lambda p, a, o: p[4].LOC).astype('f4'),
                 K=cat(lambda p, a, o: np.full(len(p[4].V), p[2], 'i4')), PART=cat(lambda p, a, o: np.full(len(p[4].V), ids[p[0]], 'i4')), AO=cat(lambda p, a, o: a).astype('f4'), F=cat(lambda p, a, o: p[4].F + o).astype('i4'))
        raw, blob, at = {}, [], 0
        for k, m in s.arrays(ao).items():
            raw[k] = {}
            for n, a in m.items(): b = a.tobytes(); b += bytes(-len(b) % 4); raw[k][n] = [at, a.dtype.str, list(a.shape)]; blob.append(b); at += len(b)
        open(os.path.join(out, 'raw.bin'), 'wb').write(b''.join(blob))
        pal = [[*MATERIALS[m][0], *(*MATERIALS[m][1:], 0)[:4]] for m in PALETTE]
        json.dump(dict(slug=s.slug, length=s.L, ppm=s.ppm, kinds=s.kinds, palette=pal, parts=s.rig, meshes=raw, **s.info), open(os.path.join(out, 'model.json'), 'w'), indent=1)
