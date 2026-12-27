"""near.py <fleet.json> <out dir> [ids] : the airliner off one's own wing, for the camera sixty metres away and nearer.

The same shape as traffic.py builds, on a finer net, and what one only sees from there: a flight deck behind real panes with two pilots who
turn their heads and wave, probes, aerials, drain masts, wicks, strakes on the cowls, wipers. pack-traffic.mjs writes it as near/<id>.bin,
fetched when the first of its kind comes close; lib/fly/finish/aircraft/near.js shows it."""
import json, os, sys, time
import numpy as np
import traffic
from traffic import *
from fighter import antennas
from parts import wicks
from body import windscreen

SHEET = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../lib/fly/finish/aircraft/near/sheet.json')))
SLOTS = 30
INK = 17
INKS = ['cockpit', 'panel', 'face', 'hair', 'shirt', 'dark', 'seat', 'black', 'primer', 'steel', 'hot', 'petal', 'titan', 'blade', 'duct', 'rail', 'hose', 'chrome']
traffic.NEAR = sys.modules[__name__]
traffic.DRIVER.update(head=6, arm=7)
traffic.PID.update({'head-left': 26, 'head-right': 27, 'arm-left': 28, 'arm-right': 29})
HUMP = {'b747': ((3.3, 8.3, 2.12, .10), ((.54, 3.52, 5.85), (-.54, 3.52, 5.85)))}
DOME = {'a320': .56, 'b737': .60, 'a330': .60, 'a350': .62, 'b777': .60, 'b787': .60, 'b757': .55, 'b767': .56, 'a220': .55, 'ejet': .50}      # where on the back the aerial for the cabin's network sits
ROOT_LAMPS = {'b737', 'b757', 'b767', 'b777', 'b787', 'b747', 'md80', 'md11'}                                                                    # landing lamps behind glass in the root of the wing


def fuselage(M, f):
    F, L, zc, N, hh, hw = f['fus'], f['length'], M.info['zc'], f['fus']['nose'], f['fus']['h'] / 2, f['fus']['w'] / 2; half, top, bot, mid, hump = tables(f); q2 = lambda s: 0 * np.asarray(s, float) + 2.03; ql = lambda s: 0 * np.asarray(s, float) + (2.0 if not hump else 2.2)
    body = Body(zc, half, top, bot, mid, q2, ql)
    if hump: import leviathan; body = leviathan.BODY
    plug = f.get('plug') or dict(fwd=N + .5, aft=L - F['tail'] - .5); T = L - F['tail']
    st = np.unique(np.concatenate([.01 + (N - .01) * np.linspace(0, 1, 76) ** 1.3, np.linspace(N, T, 22), np.linspace(T, L - .02, 44), [plug['fwd'] - .02, plug['fwd'] + .02, plug['aft'] - .02, plug['aft'] + .02]] + ([np.linspace(hump['to'] - 1, hump['to'] + hump['fair'] + 1, 24)] if hump else [])))
    t = tri(body.patch('body', st, 145, crowd=.5, tip=True)); sm = f['id'] in SMOOTH; u0, u1 = (.28, .52) if sm else (.305, .455)
    yb, yt = float(top(u0 * N)) + .035 * hh, float(top(u1 * N)) - .055 * hh; sc = (u1 + (.10 if sm else .06)) * N + .52 * hw; h = yt - yb
    if hump: panes, sc, (room, crew_at) = leviathan.PANES, 6.9, HUMP[f['id']]
    else:                                                          # the panes stand where traffic.py paints them black, so nothing moves when this model takes over
        quads = ((1.2, 31, 0, .0, 0, .01), (33, 62, .0, .10, .01, .10)) if sm else ((1.2, 27, 0, .0, 0, .0), (28.6, 55, .0, .03, .0, .05), (56.8, 78, .03, .14, .05, .22))
        panes = [(a0, a1, yb + b0 * h, yb + b1 * h, yt - t0 * h, yt - t1 * h) for a0, a1, b0, b1, t0, t1 in quads]; k = min(1., hh / 2); x = max(.36, .27 * hw); eye = yb + .62 * h; s = u1 * N + .46 * k; room = (u0 * N * .82, s + .95, eye - 1.10 * k, .05 + .02 * hh); crew_at = ((x, eye, s), (-x, eye, s))
    first = len(M.out); t = windscreen(M, t, body, panes, sc, room, crew_at, .014)
    for x, y, s in crew_at:                                        # heads that turn, and an arm that is only there while it waves
        g = np.sign(x); side = 'right' if g > 0 else 'left'; z = s - zc; M.part(f'head-{side}', 'head', (x, y - .10, z + .01), (0, 1, 0), 1., mirror=None); e = np.array([x + g * .27, y - .34, z - .16]); M.part(f'arm-{side}', 'arm', e, (.15 * g, 0, 1), 1., mirror=None)
        for i in range(first, len(M.out)):
            p, zn, kd, bit, tt = M.out[i]
            if kd == 'crew' and len(tt.V) and np.abs(tt.V - [x, y, z]).max() < .175: M.out[i] = (f'head-{side}', zn, kd, bit, tt)
        a = f'arm-{side}'; M.add(a, 'shirt', 'crew', tube([[x + g * .20, y - .26, z + .03], e], [.056, .048], 10)); M.add(a, 'shirt', 'crew', tube([e, e + [g * .015, .16, -.05]], [.046, .040], 10)); M.add(a, 'face', 'crew', tube([e + [g * .015, .15, -.047], e + [g * .02, .27, -.075]], [.031, .026], 8)); M.add(a, 'face', 'crew', ball(e + [g * .02, .345, -.085], (.046, .078, .020), 12)); M.add(a, 'face', 'crew', ball(e + [-g * .035, .315, -.085], (.018, .042, .014), 8))
    M.add('airframe', 'skin', 'body', t); M.add('airframe', 'steel', 'cap', cap(np.concatenate([body.ring(L - .021)[::40], np.full((30, 1), L - .021 - zc)], 1), (0, 0, 1)))
    M.info.update(nose=dict(u0=u0 * N, u1=u1 * N, yb=yb, yt=yt, crew=[list(map(float, c)) for c in crew_at], room=[float(v) for v in room], panes=[[float(v) for v in p] for p in panes], sc=float(sc)))
    return body


