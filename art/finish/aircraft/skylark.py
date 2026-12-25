"""Skylark, the high-wing single: 9.0 m long, 11.0 m span, 2.9 m tall, propeller 1.96 m. s = station in metres aft of the spinner's tip; z = s - 4.0, y = 0 is the thrust line.

A boxy cabin full of glass under a braced wing, spring legs with spatted wheels, four seats and a pilot who can see the ground."""
from liner import *
from fighter import antennas

L = 9.0
ZC = 4.0
Z = lambda s: s - ZC
P_ = lambda xs, ys, k=.10, tip=0.: Prof(xs, ys, sigma=k, tip=tip)
half = P_([.40, .55, .8, 1.3, 1.9, 2.7, 3.7, 4.5, 5.4, 6.7, 8.0, 8.86], [.235, .40, .485, .525, .560, .585, .575, .505, .365, .205, .100, .035])
top = P_([.40, .55, .8, 1.3, 1.78, 2.05, 2.55, 2.85, 3.3, 4.2, 4.75, 5.3, 6.2, 7.4, 8.86], [.22, .335, .395, .435, .465, .66, 1.055, 1.15, 1.17, 1.13, .98, .76, .53, .40, .33])
bot = P_([.40, .55, .8, 1.3, 1.9, 3.0, 4.3, 5.4, 6.8, 8.0, 8.86], [-.26, -.42, -.52, -.62, -.70, -.735, -.66, -.42, -.10, .10, .21])
mid = P_([.40, 1.5, 3, 4.5, 6, 8.86], [-.02, -.10, -.05, .02, .16, .27])
qu = P_([.40, 1.0, 1.8, 2.8, 4.2, 5.4, 8.86], [2.3, 2.8, 3.0, 3.6, 3.4, 2.6, 2.2])
ql = P_([.40, 1.2, 3, 5, 8.86], [2.3, 2.9, 3.1, 2.6, 2.2])
BODY = Body(ZC, half, top, bot, mid, qu, ql)
flat = lambda c, tc: naca4(c, tc)
IN = Foil((0, 1.075, Z(2.62)), (2.95, 1.165, Z(2.62)), 1.66, 1.66, .125, .125, (0, 1, 0), half=flat, camber=.020, te=.004)
OUT = Foil((2.95, 1.165, Z(2.62)), (5.44, 1.26, Z(2.84)), 1.66, 1.12, .125, .115, (0, 1, 0), half=flat, camber=.020, te=.004, crop=(.93, .30))
FIN = Foil((0, .36, Z(7.05)), (0, 1.76, Z(8.02)), 1.62, .86, .10, .09, (1, 0, 0), half=flat, crop=(.93, .35))
STAB = Foil((0, .33, Z(7.62)), (1.72, .33, Z(7.88)), 1.12, .74, .10, .09, (0, 1, 0), half=flat, crop=(.92, .30))
STRUT = Foil((.50, -.50, Z(2.92)), (2.62, 1.05, Z(3.18)), .15, .15, .34, .34, (-.59, .81, 0), half=flat, te=.012)
GND = -1.36
PANES = ((1.2, 33., .50, .53, 1.00, 1.01),)
SIDE = (((2.12, .60), (2.46, .60), (2.46, .985), (2.42, .985)), ((2.52, .47), (3.50, .47), (3.56, .99), (2.52, .99)), ((3.62, .47), (4.22, .50), (4.44, .82), (4.28, .955), (3.66, .985)))
W0 = .56 / 2.95


def build(M):
    M.info['zc'] = ZC; cabin(M); wings(M); nose(M); gear(M)
    M.info.update(span=11.0, height=3.12, clearance=-GND, eye=[-.26, .76, Z(3.02)], engines=[], nozzle=None, prop=dict(pos=[0, 0, Z(.30)], radius=.98, blades=3), tips=[[sg * 5.42, 1.26, Z(3.75)] for sg in (-1, 1)],
                  lights=dict(tail=[0, .28, Z(8.95)], beacon=[0, 1.80, Z(8.4)], landing=[[-4.1, 1.2, Z(2.75)], [4.1, 1.2, Z(2.75)]]),
                  gear=dict(points=[[-1.18, GND + .20, Z(3.72)], [1.18, GND + .20, Z(3.72)], [0, GND + .17, Z(1.28)]], radius=.20, noseRadius=.17), house=[[.56, .565, .555], [.020, .084, .250], [.62, .27, .035]], metal=[.55, .55, .56])


