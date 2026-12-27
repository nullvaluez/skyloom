"""traffic.py <fleet.json> <out dir> [ids] : the jets one meets in the air, built with the heroes' kit from the game's own family table.

fleet.json is lib/fly/fleet-types.js with its derived layout (tools/fleet-dump.mjs), so lights, wheels, smoke and contrails stay where the game
expects them. A family becomes one raw file with what the traffic shader reads: position, normal, (paint zone, moving part, variant bit, body
section), upward bend, surface coordinates (chord, span), shade; and its table of moving parts. pack-traffic.mjs makes the levels."""
import json, math, os, sys, time
import numpy as np
from liner import *
from peek import unit, zbuffer

ZONE = dict(BODY=0, WING=1, FIN=2, NACELLE=3, METAL=4, DARK=5, GLASS=6, GEAR=7, TIRE=8, HUB=9, LENS_R=10, LENS_G=11, LENS_W=12, PROP=13, ACCENT=14, FAIRING=15, STAB=16)
BY_KIND = dict(body='BODY', belly='FAIRING', fillet='FAIRING', track='FAIRING', pylon='FAIRING', nacelle='NACELLE', fin='FIN', dorsal='FIN', winglet='FIN', stab='STAB', wing='WING', wingtip='WING', spinner='ACCENT', crown='BODY', strut='FAIRING', leg='FAIRING', spat='FAIRING')
BY_MAT = dict(glass='GLASS', metal='METAL', lip='METAL', steel='METAL', titan='METAL', petal='METAL', chrome='METAL', blade='HUB', wheel='HUB', black='PROP', yellow='ACCENT', gear='GEAR', strip='GEAR', door='GEAR', tyre='TIRE', rubber='TIRE', lampred='LENS_R', lampgreen='LENS_G', lampwhite='LENS_W')
DRIVER = dict(gear=1, flap=2, spoiler=3, fan=4, prop=4, rotor=4, slat=5)
PID = {'gear-nose': 1, 'gear-main-left': 2, 'gear-main-right': 3, 'gear-body-left': 4, 'gear-body-right': 5, 'gear-center': 6, 'flap-in-left': 7, 'flap-out-left': 8, 'flap-in-right': 9, 'flap-out-right': 10, 'slat-left': 11, 'slat-right': 12, 'spoiler-left': 13, 'spoiler-right': 14, 'flap-right': 9, 'flap-left': 7, 'gear-fore-left': 2, 'gear-fore-right': 3, 'gear-aft-left': 4, 'gear-aft-right': 5, 'prop': 15, 'rotor': 23, 'tail-rotor': 24}
SMOOTH = ('a350', 'b787', 'a220')                                     # one line from the nose to the roof; the others break at the windscreen
SLOTS = 26
NEAR = None                                                          # near.py sets itself here: the model for sixty metres takes the same way through this file


class Air:
    """takes the parts of the kit as model.Model does, and sorts them into zones, moving parts and body sections"""
    def __init__(s, f): s.f, s.info, s.rig, s.out, s.bit = f, dict(zc=f['length'] / 2), [], [], 0

    def part(s, name, drive, pivot, axis=(1, 0, 0), range=0., travel=(0, 0, 0), parent='airframe', mirror='mirror'):
        ax = np.asarray(axis, float) / np.linalg.norm(axis); s.rig.append(dict(name=name, drive=drive.split('-')[0], pivot=np.asarray(pivot, float), axis=ax, range=range, travel=np.asarray(travel, float), parent=parent))
        if name.endswith('-right') and mirror: q = np.array([-1, 1, 1]); s.rig.append(dict(name=name[:-5] + 'left', drive=drive.split('-')[0], pivot=s.rig[-1]['pivot'] * q, axis=ax * (-q if mirror == 'mirror' else q), range=range, travel=s.rig[-1]['travel'] * q, parent=parent.replace('-right', '-left')))

    def add(s, part, mat, kind, t, island=None, mir=False, share=False):
        if mat == 'whirl': return                                  # the blur of a hero's fan
        t = tri(t) if isinstance(t, Patch) else t; k = kind.split('-')[0]; end = mat == 'primer' and kind.endswith('-tip'); zone = BY_KIND.get(k, 'BODY') if mat == 'skin' or end else BY_MAT.get(mat, 'DARK')
        if NEAR and k in ('crown', 'antenna', 'hump'): zone = 'FAIRING'
        if NEAR and not end and mat in NEAR.INKS: zone = NEAR.INK; t.LOC = np.full((len(t.V), 3), NEAR.INKS.index(mat) / 63.)      # what stands behind the panes has colours of its own
        if end: t.LOC = np.full((len(t.V), 3), .65)                 # the cap of a wing is painted as the wing behind its tanks
        for p, q in ((part, t),) + (((part.replace('-right', '-left'), mirror(t)),) if mir else ()): s.out.append((p, ZONE.get(zone, zone), k, s.bit, q))

    def slot(s, name):
        """the number of the moving part a rig part rides on"""
        for r in s.rig:
            if r['name'] == name:
                if r['drive'] in DRIVER and name in PID: return PID[name]
                return s.slot(r['parent'])
        return PID.get(name, 0)