def plate(P, d):
    """a thin fin: a quad grid seen from both sides"""
    return [orient(Patch('fin', np.asarray(P, float) + np.asarray(d) * g, loc=np.full(np.shape(P), .65)), np.asarray(d) * g) for g in (1, -1)]


def extras(M, f, body, IN, OUT):
    zc, L, N, hh, hw, a, La = M.info['zc'], f['length'], f['fus']['nose'], f['fus']['h'] / 2, f['fus']['w'] / 2, 'airframe', f['layout']; Z = lambda s: s - zc; q = lambda fn, s: float(np.asarray(fn(np.array(float(s))))); k = min(1.15, max(.6, hh / 2)); jet_ = L > 24
    top, bot = (lambda x, s: q(body.top, s)), (lambda x, s: q(body.bot, s)); big = f['id'] not in ('business',)
    antennas(M, zc, top, bot, [(.215 * L, .30 * k, False), (.40 * L, .24 * k, False), (.69 * L, .30 * k, False), (.255 * L, .30 * k, True), (.745 * L, .26 * k, True)][:5 if big else 3], mat='skin', chord=.34 * k)
    if f['id'] in DOME: s = np.linspace(-1.75, 1.95, 40); u = (s + 1.75) / 3.7; m = np.sin(PI * np.clip(u, 0, 1) ** .72) ** .62; c = DOME[f['id']] * L; M.add(a, 'skin', 'crown', body_loft(c + s, zc, s * 0, s * 0 + hh - .10, .02 + .62 * m, .02 + .33 * m, s * 0 + 2.3, 41))
    for x, s, w in ((.30, .60 * L, .10), (-.30, .74 * L, .08)): y = bot(x, s) + .03; M.add(a, 'steel', 'mast', orient(tube([[x, y, Z(s)], [x, y - .16 * k, Z(s + .06)], [x, y - .20 * k, Z(s + .20)]], [.035 * k, .030 * k, .024 * k], 8)))
    # probes and vanes beside the nose, the wipers at rest on the panes
    half = lambda y, s: float(body.x_side(np.array(y), s)); n = M.info['nose']
    for s, y in ((.40 * N, -.16 * hh), (.44 * N, -.30 * hh)) if jet_ else ((.36 * N, -.12 * hh),):
        x = half(y, s); [M.add(a, 'steel', 'probe', tube([[g * (x - .02), y, Z(s)], [g * (x + .085 * k), y - .015, Z(s + .01)], [g * (x + .12 * k), y - .018, Z(s - .05)], [g * (x + .12 * k), y - .018, Z(s - .21 * k)]], [.020 * k, .016 * k, .015 * k, .009 * k], 8)) for g in (1, -1)]
    s, y = .60 * N, -.12 * hh; x = half(y, s); [M.add(a, 'steel', 'probe', p) for g in (1, -1) for p in plate([[[g * (x + d), y + e * (1 - .3 * d / .1), Z(s) + z] for z in (-.05 * k, 0, .06 * k)] for d, e in ((-.01, 0), (.05, .004), (.10 * k, .0))], (0, .006, 0))]
    p0 = n['panes'][0]; sc = n['sc']
    for g in (1, -1):
        pts = []
        for w in np.linspace(.10, .80, 7):                        # a thin arm along the lower edge of the front pane
            az = np.radians(p0[0] + (p0[1] - p0[0]) * w); y = p0[2] + (p0[3] - p0[2]) * w + .05 + .10 * w; lo, hi = 0., 12.
            for _ in range(26): r = (lo + hi) / 2; s = sc - r * math.cos(az); lo, hi = (r, hi) if s > .05 and r * math.sin(az) < half(y, s) and y < q(body.top, s) else (lo, r)
            pts.append([g * lo * math.sin(az), y, Z(sc - lo * math.cos(az)) - .012])
        M.add(a, 'black', 'wiper', tube(pts, [.010] * 6 + [.007], 6))
    k0 = len(M.out); wicks(M, OUT, a, (.66, .74, .82, .90, .97), .22 * k, .007); M.out[k0:] = [(p, zn, 'track', bit, t) for p, zn, _, bit, t in M.out[k0:]]; T = La['fin']; H = La['stab']; b = H['span'] / 2
    FIN = Foil((0, T['rootY'] - .25, T['le'] - .25 * T['sweep']), (0, T['topY'], T['tipLE']), T['root'] + .1, T['tip'], .115, .10, (1, 0, 0), crop=(.955, .40)); wicks(M, FIN, a, (.55, .72, .88), .20 * k, .007, mir=False)
    if not f['tail'].get('alt'): STAB = Foil((0, H['y'], H['le']), (b, H['y'] + b * H['dihedral'], H['le'] + b * H['sweep']), H['root'], H['tip'], .10, .085, (0, 1, 0), crop=(.955, .38)); wicks(M, STAB, a, (.60, .76, .90), .20 * k, .007)
    for e in La['engines']:                                       # a strake on the inner shoulder of a big cowl keeps the flow on the wing behind it
        if e.get('side') != 1 or e.get('propD') or e.get('mount') != 'wing' or e['style'] == 'long': continue
        M.bit = int(e.get('variant') or 0); r, c = .985 * e['d'] / 2, math.radians(128); d = np.array([math.cos(c), math.sin(c), 0]); ln = e['len']; o = np.array([e['x'], e['y'], e['z'] - ln / 2]); t_ = np.array([-d[1], d[0], 0])
        for p in plate([[o + d * (r * (1 - .02 * u) + h * .30 * k * math.sin(PI * min(1, u * 1.15 + .08)) ** .8) + [0, 0, ln * (.20 + .24 * u + .03 * h)] for h in (-.1, .5, 1)] for u in np.linspace(0, .92, 9)], t_ * .010): M.add(a, 'skin', 'nacelle', p, None, True)
        M.bit = 0
    for n_, m in (('beaconTop', 1), ('beaconBottom', -1)):
        c = La['anchors'].get(n_)
        if c: y = (top if m > 0 else bot)(0, c['z'] + zc); M.add(a, 'lampred', 'beacon', orient(lathe([(0, .085 * k), (.05 * k * m, .080 * k), (.085 * k * m, .055 * k), (.10 * k * m, .004)], (0, y - .012 * m, c['z']), 'y', 18), (0, m, 0)))
    if f['id'] in ROOT_LAMPS:
        for w in (.05, .085): c = IN.point(np.array(w + La['rootX'] / IN.t[0]), np.array(.004), 0); M.add(a, 'lampwhite', 'lamp', ball((c[0], c[1], c[2] + .02), (.13 * k, .075 * k, .06 * k), 14), None, True)