def cabin(M):
    st = np.concatenate([np.linspace(.40, .62, 14), np.linspace(.62, 1.7, 26)[1:], np.linspace(1.7, 5.0, 100)[1:], np.linspace(5.0, 8.86, 44)[1:]]); t = tri(BODY.patch('body', st, 121, crowd=.10)); M.part('canopy', 'canopy', (0, 0, 0)); M.part('cabin', 'cabin', (0, 0, 0))
    az = lambda V: np.degrees(np.arctan2(np.abs(V[:, 0]), 3.05 - ZC - V[:, 2]))
    for a0, a1, b0, b1, t0, t1 in PANES:
        for sg in (1, -1): at = lambda V, p, q: p + (q - p) * (az(V) - a0) / (a1 - a0); g, t = cut_convex(t, [lambda l, V: V[:, 0] * sg, lambda l, V: az(V) - a0, lambda l, V: a1 - az(V), lambda l, V: V[:, 1] - at(V, b0, b1), lambda l, V: at(V, t0, t1) - V[:, 1], lambda l, V: 2.6 - ZC - V[:, 2]]); M.add('canopy', 'rail', 'rail', walls(g, .024, -1)); M.add('canopy', 'glass', 'glass', plain(g.V - g.N * .006, g.F, g.N))
    t = side_panes(M, t, SIDE, ZC); back, t = cut_convex(t, [lambda l, V: .33 - np.abs(V[:, 0]), lambda l, V: l[:, 0] - 4.58, lambda l, V: 5.16 - l[:, 0], lambda l, V: V[:, 1] - .62]); M.add('canopy', 'glass', 'glass', plain(back.V - back.N * .006, back.F, back.N)); M.add('canopy', 'rail', 'rail', walls(back, .024, -1)); M.add('airframe', 'skin', 'body', t, 'body')
    room = np.linspace(1.86, 4.9, 34); shell = tri(BODY.patch('room', room, 61)); mat = 'door'      # a light lining: the glass is large and shows it
    for sg in (1, -1): _, shell = cut_convex(shell, [lambda l, V: V[:, 0] * sg - .12, lambda l, V: V[:, 1] - .46, lambda l, V: 1.0 - V[:, 1], lambda l, V: V[:, 2] + ZC - 1.95, lambda l, V: 4.45 - V[:, 2] - ZC])
    _, shell = cut_convex(shell, [lambda l, V: V[:, 1] - .46, lambda l, V: 2.55 - V[:, 2] - ZC]); _, shell = cut_convex(shell, [lambda l, V: V[:, 1] - .60, lambda l, V: V[:, 2] + ZC - 4.5]); M.add('cabin', mat, 'tub', inner(shell, .030))
    for s, f in ((1.86, 1), (4.9, -1)): r = BODY.ring(s)[::20]; M.add('cabin', 'cockpit', 'tub', cap(np.concatenate([r * .96, np.full((len(r), 1), Z(s))], 1), (0, 0, f)))
    q = np.linspace(-1, 1, 17); M.add('cabin', 'cockpit', 'crew', orient(Patch('shield', np.array([np.stack([q * .50, h - .05 * q ** 4, Z(s + .04 * q ** 2)], -1) for h, s in ((.44, 1.92), (.47, 2.06), (.47, 2.20), (.44, 2.27))])), (0, 1, .1))); M.add('cabin', 'panel', 'crew', orient(Patch('panel', np.array([np.stack([q * .49, h - .04 * q ** 4, Z(s + .04 * q ** 2)], -1) for h, s in ((.43, 2.25), (.08, 2.20))])), (0, 0, 1))); M.add('cabin', 'cockpit', 'crew', orient(Patch('floor', np.array([[[g * .5, -.42, Z(s)] for g in (-1, 1)] for s in (1.9, 4.8)])), (0, 1, 0)))
    crew(M, -.26, .76, Z(3.02), 1)
    for x, s in ((.26, 3.10), (-.25, 3.98), (.25, 3.98)): M.add('cabin', 'seat', 'crew', box((x, .22, Z(s + .20)), (.42, .74, .11), -.10)); M.add('cabin', 'seat', 'crew', box((x, .68, Z(s + .19)), (.24, .17, .08), -.10, 5)); M.add('cabin', 'seat', 'crew', box((x, -.14, Z(s)), (.44, .12, .44)))


