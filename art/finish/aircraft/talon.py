"""Talon, the heavy twin: 17.0 x 13.6 m. Raked box intakes under broad strakes, a flat back between two engines, slot nozzles, tails canted far out.

s = station in metres aft of the nose; z = s - 8.5.
"""
from deck import Deck, trunk
from fighter import *
from liner import tracks

L = 17.0
Z = lambda s: s - L / 2
XW, SW0, SW1 = 2.42, 7.50, 13.60
END = 15.10
P_ = lambda xs, ys, k=.25, tip=0: Prof(xs, ys, sigma=k, tip=tip)
edge_x = P_([0, .15, .4, .8, 1.5, 2.4, 3.4, 4.2, 4.9, 5.6, 6.3, 7.0, SW0], [.013, .080, .170, .290, .455, .625, .780, .930, 1.22, 1.62, 1.98, 2.27, XW], .15, .8)
hump_y = P_([2.2, 2.75, 3.2, 3.8, 4.4, 5.0, 5.7, 6.6, 8, 10, 12, 14, END], [-.25, .315, .585, .835, .945, .955, .895, .800, .705, .625, .540, .455, .41], .22)
hump_w = P_([2.2, 2.75, 3.2, 3.8, 4.4, 5.2, 6.2, 8, 11, END], [.10, .285, .425, .535, .585, .590, .560, .50, .42, .34], .2)
nx = P_([5.7, 7.5, 10, 12.5, END], [1.44, 1.43, 1.36, 1.26, 1.20], .3); ny = P_([5.7, 7.5, 10, 12.5, END], [-.50, -.47, -.36, -.17, -.05], .4)
na = P_([5.7, 7.5, 10, 12.5, END], [.47, .52, .585, .60, .56], .3); nb = P_([5.7, 7.5, 10, 12.5, 14, END], [.52, .54, .60, .575, .45, .385], .3)
nq = P_([5.7, 7.5, 10, 12.5, END], [8, 7, 5, 4.2, 6.0], .4); nskew = P_([5.7, 7.5, 10, END], [-.26, -.18, 0, 0], .4)
BX = 2.02
D = Deck(L / 2, END, edge_x, P_([0, .6, 1.4, 2.4, 3.6, 5, 6.2, SW0, END], [-.27, -.235, -.19, -.13, -.07, -.015, .03, .05, .05], .35, .8),
         P_([0, .25, .6, 1.2, 2, 3, 4, 5, 6, 7.5, 10, 13, END], [-.263, -.195, -.120, -.010, .115, .235, .325, .390, .430, .455, .450, .400, .345], .3, .9),
         P_([0, .25, .6, 1.2, 2, 3, 4, 5, 6, 8, 10, 13, END], [-.278, -.345, -.415, -.510, -.610, -.710, -.780, -.815, -.800, -.690, -.560, -.420, -.340], .3, .9),
         P_([0, 5, 7, 9, 12, END], [1.0, 1.02, 1.62, 1.92, 1.82, 1.72], .4), P_([0, 4, 5, 6.5, 9, 13, END], [.7, .82, .86, .84, .74, .60, .5], .4), (XW, SW0, SW1), (2.2, hump_y, hump_w, P_([2.2, 5.5, 8, END], [.18, .22, .34, .40], .3)),
         ridges=[(8.0, nx, P_([8, 9.5, 11.5, 13.5, END], [-.2, .30, .455, .425, .345], .4), P_([8, END], [.62, .60], 0), .40), (11.2, lambda s: BX + 0 * s, P_([11.2, 12.4, 13.6, END], [-.1, .16, .20, .14], .3), P_([11.2, END], [.26, .24], 0), .22)], blend=(4.0, 6.4), shelf=lambda s: .16 * sstep(13.3, 14.2, s), square=3.4)
edge, rim, deck_top, deck_bot = D.edge, D.rim, D.up, D.lo
glass_w = P_([2.72, 2.84, 3.2, 3.8, 4.4, 5.2, 5.9, 6.2], [0, .115, .325, .465, .515, .518, .485, .47], .05); GLASS0, GLASS1 = 2.74, 5.92; glass_end = lambda x: GLASS1 + .05 - .30 * np.abs(x)
foot_top = lambda s: np.minimum(hump_w(np.maximum(s, 2.3)), .66 * edge(s)); foot_bot = lambda s: np.minimum(D.belly(s), .74 * edge(s))
lip_station = lambda x, y: 5.62 + (x - .97) * .92 + (-.02 - y) * -.42            # raked the other way: the lower lip leads


