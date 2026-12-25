"""Stratoliner, a 787-8 class airliner: 56.9 m long, 60.1 m span, 16.9 m tall, body 5.77 x 5.97 m. s = station in metres aft of the nose; z = s - 28.4.

One smooth nose with four big panes, a thin wing bent up by its own lift that ends in raked tips, two very large fans with toothed cowls."""
from liner import *
from fighter import antennas, door, well

L = 56.9
ZC = 28.4
Z = lambda s: s - ZC
P_ = lambda xs, ys, k=.6, tip=1.5: Prof(xs, ys, sigma=k, tip=tip)
half = P_([0, .3, 1, 2, 3.2, 4.6, 6.5, 9, 37, 41, 45, 49, 53, 55.9], [.05, .56, 1.10, 1.66, 2.12, 2.47, 2.75, 2.885, 2.885, 2.79, 2.41, 1.70, .84, .27])
top = P_([0, .3, 1, 2, 3, 4, 5, 6.2, 8, 10.5, 46, 51, 55.9], [-.70, -.24, .28, .83, 1.31, 1.81, 2.26, 2.60, 2.87, 2.985, 2.985, 2.80, 2.28], .5)
bot = P_([0, .3, 1, 2, 3.2, 5, 7.5, 10, 36, 41, 45, 49, 53, 55.9], [-.80, -1.22, -1.68, -2.11, -2.45, -2.75, -2.93, -2.985, -2.985, -2.68, -1.86, -.66, .74, 1.68])
mid = P_([0, 2, 5, 9, 37, 45, 52, 55.9], [-.75, -.55, -.24, 0, 0, .5, 1.55, 1.98], .8, 1.)
round_ = lambda s: np.full_like(np.asarray(s, float), 2.02)
BODY = Body(ZC, half, top, bot, mid, round_, round_)


def supercritical(c, tc, _x=np.array([0, .005, .0125, .025, .05, .1, .2, .3, .4, .5, .6, .7, .8, .9, 1.]), _y=np.array([0, .25, .37, .49, .63, .785, .93, .99, 1, .965, .88, .72, .49, .24, .03])):
    """blunt nose, thick far aft"""
    return np.interp(np.sqrt(np.clip(c, 0, 1)), np.linspace(0, 1, 400), Prof(np.sqrt(_x), _y, sigma=.02, tip=.04, n=400).y) * tc / 2


# four pieces, each steeper than the last: the wing as it stands under load
K, K2, K3 = 9.90, 18.4, 26.3
IN = Foil((0, -1.98, Z(17.00)), (K, -1.18, Z(23.85)), 13.70, 7.20, .138, .106, (0, 1, 0), half=supercritical, camber=.012)
OUT = Foil((K, -1.18, Z(23.85)), (K2, -.12, Z(29.77)), 7.20, 5.10, .106, .098, (0, 1, 0), half=supercritical, camber=.012)
FAR = Foil((K2, -.12, Z(29.77)), (K3, 1.18, Z(35.28)), 5.10, 3.15, .098, .092, (0, 1, 0), half=supercritical, camber=.012)
TIP = Foil((K3, 1.18, Z(35.28)), (30.05, 2.08, Z(39.95)), 3.15, .62, .092, .080, (0, 1, 0), half=supercritical, camber=.008, crop=(.93, .5))
FIN = Foil((0, 2.55, Z(43.30)), (0, 12.07, Z(52.90)), 10.30, 3.40, .115, .095, (1, 0, 0), crop=(.955, .42))
STAB = Foil((0, .98, Z(48.20)), (9.90, 1.92, Z(54.95)), 6.40, 1.95, .100, .085, (0, 1, 0), crop=(.955, .40))
ENG = (9.72, -2.42, 19.35)                                            # x, y, station of the inlet lip
GND = -4.92
PANES = ((1.5, 33.0, 1.00, 1.03, 1.80, 1.83), (35.6, 66.0, 1.05, 1.16, 1.84, 1.74))
DOORS = (7.35, 17.55, 35.35, 45.35)
W0 = 2.35 / K