def wings(M):
    a = 'airframe'; cut = lambda n, dr, f, w0, w1, c, r, mode='span': M.part(n, dr, *hinge(f, w0, w1, c), r, mirror='mirror' if mode == 'span' else 'same')
    cut('flap-right', 'flap', IN, W0 + .02, .985, .74, 34 * D2R); cut('aileron-right', 'aileron-right', OUT, .03, .90, .76, 20 * D2R)
    f = lambda *q, **k: surface(M, IN, 'wing', *q, cap=False, **k); f(a, 0, W0 + .02, 0, 1, 6, 44); f(a, W0 + .02, 1, 0, .74 - GAP, 20, 36); f(a, .985, 1, .74 - GAP, 1, 2, 12); f('flap-right', W0 + .02, .985, .74 + GAP, 1, 18, 14)
    f = lambda *q, **k: surface(M, OUT, 'wingtip', *q, cap=False, **k); f(a, 0, .03, 0, 1, 2, 44); f(a, .03, .905, 0, .76 - GAP, 20, 36); f(a, .905, 1, 0, 1, 14, 44, tip=True); f('aileron-right', .03, .90, .76 + GAP, 1, 18, 14); tip_cap(M, OUT, a, 'wingtip')
    st = np.linspace(2.35, 4.75, 44); f_ = np.sin(np.clip((st - 2.35) / 2.4, 0, 1) ** .75 * PI) ** .55; M.add(a, 'skin', 'crown', body_loft(st, ZC, st * 0, 1.03 + .02 * f_ - .10 * np.clip((st - 3.8) / .95, 0, 1), .10 + .52 * f_, .02 + .135 * f_, 2.6 + 0 * st, 61), 'crown')
    for sd in (1, -1): w, c = np.linspace(0, 1, 10), (1 - np.cos(np.linspace(0, PI, 18))) * .5; M.add(a, 'skin', 'strut', orient(Patch('s', STRUT.point(w[:, None], c[None], sd), uv=np.stack([np.broadcast_to(c[None] * .15 + .3 * (sd > 0), (10, 18)), np.broadcast_to(w[:, None] * 2.6, (10, 18))], -1)), STRUT.up * sd), 'strut', True, True)
    M.part('rudder', 'rudder', *hinge(FIN, .04, .92, .62), 24 * D2R); f = lambda *q, **k: surface(M, FIN, 'fin', *q, mir=False, **k); f(a, -.05, .04, 0, 1, 3, 36); f(a, .04, .925, 0, .62 - GAP, 18, 30); f(a, .925, 1, 0, 1, 10, 36, tip=True); f('rudder', .04, .92, .62 + GAP, 1, 18, 14); tip_cap(M, FIN, a, 'fin')
    cut('elevator-right', 'elevator', STAB, .07, .92, .60, 24 * D2R); f = lambda *q, **k: surface(M, STAB, 'stab', *q, share=('up', 'lo'), **k); f(a, .0, .07, 0, 1, 3, 36); f(a, .07, .925, 0, .60 - GAP, 16, 30); f(a, .925, 1, 0, 1, 8, 36, tip=True); f('elevator-right', .07, .92, .60 + GAP, 1, 16, 14); tip_cap(M, STAB, a, 'stab')
    st = np.linspace(4.9, 7.6, 26); rows = [[[g * .022 * (1 - .4 * u), float(top(s)) - .02 + hh * h, Z(s)] for g, h in ((-1, 0), (-.8, .7), (0, 1), (.8, .7), (1, 0))] for s, u in zip(st, np.linspace(0, 1, 26)) for hh in (.40 * u ** 2.2 + .004,)]; P = np.array(rows); M.add(a, 'skin', 'dorsal', orient(Patch('d', P, uv=np.stack([P[..., 2] + ZC, P[..., 1]], -1), loc=np.stack([P[..., 2] + ZC, P[..., 0], P[..., 1]], -1)), (0, 1, 0)), 'dorsal')
    for sg, m in ((1, 'lampgreen'), (-1, 'lampred')): c = OUT.point(np.array(.97), np.array(.10), 0); M.add(a, m, 'lamp', ball((sg * (c[0] + .01), c[1], c[2] + .02), (.035, .025, .09), 12))
    M.add(a, 'lampwhite', 'lamp', ball((0, .27, Z(8.90)), (.025, .025, .04), 12)); M.add(a, 'lampred', 'lamp', ball((0, 1.80, Z(8.46)), (.03, .05, .05), 12)); antennas(M, ZC, lambda x, s: float(top(s)) + (.06 if s < 4.3 else 0), lambda x, s: float(bot(s)), ((3.6, .17, False), (4.05, .14, False), (4.4, .14, True)), chord=.095)