def ring(s): ex, ey = superellipse(np.linspace(-PI / 2, 1.5 * PI, 1200), float(na(s)), float(nb(s)), float(nq(s))); return np.stack([float(nx(s)) + ex + float(nskew(s)) * ey, float(ny(s)) + ey], -1)


WING = Foil((XW, .050, Z(SW0)), (6.8, -.02, Z(12.30)), SW1 - SW0, 1.36, .0575, .042, (0, 1, 0), crop=(.955, .42))      # a hair thicker than the deck's edge, so the joint is a lap and not a slit
CANT = 40 * D2R; _fd = np.array([np.sin(CANT), np.cos(CANT), 0]); _fr = np.array([BX - .06, .02, Z(11.75)])
FIN = Foil(_fr, _fr + _fd * 2.85 + np.array([0, 0, 2.62]), 3.55, 1.25, .050, .045, (np.cos(CANT), -np.sin(CANT), 0), crop=(.93, .40))
STAB = Foil((2.29, .03, Z(14.10)), (4.30, -.04, Z(15.78)), 2.75, 1.10, .045, .040, (0, 1, 0), crop=(.93, .36))
GND = -2.30
SLOT = .0038                                                    # the sky shows through the gap before a rudder
NOSE_BAY = (.25, 3.05, 5.25); MAIN_BAY = (-52., 46., 9.05, 10.95, .0060)
trunk_deg = lambda V: np.degrees(np.arctan2(V[:, 1] - ny(V[:, 2] + L / 2), V[:, 0] - nx(V[:, 2] + L / 2)))


def build(M):
    M.info['zc'] = L / 2; hull(M); wings(M); slots(M); cockpit(M); gear(M); fittings(M)
    M.info.update(span=13.6, height=4.6, clearance=-GND, eye=[0, .62, Z(4.55)], engines=[dict(pos=[sg * 1.20, -.045, Z(16.25)], radius=.40) for sg in (-1, 1)], nozzle=[1.20, -.045, Z(END), 1.15], tips=[[sg * 6.8, -.02, Z(13.2)] for sg in (-1, 1)],
                  lights=dict(tail=[0, .20, Z(15.6)], beacon=[0, -.80, Z(8.2)], landing=[[0, -1.1, Z(4.3)], [0, -1.1, Z(4.3)]]), gear=dict(points=[[-1.86, GND + .42, Z(10.55)], [1.86, GND + .42, Z(10.55)], [0, GND + .30, Z(4.72)]], radius=.42, noseRadius=.30),
                  house=[[.222, .250, .244], [.128, .136, .130], [.60, .255, .075]], metal=[.34, .31, .285])