def build(M):
    M.info['zc'] = ZC; fuselage(M); wings(M); engine(M); gear(M); fittings(M)
    M.info.update(flex=[2.9, 2.0, 27.1], duct=1.7, fan=.34, span=60.1, height=16.99, clearance=-GND, eye=[-.53, 1.52, Z(4.35)], engines=[dict(pos=[sg * ENG[0], ENG[1], Z(ENG[2] + 6.4)], radius=.60) for sg in (-1, 1)], nozzle=None, tips=[[sg * 30.0, 2.06, Z(40.7)] for sg in (-1, 1)],
                  lights=dict(tail=[0, 2.42, Z(55.9)], beacon=[0, -3.05, Z(24)], landing=[[-2.9, -1.5, Z(20.2)], [2.9, -1.5, Z(20.2)]]),
                  gear=dict(points=[[-4.90, GND + .635, Z(29.1)], [4.90, GND + .635, Z(29.1)], [0, GND + .508, Z(5.55)]], radius=.635, noseRadius=.508), house=[[.54, .547, .55], [.020, .084, .250], [.62, .29, .035]], metal=[.54, .54, .55])


def fuselage(M):
    st = np.concatenate([.012 + 11 * np.linspace(0, 1, 95) ** 1.35, np.linspace(11.012, 37, 46)[1:], np.linspace(37, 55.9, 80)[1:]]); t = tri(BODY.patch('body', st, 151, crowd=.4, tip=True)); w, b0, b1 = .60, 3.95, 6.55
    bay, t = cut_convex(t, [lambda l, V: w - np.abs(V[:, 0]), lambda l, V: np.minimum(l[:, 0] - b0, b1 - l[:, 0]), lambda l, V: -V[:, 1] - 1.2]); t = windscreen(M, t, BODY, PANES, 5.6, (1.9, 6.6, .10, .08), ((.53, 1.52, 4.35), (-.53, 1.52, 4.35)))
    M.add('airframe', 'skin', 'body', t, 'body'); well(M, bay, 1.0, 7, False); yh = float(bay.V[np.argmax(np.abs(bay.V[:, 0])), 1])
    for sg, n in ((1, 'right'), (-1, 'left')): door(M, f'door-nose-{n}', trim(bay, lambda l, V: V[:, 0] * sg), 'body', 'body', (sg * w, yh, Z(5.25)), sg * 94 * D2R, False)
    M.add('airframe', 'steel', 'cap', cap(np.concatenate([BODY.ring(55.89)[::20], np.full((60, 1), Z(55.89))], 1), (0, 0, 1))); M.add('airframe', 'hot', 'cap', orient(lathe([(0, .235), (.09, .22), (.11, .185), (-.4, .18)], (0, 1.94, Z(55.86)), sides=32)))
    windows(M, BODY, np.arange(8.55, 47.2, .61), .63, (.275, .47), skip=[(d - .85, d + .85) for d in DOORS])
    st = np.linspace(15.8, 36.8, 64); f = np.sin(np.clip((st - 15.8) / 21.0, 0, 1) * PI) ** .48; M.add('airframe', 'skin', 'belly', body_loft(st, ZC, st * 0, st * 0 - 2.02, 1.0 + 2.22 * f, .30 + .98 * f, 2.4 + .9 * f, 81), 'belly')
    antennas(M, ZC, lambda x, s: BODY.y_top(x, s), lambda x, s: float(bot(s)), ((12.5, .30, False), (30.5, .30, False), (11.5, .28, True), (39.0, .28, True)))
    st = np.linspace(37.2, 41.4, 40); u = (st - 37.2) / 4.2; f = np.sin(PI * u ** .8) ** .55; M.add('airframe', 'skin', 'dome', trim(tri(body_loft(st, ZC, st * 0, st * 0 + 2.92 - .10 * u, .12 + .56 * f, .02 + .30 * f, st * 0 + 2.4, 61)), lambda l, V: V[:, 1] - BODY.y_top(V[:, 0], l[:, 0]) + .05, 1), 'dome')      # the aerial for the passengers' telephones
    M.add('airframe', 'lampred', 'lamp', ball((0, float(BODY.y_top(0., 27.)) - .02, Z(27.)), (.09, .13, .13), 18, lat=(0, PI / 2)))
    for sg in (1, -1): M.add('airframe', 'steel', 'probe', tube([[sg * 1.86, -.35, Z(2.62)], [sg * 1.96, -.37, Z(2.63)], [sg * 1.99, -.37, Z(2.36)]], [.020, .016, .009], 8))


