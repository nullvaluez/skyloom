"""flown.py <fleet.json> <out dir> [ids] : the airliners of live traffic as aircraft one flies.

The shape is traffic.py's, the deck behind real panes near.py's; what they leave out is added here, with the heroes' drives (hero-rig.js):
ailerons, elevators, rudder, spoilers over dark boxes, slats and flaps on their tracks, sleeves that bare the vanes of the reversers, a nose
wheel that steers out of a bay with doors, wheels that turn and legs that give, windows that glow by night, blinds. Nothing is painted here:
every point carries its place on the sheet of near/sheet.json, and the game paints that sheet itself (near/coat.js, airliner-skin.js).

    python flown.py F/work/fleet.json F/flown a320 && node art/finish/aircraft/pack.mjs a320 F/flown/a320"""
import json, os, sys, time
import numpy as np
import liner, model, near, traffic
from fighter import door, well
from skin import cap, cut_convex, plain, trim
from traffic import *

WANT = dict(a320=9, a330=10, b737=10, b757=1, b767=1, b777=1, ejet=10, business=16)      # which engines and wing tips of the family (fleet-types.js, variants)
FLEX = dict(a220=.75, a320=.62, a330=1.45, a350=2.15, b737=.62, b757=.85, b767=1.0, b777=1.75, b787=2.35, business=.34, crj=.42, ejet=.55)      # metres a tip rises for one g
SPOIL = dict(a220=(1, 3), a320=(1, 4), a330=(1, 5), a350=(2, 5), b737=(2, 4), b757=(2, 4), b767=(2, 4), b777=(2, 5), b787=(2, 5), business=(2, 2), crj=(2, 2), ejet=(1, 4))      # spoilers of one wing: inboard and outboard of the kink
FAN = dict(a220=(18, 1), a320=(18, 1), a330=(20, 0), a350=(22, 0), b737=(18, 1), b757=(22, 0), b767=(38, 0), b777=(22, 1), b787=(18, 1), business=(24, 0), crj=(28, 0), ejet=(18, 1))      # blades of the fan; 1: dark ones of carbon with an edge of titanium, 0: all titanium
for name, ink in dict(blind=((.40, .385, .345), .55, 0, 0), lid=((.60, .615, .62), .42, 0, 0), vane=((.052, .055, .062), .36, .15, 6), edge=((.46, .465, .48), .30, .75, 6), blur=((.105, .108, .116), .42, .3, 6)).items(): model.MATERIALS[name] = ink; model.PALETTE.append(name)
PALETTE = model.PALETTE
turbofan_ = liner.turbofan


def turbofan(M, tag, c, cowl, *rest):
    """every fan with the sleeve of its reverser: it begins over the thickest part of the cowl"""
    ln, first, blank = cowl[-1][0], len(M.out), [0, 1.42, (0, 0.), 1., 0.]; rest = list(rest) + blank[max(0, len(rest) - 7):]; turbofan_(M, tag, c, cowl, *rest[:12], sleeve=(.47 * ln, .125 * ln)); lip(M, first, c, cowl, rest[0], rest[2], rest[9][0], .47 * ln)


def lip(M, first, c, cowl, inlet, R, teeth, sleeve):
    """the bare ring round the mouth lies on the cowl's own line and takes the place of its skin: two surfaces a few millimetres apart cut through each other once the net is thinned"""
    k = np.array(cowl); t = np.linspace(0, 1, 30); u = np.linspace(0, 1, len(k)); t[int(np.argmin(np.abs(np.interp(t, u, k[:, 0]) - sleeve)))] = np.interp(sleeve, k[:, 0], u); z, r = np.interp(t, u, k[:, 0]), Prof(u, k[:, 1], sigma=.04, tip=.05)(t)
    end = int(np.searchsorted(z, .033 * k[-1, 0])); r0, q = inlet[0][1], min(1., R / 1.05) ** .5; keep = []
    for n, o in enumerate(M.out):
        if n >= first and o[2] == 'lip': continue
        if n >= first and o[2] == 'nacelle': o[4].F = o[4].F[(o[4].V[o[4].F][:, :, 2] - c[2]).max(1) > z[end] + 1e-4]
        keep.append(o)
    M.out[:] = keep; nose = [(.10 * q, r0), (.055 * q, r0 + .004 * q), (.02 * q, r0 + .022 * q), (-.006 * q, r0 + .046 * q), (-.012 * q, (r0 + .06 * q + r[0]) / 2), (-.006 * q, r[0] - .008 * q)]
    M.add('airframe', 'metal', 'lip', orient(lathe(nose + [(float(a), float(b)) for a, b in zip(z[:end + 1], r[:end + 1])], c, sides=8 * teeth if teeth else 72), (0, 0, -1)), None, True)