def corner(name, u, v):
    """0..1 on a tile of the painter's sheet (near/sheet.json, brush.js) as a place on the whole sheet"""
    x, y, w, h = SHEET['tiles'][name]; e = SHEET['edge']; g = 0 if name == 'hull' else e; return np.stack([(x + g + np.clip(u, 0, 1) * (w - 2 * g)) / SHEET['wide'], (y + e + np.clip(v, 0, 1) * (h - 2 * e)) / SHEET['high']], 1)


def round_(t, v):
    """v runs round a closed body: where a triangle crosses the seam its points on the far side are taken twice"""
    v = v % 1; W = v[t.F]; far = (W > .5) & (np.ptp(W, axis=1) > .5)[:, None]; near = (W <= .5) & (np.ptp(W, axis=1) > .5)[:, None]
    if not far.any(): return v
    idx = np.unique(t.F[near]); to = np.arange(len(v)); to[idx] = len(v) + np.arange(len(idx)); t.F = np.where(near, to[t.F], t.F)
    for k in ('V', 'N', 'UV', 'LOC'): a = getattr(t, k); setattr(t, k, np.concatenate([a, a[idx]]))
    return np.concatenate([v, v[idx] + 1])


def place(f, M, zone, kind, t):
    """where on the sheet the painter (near/coat.js) finds this piece; the hull's station is added in the game, because it knows how long this one is"""
    La, W, zc = f['layout'], f['wingAt'], M.info['zc']; V, N, L = t.V, t.N, t.LOC; side = np.where(L[:, 2] > 0, 1, 0); span = lambda a: (a - a.min()) / max(np.ptp(a), .01); pick = lambda k, a, b: np.where(k[:, None] > 0, a, b)
    if zone == INK: return L[:, :2]
    if kind == 'body':
        half, top, bot, mid, _ = tables(f); s = V[:, 2] + zc; m = np.asarray(mid(s)); up = V[:, 1] > m; b = np.where(up, np.asarray(top(s)) - m, m - np.asarray(bot(s))); a = np.arctan2(V[:, 0] / np.maximum(np.asarray(half(s)), 1e-3), -(V[:, 1] - m) / np.maximum(b, 1e-3)) / (2 * PI) % 1
        tip = np.asarray(half(s)) < .05; a = np.where(tip, .5 + L[:, 2] / max(np.abs(L[:, 2]).max() * 2, 1e-3) if len(L) else a, a); a = np.where((a < .02) & (L[:, 2] > .5), 1., np.where((a > .98) & (L[:, 2] < -.5), 0., a)); v = a if np.ptp(a[t.F], axis=1).max() < .5 else round_(t, a); return corner('hull', v * 0, v)
    if zone == 1: x0 = .8 * W[0]['x']; u = (np.abs(V[:, 0]) - x0) / (La['semi'] - x0); return pick(side, corner('wing-up', u, L[:, 0]), corner('wing-low', u, L[:, 0]))
    if kind == 'winglet': return pick(side, corner('tip-in', L[:, 0], L[:, 1]), corner('tip-out', L[:, 0], L[:, 1]))
    if zone == 2: return pick(np.where(np.abs(L[:, 2]) == 1, L[:, 2], 1.) > 0, corner('fin-right', L[:, 0], L[:, 1]), corner('fin-left', L[:, 0], L[:, 1]))
    if zone == 16: u = np.abs(V[:, 0]) / (La['stab']['span'] / 2); return pick(side, corner('stab-up', u, L[:, 0]), corner('stab-low', u, L[:, 0]))
    if kind == 'nacelle': x = V[:, 0]; c = (x.min() + x.max()) / 2; y = V[:, 1]; u = span(V[:, 2]); a = np.arctan2(x - c, -(y - (y.min() + y.max()) / 2)) / (2 * PI); v = round_(t, a); return corner('nacelle', span(t.V[:, 2]), v)
    if kind == 'belly': hw, hh = f['fus']['w'] / 2, f['fus']['h'] / 2; s0, s1 = belly_range(f); v = round_(t, np.arctan2(V[:, 0] / hw, -(V[:, 1] + .66 * hh) / (.42 * hh)) / (2 * PI)); return corner('belly', (t.V[:, 2] + zc - s0) / (s1 - s0), v)
    if kind == 'fillet': s0, s1 = belly_range(f); return corner('belly', (V[:, 2] + zc - s0) / (s1 - s0), .5 + np.sign(V[:, 0]) * .08 * span(np.abs(V[:, 0])))
    if kind == 'pylon': return corner('pylon', span(V[:, 2]), span(V[:, 1]))
    if kind == 'track': return corner('track', span(V[:, 2]), .5 + L[:, 2] / max(2 * np.abs(L[:, 2]).max(), .01))
    return corner('plain', span(V[:, 2]) * min(1, np.ptp(V[:, 2])), span(V[:, 1]) * min(1, np.ptp(V[:, 1])))