def nose(M):
    M.part('prop', 'prop', (0, 0, Z(.30)), (0, 0, 1), 1.); M.part('blades', 'blades', (0, 0, Z(.30)), (0, 0, 1), 0., parent='prop'); sp = np.linspace(0, 1, 24); M.add('prop', 'skin', 'spinner', orient(Patch('spinner', lathe([(.40 * t ** 1.5, max(.19 * math.sin(PI / 2 * t) ** .82, .002)) for t in sp], (0, 0, Z(0)), sides=48).P, closed_v=True)), 'spinner'); M.add('prop', 'dark', 'cap', orient(lathe([(.40, .19), (.40, .03)], (0, 0, Z(0)), sides=32), (0, 0, 1)))
    propeller(M, 'blades', (0, 0, Z(.30)), .98, 3, lambda r: np.interp(r, [0, .2, .35, .55, .8, .95, 1.], [.09, .10, .145, .155, .13, .10, .04]), lambda r: np.interp(r, [0, .2, .5, 1], [70, 54, 34, 19]), lambda r: np.interp(r, [0, .2, .4, 1], [.5, .30, .13, .07]))
    M.add('airframe', 'dark', 'cap', cap(np.concatenate([BODY.ring(.405)[::16] * .985, np.full((75, 1), Z(.405))], 1), (0, 0, -1)))
    for sg in (1, -1):                                                # two cheeks of cooling air, the exhaust, the pilot's step
        x = np.linspace(.20, .385, 9); lo, hi = -.17 + .5 * (x - .29) ** 2 * 8, .15 - (x - .29) ** 2 * 8 * .6; M.add('airframe', 'cockpit', 'intake', orient(Patch('i', np.stack([np.stack([sg * x, lo, np.full(9, Z(.396))], -1), np.stack([sg * x, hi, np.full(9, Z(.396))], -1)])), (0, 0, -1))); M.add('airframe', 'rail', 'intake', tube(np.concatenate([np.stack([sg * x, lo, np.full(9, Z(.394))], -1), np.stack([sg * x, hi, np.full(9, Z(.394))], -1)[::-1], [[sg * x[0], lo[0], Z(.394)]]]), .010, 6))
    M.add('airframe', 'steel', 'exhaust', orient(tube([[.20, -.60, Z(1.30)], [.21, -.76, Z(1.40)], [.21, -.80, Z(1.62)]], .034, 12)))


def gear(M):
    a = 'airframe'; R, ax = .20, GND + .20
    P = np.array([[[x + sx * .055, y, Z(3.72 + sz * .10 * (1 - .35 * u))] for sx, sz in ((0, -1), (.35, -.4), (.35, .4), (0, 1), (-.35, .4), (-.35, -.4), (0, -1))] for u, x, y in zip(np.linspace(0, 1, 12), .42 + .68 * np.linspace(0, 1, 12) ** .85, -.60 - (ax * -1 - .60) * np.linspace(0, 1, 12) ** 1.25)]); M.add(a, 'skin', 'leg', orient(Patch('l', P, uv=np.stack([np.broadcast_to(np.arange(7) * .08, (12, 7)), np.broadcast_to(np.linspace(0, 1, 12)[:, None], (12, 7))], -1), closed_v=True)), 'leg', True, True)
    M.part('wheel-right', 'roll', (1.18, ax, Z(3.72)), (1, 0, 0), 1.); roll(M, 'wheel-right', (1.18, ax, Z(3.72)), R, .15, True); st = np.linspace(3.36, 4.28, 34); u = (st - 3.36) / .92; r = np.sin(np.clip(u, 0, 1) ** .72 * PI) ** .62
    pant = lambda x, s0, k, n: tri(body_loft(s0 + (st - 3.72) * k, ZC, st * 0 + x, GND + (.235 + .035 * u) * k, (.004 + .118 * r) * k, (.004 + .165 * r) * k, st * 0 + 2.3, 41))
    M.add(a, 'skin', 'spat', trim(pant(1.18, 3.72, 1., 0), lambda l, V: V[:, 1] - GND - .115), 'spat', True, True); M.part('leg-nose', 'castor', (0, GND + .17, Z(1.28)), (0, 1, 0), -.45); M.part('wheel-nose', 'roll', (0, GND + .17, Z(1.28)), (1, 0, 0), 1., parent='leg-nose'); roll(M, 'wheel-nose', (0, GND + .17, Z(1.28)), .17, .125, False)
    M.add('leg-nose', 'skin', 'spat', trim(pant(0, 1.28, .86, 1), lambda l, V: V[:, 1] - GND - .098), 'spat-nose'); strut(M, 'leg-nose', [0, GND + .30, Z(1.24)], [0, -.55, Z(1.16)], .028, sides=14)