def fan(M, part, c, R, *_):
    """the first stage as one sees it through the mouth: a spinner with its white comma, behind it wide swept blades that lead with their edge and whose tips follow the casing"""
    x, y, z = c; n, dark = FAN[M.f['id']]; f = np.linspace(0, 1, 13); r = R * (.30 + .685 * f); tw = .31 + .80 * f ** .85; h = 1.25 * PI / n * R * (.70 + .75 * f - .45 * f ** 3); lean = .40 * R * (.9 * f * f - .55 * f); front = -.145 * R
    static = lambda mat, rows: M.add('airframe', mat, 'fan', orient(lathe(rows, c, sides=48), (0, 0, -1)), None, True); disc = part.replace('fan', 'whirl'); M.part(disc, 'whirl', c, (0, 0, 1), 0.); M.add(disc, 'blur' if dark else 'whirl', 'fan', orient(lathe([(front + .01 * R, .28 * R), (-.12 * R, .55 * R), (-.10 * R, .985 * R)], c, sides=64), (0, 0, -1)), None, True)      # the disc one sees instead of blades that turn: hero-material.js draws them on it
    t = np.linspace(0, 1, 15); nose = [(front - .42 * R * (1 - q), .30 * R * max(q, .004) ** .72) for q in t]; static('rail', nose + [(.24 * R, .335 * R)]); static('dark', [(.22 * R, 1.12 * R), (.24 * R, .3 * R)])      # wider than the duct: thinned for the shadow it would let the sun in along its rim
    q = np.linspace(0, 1, 26); at = .10 + .52 * q; a = 5.6 * q; wide = .020 * R * np.sin(PI * np.clip(q * 1.06, .02, 1)) ** .5; out = np.array([.72, -.70]); line = lambda s: np.stack([(.30 * R * (at + s * wide / (.42 * R)) ** .72 + .004 * R) * np.cos(a), (.30 * R * (at + s * wide / (.42 * R)) ** .72 + .004 * R) * np.sin(a), front - .42 * R * (1 - at - s * wide / (.42 * R)) - .003 * R], -1) + [x, y, z]
    M.add(part, 'wheel', 'fan', orient(Patch('comma', np.stack([line(-1.), line(1.)])), np.stack([np.cos(a) * .8, np.sin(a) * .8, a * 0 - .6], -1)[None]), None, True)
    def side(s, bulge, lift=0.):
        t = lean[:, None] + s * (h * np.sin(tw))[:, None] + bulge * (h * np.cos(tw))[:, None] * (1 - s * s) + lift; ang = -t / r[:, None]; zz = z + s * (h * np.cos(tw))[:, None] - bulge * (h * np.sin(tw))[:, None] * (1 - s * s); return ang, zz
    face, back = np.array([-1, -.90, -.5, 0, .5, 1.]), np.array([-1., 0, 1.])
    for b in range(n):
        a0 = 2 * PI * b / n; e = np.array([math.sin(a0), -math.cos(a0), 0]); see = e * .73 + np.array([0, 0, -.68]); put = lambda k, mat, d, N=None, cols=slice(None): M.add(part, mat, 'fan', orient(Patch('b', k[:, cols], N=None if N is None else N[:, cols]), d), None, True)
        grid = lambda ang, zz, rr: np.stack([x + rr[:, None] * np.cos(a0 + ang), y + rr[:, None] * np.sin(a0 + ang), zz], -1); P = grid(*side(face, .17), r); N = orient(Patch('b', P), see).N
        if dark: put(P, 'edge', see, N, slice(0, 2)); put(P, 'vane', see, N, slice(1, None))
        else: put(P, 'whirl', see, N)
        k = slice(0, None, 3); ang, zz = side(back, .17); put(grid(ang[k], zz[k] + .004 * R, r[k]), 'vane' if dark else 'whirl', -see)


traffic.turbofan = turbofan
liner.bigfan = fan