def belly_range(f): r = f['wingAt'][0]; le = r['le'] + f['length'] / 2; return le - .28 * r['chord'], le + 1.32 * r['chord']


def coat(f):
    """what the painter must know of the shape"""
    La, T, H = f['layout'], f['layout']['fin'], f['layout']['stab']; half, top, bot, mid, _ = tables(f); N, L, tail = f['fus']['nose'], f['length'], f['fus']['tail']
    s = np.concatenate([np.linspace(0, N, 33), np.linspace(N, L - tail, 3)[1:], np.linspace(L - tail, L, 25)[1:]]); r = lambda a: np.asarray(a).round(4).tolist(); high = T['topY'] - T['rootY'] + .25
    return dict(body=dict(s=r(s), half=r(half(s)), top=r(top(s)), bot=r(bot(s)), mid=r(mid(s))), wing=[r([p['x'], p['le'], p['chord']]) for p in f['wingAt']], semi=La['semi'], belly=r(belly_range(f)), dome=DOME.get(f['id']), fin=dict(root=T['root'] + .1, tip=T['tip'], high=high, sweep=(T['tipLE'] - T['le'] + .25 * T['sweep']) / high, z=T['le'] - .25 * T['sweep'], y=T['rootY'] - .25), stab=dict(root=H['root'], tip=H['tip'], semi=H['span'] / 2))