def tables(f):
    """half width, top, bottom and widest line along the stations"""
    F, L, hw, hh, N = f['fus'], f['length'], f['fus']['w'] / 2, f['fus']['h'] / 2, f['fus']['nose']; T, n = L - F['tail'], F.get('noseTip', 0); e, r = F.get('tailTip', .4) * hh, F['tailR']; top_r = F.get('hump')
    if f['id'] in SMOOTH: u = [0, .033, .11, .22, .34, .45, .56, .69, .86, 1]; a = [.02, .19, .385, .575, .73, .83, .90, .955, .99, 1]; t = [n, n + .15, n + .32, n + .50, .44, .61, .755, .87, .965, 1]; b = [n - .03, n - .19, n - .345, -.70, -.81, -.885, -.935, -.97, -.995, -1]
    else: u = [0, .035, .12, .22, .30, .38, .46, .60, .78, 1]; a = [.02, .20, .42, .60, .705, .785, .845, .925, .985, 1]; t = [n, n + .17, n + .36, n + .51, n + .61, .60, .80, .915, .98, 1]; b = [n - .03, n - .20, n - .38, -.71, -.80, -.865, -.91, -.96, -.99, -1]; k = 1. if f.get('cockpit') == 'airbus' else .5; more = lambda q, w: [v + k * d for v, d in zip(q, w + [0] * 9)]; a, t, b = more(a, [0, .05, .04, .03, .015]), more(t, [0, .045, .035, .015]), more(b, [0, -.045, -.035, -.02, -.01]); ball = lambda q: [q[0], q[0] + .54 * (q[1] - q[0])] + q[1:]; u, a, t, b = [0, .010] + u[1:], ball(a), ball(t), ball(b)      # a radome is a ball and not a bullet, an Airbus's most of all
    s = [q * N for q in u]; v = [0, .25, .5, .75, 1]; tail = [T + F['tail'] * q for q in v[1:]]; tip = r * (.25 if F.get('blade') else 1)
    half = Prof(s + [T] + tail, [q * hw for q in a] + [hw] + [hw + (tip - hw) * q ** 1.42 for q in v[1:]], sigma=.05 * N, tip=.18 * N)
    top = Prof(s + [T] + tail, [q * hh for q in t] + [hh] + [hh + (e + r - hh) * q ** 1.9 for q in v[1:]], sigma=(.05 if f['id'] in SMOOTH else .022) * N, tip=.12 * N)
    bot = Prof(s + [T] + tail, [q * hh for q in b] + [-hh] + [-hh + (e - r + hh) * (q ** 1.18 * .96 + .04 * q) for q in v[1:]], sigma=.06 * N, tip=.18 * N)
    mid = lambda q: (np.asarray(top(q)) + np.asarray(bot(q))) / 2 * np.where(np.asarray(q) < N, 1 - sstep(.55 * N, N, np.asarray(q, float)), sstep(T, T + .4 * F['tail'], np.asarray(q, float)))
    return half, top, bot, mid, top_r


def fuselage(M, f):
    F, L, zc, N, hh, hw = f['fus'], f['length'], M.info['zc'], f['fus']['nose'], f['fus']['h'] / 2, f['fus']['w'] / 2; half, top, bot, mid, hump = tables(f); q2 = lambda s: 0 * np.asarray(s, float) + 2.03; ql = lambda s: 0 * np.asarray(s, float) + (2.0 if not hump else 2.2)
    body = Body(zc, half, top, bot, mid, q2, ql)
    if hump: import leviathan; body = leviathan.BODY                 # the hero's own 747
    plug = f.get('plug') or dict(fwd=N + .5, aft=L - F['tail'] - .5); T = L - F['tail']
    st = np.unique(np.concatenate([.01 + (N - .01) * np.linspace(0, 1, 42) ** 1.3, np.linspace(N, T, 14), np.linspace(T, L - .02, 30), [plug['fwd'] - .02, plug['fwd'] + .02, plug['aft'] - .02, plug['aft'] + .02]] + ([np.linspace(hump['to'] - 1, hump['to'] + hump['fair'] + 1, 16)] if hump else [])))
    t = tri(body.patch('body', st, 97, crowd=.5, tip=True)); s_ = lambda V: V[:, 2] + zc; sm = f['id'] in SMOOTH; u0, u1 = (.28, .52) if sm else (.305, .455)
    yb, yt = float(top(u0 * N)) + .035 * hh, float(top(u1 * N)) - .055 * hh; sc = (u1 + (.10 if sm else .06)) * N + .52 * hw; az = lambda V: np.degrees(np.arctan2(np.abs(V[:, 0]), sc - zc - V[:, 2]))
    quads = ((1.2, 31, 0, .0, 0, .01), (33, 62, .0, .10, .01, .10)) if sm else ((1.2, 27, 0, .0, 0, .0), (28.6, 55, .0, .03, .0, .05), (56.8, 78, .03, .14, .05, .22))
    if hump: yb, yt, sc = 0., 1., 6.9; quads = [(a0, a1, b0, b1, 1 - t0, 1 - t1) for a0, a1, b0, b1, t0, t1 in leviathan.PANES]
    for a0, a1, b0, b1, t0, t1 in quads:
        h = yt - yb; at = lambda V, p, q: p + (q - p) * (az(V) - a0) / (a1 - a0)
        for sg in (1, -1): g, t = cut_convex(t, [lambda l, V: V[:, 0] * sg, lambda l, V: az(V) - a0, lambda l, V: a1 - az(V), lambda l, V: V[:, 1] - yb - at(V, b0, b1) * h, lambda l, V: yt - at(V, t0, t1) * h - V[:, 1], lambda l, V: 1.1 * N - s_(V)]); M.add('airframe', 'glass', 'pane', plain(g.V - g.N * .03, g.F, g.N)); M.add('airframe', 'rail', 'pane', walls(g, .06, -1))
    M.add('airframe', 'skin', 'body', t); M.add('airframe', 'steel', 'cap', cap(np.concatenate([body.ring(L - .021)[::40], np.full((30, 1), L - .021 - zc)], 1), (0, 0, 1))); return body