class Flown(traffic.Air):
    """takes parts as model.Model does; every piece remembers what it is made of"""
    def __init__(s, f):
        super().__init__(f); s.want = WANT.get(f['id'], 0); s.rig = [dict(name='airframe', parent=-1, drive='', pivot=[0, 0, 0], axis=[1, 0, 0], range=0, travel=[0, 0, 0])]

    def part(s, name, drive, pivot, axis=(1, 0, 0), range=0., travel=(0, 0, 0), parent='airframe', mirror='mirror'):
        if drive == 'arm' or name == 'head-right': return      # the player's crew has its hands full, and only the captain looks round
        if drive == 'head': drive, range = 'look', -1.3
        model.Model.part(s, name, drive, pivot, axis, range, travel, parent, mirror)

    def add(s, part, mat, kind, t, island=None, mir=False, share=False):
        if (s.bit and not s.bit & s.want) or part.startswith('arm-'): return
        t = tri(t) if isinstance(t, Patch) else t; k = kind.split('-')[0]
        if mat == 'primer' and kind.endswith('-tip'): mat = 'skin'; t.LOC = np.full((len(t.V), 3), .65)
        zone = ZONE['FAIRING' if k in ('crown', 'antenna', 'hump') else BY_KIND.get(k, 'BODY')]
        for p, q in ((part, t),) + (((part.replace('-right', '-left'), mirror(t)),) if mir else ()): q.mat = mat; s.out.append((p, zone, k, s.bit, q))


def fuselage(M, f):
    zc, L, hh = M.info['zc'], f['length'], f['fus']['h'] / 2; body = near.fuselage(M, f); La = f['layout']; g = -La['groundOffset']
    leg = next(l for l in La['legs'] if l['kind'] == 'nose'); R, st = leg['wheelD'] / 2, leg['z'] + zc; reach = leg['top'] + .25 - leg['axle'] + R; w = 1.0 * R + .09; b0, b1 = max(st - .86 * reach, .40 * f['fus']['nose']), st + .42 * min(1.2, R / .5)
    i = next(i for i, o in enumerate(M.out) if o[2] == 'body' and o[4].mat == 'skin'); t = M.out[i][4]; floor = .42 * hh
    bay, t = cut_convex(t, [lambda l, V: w - np.abs(V[:, 0]), lambda l, V: np.minimum(l[:, 0] - b0, b1 - l[:, 0]), lambda l, V: -V[:, 1] - floor]); t.mat = 'skin'; M.out[i] = M.out[i][:4] + (t,)
    yh = float(bay.V[np.argmax(np.abs(bay.V[:, 0])), 1]); well(M, bay, .36 * hh + .15, 7, False)
    for sg, n in ((1, 'right'), (-1, 'left')): door(M, f'door-nose-{n}', trim(bay, lambda l, V: V[:, 0] * sg), 'body', 'body', (sg * w, yh, (b0 + b1) / 2 - zc), sg * 94 * D2R, False)
    windows(M, f, body); return body


def windows(M, f, body):
    """each a dark frame and a pane set into the side; behind most a lamp by night, behind some a blind that somebody has pulled down"""
    win, hh, zc = f['win'], f['fus']['h'] / 2, M.info['zc']; rand = np.random.default_rng(7); y0 = win['y'] * hh; at = []; s = win['from'] + win['pitch'] / 2; sq = .9 if win.get('oval') else .62
    while s < win['to']:
        if not any(abs(d[0] - s) < d[1] / 2 + win['pitch'] * .45 + win['w'] * .1 for d in win['doors']): at.append((s, win['w'], win['h']))
        s += win['pitch']
    at += [(d[0], win['w'], win['h']) if d[2] == 1 else (d[0], .17, .24) for d in win['doors']]; a = np.linspace(0, 2 * PI, 19); c, d = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** sq, np.sign(np.sin(a)) * np.abs(np.sin(a)) ** sq
    for s, w, h in at:
        for sg in (1, -1):
            lit, down = rand.random() > .30, rand.random(); down = 0 if down < .52 else 1 if down > .93 else .15 + .7 * rand.random()
            def ring(k, out, low=-1.): y = y0 + np.maximum(d * k, low) * h / 2; return np.stack([sg * (body.x_side(y, s) + out), y, s - zc + c * w / 2 * k], -1)
            M.add('airframe', 'rail', 'window', orient(Patch('f', np.stack([ring(1.17, .001), ring(1.0, .007)])), (sg, 0, 0)))
            if down < 1: M.add('airframe', 'cabin' if lit else 'visor', 'window', orient(Patch('g', np.stack([ring(k, .006) for k in (1., .60, .02)])), (sg, 0, 0)))
            if down: q = 1 - 2 * down; r = ring(1., .0085, q); m = r.copy(); m[:, 1] = y0 + (1 + q) * h / 4; m[:, 0] = sg * (body.x_side(m[:, 1], s) + .0085); m[:, 2] = s - zc; t = tri(orient(Patch('b', np.stack([r, r * .02 + m * .98])), (sg, 0, 0))); t.N[:] = [sg, 0, 0]; M.add('airframe', 'blind', 'window', t)


