"""Whisper, the sailplane: 8.0 m long, 18.0 m span. s = station in metres aft of the nose; z = s - 2.7.

A drop of a cabin on a thin boom, a wing thirty chords long that bends like a bow, small winglets, a T-tail, one wheel."""
from liner import *
from fighter import canopy, well

L = 8.0
ZC = 2.7
Z = lambda s: s - ZC
P_ = lambda xs, ys, k=.10, tip=.25: Prof(xs, ys, sigma=k, tip=tip)
half = P_([0, .08, .3, .7, 1.2, 1.9, 2.6, 3.3, 4.0, 4.8, 6.0, 6.9, 7.46], [.012, .085, .165, .240, .292, .318, .302, .245, .170, .115, .085, .064, .024])
top = P_([0, .08, .3, .55, .8, 1.2, 1.6, 2.0, 2.5, 3.2, 4.0, 4.8, 6.0, 6.9, 7.46], [-.10, -.035, .045, .130, .235, .375, .445, .462, .440, .355, .245, .175, .135, .120, .108])
bot = P_([0, .08, .3, .7, 1.2, 1.9, 2.6, 3.3, 4.0, 4.8, 6.0, 7.46], [-.12, -.185, -.262, -.345, -.402, -.425, -.400, -.305, -.170, -.070, -.030, -.018])
mid = P_([0, 1, 2, 3, 4, 5, 7.46], [-.11, -.07, -.03, .0, .03, .05, .048], .2)
two = lambda s: 0 * np.asarray(s, float) + 2.05
BODY = Body(ZC, half, top, bot, mid, two, two)
sill = P_([.42, .7, 1.2, 1.9, 2.3], [.055, .080, .105, .135, .160], .05, 0)
glass_end = lambda x: 2.16 - .5 * np.abs(x)


def _glass():
    st = np.linspace(.46, 2.3, 70); w = []
    for k in st: r = BODY.ring(k); r = r[(r[:, 0] > 0) & (r[:, 1] > float(sill(k)))]; w.append(r[:, 0].max() if len(r) else 0.)
    return lambda s: np.interp(s, st, w)


glass_w = _glass()
K, K2 = 3.6, 6.9
IN = Foil((0, .245, Z(2.18)), (K, .430, Z(2.20)), .84, .76, .140, .135, (0, 1, 0), camber=.028, te=.002)
OUT = Foil((K, .430, Z(2.20)), (K2, .690, Z(2.27)), .76, .58, .135, .130, (0, 1, 0), camber=.028, te=.002)
TIP = Foil((K2, .690, Z(2.27)), (8.86, .940, Z(2.50)), .58, .27, .130, .115, (0, 1, 0), camber=.024, te=.002)
WLT = Foil((8.875, .955, Z(2.545)), (9.00, 1.36, Z(2.74)), .215, .095, .10, .09, (.96, -.28, 0), te=.002, crop=(.88, .5))
FIN = Foil((0, .02, Z(6.72)), (0, 1.27, Z(7.18)), 1.12, .66, .125, .115, (1, 0, 0), te=.002)
STAB = Foil((0, 1.29, Z(7.15)), (1.30, 1.31, Z(7.29)), .50, .29, .115, .10, (0, 1, 0), te=.002, crop=(.94, .35))
GND = -.60
TAIL = (-.045, 7.42)                                                    # axle of the tail wheel, half sunk into the foot of the fin: the glider rests tail low


def build(M):
    M.info['zc'] = ZC; body(M); wings(M); canopy(M, ZC, lambda x, s: BODY.y_top(x, s), glass_w, .47, glass_end, (.56, .85, 1.9, 2.14, .34), ((.62, .13, .10), (.74, .17, .145), (.90, .20, .165), (1.02, .21, .14), (1.06, .21, .11)), (.268, 1.66), None, None, lambda M, y, z: crew(M, 0, y, z, 1, .62, True), (.010, .012, .005), (.020, .010, .004)); gear(M)
    M.info.update(flex=[.35, .85, 8.65], span=18.0, height=1.95, clearance=-GND, eye=[0, .265, Z(1.60)], engines=[], nozzle=None, tips=[[sg * 9.0, 1.33, Z(2.8)] for sg in (-1, 1)], lights=dict(tail=[0, 1.31, Z(7.85)], beacon=[0, -.44, Z(2.6)], landing=[[0, -.4, Z(1.2)], [0, -.4, Z(1.2)]]),
                  gear=dict(points=[[-.02, GND + .19, Z(2.12)], [.02, GND + .19, Z(2.12)], [0, TAIL[0], Z(TAIL[1])]], radius=.19, noseRadius=.10), house=[[.60, .605, .60], [.022, .088, .262], [.62, .060, .028]], metal=[.55, .55, .56])


def body(M):
    st = np.concatenate([.003 + .497 * np.linspace(0, 1, 34) ** 1.3, np.linspace(.5, 2.5, 90)[1:], np.linspace(2.5, 7.46, 70)[1:]]); t = tri(BODY.patch('body', st, 121, crowd=.08, tip=True)); glass, t = cut_convex(t, [lambda l, V: glass_end(l[:, 1]) - l[:, 0], lambda l, V: V[:, 1] - sill(l[:, 0]), lambda l, V: l[:, 0] - .46]); M.part('canopy', 'canopy', (.30, .15, Z(1.3)), (0, 0, 1), -70 * D2R, mirror=None); M.add('canopy', 'glass', 'glass', glass)
    bay, t = cut_convex(t, [lambda l, V: .105 - np.abs(V[:, 0]), lambda l, V: l[:, 0] - 1.88, lambda l, V: 2.40 - l[:, 0], lambda l, V: -V[:, 1] - .2]); well(M, bay, .30, 3, False); M.add('airframe', 'skin', 'body', t, 'body'); M.add('airframe', 'primer', 'cap', cap(np.concatenate([BODY.ring(7.45)[::20], np.full((60, 1), Z(7.45))], 1), (0, 0, 1))); M.add('airframe', 'steel', 'probe', orient(tube([[0, .600, Z(6.98)], [0, .610, Z(6.76)], [0, .612, Z(6.52)]], [.009, .007, .004], 8)))