def lifting(M, f, body):
    W, La, zc = f['wing'], f['layout'], M.info['zc']; r, k, e = f['wingAt']; sl = lambda p: (p['x'], p['y'], p['le']); tc = lambda p: p['thick'] / p['chord']; semi = e['x']; a = 'airframe'
    # the table's wing starts at the wall of the body: carry it on to the middle
    g = r['x'] / (k['x'] - r['x']); mid = lambda n: r[n] - (k[n] - r[n]) * g; c0 = mid('chord'); IN = Foil((0, mid('y'), mid('le')), sl(k), c0, k['chord'], min(tc(r) * 1.02, .15), tc(k), (0, 1, 0), half=SECTION, camber=.012); OUT = Foil(sl(k), sl(e), k['chord'], e['chord'], tc(k), tc(e), (0, 1, 0), half=SECTION, camber=.012)
    w0 = r['x'] / k['x']; h = .73; cut = lambda n, dr, fo, p, q, c, ang, tr=(0, 0, 0): M.part(n, dr, *hinge(fo, p, q, c), ang, tr); slats = W.get('slats') is not False; j = lambda fo, w, c: c / float(fo.chord(np.array(w)))
    cut('flap-in-right', 'flap', IN, w0 + .03, .97, h, 32 * D2R, (0, -.05, .10 * k['chord'])); cut('flap-out-right', 'flap', OUT, .02, .60, h, 32 * D2R, (0, -.04, .08 * k['chord'])); cut('slat-right', 'slat', OUT, .02, .95, .13, -20 * D2R, (0, -.02 * k['chord'], -.05 * k['chord']))
    s = lambda *q, **o: surface(M, q[0], 'wing', *q[1:], cap=False, **o)
    s(IN, a, w0 - .10, w0 + .03, 0, 1, 4, 26); s(IN, a, w0 + .03, 1, 0, h - GAP, 8, 24); s(IN, a, .97, 1, h - GAP, 1, 2, 8); s(IN, 'flap-in-right', w0 + .03, .97, h + GAP, 1, 7, 10)
    s(OUT, a, 0, .02, 0, h - GAP, 2, 24); s(OUT, a, .02, .95, .13 + GAP, h - GAP, 12, 20); s(OUT, a, .95, 1, 0, h - GAP, 2, 24); s(OUT, 'slat-right', .02, .95, 0, .13 - GAP, 12, 10); s(OUT, 'flap-out-right', .02, .60, h + GAP, 1, 8, 10); s(OUT, a, .60, 1, h - GAP, 1, 6, 10); s(OUT, a, 0, .02, h - GAP, 1, 2, 8)
    q, c = np.linspace(.05, .56, 8), np.linspace(.60, .715, 4); up = OUT.point(q[:, None], c[None], 1); cut('spoiler-right', 'spoiler', OUT, .05, .56, .60, -48 * D2R); [M.add('spoiler-right', 'skin', 'wing', orient(Patch('sp', up + [0, y, 0], loc=np.stack([np.broadcast_to(c, (8, 4)), np.broadcast_to(q[:, None], (8, 4)), np.ones((8, 4))], -1)), (0, d, 0)), None, True) for y, d in ((.045, 1), (.015, -1))]
    le, ch = r['le'] + zc, r['chord']; st = np.linspace(le - .28 * ch, le + 1.32 * ch, 30); u = np.linspace(0, 1, 30); m = np.sin(np.clip(u, 0, 1) ** .9 * PI) ** .5; hw, hh = f['fus']['w'] / 2, f['fus']['h'] / 2
    if W['mount'] == 'high':                                       # the wing lies on the roof, under a long fairing
        yw = mid('y'); M.add(a, 'skin', 'belly', body_loft(st, zc, st * 0, st * 0 + min(yw - .02 * ch, .98 * hh), hw * (.20 + .60 * m), (hh * 1.02 - .80 * hh) * (.05 + .95 * m) + .16 * ch * .16 * m, 2.3 + .6 * m, 45)); pods(M, f)
    else:
        rf = lambda c_: (.10 + .10 * c_) * body.half(20.) * 1.1; M.add(a, 'skin', 'fillet', wing_fillet('f', IN, body, 1, rf, lambda c_: .85 * rf(c_), 0., .995, n=26, k=6, w=(.0, .7)), None, True)
        M.add(a, 'skin', 'belly', body_loft(st, zc, st * 0, st * 0 - .66 * hh, hw * (.35 + .74 * m), hh * (.10 + .335 * m), 2.4 + .9 * m, 45))
    if semi > 9: tracks(M, IN, (.62,), .012 * semi + .30, .62, .72, .05); tracks(M, OUT, (.14, .40), .010 * semi + .28, .72, .72, .04)
    tip(M, f, OUT, e); T = La['fin']; FIN = Foil((0, T['rootY'] - .25, T['le'] - .25 * T['sweep']), (0, T['topY'], T['tipLE']), T['root'] + .1, T['tip'], .115, .10, (1, 0, 0), crop=(.955, .40)); s = lambda *q, **o: surface(M, FIN, 'fin', *q, mir=False, **o); s(a, -.03, .95, 0, 1, 12, 28); s(a, .95, 1, 0, 1, 6, 28, tip=True); tip_cap(M, FIN, a, 'fin', 20)
    d = f['tail'].get('dorsal')
    if d: x = np.linspace(0, 1, 12); ln = (1.0 + 2.6 * d) * T['root'] * .5; P = np.array([[[g_ * (.05 + .10 * v) * (1 - .6 * abs(y)), T['rootY'] - .25 + h, T['le'] - ln * (1 - v) + .35 + h * T['sweep']] for g_, y in ((-1, -1), (-1, -.6), (0, 0), (1, .6), (1, 1)) for h in ((d * 1.5 * v ** 1.8 + .25) * math.sqrt(1 - y * y) - .05 * (abs(y) == 1),)] for v in x])      # its crest leans back with the fin; M.add(a, 'skin', 'fin', orient(Patch('d', P, loc=np.full((12, 5, 3), .3)), (0, 1, 0)))
    alt = f['tail'].get('alt'); M.bit = 16 if alt else 0; H = La['stab']; b = H['span'] / 2; STAB = Foil((0, H['y'], H['le']), (b, H['y'] + b * H['dihedral'], H['le'] + b * H['sweep']), H['root'], H['tip'], .10, .085, (0, 1, 0), crop=(.955, .38)); s = lambda *q, **o: surface(M, STAB, 'stab', *q, cap=False, **o); s(a, .0, .95, 0, 1, 10, 26); s(a, .95, 1, 0, 1, 6, 26, tip=True); tip_cap(M, STAB, a, 'stab', 20)
    if f['tail']['type'] == 'T': c_ = H['root']; st = np.linspace(H['le'] - .25 * c_, H['le'] + 1.18 * c_, 24) + zc; u = np.sin(np.clip(np.linspace(0, 1, 24), 0, 1) ** .7 * PI) ** .6; M.add(a, 'skin', 'fin', body_loft(st, zc, st * 0, st * 0 + H['y'], .01 + .085 * c_ * u, .01 + .075 * c_ * u, st * 0 + 2.2, 25))
    if alt:                                                        # the same family with its tailplane on the body
        M.bit = 32; q = f['tail']['stab']; le = q['le'] - f['length'] / 2; y = .5 * f['tail'].get('tailTip', .3) * f['fus']['h'] / 2 + .06; LOW = Foil((0, y, le), (q['span'] / 2, y, le + q['span'] / 2 * math.tan(q['sweep'] * D2R)), q['root'], q['tip'], .10, .085, (0, 1, 0), crop=(.955, .38)); s = lambda *q_, **o: surface(M, LOW, 'stab', *q_, cap=False, **o); s(a, .0, .95, 0, 1, 10, 26); s(a, .95, 1, 0, 1, 6, 26, tip=True); tip_cap(M, LOW, a, 'stab', 20)
    M.bit = 0
    return IN, OUT