def wings(M):
    a = 'airframe'; cut = lambda n, dr, f, w0, w1, c, r, mode='span', go=(0, 0, 0): M.part(n, dr, *hinge(f, w0, w1, c), r, go, mirror='mirror' if mode == 'span' else 'same')
    cut('slat-in-right', 'slat', IN, W0 + .10, .93, .085, -19 * D2R); cut('slat-mid-right', 'slat', OUT, .05, .99, .125, -21 * D2R); cut('slat-far-right', 'slat', FAR, .01, .97, .135, -21 * D2R); cut('flap-in-right', 'flap', IN, W0 + .03, .80, .74, 30 * D2R, go=(0, -.12, .70)); cut('flap-out-right', 'flap', OUT, .0, .99, .735, 30 * D2R, go=(0, -.08, .46)); cut('flaperon-right', 'flaperon-right', IN, .82, .99, .74, 22 * D2R); cut('aileron-right', 'aileron-right', FAR, .02, .93, .75, 18 * D2R)
    cut('spoiler-in-right', 'spoiler-right', IN, W0 + .12, .80, .60, -45 * D2R); cut('spoiler-out-right', 'spoiler-right', OUT, .02, .97, .60, -45 * D2R)
    f = lambda *q, **k: surface(M, IN, 'wing', *q, cap=False, **k)
    f(a, W0 - .08, W0 + .03, 0, 1, 5, 46); f(a, W0 + .03, W0 + .10, 0, .74 - GAP, 3, 44); f(a, W0 + .10, .93, .085 + GAP, .74 - GAP, 24, 34); f(a, .93, 1, 0, .74 - GAP, 4, 44); f(a, .80, .82, .74 - GAP, 1, 2, 12); f(a, .99, 1, .74 - GAP, 1, 2, 12); f('slat-in-right', W0 + .10, .93, 0, .085 - GAP, 24, 14); f('flap-in-right', W0 + .03, .80, .74 + GAP, 1, 20, 14, tuck=.75); f('flaperon-right', .82, .99, .74 + GAP, 1, 8, 14)
    f = lambda *q, **k: surface(M, OUT, 'wingmid', *q, cap=False, **k); f(a, 0, .05, 0, .735 - GAP, 3, 44); f(a, .05, .99, .125 + GAP, .735 - GAP, 22, 32); f(a, .99, 1, 0, .735 - GAP, 2, 44); f(a, .99, 1, .735 - GAP, 1, 2, 12); f('slat-mid-right', .05, .99, 0, .125 - GAP, 22, 14); f('flap-out-right', 0, .99, .735 + GAP, 1, 22, 14, tuck=.50)
    f = lambda *q, **k: surface(M, FAR, 'wingtip', *q, cap=False, **k); f(a, 0, .01, 0, .75 - GAP, 2, 44); f(a, .01, .97, .135 + GAP, .75 - GAP, 22, 32); f(a, .97, 1, 0, .75 - GAP, 3, 44); f(a, 0, .02, .75 - GAP, 1, 2, 12); f(a, .93, 1, .75 - GAP, 1, 3, 12); f('slat-far-right', .01, .97, 0, .135 - GAP, 22, 14); f('aileron-right', .02, .93, .75 + GAP, 1, 20, 14)
    f = lambda *q, **k: surface(M, TIP, 'rake', *q, cap=False, **k); f(a, 0, .93, 0, 1, 18, 40); f(a, .93, 1, 0, 1, 10, 40, tip=True); tip_cap(M, TIP, a, 'rake')
    r = lambda c: .55 + 1.35 * c; M.add(a, 'skin', 'fillet', wing_fillet('wing-fillet', IN, BODY, 1, r, lambda c: .85 * r(c), 0., .995, w=(.05, .75)), 'fillet', True, True); tracks(M, IN, (.42, .74), .92, .66, .72, .06, [('flap-in-right', 0, 1)]); tracks(M, OUT, (.30, .78), .80, .74, .72, .05, [('flap-out-right', 0, 1)])
    M.part('rudder', 'rudder', *hinge(FIN, .06, .945, .69), 24 * D2R); f = lambda *q, **k: surface(M, FIN, 'fin', *q, mir=False, **k); f(a, 0, .06, 0, 1, 4, 40); f(a, .06, .947, 0, .69 - GAP, 34, 36); f(a, .947, 1, 0, 1, 10, 40, tip=True); f('rudder', .06, .945, .69 + GAP, 1, 34, 14); tip_cap(M, FIN, a, 'fin')
    cut('elevator-right', 'elevator', STAB, .16, .945, .71, 22 * D2R); f = lambda *q, **k: surface(M, STAB, 'stab', *q, share=('up', 'lo'), **k); f(a, .04, .16, 0, 1, 5, 40); f(a, .16, .947, 0, .71 - GAP, 26, 34); f(a, .947, 1, 0, 1, 10, 40, tip=True); f('elevator-right', .16, .945, .71 + GAP, 1, 26, 14); tip_cap(M, STAB, a, 'stab')
    for sg, m in ((1, 'lampgreen'), (-1, 'lampred')): c = TIP.point(np.array(.80), np.array(.04), 0); M.add(a, m, 'lamp', ball((sg * c[0], c[1], c[2] + .10), (.07, .05, .24), 14))
    M.add(a, 'lampwhite', 'lamp', ball((0, 2.27, Z(55.74)), (.06, .05, .12), 14))