def hull(M):
    a, b = D.sheets((260, 210), foot_top, foot_bot); top = tri(a)
    glass, top = cut_convex(top, [lambda l, V: glass_end(np.maximum(l[:, 1], 0)) - l[:, 0], lambda l, V: glass_end(np.minimum(l[:, 1], 0)) - l[:, 0], lambda l, V: np.minimum(glass_w(l[:, 0]) - np.abs(l[:, 1]), l[:, 0] - GLASS0)])
    M.part('canopy', 'canopy', (0, .50, Z(6.0)), (1, 0, 0), 38 * D2R); M.add('airframe', 'skin', 'deck-top', top, 'deck-top'); M.add('canopy', 'glass', 'glass', glass); bot = trim(tri(b), lambda l, V: np.minimum(l[:, 0] - 8.2, .42 - np.abs(np.abs(l[:, 1]) - nx(l[:, 0]))), -1)
    w, b0, b1 = NOSE_BAY; bay, bot = cut_convex(bot, [lambda l, V: w - l[:, 1], lambda l, V: w + l[:, 1], lambda l, V: l[:, 0] - b0 - l[:, 1], lambda l, V: l[:, 0] - b0 + l[:, 1], lambda l, V: b1 - l[:, 0] - l[:, 1], lambda l, V: b1 - l[:, 0] + l[:, 1]])
    M.add('airframe', 'skin', 'deck-bot', bot, 'deck-bot'); well(M, bay, .46, 6, False); yh = float(deck_bot(w, 4.1))
    for sg, n in ((1, 'right'), (-1, 'left')): door(M, f'door-nose-{n}', trim(bay, lambda l, V: l[:, 1] * sg), 'deck-bot', 'deck-bot', (sg * w, yh, Z(4.1)), sg * 97 * D2R, False)
    st = np.concatenate([np.linspace(0, 1, 26) ** 1.4 * 2.4, np.linspace(2.4, 9.8, 60)[1:]]); tr, lip, duct = trunk(ring, lip_station, (1.36, -.22, .47, 10.0), L / 2, 5.70, END, st, 2.2); orient(tr); orient(lip); orient(duct); duct.N, duct.flip = -duct.N, not duct.flip
    under = lambda V: (lambda x, s: np.minimum(deck_bot(x, s) + .14, deck_top(x, s) - .02))(np.minimum(V[:, 0], edge(V[:, 2] + L / 2) - .01), V[:, 2] + L / 2); t = trim(tri(tr), lambda l, V: np.minimum(V[:, 1] - under(V), l[:, 0] - 8.0), -1); qm, qh, m0, m1, sl = MAIN_BAY
    bay, t = cut_convex(t, [lambda l, V: np.cos((trunk_deg(V) - qm) * D2R) - math.cos(qh * D2R), *[(lambda l, V, a=a, g=g: a * (V[:, 2] + L / 2 - (m0 if a > 0 else m1)) - g * sl * (trunk_deg(V) - qm)) for a in (1, -1) for g in (1, -1)]])
    M.add('airframe', 'skin', 'trunk', t, 'trunk', True); well(M, bay, .24, 6, True); top_ = bay.V[np.argmax(bay.V[:, 1])]; door(M, 'door-main-right', bay, 'trunk', 'trunk', (top_[0], top_[1], Z(10.0)), 90 * D2R, True)
    M.add('airframe', 'lip', 'lip', lip, None, True); M.add('airframe', 'duct', 'duct', duct, None, True); M.part('fan-right', 'fan', (1.36, -.22, Z(9.96)), (0, 0, 1), 1.); fan(M, 'fan-right', (1.36, -.22, Z(9.96)), .47)
    y = np.linspace(-.92, -.02, 12); r = -.42 * (-.02 - y); xo = np.array([float(ring(5.75)[:, 0].min())] * 12) + .20 * (y + .5) * -1; bk = np.array([0, 0, 1.3]); e_ = np.stack([np.full(12, .90), y, Z(6.15 + r)], 1)       # boundary-layer splitter
    for x, sg in ((np.full(12, .84), -1), (xo + .03, 1)): q = np.stack([x, y, Z(6.75 + r)], 1); M.add('airframe', 'primer', 'diverter', orient(Patch('d', np.stack([e_, q, q + bk])), (sg, 0, -.3)), None, True)
    x = np.linspace(-1, 1, 121) * (float(edge(np.array(END))) - .001); M.add('airframe', 'rail', 'cap', orient(Patch('b', np.stack([np.stack([x, deck_bot(x, END), np.full(121, Z(END - .03))], -1), np.stack([x, deck_top(x, END) - .012, np.full(121, Z(END - .03))], -1)])), (0, 0, 1)))
    st = np.linspace(13.6, 16.55, 26); p = body_loft(st, L / 2, st * 0, np.interp(st, [13.6, 15.1, 16.55], [.02, .04, .10]), np.interp(st, [13.6, 15.1, 16.0, 16.55], [.52, .50, .34, .13]), np.interp(st, [13.6, 15.1, 16.0, 16.55], [.33, .27, .13, .045]), st * 0 + 2.8); M.add('airframe', 'skin', 'stinger', p, 'stinger'); M.add('airframe', 'dark', 'cap', cap(p.P[-1], (0, 0, 1)))
    st = np.linspace(12.6, 16.35, 30); p = body_loft(st, L / 2, st * 0 + BX, np.interp(st, [12.6, 14, 16.35], [-.10, -.04, .02]), np.interp(st, [12.6, 13.6, 15.4, 16.35], [.20, .27, .24, .12]), np.interp(st, [12.6, 13.6, 15.4, 16.35], [.12, .20, .16, .06]), st * 0 + 3.2); M.add('airframe', 'skin', 'boom', p, 'boom', True, True); M.add('airframe', 'dark', 'cap', cap(p.P[-1], (0, 0, 1)), None, True)