def tip(M, f, OUT, e):
    """what stands at the end of the wing, one shape a variant bit"""
    for bit, t in (f.get('tips') or {'0': dict(type='none')}).items():
        M.bit = int(bit); x, y, z, c = e['x'], e['y'], e['le'], e['chord']; h, cant, kind = t.get('h', 0), t.get('cant', 0) * D2R, t['type']; put = lambda fo, w0=0, zone='winglet': (surface(M, fo, zone, 'airframe', w0, .92, 0, 1, 7, 18, cap=False), surface(M, fo, zone, 'airframe', .92, 1, 0, 1, 5, 18, tip=True, cap=False), tip_cap(M, fo, 'airframe', zone, 14))
        if kind == 'none' or not h: tip_cap(M, OUT, 'airframe', 'wing', 20); M.bit = 0; continue
        if kind == 'raked': put(Foil((x, y, z), (x + h, y + .10 * h, z + 1.05 * h), c, .30 * c, .10, .08, (0, 1, 0), half=SECTION, crop=(.90, .5)), 0, 'wing'); M.bit = 0; continue
        if kind == 'fence':
            tip_cap(M, OUT, 'airframe', 'wing', 20)
            for sg, k in ((1, .62), (-1, .50)): put(Foil((x + .02, y, z + .18 * c), (x + .06, y + sg * k * h, z + .62 * c), .78 * c, .34 * c, .07, .07, (1, 0, 0), crop=(.86, .5)))
            M.bit = 0; continue
        up = math.pi / 2 - cant; n = 7; R = min(.42 * h, .55); P = [np.array([x, y, z])]; ang = np.linspace(0, up, n)      # the wing turns up in a bow, then runs straight
        for a0, a1 in zip(ang[:-1], ang[1:]): m, l = (a0 + a1) / 2, R * (a1 - a0) * 1.15; P.append(P[-1] + [l * math.cos(m), l * math.sin(m), l * .62])
        left = max(.2, (h - (P[-1][1] - y)) / math.sin(up)); P.append(P[-1] + [left * math.cos(up), left * math.sin(up), left * .80]); ch = c * np.concatenate([np.linspace(1, .80, n), [.34]])
        for i in range(n):
            a = ang[i] if i < n - 1 else up; a = (ang[i] + ang[i + 1]) / 2 if i < n - 1 else up; fo = Foil(P[i], P[i + 1], ch[i], ch[i + 1], .10, .10 if i < n - 1 else .085, (-math.sin(a), math.cos(a), 0), half=SECTION, crop=(.88, .5) if i == n - 1 else None)
            if i < n - 1: surface(M, fo, 'winglet', 'airframe', -.08, 1.08, 0, 1, 2, 18, cap=False)      # a little over the next one: outside the bow they would gape
            else: put(fo)
        if kind == 'scimitar': put(Foil((x, y, z + .05 * c), (x + .55 * h * .45, y - .45 * h, z + .75 * c), .75 * c, .25 * c, .09, .08, (.9, .3, 0), crop=(.86, .5)))
        M.bit = 0


SECTION = lambda c, tc, _x=np.array([0, .005, .0125, .025, .05, .1, .2, .3, .4, .5, .6, .7, .8, .9, 1.]), _y=np.array([0, .25, .37, .49, .63, .785, .93, .99, 1, .965, .88, .72, .49, .24, .03]): np.interp(np.sqrt(np.clip(c, 0, 1)), np.linspace(0, 1, 400), _CURVE) * tc / 2
_CURVE = Prof(np.sqrt(np.array([0, .005, .0125, .025, .05, .1, .2, .3, .4, .5, .6, .7, .8, .9, 1.])), np.array([0, .25, .37, .49, .63, .785, .93, .99, 1, .965, .88, .72, .49, .24, .03]), sigma=.02, tip=.04, n=400).y


def engines(M, f, body, IN, OUT):
    zc = M.info['zc']; n = 0
    for e in f['layout']['engines']:
        if e.get('side') != 1 or e.get('propD'): continue
        M.bit = int(e.get('variant') or 0); R, ln, long = e['d'] / 2, e['len'], e['style'] == 'long'; c = (e['x'], e['y'], e['z'] - ln / 2); k, z = R / 1.81, ln / (7.05 if not long else 5.); s = lambda rows, kz=z: [(a * kz, b * k) for a, b in rows]; tag = f'{n}'; n += 1
        inlet = [(.12 * k, 1.415 * k), (.55 * k, 1.40 * k), (1.7 * k, 1.435 * k)]
        if long: turbofan(M, tag, c, [(0, 1.50 * k), (.06 * k, 1.58 * k), (.3 * k, 1.70 * k), (.24 * ln, 1.81 * k), (.55 * ln, 1.76 * k), (.80 * ln, 1.42 * k), (ln, 1.12 * k)], inlet, 1.30 * k, 1.415 * k, [(.99 * ln, 1.09 * k), (.92 * ln, 1.05 * k), (.92 * ln, .5 * k)], [(.88 * ln, .82 * k), (.95 * ln, .78 * k), (.985 * ln, .74 * k)], [(.98 * ln, .70 * k), (.93 * ln, .3 * k)], [(.93 * ln, .42 * k), (1.0 * ln, .36 * k), (1.10 * ln, .03 * k)], 16, 1.72, (0, 0.), 1.75, .4)
        else: turbofan(M, tag, c, s([(0, 1.52), (.06, 1.60), (.26, 1.69), (.9, 1.79), (1.8, 1.81), (2.8, 1.76), (3.7, 1.62), (4.45, 1.47)]), inlet, 1.30 * k, 1.415 * k, s([(4.30, 1.44), (4.05, 1.24), (4.05, .86)]), s([(3.9, 1.14), (4.45, 1.08), (5.2, .90), (6.05, .665), (6.06, .63)]), s([(6.0, .60), (5.8, .30)]), s([(5.8, .36), (6.1, .335), (6.7, .20), (7.05, .02)]), 16, 1.72, (16, .17 * z) if e['style'] == 'chevron' else (0, 0.), 1.75, .42)
        for r in M.rig: r['rate'] = 2.6 if r['name'].startswith('fan') else r.get('rate', 0)
        if e['mount'] == 'wing': fo, w = (IN, e['x'] / IN.t[0]) if e['x'] < IN.t[0] else (OUT, (e['x'] - OUT.r[0]) / (OUT.t[0] - OUT.r[0])); s0 = c[2] + zc; pylon(M, tag, e['x'], e['y'] + 1.79 * k, fo, w, s0 + .16 * ln, s0 + .56 * ln, .15 * k + .05, .58, .10 * k)
        else:
            s0 = c[2] + .34 * ln; x0 = float(body.half_at(e['y'], s0 + .3 * ln + zc)) if abs(e['y']) < f['fus']['h'] * .45 else f['fus']['w'] * .3; fo = Foil((x0 - .25, e['y'] - .02, s0 - .1), (e['x'] - .72 * R, e['y'] + .02, s0 + .05), .50 * ln, .46 * ln, .13, .13, (0, 1, 0)); surface(M, fo, 'pylon', 'airframe', 0, 1, 0, 1, 3, 20, cap=False)
        M.bit = 0
    t = f['eng'].get('tail')
    if t:                                                          # the MD-11's third engine through the foot of the fin
        k = t['d'] / 3.62; ln = t['len']; st = np.linspace(0, 1, 24); c = (0, t['y'], t['z'] - zc); prof = [(0, 1.45 * k), (.05 * ln, 1.68 * k), (.3 * ln, 1.81 * k), (.65 * ln, 1.70 * k), (ln, 1.05 * k)]; M.add('airframe', 'skin', 'nacelle', orient(lathe(prof, c, sides=36))); ln_ = orient(lathe([(.02 * ln, 1.42 * k), (.25 * ln, 1.38 * k), (.26 * ln, .05)], c, sides=30)); ln_.N, ln_.flip = -ln_.N, not ln_.flip; M.add('airframe', 'duct', 'duct', ln_); M.add('airframe', 'metal', 'lip', orient(lathe([(.03 * ln, 1.42 * k), (-.01 * ln, 1.44 * k), (0, 1.46 * k), (.05 * ln, 1.69 * k)], c, sides=36), (0, 0, -1))); M.add('airframe', 'hot', 'core', orient(lathe([(ln, 1.04 * k), (.9 * ln, .9 * k), (.9 * ln, .05)], c, sides=30), (0, 0, 1)))