def finish(f, M, V, N, PART, FLEX, UV, F, parts):
    """one net for what is solid, one for the panes; how open every point stands, the flight deck counted on a finer grid of its own"""
    kinds = [o[2] for o in M.out if len(o[4].F)]; mark = lambda *k: np.concatenate([np.full(len(v), q in k) for v, q in zip(V, kinds)]); pane, room = mark('glass'), mark('tub', 'crew')
    V, N, PART, FLEX, UV, F = np.concatenate(V), unit(np.concatenate(N)), np.concatenate(PART), np.concatenate(FLEX), np.concatenate(UV), np.concatenate(F); drv = np.array(parts['A'])[PART[:, 1].astype(int), 3]; hide = np.isin(drv, (1, 3, 7)) | pane; bits = PART[:, 2].astype(int); base = f['variants'].get('base', 0); dark = np.full(len(V), .25)
    for mask, who in ((base, (bits == 0) | (bits & base > 0)), (~base, (bits > 0) & (bits & base == 0))):
        if who.any(): q = shade(V, N, F, hide | ((bits > 0) & (bits & mask == 0)), 20, 900); dark[who] = q[who]
    zone = PART[:, 0]; ink = np.where(zone == INK, np.round(UV[:, 0] * 63), -1); dark = np.minimum(dark, np.where(np.isin(zone, (0, 1, 2, 15, 16)), .5, np.where(np.isin(ink, (INKS.index('duct'), INKS.index('blade'))), .72, .94))); end = V[room, 2].max() + .4; near = (V[:, 2] < end) & (V[:, 1] > V[room, 1].min() - .3) & ~hide; keep = near[F].all(1); idx = np.unique(F[keep]); to = np.full(len(V), -1); to[idx] = np.arange(len(idx))
    q = shade(V[idx], N[idx], to[F[keep]], np.zeros(len(idx), bool), 34, 720); inside = room[idx]; dark[idx[inside]] = np.clip(q[inside], .0, .985); dark[room & (drv == 7)] = .55
    solid = ~pane[F].any(1); arrays = {}
    for name, faces in (('', F[solid]), ('glass_', F[~solid])):
        idx = np.unique(faces); to[:] = -1; to[idx] = np.arange(len(idx)); g = dict(position=V[idx].astype('<f4'), normal=N[idx].astype('<f4'), index=to[faces].astype('<u4'))
        if not name: g.update(part=PART[idx].astype('<i2'), flex=FLEX[idx].astype('<f4'), uv=np.nan_to_num(UV[idx]).astype('<f4'), shade=dark[idx].astype('<f4'))
        arrays.update({name + k: v for k, v in g.items()})
    M.info['nose'].pop('panes'); return arrays, dict(parts, nose=M.info['nose'])


if __name__ == '__main__':
    fleet = json.load(open(sys.argv[1])); out = sys.argv[2]; want = sys.argv[3:]; os.makedirs(out, exist_ok=True)
    for f in fleet:
        if f['id'] not in want: continue
        t0 = time.time(); m, parts = traffic.build(f); nose = parts.pop('nose'); blob, at, head = [], 0, {}
        for k, a in m.items(): b = a.tobytes(); b += bytes(-len(b) % 4); head[k] = [at, a.dtype.str, list(a.shape)]; blob.append(b); at += len(b)
        open(os.path.join(out, f['id'] + '.bin'), 'wb').write(b''.join(blob)); json.dump(dict(id=f['id'], near=True, length=f['length'], arrays=head, parts=parts, nose=nose, coat=coat(f)), open(os.path.join(out, f['id'] + '.json'), 'w')); print(f"{f['id']}: {len(m['index'])} triangles, {len(m['glass_index'])} of glass, {time.time() - t0:.1f}s", flush=True)