def slots(M):
    """flat nozzles: two fixed side walls, two toothed ramps, a glowing slot"""
    x0, y0, w = 1.20, -.045, .50; z0, z1 = Z(END - .05), Z(16.25); M.part('nozzle-right', 'nozzle', (x0, y0, z0), (0, 0, 1)); u = np.linspace(-1, 1, 41); saw = .17 * (1 - 2 * np.abs((u * 2.) % 1 - .5) * 1.) * 1.
    for sg in (1, -1):
        rows = [np.stack([x0 + u * w, y0 + sg * (.375 - .175 * t ** 1.5) * np.ones(41), z0 + (z1 - z0) * t + saw * t ** 6], -1) for t in np.linspace(0, 1, 14)]; inn = [np.stack([x0 + u * (w - .02), y0 + sg * (.335 - .155 * t) * np.ones(41), z0 + (z1 - z0) * t + saw * t ** 6 - .004], -1) for t in np.linspace(-.6, 1, 14)]
        M.add('nozzle-right', 'petal', 'nozzle', orient(Patch('n', np.array(rows)), (0, sg, 0)), None, True); M.add('nozzle-right', 'inpetal', 'nozzle', orient(Patch('n', np.array(inn)), (0, -sg, 0)), None, True); M.add('nozzle-right', 'seal', 'nozzle', orient(Patch('n', np.stack([rows[-1], inn[-1]])), (0, 0, 1)), None, True)
        for k in np.linspace(-.6, .6, 4): r = np.array([[x0 + k * w, y0 + sg * (.383 - .175 * t ** 1.5), z0 + (z1 - z0) * t] for t in np.linspace(.05, .82, 8)]); M.add('nozzle-right', 'seal', 'nozzle', tube(r, .012, 6), None, True)
        side = np.array([[[x0 + sg * w * f, y0 + v * h, z0 + (z1 - z0) * t] for v in (-1, 1)] for t, h in zip(np.linspace(0, .86, 8), .385 - .15 * np.linspace(0, .86, 8) ** 1.5) for f in (1.03,)]); M.add('airframe', 'petal', 'nozzle', orient(Patch('s', side), (sg, 0, 0)), None, True); M.add('airframe', 'inpetal', 'nozzle', orient(Patch('s', side * [1, 1, 1] - [sg * .03, 0, 0]), (-sg, 0, 0)), None, True)
    q = np.array([[[x0 + a * w * .98, y0 + b * .33, z0 + z] for a in (-1, 1)] for b, z in ((-1, -.55), (1, -.55))]); M.add('airframe', 'hot', 'nozzle', orient(Patch('h', q), (0, 0, 1)), None, True)
    for k in np.linspace(-.7, .7, 5): M.add('airframe', 'liner', 'nozzle', tube([[x0 + k * w, y0 - .31, z0 - .42], [x0 + k * w, y0 + .31, z0 - .42]], .016, 6), None, True)


def wings(M):
    both = ('up', 'lo'); a = 'airframe'; cut = lambda n, dr, f, w0, w1, c, r, mode='same': M.part(n, dr, *hinge(f, w0, w1, c), r, mirror='mirror' if mode == 'span' else 'same')
    cut('slat-right', 'slat', WING, .035, .945, .115, -24 * D2R, 'span'); cut('flap-right', 'flap', WING, .035, .47, .775, 34 * D2R, 'span'); cut('aileron-right', 'aileron-right', WING, .50, .945, .775, 25 * D2R, 'span'); cut('rudder-right', 'rudder-right', FIN, .12, .86, .68, 27 * D2R); M.part('stab-right', 'stab-right', (2.29, .03, Z(15.75)), (1, 0, 0), 24 * D2R)
    f = lambda *q, **k: surface(M, WING, 'wing', *q, **k); f(a, -.012, .033, 0, 1, 4, 44); f(a, .033, .947, .115 + GAP, .775 - GAP, 34, 30); f(a, .472, .498, .775 - GAP, 1, 3, 12); f(a, .947, 1, 0, 1, 12, 44, tip=True); f('slat-right', .035, .945, 0, .115 - GAP, 34, 14); f('flap-right', .035, .47, .775 + GAP, 1, 18, 14); f('aileron-right', .50, .945, .775 + GAP, 1, 18, 14); tip_cap(M, WING, a, 'wing')
    f = lambda *q, **k: surface(M, FIN, 'fin', *q, share=('lo',), **k); f(a, 0, .117, 0, 1, 5, 40); f(a, .117, .863, 0, .68 - SLOT, 24, 32); f(a, .863, 1, 0, 1, 14, 40, tip=True); f('rudder-right', .12, .86, .68 + SLOT, 1, 22, 12); tip_cap(M, FIN, a, 'fin')
    f = lambda *q, **k: surface(M, STAB, 'stab', 'stab-right', *q, share=both, **k); f(0, .92, 0, 1, 20, 40); f(.92, 1, 0, 1, 10, 40, tip=True); tip_cap(M, STAB, 'stab-right', 'stab'); deck = lambda x, z: np.maximum(deck_top(np.asarray(x), np.asarray(z) + L / 2), -1)
    for sd in (1, -1): p = orient(fillet('fin-fillet', FIN, sd, deck, lambda c: .08 + .04 * c, lambda c: .09 + .03 * c, c0=0., c1=.985, n=56, k=8), (sd * .7, .7, 0)); p.loc = np.stack([p.P[..., 2] + L / 2, p.P[..., 0], p.P[..., 1]], -1); M.add(a, 'skin', 'fin-fillet', p, f'fin-fillet{sd}', True, True)
    for sg, m in ((1, 'lampgreen'), (-1, 'lampred')): c = WING.point(np.array(.985), np.array(.05), 0); M.add(a, m, 'lamp', ball((sg * c[0], c[1], c[2] + .05), (.040, .020, .14), 14))
    M.add(a, 'lampwhite', 'lamp', ball((0, .10, Z(16.57)), (.030, .030, .040), 14)); st = np.linspace(2.60, 3.20, 7); M.add(a, 'strip', 'strip', orient(Patch('st', np.stack([np.stack([edge(st) - o, deck_bot(edge(st) - o, st) - .003, Z(st)], -1) for o in (.085, .042)])), (1, -.6, 0)), None, True)
    q = np.linspace(-1, 1, 5); c0, w0 = np.meshgrid(.42 / FIN.chord(np.array(.60)) + q * .10, np.array([.585, .605])); M.add(a, 'strip', 'strip', orient(Patch('st', FIN.point(w0, c0, 1) + FIN.up * .004), FIN.up), None, True)