def engine(M):
    x, y, s0 = ENG
    turbofan(M, 'main', (x, y, Z(s0)), [(0, 1.52), (.06, 1.60), (.26, 1.69), (.9, 1.79), (1.8, 1.81), (2.8, 1.76), (3.7, 1.62), (4.45, 1.47)], [(.12, 1.415), (.55, 1.40), (1.4, 1.435), (1.7, 1.435)], 1.30, 1.415,
             [(4.30, 1.44), (4.05, 1.24), (4.05, .86)], [(3.9, 1.14), (4.45, 1.08), (5.2, .90), (6.05, .665), (6.06, .63)], [(6.0, .60), (5.8, .30)], [(5.8, .36), (6.1, .335), (6.7, .20), (7.05, .02)], 18, 1.72, (18, .17), 1.75, .42, (2.05, .60))
    pylon(M, 'main', x, y + 1.79, IN, x / K, s0 + 1.1, s0 + 3.9, .27, .60, .12)


def gear(M):
    R = .508; ax = GND + R; z = Z(5.55); s = lambda p, *q, **k: strut(M, p, *q, **k); M.part('gear-nose', 'gear', (0, -2.05, z), (1, 0, 0), 100 * D2R); M.part('gear-nose-lower', 'steer', (0, ax, z), (0, 1, 0), -.9, (0, 1, 0), 'gear-nose'); M.part('wheel-nose', 'wheel', (0, ax, z), (1, 0, 0), 1., parent='gear-nose-lower')
    s('gear-nose', [0, -2.05, z], [0, ax + .82, z], .13, sides=24); s('gear-nose-lower', [0, ax + 1.30, z], [0, ax + .1, z], .085, 'chrome', 24); s('gear-nose-lower', [-.32, ax, z], [.32, ax, z], .055, 'metal'); s('gear-nose-lower', [0, ax + .28, z], [0, ax - .07, z], .12, sides=20)
    [s('gear-nose', [g * .08, ax + 1.15, z], [g * .42, -2.25, z - 1.15], .045, sides=12) for g in (1, -1)]; M.add('gear-nose', 'gear', 'gear', tube([[0, ax + .80, z - .12], [0, ax + .50, z - .36], [0, ax + .18, z - .10]], .040, 10)); M.add('gear-nose', 'gear', 'gear', box((0, ax + 1.35, z - .11), (.36, .22, .10))); [M.add('gear-nose', 'lampwhite', 'lamp', ball((g * .10, ax + 1.35, z - .18), (.08, .08, .04), 16)) for g in (1, -1)]
    for g in (1, -1): roll(M, 'wheel-nose', (g * .33, ax, z), R, .40, False)
    bogie(M, 'main', 4.90, Z(29.1), -1.75, GND, .635, .51, .53, (-.73, .73), (2.9, -2.0), ((0, 0, 1), -86 * D2R), .20); M.add('gear-main-right', 'door', 'door', box((5.36, -2.75, Z(29.1)), (.05, 1.75, 1.35)), None, True)


def fittings(M):
    """static wicks where the wing sheds its charge, a fuel dump mast near each tip"""
    a = 'airframe'; wicks(M, FAR, 'aileron-right', (.30, .55, .80), .34, .012); wicks(M, TIP, a, (.15, .38, .60, .80), .30, .011); wicks(M, STAB, 'elevator-right', (.45, .62, .78, .90), .32, .012); wicks(M, STAB, a, (.965,), .30, .011); wicks(M, FIN, 'rudder', (.55, .72, .88), .34, .013, False); wicks(M, FIN, a, (.965,), .30, .012, False)
    q = FAR.point(np.array(.955), np.array(.99), -1); M.add(a, 'steel', 'pipe', tube([q - [0, .01, .25], q + [0, -.05, .0], q + [0, -.10, .42]], [.05, .055, .05], 12), None, True)