def props(M, f):
    """gas turbines that turn a propeller: a slim cowl with a chin under the spinner, an exhaust stub at its side, blades bent like scimitars"""
    zc, n, there = M.info['zc'], 0, set()
    for e in f['layout']['engines']:
        if not e.get('propD') or e.get('side') == -1: continue
        first = e['x'] not in there; there.add(e['x']); M.bit = 0; nose = not e.get('side'); R, ln, P, x, y = e['d'] / 2, e['len'], e['propD'] / 2, e['x'], e['y']; z = e['z'] - ln / 2 if not nose else -zc; pair = not nose
        if nose: R = min(R, .62 * f['fus']['h'] / 2)
        elif first:                                                # one cowl for every propeller the type may have
            u = np.linspace(0, 1, 26); st = z + u * ln; k = lambda *v: R * np.interp(u, [0, .06, .25, .55, .80, 1], v)
            M.add('airframe', 'skin', 'nacelle', body_loft(st + zc, zc, st * 0 + x, y + k(-.06, -.10, -.12, -.06, .08, .16), k(.52, .74, .90, .88, .62, .16), k(.60, .88, 1.08, 1.02, .66, .14), st * 0 + 2.5, 33), None, True)
            M.add('airframe', 'dark', 'intake', ball((x, y - .66 * R, z + .03 * ln), (.44 * R, .20 * R, .06 * ln), 12), None, True)
            M.add('airframe', 'titan', 'exhaust', orient(tube([[x + .70 * R, y + .10 * R, z + .52 * ln], [x + .96 * R, y + .10 * R, z + .60 * ln], [x + 1.02 * R, y + .10 * R, z + .67 * ln]], [.24 * R, .24 * R, .22 * R], 12, cap=False)), None, True)
        name = 'prop' if nose else f'fan-p{n}-right'; n += 1; h = (x, y, z - .20 * R); M.part(name, 'prop', h, (0, 0, 1), 1.); M.rig[-1]['rate'] = 5.2
        if pair: M.rig[-2]['rate'] = 5.2
        M.bit = int(e.get('variant') or 0); s = .60 * R; M.add(name, 'skin', 'spinner', orient(lathe([(-1.05 * s, .004), (-.9 * s, .28 * s), (-.55 * s, .60 * s), (-.1 * s, .86 * s), (.35 * s, .92 * s)], h, sides=24)), None, pair)
        chord = lambda q: P * (.085 + .115 * math.sin(PI * min(q, 1) ** 1.15)) * (1 if (e.get('blades') or 4) > 4 else 1.25); twist = lambda q: 66 - 44 * q; thick = lambda q: .20 - .13 * q
        for b in range(e.get('blades') or 4):
            a = 2 * PI * b / (e.get('blades') or 4) + .2; rot = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1.]])
            for i, g in enumerate(blade(P, chord, twist, thick, n=9, m=7)):
                q = g @ rot.T + np.asarray(h); d = rot @ np.array([0, 0, (-1, 1)[i]]); [M.add(name, mat, 'prop', orient(Patch('b', v), d), None, pair) for v, mat in ((q[:8], 'black'), (q[7:], 'yellow'))]
        M.bit = 0


def pods(M, f):
    """the blisters at the foot of a high-winged body that hold its wheels"""
    legs = [l for l in f['layout']['legs'] if l['kind'] == 'main' and l.get('side') != -1]
    if not legs or f['gear']['type'] not in ('sponson', 'tandem'): return
    zc, hw, hh = M.info['zc'], f['fus']['w'] / 2, f['fus']['h'] / 2; z = [l['z'] for l in legs]; ln = (3.4 if f['gear']['type'] == 'tandem' else 1.9) * hw; c = sum(z) / len(z); u = np.linspace(0, 1, 26); st = c - ln + 2 * ln * u; m = np.sin(u ** .8 * PI) ** .55
    M.add('airframe', 'skin', 'belly', body_loft(st + zc, zc, st * 0 + hw * .70, st * 0 - hh * .64, hw * (.04 + .42 * m), hh * (.05 + .34 * m), st * 0 + 2.6, 33), None, True)