def wings(M):
    a = 'airframe'; cut = lambda n, dr, f, w0, w1, c, r, mode='span': M.part(n, dr, *hinge(f, w0, w1, c), r, mirror='mirror' if mode == 'span' else 'same'); W0 = .30 / K
    cut('flap-in-right', 'flap', IN, W0, .995, .82, 14 * D2R); cut('flap-out-right', 'flaperon-right', OUT, .005, .995, .82, 16 * D2R); cut('aileron-right', 'aileron-right', TIP, .005, .90, .80, 20 * D2R); cut('spoiler-right', 'spoiler-right', OUT, .06, .44, .52, -78 * D2R)
    f = lambda *q, **k: surface(M, IN, 'wing', *q, cap=False, **k); f(a, 0, W0, 0, 1, 5, 40); f(a, W0, 1, 0, .82 - GAP, 24, 38); f('flap-in-right', W0, .995, .82 + GAP, 1, 20, 12); f(a, .995, 1, .82 - GAP, 1, 2, 10)
    f = lambda *q, **k: surface(M, OUT, 'wingmid', *q, cap=False, **k); f(a, 0, 1, 0, .82 - GAP, 24, 38); f('flap-out-right', .005, .995, .82 + GAP, 1, 20, 12); f(a, 0, .005, .82 - GAP, 1, 2, 10); f(a, .995, 1, .82 - GAP, 1, 2, 10)
    f = lambda *q, **k: surface(M, TIP, 'wingtip', *q, cap=False, **k); f(a, 0, .905, 0, .80 - GAP, 20, 38); f(a, .905, 1, 0, 1, 5, 44); f('aileron-right', .005, .90, .80 + GAP, 1, 18, 12); f(a, 0, .005, .80 - GAP, 1, 2, 10)
    f = lambda *q, **k: surface(M, WLT, 'winglet', *q, **k); f(a, 0, .88, 0, 1, 12, 26); f(a, .88, 1, 0, 1, 8, 26, tip=True); tip_cap(M, WLT, a, 'winglet'); tip_cap(M, TIP, a, 'wingtip'); r = lambda c: .05 + .13 * c
    [M.add(a, 'skin', 'fillet', wing_fillet('wing-fillet', IN, BODY, sd, r, lambda c: .7 * r(c), 0., .99, w=(.0, .4)), f'fillet{sd}', True, True) for sd in (1, -1)]
    M.part('rudder', 'rudder', *hinge(FIN, .06, .97, .64), 28 * D2R); f = lambda *q, **k: surface(M, FIN, 'fin', *q, mir=False, cap=False, **k); f(a, -.05, .06, 0, 1, 3, 34); f(a, .06, 1, 0, .64 - GAP, 22, 30); f('rudder', .06, .97, .64 + GAP, 1, 20, 12)
    cut('elevator-right', 'elevator', STAB, .03, .94, .70, 22 * D2R); f = lambda *q, **k: surface(M, STAB, 'stab', *q, share=('up', 'lo'), **k); f(a, 0, .03, 0, 1, 2, 34); f(a, .03, .945, 0, .70 - GAP, 16, 28); f(a, .945, 1, 0, 1, 8, 34, tip=True); f('elevator-right', .03, .94, .70 + GAP, 1, 16, 10); tip_cap(M, STAB, a, 'stab')
    st = np.linspace(7.02, 7.86, 30); u = (st - 7.02) / .84; q = np.sin(np.clip(u, 0, 1) ** .7 * PI) ** .6; M.add(a, 'skin', 'bullet', body_loft(st, ZC, st * 0, st * 0 + 1.285, .004 + .046 * q, .004 + .042 * q, st * 0 + 2.2, 33), 'bullet')
    for sg, m in ((1, 'lampgreen'), (-1, 'lampred')): c = TIP.point(np.array(.985), np.array(.04), 0); M.add(a, m, 'lamp', ball((sg * c[0], c[1], c[2] + .01), (.018, .012, .035), 10))
    M.add(a, 'lampwhite', 'lamp', ball((0, 1.285, Z(7.855)), (.014, .014, .02), 10))


def gear(M):
    ax = GND + .19; z = Z(2.12); M.part('gear-main', 'gear', (0, .02, z), (1, 0, 0), 0., (0, .26, 0)); M.part('wheel-main', 'wheel', (0, ax, z), (1, 0, 0), 1., parent='gear-main'); roll(M, 'wheel-main', (0, ax, z), .19, .125, False)
    for g in (1, -1): strut(M, 'gear-main', [g * .085, ax, z], [g * .080, -.12, z - .16], .014, sides=10)
    c = (0, TAIL[0], Z(TAIL[1])); M.part('wheel-tail', 'roll', c, (1, 0, 0), 1.); roll(M, 'wheel-tail', c, .10, .042, False)