def lifting(M, f, body):
    W, La, zc = f['wing'], f['layout'], M.info['zc']; r, k, e = f['wingAt']; sl = lambda p: (p['x'], p['y'], p['le']); tc = lambda p: p['thick'] / p['chord']; a = 'airframe'; semi = e['x']; hw, hh = f['fus']['w'] / 2, f['fus']['h'] / 2
    g = r['x'] / (k['x'] - r['x']); mid = lambda n: r[n] - (k[n] - r[n]) * g; IN = Foil((0, mid('y'), mid('le')), sl(k), mid('chord'), k['chord'], min(tc(r) * 1.02, .15), tc(k), (0, 1, 0), half=SECTION, camber=.012); OUT = Foil(sl(k), sl(e), k['chord'], e['chord'], tc(k), tc(e), (0, 1, 0), half=SECTION, camber=.012)
    w0, h, ck = r['x'] / k['x'], .73, k['chord']; cut = lambda n, dr, fo, p, q, c, ang, go=(0, 0, 0): M.part(n, dr, *hinge(fo, p, q, c), ang, go); lift = 1.35 if f['id'] in ('b757', 'b737') else 1.
    lids = [(fo, f'{n}{i + 1}', a_ + i * (b_ - a_ + .008) / c_, a_ + (i + 1) * (b_ - a_ + .008) / c_ - .008) for (fo, n, a_, b_), c_ in zip(((IN, 'in', max(.5, w0 + .16), .93), (OUT, 'out', .05, .56)), SPOIL[f['id']]) for i in range(c_)]
    cut('flap-in-right', 'flap', IN, w0 + .03, .97, h, 33 * D2R, (0, -.05 * lift, .13 * ck * lift)); cut('flap-out-right', 'flap', OUT, .02, .60, h, 33 * D2R, (0, -.04 * lift, .11 * ck * lift)); cut('aileron-right', 'aileron-right', OUT, .655, .93, .745, 20 * D2R)
    slat = W.get('slats') is not False; sc = .13 if slat else 0.
    if slat: cut('slat-in-right', 'slat', IN, max(.3, w0 + .08), .97, sc, -18 * D2R, (0, -.018 * ck, -.045 * ck)); cut('slat-right', 'slat', OUT, .02, .95, sc, -20 * D2R, (0, -.02 * ck, -.05 * ck))
    v0 = max(.3, w0 + .08)
    S = lambda fo, part, *q, **o: surface(M, fo, 'wing', part, *q, cap=False, **o)
    S(IN, a, w0 - .10, w0 + .03, 0, 1, 4, 40)
    if slat: S(IN, a, w0 + .03, v0, 0, h - GAP, 3, 38); S(IN, a, v0, .97, sc + GAP, h - GAP, 14, 32); S(IN, a, .97, 1, 0, h - GAP, 2, 38); S(IN, 'slat-in-right', v0, .97, 0, sc - GAP, 14, 14)
    else: S(IN, a, w0 + .03, 1, 0, h - GAP, 14, 40)
    S(IN, a, .97, 1, h - GAP, 1, 2, 12); S(IN, 'flap-in-right', w0 + .03, .97, h + GAP, 1, 14, 14, tuck=.07 * ck)
    if slat: S(OUT, a, 0, .02, 0, h - GAP, 2, 38); S(OUT, a, .02, .95, sc + GAP, h - GAP, 26, 32); S(OUT, a, .95, 1, 0, h - GAP, 3, 38); S(OUT, 'slat-right', .02, .95, 0, sc - GAP, 26, 14)
    else: S(OUT, a, 0, 1, 0, h - GAP, 28, 40)
    S(OUT, 'flap-out-right', .02, .60, h + GAP, 1, 18, 14, tuck=.06 * ck); S(OUT, a, 0, .02, h - GAP, 1, 2, 12); S(OUT, a, .60, .655, h - GAP, 1, 3, 12); S(OUT, a, .655, .93, h - GAP, .745 - GAP, 10, 3); S(OUT, 'aileron-right', .655, .93, .745 + GAP, 1, 12, 14); S(OUT, a, .93, 1, h - GAP, 1, 3, 12)
    for fo, n, p, q in lids:                                       # the panels that rise to brake, over a box of ribs
        name = f'spoiler-{n}-right'; cut(name, 'spoiler-right', fo, p, q, .562, -50 * D2R); W_, C_ = np.linspace(p + .004, q - .004, 5), np.linspace(.564, .722, 5); up = fo.point(W_[:, None], C_[None], 1); loc = np.stack([np.broadcast_to(C_, (5, 5)), np.broadcast_to(W_[:, None], (5, 5)), np.ones((5, 5))], -1)
        M.add(name, 'skin', 'wing', orient(Patch('sp', up + [0, .013, 0], loc=loc), (0, 1, 0)), None, True); M.add(name, 'lid', 'lid', orient(Patch('sq', up + [0, .007, 0]), (0, -1, 0)), None, True); M.add(a, 'rail', 'lid', orient(Patch('sr', up + [0, .003, 0]), (0, 1, 0)), None, True)
        rim = np.concatenate([up[0], up[1:, -1], up[-1, :-1][::-1], up[-2::-1, 0]]); M.add(name, 'rail', 'lid', orient(Patch('ss', np.stack([rim + [0, .007, 0], rim + [0, .013, 0]])), (0, .2, 1)), None, True)
    le, ch = r['le'] + zc, r['chord']; st = np.linspace(le - .28 * ch, le + 1.32 * ch, 46); m = np.sin(np.linspace(0, 1, 46) ** .9 * PI) ** .5
    rf = lambda c_: (.10 + .10 * c_) * body.half(20.) * 1.1; M.add(a, 'skin', 'fillet', wing_fillet('f', IN, body, 1, rf, lambda c_: .85 * rf(c_), 0., .995, n=40, k=8, w=(.0, .7)), None, True); M.add(a, 'skin', 'belly', body_loft(st, zc, st * 0, st * 0 - .66 * hh, hw * (.35 + .74 * m), hh * (.10 + .335 * m), 2.4 + .9 * m, 65))
    if semi > 9: tracks(M, IN, (.62,), .012 * semi + .30, .62, .72, .05, [('flap-in-right', 0, 1)]); tracks(M, OUT, (.14, .40), .010 * semi + .28, .72, .72, .04, [('flap-out-right', 0, .6)])
    tip(M, f, OUT, e); T = La['fin']; FIN = Foil((0, T['rootY'] - .25, T['le'] - .25 * T['sweep']), (0, T['topY'], T['tipLE']), T['root'] + .1, T['tip'], .115, .10, (1, 0, 0), crop=(.955, .40)); M.part('rudder', 'rudder', *hinge(FIN, .05, .945, .69), 24 * D2R); S = lambda part, *q, **o: surface(M, FIN, 'fin', part, *q, mir=False, **o); low = .05
    S(a, -.03, low, 0, 1, 3, 40); S(a, low, .947, 0, .69 - GAP, 26, 34); S('rudder', low, .945, .69 + GAP, 1, 26, 14); S(a, .947, 1, 0, 1, 8, 40, tip=True); tip_cap(M, FIN, a, 'fin', 30)
    d = f['tail'].get('dorsal')
    if d:
        x = np.linspace(0, 1, 18); ln = (1.0 + 2.6 * d) * T['root'] * .5; cross = np.linspace(-1, 1, 9); up = d * 1.5 * x ** 1.8 + .25; P = np.stack([np.stack([np.sin(cross * PI / 2) * (.05 + .10 * v) * (1 - .6 * (1 - np.abs(cross))), T['rootY'] - .25 + q * np.sqrt(1 - cross ** 2) - .05 * (np.abs(cross) == 1), T['le'] - ln * (1 - v) + .35 + q * np.sqrt(1 - cross ** 2) * T['sweep']], -1) for v, q in zip(x, up)])
        M.add(a, 'skin', 'fin', orient(Patch('d', P, loc=np.broadcast_to(np.stack([np.full(9, .30), np.full(9, .02), np.sign(cross) + (cross == 0)], -1), (18, 9, 3))), (0, 1, 0)))
    M.bit = 16 if f['tail'].get('alt') else 0; H = La['stab']; b = H['span'] / 2; STAB = Foil((0, H['y'], H['le']), (b, H['y'] + b * H['dihedral'], H['le'] + b * H['sweep']), H['root'], H['tip'], .10, .085, (0, 1, 0), crop=(.955, .38)); M.part('elevator-right', 'elevator', *hinge(STAB, .10, .945, .68), 22 * D2R, mirror='same'); S = lambda part, *q, **o: surface(M, STAB, 'stab', part, *q, cap=False, **o)
    S(a, .0, .10, 0, 1, 3, 36); S(a, .10, .947, 0, .68 - GAP, 20, 30); S('elevator-right', .10, .945, .68 + GAP, 1, 20, 14); S(a, .947, 1, 0, 1, 8, 36, tip=True); tip_cap(M, STAB, a, 'stab', 26); M.bit = 0
    if f['tail']['type'] == 'T': c_ = H['root']; st = np.linspace(H['le'] - .25 * c_, H['le'] + 1.18 * c_, 34) + zc; u = np.sin(np.linspace(0, 1, 34) ** .7 * PI) ** .6; M.add(a, 'skin', 'fin', body_loft(st, zc, st * 0, st * 0 + H['y'], .01 + .085 * c_ * u, .01 + .075 * c_ * u, st * 0 + 2.2, 33))
    return IN, OUT