def gear(M, f):
    La = f['layout']; g = -La['groundOffset']
    for l in La['legs']:
        R = l['wheelD'] / 2; k = R / .62; d = l['axle'] - R - g
        if l['kind'] == 'nose': nosewheels(M, l['z'], l['top'] + .25, g + d, R, .72 * R, .62 * R, (100 if l['retract'] == 'forward' else -100) * D2R, (.6 * k, l['top'] + .1, (-1.0 if l['retract'] == 'forward' else 1.0) * k), k * 1.25, False); continue
        if l.get('side') == -1: continue
        n = max(1, l['wheels'] // 2); ax = [(i - (n - 1) / 2) * 2.35 * R for i in range(n)]; name = {'main': 'main', 'body': 'body'}.get(l['kind'], 'center'); inward = l['retract'] == 'inboard'
        if l['x'] < .1: bogie(M, name, 0, l['z'], l['top'] + .2, g + d, R, .74 * R, .75 * R, ax, (.4, l['top']), ((1, 0, 0), 95 * D2R), .16 * k, k); continue
        bogie(M, name, l['x'], l['z'], l['top'] + .2, g + d, R, .74 * R, (.72 if n > 1 else .62) * R, ax, (l['x'] - 1.6 * k, l['top'] + .1), ((0, 0, 1), -86 * D2R) if inward else ((1, 0, 0), (95 if l['retract'] == 'forward' else -95) * D2R), .17 * k, k)
        if name == 'main': h = (l['top'] - l['axle']) * .75; M.add('gear-main-right', 'door', 'door', box((l['x'] + .85 * R, l['top'] - h * .55, l['z']), (.05, h, 1.7 * R)), None, True)


def lamps(M, f):
    A = f['layout']['anchors']
    for k, m in (('navL', 'lampred'), ('navR', 'lampgreen')): a = A[k]; M.add('airframe', m, 'lamp', ball((a['x'], a['y'], a['z']), (.05, .05, .20), 8))
    a = A['tail']; M.add('airframe', 'lampwhite', 'lamp', ball((a['x'], a['y'], a['z']), (.06, .06, .10), 8))


def shade(V, N, F, hide, n=14, R=440):
    """1 - the share of the open sky and ground a vertex sees with the wheels away, one coarse shadow map a direction (bake.py)"""
    G = F[~hide[F].any(1)]; C, q = (V[~hide].max(0) + V[~hide].min(0)) / 2, R / np.linalg.norm(np.ptp(V[~hide], axis=0)); P = V + N * (1.3 / q); see, tot = np.zeros(len(V)), np.zeros(len(V))
    for i in range(n):
        y = 1 - 2 * (i + .5) / n; a = i * np.pi * (3 - 5 ** .5); d = np.array([math.sqrt(1 - y * y) * math.cos(a), y, math.sqrt(1 - y * y) * math.sin(a)]); u = unit(np.cross([0, 1, 0] if abs(y) < .9 else [1, 0, 0], d)); w = np.cross(d, u); to = lambda A: np.stack([(A - C) @ u, (A - C) @ w], 1) * q + R / 2
        D = zbuffer(to(V), ((V - C) @ d).astype(np.float32), G, R, R, cull=False, coarse=True)[3].reshape(R, R); g = np.clip(to(P).astype(int), 0, R - 1); cos = np.clip(N @ d, 0, 1); see += cos * ((P - C) @ d + .7 / q > D[g[:, 1], g[:, 0]]); tot += cos
    return np.where(hide, .25, 1 - np.clip(see / np.maximum(tot, 1e-3) * 1.08, 0, 1))


def single(M, f):
    """the Skylark without its cabin, at the length and on the wheels of the table's high-wing single; the low-wing one stands on its wing and needs no struts"""
    import skylark
    if f['id'] == 'lowwing-piston':
        was = skylark.IN, skylark.OUT; Z = skylark.Z; sec = dict(half=naca4, camber=.018, te=.004); skylark.IN, skylark.OUT = Foil((0, -.50, Z(2.75)), (2.95, -.19, Z(2.78)), 1.72, 1.52, .145, .14, (0, 1, 0), **sec), Foil((2.95, -.19, Z(2.78)), (5.44, .07, Z(3.02)), 1.52, 1.02, .14, .125, (0, 1, 0), crop=(.93, .30), **sec); skylark.build(M)
        M.add('airframe', 'skin', 'fillet', wing_fillet('f', skylark.IN, skylark.BODY, 1, lambda c: .10 + .16 * c, lambda c: .12 + .14 * c, 0., .99, n=26, k=6, w=(.02, .5)), None, True); skylark.IN, skylark.OUT = was; M.out = [q for q in M.out if q[2] not in ('strut', 'crown')]
    else: skylark.build(M)
    k = f['length'] / skylark.L; M.info['zc'] = f['length'] / 2; to = lambda P: P * [1, 1, k] + [0, f['layout']['groundY'] - skylark.GND, skylark.ZC * k - f['length'] / 2]; keep = []
    for part, zone, kind, bit, t in M.out:
        if kind in ('crew', 'tub', 'antenna'): continue
        t.V = to(t.V); keep.append((part, zone, kind, bit, t))
    M.out = keep
    for r in M.rig: r['pivot'] = to(r['pivot']); r['rate'] = 6.5 if r['name'] == 'prop' else 0


def helicopter(M, f):
    """a light single of the kind that flies visitors round a city: a cabin of glass, a slim boom, skids; the rotor turns about +y"""
    La = f['layout']; zc = M.info['zc'] = 4.35; Z = lambda s: s - zc; q = lambda xs, ys, k=.10: Prof(xs, ys, sigma=k, tip=.3); S = [0, .25, .7, 1.4, 2.2, 3.2, 4.2, 4.9, 5.5, 6.5, 8., 9.95]
    half, top, bot, mid = q(S, [.05, .42, .70, .90, .96, .93, .74, .46, .29, .20, .155, .115]), q(S, [-.45, -.05, .30, .74, .95, .98, .93, .82, .70, .62, .58, .565]), q(S, [-.55, -.86, -1.0, -1.08, -1.10, -1.06, -.80, -.36, -.02, .17, .26, .335]), q(S, [-.5, -.42, -.30, -.15, -.08, -.05, .05, .22, .34, .40, .42, .45]); sq = lambda s: 0 * np.asarray(s, float) + 2.35
    body = Body(zc, half, top, bot, mid, sq, sq); st = np.concatenate([.01 + 1.6 * np.linspace(0, 1, 26) ** 1.2, np.linspace(1.61, 5.6, 40)[1:], np.linspace(5.6, 9.95, 16)[1:]]); t = tri(body.patch('body', st, 97, crowd=.12, tip=True)); a = 'airframe'
    for lo, hi, s0, s1, x0 in ((-.60, .70, .0, 1.50, .022), (-.96, -.68, .20, .95, .10), (-.30, .64, 1.62, 2.42, .2), (-.30, .62, 2.52, 3.40, .2)):      # windscreen, chin, doors
        for sg in (1, -1): g, t = cut_convex(t, [lambda l, V: V[:, 0] * sg - x0, lambda l, V: l[:, 0] - s0, lambda l, V: s1 - l[:, 0], lambda l, V: V[:, 1] - lo, lambda l, V: hi - V[:, 1]]); M.add(a, 'glass', 'pane', plain(g.V - g.N * .012, g.F, g.N)); M.add(a, 'rail', 'pane', walls(g, .03, -1))
    M.add(a, 'skin', 'body', t); M.add(a, 'steel', 'cap', cap(np.concatenate([body.ring(9.94)[::40], np.full((30, 1), Z(9.94))], 1), (0, 0, 1)))
    s = np.linspace(2.0, 5.5, 34); u = np.sin(np.linspace(0, 1, 34) ** .75 * PI) ** .5; M.add(a, 'skin', 'crown', body_loft(s, zc, s * 0, 1.02 - .05 * np.clip(s - 4, 0, 2), .02 + .42 * u, .02 + .30 * u, s * 0 + 2.6, 41)); r, tr = La['rotor'], La['tailRotor']
    M.add(a, 'dark', 'intake', box((0, 1.20, r['z'] - .95), (.46, .16, .10))); M.add(a, 'titan', 'exhaust', orient(tube([[0, 1.05, .55], [0, 1.12, .95], [0, 1.24, 1.22]], [.15, .15, .16], 16, cap=False))); M.add(a, 'metal', 'mast', tube([[0, .98, r['z']], [0, r['y'] + .06, r['z']]], .065, 12)); M.add(a, 'dark', 'mast', orient(lathe([(0, .02), (0, .22), (.07, .22), (.09, .06)], (0, 1.24, r['z']), 'y', 20)))
    M.part('rotor', 'rotor', (0, r['y'], r['z']), (0, 1, 0)); M.rig[-1]['rate'] = 6.1; M.add('rotor', 'metal', 'hub', orient(lathe([(-.07, .02), (-.07, .17), (.05, .15), (.10, .03)], (0, r['y'], r['z']), 'y', 20)))
    x = np.linspace(.30, r['r'], 14); c = (1 - np.cos(np.linspace(0, PI, 9))) / 2
    for i in range(3):
        w = 2 * PI * i / 3 + .3; R = np.array([[math.cos(w), 0, -math.sin(w)], [0, 1, 0], [math.sin(w), 0, math.cos(w)]]); ch = np.where(x < .7, .12, .34); y = .055 * (x / r['r']) ** 2 * r['r'] * .55
        for sd in (1, -1): h = naca4(c, .12)[None] * ch[:, None] * sd; P = np.stack([np.broadcast_to(x[:, None], (14, 9)), y[:, None] + h - (c[None] - .3) * ch[:, None] * .10, (c[None] - .3) * ch[:, None]], -1) @ R + [0, r['y'], r['z']]; M.add('rotor', 'black', 'blade', orient(Patch('b', P), (0, sd, 0)))
    M.part('tail-rotor', 'rotor', (tr['x'], tr['y'], tr['z']), (1, 0, 0)); M.rig[-1]['rate'] = 9.5; M.add(a, 'metal', 'mast', tube([[.05, tr['y'], tr['z']], [tr['x'], tr['y'], tr['z']]], .05, 10))
    for i in range(2): d = np.linspace(.08, tr['r'], 6) * (1, -1)[i]; [M.add('tail-rotor', 'black', 'blade', orient(Patch('b', np.stack([np.stack([np.full(6, tr['x'] + sx * .010 + e * .1), tr['y'] + d, np.full(6, tr['z'] + e)], -1) for e in (-.09, .0, .09)])), (sx, 0, 0))) for sx in (1, -1)]
    for fo, kd in ((Foil((0, .52, 4.55), (0, 1.62, 5.32), 1.05, .55, .12, .10, (1, 0, 0), half=naca4, crop=(.9, .4)), 'fin'), (Foil((0, .42, 4.75), (0, -.38, 5.35), .85, .42, .12, .10, (1, 0, 0), half=naca4, crop=(.88, .4)), 'fin')): surface(M, fo, kd, a, 0, 1, 0, 1, 10, 22, tip=True, mir=False)
    H = Foil((0, .44, 3.25), (1.22, .44, 3.30), .46, .40, .12, .12, (0, 1, 0), half=naca4); surface(M, H, 'stab', a, .05, 1, 0, 1, 6, 18); surface(M, Foil((1.22, .12, 3.24), (1.24, .80, 3.42), .50, .34, .06, .06, (1, 0, 0), half=naca4, crop=(.88, .3)), 'fin', a, 0, 1, 0, 1, 7, 14, tip=True)
    g = La['groundY'] + .045; M.add(a, 'gear', 'skid', tube([[1.05, g + .34, -3.72], [1.05, g + .12, -3.52], [1.05, g, -3.2], [1.05, g, -1.5], [1.05, g, .55]], .045, 10), None, True)
    for z in (-2.55, -.45): M.add(a, 'gear', 'skid', tube([[1.05, g + .02, z], [.98, g + .34, z], [.74, -1.18, z], [.36, -1.05, z], [0, -1.03, z]], .038, 8), None, True)
    lamps(M, f); M.add(a, 'lampwhite', 'lamp', ball((0, -1.10, -2.54), (.09, .05, .09), 10)); M.add(a, 'lampred', 'lamp', ball((0, 1.34, .55), (.05, .06, .05), 8))


def hauler(M, f):
    """the hero's C-17 without its crew, on the wheels of the table"""
    import c17; c17.build(M); k = f['length'] / c17.L; M.info['zc'] = f['length'] / 2; to = lambda P: P * k + [0, f['layout']['groundY'] - c17.GND * k, c17.ZC * k - f['length'] / 2]; keep = []
    for part, zone, kind, bit, t in M.out:
        if kind in ('crew', 'tub', 'antenna', 'probe', 'cascade'): continue
        t.V = to(t.V); keep.append((part, zone, kind, bit, t))
    M.out = keep
    for r in M.rig: r['pivot'] = to(r['pivot']); r['travel'] = r['travel'] * k; r['rate'] = 2.6 if r['name'].startswith('fan') else 0


def jet(M, f):
    body = (NEAR.fuselage if NEAR else fuselage)(M, f); IN, OUT = lifting(M, f, body); engines(M, f, body, IN, OUT); props(M, f); gear(M, f); lamps(M, f)
    if NEAR: NEAR.extras(M, f, body, IN, OUT)


def build(f):
    M = Air(f); (helicopter if f.get('helicopter') else single if 'piston' in f['id'] else hauler if f['id'] == 'c17' else jet)(M, f); La = f['layout']; zc = M.info['zc']; plug = f.get('plug') or dict(fwd=-1e6, aft=1e6)
    A, B, C = (np.zeros((NEAR.SLOTS if NEAR else SLOTS, 4)) for _ in range(3)); fans = {}
    for r in M.rig:
        if r['name'].startswith('fan'): p = fans.setdefault(r['name'], 15 + len(fans) % 8); PID[r['name']] = p
        elif r['name'] not in PID or r['drive'] not in DRIVER: continue
        p = PID[r['name']]; A[p] = [*r['pivot'], DRIVER[r['drive']]]; B[p] = [*r['axis'], r['range'] if DRIVER[r['drive']] != 4 else 0]; C[p] = [*r['travel'], r.get('rate', 0)]
    amp = f.get('wing', {}).get('flex', .5 * f['span'] / 35) * (not f.get('helicopter')); bend = lambda x: amp * np.clip((np.abs(x) - La['rootX']) / (La['semi'] - La['rootX']), 0, 1) ** 2; V, N, PART, FLEX, UV, F, at = [], [], [], [], [], [], 0
    for part, zone, kind, bit, t in M.out:
        if not len(t.F): continue
        at_ = NEAR and NEAR.place(f, M, zone, kind, t)
        n, pid = len(t.V), M.slot(part); x, z = t.V[:, 0], t.V[:, 2] + zc; on = kind in ('wing', 'wingtip', 'winglet', 'track') or part.startswith(('flap', 'slat', 'spoiler'))
        fl = bend(x) if on else np.zeros(n); sec = np.zeros(n)
        if kind == 'body': sec = np.where(z < plug['fwd'], -1, np.where(z > plug['aft'], 1, 0))
        elif not on and kind not in ('belly', 'fillet'): c = float(z.mean()); sec[:] = -1 if c < plug['fwd'] else 1 if c > plug['aft'] else 0
        if kind in ('nacelle', 'pylon', 'duct', 'lip', 'fan', 'core', 'nozzle', 'hot', 'prop', 'spinner', 'intake', 'exhaust') and str(f['eng'].get('mount')).startswith('wing') and abs(x.mean()) > .5: ex = min((abs(e['x']) for e in La['engines']), key=lambda q: abs(q - abs(x.mean()))); fl = np.full(n, float(bend(np.array(ex)))); sec[:] = 0
        if part.startswith('gear-main') or part.startswith('wheel-main'): fl = np.full(n, float(bend(np.array(abs(M_x(M, part))))))
        if kind == 'lamp' and not f.get('helicopter'): fl = bend(x) * (np.abs(x) > .4 * La['semi'])
        V.append(t.V); N.append(t.N); PART.append(np.stack([np.full(n, zone), np.full(n, pid), np.full(n, bit), sec], 1)); FLEX.append(fl); UV.append(at_ if NEAR else t.LOC[:, :2] if zone in (1, 2, 16) else np.stack([np.clip((z - z.min()) / max(np.ptp(z), .01), 0, 1), np.zeros(n)], 1)); F.append(t.F + at); at += n
    if NEAR: return NEAR.finish(f, M, V, N, PART, FLEX, UV, F, dict(A=A.round(5).tolist(), B=B.round(5).tolist(), C=C.round(5).tolist()))
    V, N, PART, FLEX, UV, F = np.concatenate(V), unit(np.concatenate(N)), np.concatenate(PART), np.concatenate(FLEX), np.concatenate(UV), np.concatenate(F); drv = A[PART[:, 1].astype(int), 3]; hide = (drv == 1) | (drv == 3); bits = PART[:, 2].astype(int); base = f['variants'].get('base', 0); dark = np.full(len(V), .25)
    # Two engines or two wingtips share a place: each variant is shaded without the others.
    for mask, who in ((base, (bits == 0) | (bits & base > 0)), (~base, (bits > 0) & (bits & base == 0))):
        if who.any(): q = shade(V, N, F, hide | ((bits > 0) & (bits & mask == 0))); dark[who] = q[who]
    dark = np.minimum(dark, np.where(np.isin(PART[:, 0], (0, 1, 2, 15, 16)), .5, .92))
    return dict(position=V.astype('<f4'), normal=N.astype('<f4'), part=PART.astype('<i2'), flex=FLEX.astype('<f4'), uv=np.nan_to_num(UV).astype('<f4'), shade=dark.astype('<f4'), index=F.astype('<u4')), dict(A=A.round(5).tolist(), B=B.round(5).tolist(), C=C.round(5).tolist())


def M_x(M, part): return next((r['pivot'][0] for r in M.rig if r['name'] == part.replace('wheel-main-f', 'gear-main').replace('wheel-main-a', 'gear-main')), 0.)


if __name__ == '__main__':
    fleet = json.load(open(sys.argv[1])); out = sys.argv[2]; want = sys.argv[3:] or ['piston', 'lowwing-piston', 'helicopter'] + [f['id'] for f in fleet if f.get('eng') and f.get('wing', {}).get('mount') == 'low' and not f['layout']['family'].get('prop') and not f.get('helicopter') and f['eng'].get('mount') in ('wing', 'rear')]; os.makedirs(out, exist_ok=True)
    for f in fleet:
        if f['id'] not in want: continue
        t0 = time.time(); m, parts = build(f); blob, at, head = [], 0, {}
        for k, a in m.items(): b = a.tobytes(); b += bytes(-len(b) % 4); head[k] = [at, a.dtype.str, list(a.shape)]; blob.append(b); at += len(b)
        open(os.path.join(out, f['id'] + '.bin'), 'wb').write(b''.join(blob)); json.dump(dict(id=f['id'], length=f['length'], arrays=head, parts=parts), open(os.path.join(out, f['id'] + '.json'), 'w')); print(f"{f['id']}: {len(m['index'])} triangles, {len(m['position'])} vertices, y {m['position'][:, 1].min():.2f} (ground {-f['layout']['groundOffset']:.2f}), {time.time() - t0:.1f}s", flush=True)