def cockpit(M):
    canopy(M, L / 2, deck_top, glass_w, GLASS0, glass_end, (2.86, 3.35, 5.35, 5.92, .53), ((3.24, .17, .37), (3.40, .26, .425), (3.62, .35, .465), (3.90, .42, .47), (3.98, .42, .40)), (.585, 4.62), ((.088, .47, 3.72), (.090, .655, 3.82)))
    t = lambda *p: M.add('airframe', 'metal', 'probe', tube(*p)); t([[0, -.27, Z(.02)], [0, -.268, Z(-.16)], [0, -.266, Z(-.42)]], [.012, .008, .005], 10); antennas(M, L / 2, deck_top, deck_bot, ((8.0, .18, False), (7.6, .15, True)))


def gear(M):
    nose_leg(M, .30, .20, GND, Z(4.72), (-.66, Z(4.78)), 98 * D2R); main_leg(M, .42, .27, GND, 1.86, Z(10.55), (1.58, -.84), (1.0, -.78))


def fittings(M):
    """scoops, wicks, warning receivers, flap actuators; an arresting hook and a launch bar, because it goes to sea"""
    a = 'airframe'; Zc = L / 2; scoop(M, deck_top, Zc, 1.36, 9.60, .28, .125, .95); scoop(M, deck_top, Zc, .50, 8.55, .15, .075, .55)
    wicks(M, WING, 'aileron-right', (.64, .78, .91), .18); wicks(M, WING, a, (.985,), .18); wicks(M, STAB, 'stab-right', (.52, .70, .86), .16); wicks(M, FIN, 'rudder-right', (.38, .58, .78), .16); wicks(M, FIN, a, (.945,), .16)
    q = FIN.point(np.array(.885), np.array(.90), 0); pod(M, a, q, .055, .56); M.add(a, 'visor', 'pod', ball(q + [0, 0, .285], (.036, .036, .050), 16), None, True)
    tracks(M, WING, (.16, .36), .32, .30, .745, .015, (('flap-right', .03, .48),)); tracks(M, WING, (.62, .82), .25, .34, .745, .012, (('aileron-right', .49, .95),))
    y = float(deck_top(0, 9.4)); M.add(a, 'lampred', 'lamp', ball((0, y, Z(9.4)), (.042, .052, .070), 16, lat=(0, PI / 2)))
    tail_hook(M, (float(deck_bot(0, 11.9)) + .02, Z(11.9)), (-2.35, 6.2), -.50)
    for g in (1, -1): M.add('gear-nose-lower', 'gear', 'gear', tube([[g * .055, GND + .62, Z(4.60)], [g * .050, GND + .50, Z(4.28)], [g * .030, GND + .40, Z(4.02)]], [.022, .020, .020], 10))
    M.add('gear-nose-lower', 'steel', 'gear', tube([[-.10, GND + .385, Z(4.00)], [.10, GND + .385, Z(4.00)]], .026, 12))      # its head takes the shuttle of a catapult