def gear(M, f):
    La = f['layout']; g = -La['groundOffset']; wells = []
    for l in La['legs']:
        R = l['wheelD'] / 2; k = R / .62; d = l['axle'] - R - g
        if l['kind'] == 'nose': nosewheels(M, l['z'], l['top'] + .25, g + d, R, .72 * R, .62 * R, 100 * D2R, (.6 * k, l['top'] + .1, -1.0 * k), k * 1.25, True); continue
        if l.get('side') == -1: continue
        n = max(1, l['wheels'] // 2); ax = [(i - (n - 1) / 2) * 2.35 * R for i in range(n)]; bogie(M, 'main', l['x'], l['z'], l['top'] + .2, g + d, R, .74 * R, (.72 if n > 1 else .62) * R, ax, (l['x'] - 1.6 * k, l['top'] + .1), ((0, 0, 1), -86 * D2R), .17 * k, k, f.get('truck', 0.) * D2R)
        h = (l['top'] - l['axle']) * .75; M.add('gear-main-right', 'skin', 'plain', box((l['x'] + .85 * R, l['top'] - h * .55, l['z']), (.05, h, 1.7 * R)), None, True); wells.append((l['x'], l['z'], k, l['top']))
    # Where the leg goes in, a slot stands open for as long as it is out: dark, just proud of the skin round it.
    for x, z, k, top in wells:
        M.part('gear-slot-right', 'gear', (x, top, z), (1, 0, 0), 0.)
        for p, zn, kind, bit, t in list(M.out):
            if t.mat != 'skin' or p != 'airframe' or kind not in ('wing', 'belly', 'fillet') or t.V[:, 0].max() < .5: continue
            q, _ = cut_convex(t, [lambda l_, V: np.minimum(V[:, 0] - (x - 1.25 * k), x + .30 * k - V[:, 0]), lambda l_, V: .30 * k - np.abs(V[:, 2] - z)])
            if len(q.F): q.F = q.F[(q.N[:, 1] < -.2)[q.F].all(1)]
            if len(q.F): M.add('gear-slot-right', 'dark', 'slot', plain(q.V + q.N * .012, q.F, q.N), None, True)


traffic.lifting, traffic.gear = lifting, gear


def build(f):
    M = Flown(f); body = fuselage(M, f); IN, OUT = lifting(M, f, body); engines(M, f, body, IN, OUT); gear(M, f); lamps(M, f); near.extras(M, f, body, IN, OUT); return M


def openness(M, f):
    """how much of the open sky and ground a point sees in flight, doors shut and wheels away; the flight deck on a finer grid of its own (bake.py's rules)"""
    out = M.out; off = np.cumsum([0] + [len(o[4].V) for o in out]); V, N = np.concatenate([o[4].V for o in out]), unit(np.concatenate([o[4].N for o in out])); F = np.concatenate([o[4].F + q for o, q in zip(out, off)]); each = lambda fn: np.concatenate([np.full(len(o[4].V), fn(o)) for o in out])
    away = each(lambda o: o[0].startswith(('gear', 'wheel')) or o[4].mat == 'glass' or o[2] in ('lid', 'slot')); dark = shade(V, N, F, away, 48, 1100); room = each(lambda o: o[2] in ('tub', 'crew')); end = V[room, 2].max() + .4; close = (V[:, 2] < end) & ~away; keep = close[F].all(1); idx = np.unique(F[keep]); to = np.full(len(V), -1); to[idx] = np.arange(len(idx))
    q = shade(V[idx], N[idx], to[F[keep]], np.zeros(len(idx), bool), 34, 760); inside = room[idx]; dark[idx[inside]] = q[inside]; open_ = np.clip(1 - dark, .06, 1); open_[away] = 1; duct = {}
    for o, a, b in zip(out, off, off[1:]):
        v, kind, mat, t = open_[a:b], o[2], o[4].mat, o[4]
        if mat == 'skin': v = np.maximum(v, .46) if kind != 'well' else v
        if kind == 'duct': z = t.V[:, 2]; v = np.minimum(v, .80 * np.exp(-np.abs(z - z.min()) / 1.5) + .012)
        elif kind == 'fan': z = t.V[:, 2]; v = .46 - .32 * (z - z.min()) / max(np.ptp(z), .02) if mat in ('vane', 'edge', 'whirl') and o[0].startswith('fan') else np.full(b - a, .06 if mat == 'dark' else .42)      # a blade lies open at its edge and goes into the shade of the next one
        elif kind == 'cascade': v = np.full(b - a, .45)
        elif kind == 'crew': v = np.maximum(v, .34)
        elif kind == 'well' or mat == 'bay': v = np.full(b - a, .5)
        elif kind in ('window', 'lid'): v = np.full(b - a, .9)
        elif mat == 'rail': v = np.minimum(v, .14)
        open_[a:b] = v
    return [open_[a:b] for a, b in zip(off, off[1:])]


def place(M, f, o):
    p, zone, kind, _, t = o
    if kind == 'body' or (kind == 'door' and t.mat == 'skin'):
        uv = near.place(f, M, zone, 'body', t); uv = np.asarray(uv); uv[:, 0] = np.clip((t.V[:, 2] + M.info['zc']) / f['length'], 0, 1); return uv
    return near.place(f, M, zone, kind, t)


def texels(f):
    """texels a metre of the hull on the sheet (near/sheet.json), along it or round it, whichever are fewer"""
    a, b = f['fus']['w'] / 2, f['fus']['h'] / 2; _, _, w, h = near.SHEET['tiles']['hull']; return round(min(w / f['length'], (h - 2 * near.SHEET['edge']) / (PI * (3 * (a + b) - math.sqrt((3 * a + b) * (a + 3 * b))))), 1)


def write(M, f, dir_):
    La, A, zc, L = f['layout'], f['layout']['anchors'], M.info['zc'], f['length']; os.makedirs(dir_, exist_ok=True); ids = {r['name']: i for i, r in enumerate(M.rig)}; out = {k: [[] for _ in range(5)] + [0] for k in ('skin', 'hard', 'glass')}; skins = [o[4].V for o in M.out if o[4].mat == 'skin']
    M.out[:] = [o for o in M.out if len(o[4].F)]; uvs = [np.nan_to_num(np.asarray(place(M, f, o))) if o[4].mat == 'skin' else np.zeros((len(o[4].V), 2)) for o in M.out]; ao = openness(M, f)      # place() may take points twice along a seam, so it comes first
    for (part, zone, kind, bit, t), uv, a in zip(M.out, uvs, ao):
        o = out[t.mat if t.mat in ('skin', 'glass') else 'hard']; n = len(t.V); rig = np.stack([np.full(n, ids.get(part, 0)), np.full(n, PALETTE.index(t.mat)), np.clip(a * 255, 0, 255), np.zeros(n)], 1).astype(np.uint8)
        for q, v in zip(o, (t.V, unit(t.N), uv, rig, t.F + o[5])): q.append(v)
        o[5] += n
    V = np.concatenate(skins); top = np.abs(V[:, 0]).max(); tip_ = V[np.abs(V[:, 0]) > top - .12]; g = -La['groundOffset']; main = next(l for l in La['legs'] if l.get('side') == 1); nose = next(l for l in La['legs'] if l['kind'] == 'nose'); eng = [e for e in La['engines'] if not e.get('variant') or e['variant'] & M.want]; p = lambda q: [round(float(v), 3) for v in q]; at = lambda n: p((A[n]['x'], A[n]['y'], A[n]['z']))
    land = A['landing'] if isinstance(A['landing'], list) else [A['landing']]; crew = M.info['nose']['crew'][1]; high = np.concatenate([o[4].V[:, 1] for o in M.out]).max()
    info = dict(flex=[f['fus']['w'] / 2 * 1.02, FLEX[f['id']], La['semi'] - f['fus']['w'] / 2], span=float(2 * top), height=float(high - g), clearance=-g, eye=p((crew[0], crew[1] + .02, crew[2] - zc - .10)), engines=[dict(pos=p((e['x'], e['y'], e['z'] + .40 * e['len'])), radius=round(.165 * e['d'], 3)) for e in eng], nozzle=None, tips=[p((sg * (top - .03), tip_[:, 1].mean(), tip_[:, 2].max())) for sg in (-1, 1)],
                lights=dict(tail=at('tail'), beacon=at('beaconBottom'), landing=[p((sg * abs(q['x']), q['y'], q['z'])) for q in land[:1] for sg in (-1, 1)], nav=at('navR')), gear=dict(points=[p((sg * main['x'], main['axle'], main['z'])) for sg in (-1, 1)] + [p((0, nose['axle'], nose['z']))], radius=main['wheelD'] / 2, noseRadius=nose['wheelD'] / 2), axles=max(1, main['wheels'] // 2), wing=[[*p((q['x'], q['le'], q['le'] + q['chord'], q['y']))] for q in f['wingAt']], body=p((f['fus']['w'] / 2, f['fus']['h'] / 2, -L / 2, L / 2 - .1 * f['fus']['tail'])), outline=[p(q) for q in ((0, -.1 * f['fus']['h'], -L / 2), (top, tip_[:, 1].mean(), .3 * tip_[:, 2].min() + .7 * tip_[:, 2].max()), (La['stab']['span'] / 2, La['stab']['y'], La['stab']['le'] + La['stab']['span'] / 2 * La['stab']['sweep'] + La['stab']['tip']), (0, La['fin']['topY'], La['fin']['tipLE'] + La['fin']['tip']), (0, .3 * f['fus']['h'], L / 2))], house=[[.54, .547, .55], [.020, .084, .250], [.62, .29, .035]], metal=[.54, .54, .55], coat=near.coat(f))
    raw, blob, at_ = {}, [], 0
    for k, o in out.items():
        raw[k] = {}
        for n, a in dict(position=np.concatenate(o[0]).astype('<f4'), normal=np.concatenate(o[1]).astype('<f4'), uv=np.concatenate(o[2]).astype('<f4'), rig=np.concatenate(o[3]), index=np.concatenate(o[4]).astype('<u4')).items(): b = a.tobytes(); b += bytes(-len(b) % 4); raw[k][n] = [at_, a.dtype.str, list(a.shape)]; blob.append(b); at_ += len(b)
    open(os.path.join(dir_, 'raw.bin'), 'wb').write(b''.join(blob)); rig = [dict(name=r['name'], parent=r['parent'], drive=r['drive'], pivot=[float(v) for v in r['pivot']], axis=[float(v) for v in r['axis']], range=float(r['range']), travel=[float(v) for v in r['travel']]) for r in M.rig]
    json.dump(dict(slug=f['id'], fan=FAN[f['id']][0], length=L, ppm=texels(f), palette=[[*model.MATERIALS[m][0], *(*model.MATERIALS[m][1:], 0)[:4]] for m in PALETTE], parts=rig, meshes=raw, **info), open(os.path.join(dir_, 'model.json'), 'w')); return {k: sum(len(q) for q in o[4]) for k, o in out.items()}, len(rig)


if __name__ == '__main__':
    fleet = json.load(open(sys.argv[1]))
    for f in fleet:
        if f['id'] in sys.argv[3:]: t0 = time.time(); M = build(f); print(f['id'], *write(M, f, os.path.join(sys.argv[2], f['id'])), f'{time.time() - t0:.1f}s', flush=True)
