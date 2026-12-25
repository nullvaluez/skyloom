"""C-17, the strategic airlifter: 53.0 m long, 51.75 m over the winglets, 16.79 m tall, body 6.86 m across. s = station in metres aft of the nose; z = s - 26.5.

Shoulder wing over a crown fairing, engines slung far ahead of it, a T-tail, wheels in side sponsons, a ramp under the upswept tail between two strakes."""
from liner import *
from fighter import antennas, door, well

L = 53.0
ZC = L / 2
Z = lambda s: s - ZC
P_ = lambda xs, ys, k=.6, tip=1.5: Prof(xs, ys, sigma=k, tip=tip)
half = P_([0, .3, 1, 2, 3.2, 4.6, 6.5, 9, 30, 34, 38, 42, 45.5, 48.4], [.05, .64, 1.30, 2.00, 2.58, 3.02, 3.32, 3.43, 3.43, 3.27, 2.70, 1.84, 1.02, .34])
top = P_([0, .3, 1, 2, 3, 4, 5, 6.2, 8, 10.5, 40, 45, 48.4], [-.95, -.42, .20, .80, 1.30, 1.98, 2.62, 3.05, 3.34, 3.43, 3.43, 3.36, 3.12], .4)
bot = P_([0, .3, 1, 2, 3.2, 5, 7.5, 29.4, 31.2, 34, 38, 42, 45.5, 48.4], [-1.05, -1.56, -2.08, -2.55, -2.92, -3.26, -3.43, -3.43, -3.27, -2.68, -1.48, -.08, 1.18, 2.22])
mid = P_([0, 2, 5, 9, 31, 38, 44, 48.4], [-1.0, -.78, -.35, 0, 0, .95, 2.05, 2.70], .8, 1.)
qu = P_([0, 6, 48.4], [2.0, 2.03, 2.1], 0, 0)
ql = P_([0, 6, 29, 33, 39, 45, 48.4], [2.0, 2.03, 2.05, 2.9, 3.0, 2.5, 2.2], 1., 0)
BODY = Body(ZC, half, top, bot, mid, qu, ql)


def supercritical(c, tc, _x=np.array([0, .005, .0125, .025, .05, .1, .2, .3, .4, .5, .6, .7, .8, .9, 1.]), _y=np.array([0, .26, .39, .51, .65, .80, .935, .99, 1, .97, .89, .73, .50, .25, .03])):
    """blunt nose, thick far aft"""
    return np.interp(np.sqrt(np.clip(c, 0, 1)), np.linspace(0, 1, 400), Prof(np.sqrt(_x), _y, sigma=.02, tip=.04, n=400).y) * tc / 2


WING = Foil((0, 3.02, Z(15.70)), (25.15, 2.15, Z(29.50)), 11.20, 2.85, .150, .105, (0, 1, 0), half=supercritical, camber=.012)
WLT = Foil((25.20, 2.19, Z(30.10)), (25.86, 4.86, Z(32.10)), 2.45, 1.00, .090, .080, (.97, -.24, 0), crop=(.90, .45))
FIN = Foil((0, 3.05, Z(38.30)), (0, 11.55, Z(44.70)), 9.30, 6.10, .125, .115, (1, 0, 0), half=supercritical)
STAB = Foil((0, 11.86, Z(45.10)), (9.90, 11.62, Z(50.35)), 5.80, 2.55, .110, .095, (0, 1, 0), crop=(.955, .35))
STRAKE = Foil((2.02, -2.62, Z(32.2)), (2.42, -3.42, Z(34.4)), 6.3, 2.9, .030, .030, (.89, .43, -.13), chord_dir=(0, .295, 1), crop=(.86, .4))
ENG = ((7.90, .62, 15.55), (14.40, .32, 19.15))                       # x, y, station of the inlet lip
GND = -4.35
PANES = ((1.8, 27.5, 1.56, 1.58, 2.36, 2.38), (30.5, 52., 1.60, 1.66, 2.39, 2.38), (55., 72., 1.70, 1.80, 2.37, 2.26))
W0 = 2.55 / 25.15                                                     # where the wing leaves the body


def build(M):
    M.info['zc'] = ZC; fuselage(M); wings(M); [engine(M, *e, t) for e, t in zip(ENG, ('in', 'out'))]; gear(M)
    M.info.update(flex=[3.4, 1.1, 22.5], duct=1.4, fan=.28, span=51.75, height=16.79, clearance=-GND, eye=[-.72, 2.02, Z(5.35)], engines=[dict(pos=[sg * x, y, Z(s + 6.0)], radius=.52) for x, y, s in ENG for sg in (-1, 1)], nozzle=None, tips=[[sg * 25.8, 4.7, Z(33.0)] for sg in (-1, 1)],
                  lights=dict(tail=[0, 11.95, Z(51.75)], beacon=[0, -3.50, Z(14)], landing=[[-3.2, -2.2, Z(17.4)], [3.2, -2.2, Z(17.4)]]),
                  gear=dict(points=[[-3.6, GND + .635, Z(25.7)], [3.6, GND + .635, Z(25.7)], [0, GND + .508, Z(5.95)]], radius=.635, noseRadius=.508), house=[[.250, .268, .282], [.030, .074, .160], [.60, .29, .04]], metal=[.46, .46, .465])


def fuselage(M):
    st = np.concatenate([.012 + 11 * np.linspace(0, 1, 90) ** 1.35, np.linspace(11.012, 30, 46)[1:], np.linspace(30, 48.4, 80)[1:]]); t = tri(BODY.patch('body', st, 151, crowd=.4, tip=True)); w, b0, b1 = .78, 4.25, 7.30
    bay, t = cut_convex(t, [lambda l, V: w - np.abs(V[:, 0]), lambda l, V: np.minimum(l[:, 0] - b0, b1 - l[:, 0]), lambda l, V: -V[:, 1] - 1.5]); t = windscreen(M, t, BODY, PANES, 6.7, (2.7, 8.2, .62, .10), ((.72, 2.02, 5.35), (-.72, 2.02, 5.35)))
    M.add('airframe', 'skin', 'body', t, 'body'); well(M, bay, 1.1, 7, False); yh = float(bay.V[np.argmax(np.abs(bay.V[:, 0])), 1])
    for sg, n in ((1, 'right'), (-1, 'left')): door(M, f'door-nose-{n}', trim(bay, lambda l, V: V[:, 0] * sg), 'body', 'body', (sg * w, yh, Z(5.8)), sg * 94 * D2R, False)
    M.add('airframe', 'primer', 'cap', cap(np.concatenate([BODY.ring(48.39)[::20], np.full((60, 1), Z(48.39))], 1), (0, 0, 1)))
    # crown fairing over the wing box, and the sponsons that carry the wheels
    st = np.linspace(12.6, 34.5, 70); f = np.sin(np.clip((st - 12.6) / 21.9, 0, 1) ** .86 * PI) ** .62; p = body_loft(st, ZC, st * 0, 2.35 + .22 * f, .5 + 2.35 * f, .75 + .92 * f, 2.2 + .5 * f, 91); M.add('airframe', 'skin', 'crown', p, 'crown')
    st = np.linspace(16.2, 33.4, 84); u = (st - 16.2) / 17.2; f = np.minimum(np.sin(np.clip(u / .24, 0, 1) * PI / 2) ** .8, np.cos(np.clip((u - .62) / .38, 0, 1) * PI / 2) ** .85); e = np.minimum(1, np.minimum(u, 1 - u) / .02) ** .5 + 1e-3
    pod = tri(body_loft(st, ZC, 2.55 + .75 * f, -2.55 + .12 * (1 - f) + 1.0 * np.clip((u - .62) / .38, 0, 1) ** 2, (.30 + 1.05 * f) * e, (.35 + .98 * f) * e, 2.2 + 1.0 * f, 81))
    for tag, m0, m1 in (('fore', 22.35, 25.55), ('aft', 25.75, 28.95)):
        bay, pod = cut_convex(pod, [lambda l, V: V[:, 0] - 2.62, lambda l, V: np.minimum(l[:, 0] - m0, m1 - l[:, 0]), lambda l, V: -V[:, 1] - 2.95]); well(M, bay, 1.5, 6, True); h = bay.V[np.argmax(bay.V[:, 0])]; door(M, f'door-{tag}-right', bay, 'pod', 'pod', (float(h[0]), float(h[1]), Z((m0 + m1) / 2)), 100 * D2R, True)
    M.add('airframe', 'skin', 'pod', pod, 'pod', True)
    antennas(M, ZC, lambda x, s: BODY.y_top(x, s), lambda x, s: float(bot(s)), ((9.2, .34, False), (11.0, .30, False), (36.2, .34, False), (10.4, .34, True), (13.2, .30, True), (31.0, .26, True)))
    M.add('airframe', 'eots', 'sensor', ball((0, -2.30, Z(1.75)), (.20, .22, .22), 20)); [M.add('airframe', 'steel', 'probe', tube([[sg * x, y, Z(s)], [sg * (x + .10), y - .02, Z(s) + .02], [sg * (x + .13), y - .02, Z(s) - .28]], [.022, .018, .010], 8)) for sg in (1, -1) for x, y, s in ((2.16, .30, 2.9), (2.36, -.10, 3.1))]


def wings(M):
    a = 'airframe'; cut = lambda n, dr, f, w0, w1, c, r, mode='span', go=(0, 0, 0): M.part(n, dr, *hinge(f, w0, w1, c), r, go, mirror='mirror' if mode == 'span' else 'same')
    cut('slat-right', 'slat', WING, .145, .975, .12, -20 * D2R); cut('flap-in-right', 'flap', WING, .115, .345, .70, 34 * D2R, go=(0, -.10, .55)); cut('flap-out-right', 'flap', WING, .355, .665, .70, 34 * D2R, go=(0, -.08, .46)); cut('aileron-right', 'aileron-right', WING, .685, .965, .74, 18 * D2R); cut('spoiler-right', 'spoiler-right', WING, .13, .66, .57, -45 * D2R)
    f = lambda *q, **k: surface(M, WING, 'wing', *q, cap=False, **k)
    f(a, W0 - .06, .113, 0, 1, 5, 46); f(a, .113, .143, 0, .70 - GAP, 3, 44); f(a, .143, .667, .12 + GAP, .57 - GAP, 40, 26); f(a, .143, .667, .57 + GAP, .70 - GAP, 30, 8, share=('lo',)); f(a, .667, .977, .12 + GAP, .74 - GAP, 24, 32); f(a, .667, .683, .74 - GAP, 1, 3, 12); f(a, .967, .977, .74 - GAP, 1, 3, 12); f(a, .977, 1, 0, 1, 4, 44)
    f('slat-right', .145, .975, 0, .12 - GAP, 60, 16); f('flap-in-right', .115, .345, .70 + GAP, 1, 16, 14, tuck=.60); f('flap-out-right', .355, .665, .70 + GAP, 1, 20, 14, tuck=.50); f('aileron-right', .685, .965, .74 + GAP, 1, 18, 14); f(a, .345, .355, .70 - GAP, 1, 2, 12)
    f = lambda *q, **k: surface(M, WLT, 'winglet', *q, **k); f(a, 0, .90, 0, 1, 14, 30); f(a, .90, 1, 0, 1, 10, 30, tip=True); tip_cap(M, WLT, a, 'winglet'); tip_cap(M, WING, a, 'wing')
    M.add(a, 'skin', 'fillet', wing_fillet('wing-fillet', WING, BODY, -1, lambda c: .55 + .5 * c, lambda c: .55 + .4 * c, .01, .985, w=(.02, .4)), 'fillet', True, True); tracks(M, WING, (.20, .325, .46, .60), 1.45, .66, .66, .16, [('flap-in-right', .115, .345), ('flap-out-right', .355, .665)])
    for w0, w1, n in ((.02, .47, 'low'), (.48, .93, 'high')): M.part(f'rudder-{n}', 'rudder', *hinge(FIN, w0, w1, .68), 25 * D2R)
    f = lambda *q, **k: surface(M, FIN, 'fin', *q, mir=False, **k); f(a, 0, .02, 0, 1, 2, 40); f(a, .02, .93, 0, .68 - GAP, 34, 36); f(a, .93, 1, 0, 1, 4, 40); f(a, .47, .48, .68 - GAP, 1, 2, 12); f('rudder-low', .02, .47, .68 + GAP, 1, 18, 14); f('rudder-high', .48, .93, .68 + GAP, 1, 18, 14)
    cut('elevator-right', 'elevator', STAB, .07, .955, .70, 20 * D2R); f = lambda *q, **k: surface(M, STAB, 'stab', *q, share=('up', 'lo'), **k); f(a, .02, .07, 0, 1, 4, 40); f(a, .07, .957, 0, .70 - GAP, 28, 34); f(a, .957, 1, 0, 1, 10, 40, tip=True); f('elevator-right', .07, .955, .70 + GAP, 1, 26, 14); tip_cap(M, STAB, a, 'stab')
    st = np.linspace(43.4, 51.75, 60); u = (st - 43.4) / 8.35; r = np.sin(np.clip(u, 0, 1) ** .62 * PI) ** .6; M.add(a, 'skin', 'bullet', body_loft(st, ZC, st * 0, st * 0 + 11.84 - .1 * u, .03 + .42 * r, .03 + .55 * r, st * 0 + 2.2, 49), 'bullet'); M.add(a, 'lampwhite', 'lamp', ball((0, 11.74, Z(51.72)), (.06, .06, .12), 14))
    f = lambda *q, **k: surface(M, STRAKE, 'strake', *q, share=('up', 'lo'), **k); f(a, 0, .9, 0, 1, 10, 30); f(a, .9, 1, 0, 1, 8, 30, tip=True); tip_cap(M, STRAKE, a, 'strake')
    for sg, m in ((1, 'lampgreen'), (-1, 'lampred')): c = WING.point(np.array(.99), np.array(.03), 0); M.add(a, m, 'lamp', ball((sg * c[0], c[1], c[2] + .05), (.10, .07, .22), 14))


def engine(M, x, y, s0, tag):
    turbofan(M, tag, (x, y, Z(s0)), [(0, 1.13), (.05, 1.185), (.22, 1.245), (.8, 1.315), (1.7, 1.335), (2.8, 1.30), (3.9, 1.17), (4.55, 1.05)], [(.10, 1.04), (.5, 1.03), (1.3, 1.09), (1.5, 1.09)], 1.15, 1.075,
             [(4.52, 1.035), (4.35, .92), (4.35, .68)], [(4.1, .86), (4.55, .82), (5.1, .70), (5.65, .56), (5.66, .53)], [(5.6, .51), (5.4, .26)], [(5.4, .30), (5.7, .28), (6.1, .17), (6.4, .02)], 36, 1.28, sleeve=(1.55, .50))
    pylon(M, tag, x, y + 1.31, WING, x / 25.15, s0 + 1.1, s0 + 3.6, .24, .55, .10)


def gear(M):
    R = .508; ax = GND + R; z = Z(5.95); s = lambda p, *q, **k: strut(M, p, *q, **k); M.part('gear-nose', 'gear', (0, -2.55, z), (1, 0, 0), 102 * D2R); M.part('gear-nose-lower', 'steer', (0, ax, z), (0, 1, 0), -.9, (0, 1, 0), 'gear-nose'); M.part('wheel-nose', 'wheel', (0, ax, z), (1, 0, 0), 1., parent='gear-nose-lower')
    s('gear-nose', [0, -2.55, z], [0, ax + .62, z], .14, sides=24); s('gear-nose-lower', [0, ax + 1.07, z], [0, ax + .1, z], .095, 'chrome', 24); s('gear-nose-lower', [-.34, ax, z], [.34, ax, z], .06, 'metal'); s('gear-nose-lower', [0, ax + .28, z], [0, ax - .07, z], .13, sides=20)
    [s('gear-nose', [g * .09, ax + .85, z], [g * .46, -2.7, z + 1.15], .05, sides=12) for g in (1, -1)]; M.add('gear-nose', 'gear', 'gear', tube([[0, ax + .60, z - .13], [0, ax + .38, z - .36], [0, ax + .16, z - .11]], .042, 10)); M.add('gear-nose', 'gear', 'gear', box((0, ax + .95, z - .12), (.40, .24, .10))); [M.add('gear-nose', 'lampwhite', 'lamp', ball((g * .11, ax + .95, z - .19), (.09, .09, .04), 16)) for g in (1, -1)]
    for g in (1, -1): roll(M, 'wheel-nose', (g * .36, ax, z), R, .39, False)
    R = .635; ax = GND + R
    for tag, st in (('fore', 24.05), ('aft', 27.35)):                 # two legs a side, three wheels abreast; they rise straight into the sponson
        z = Z(st); U, W = f'gear-{tag}-right', f'wheel-{tag}-right'; M.part(U, 'gear', (3.55, -2.2, z), (1, 0, 0), 0., (0, 1.72, 0)); M.part(W, 'wheel', (3.55, ax, z), (1, 0, 0), 1., parent=U)
        for x in (3.23, 3.90): s(U, [x, -1.7, z], [x, ax, z], .12, sides=20); s(U, [x, ax + .5, z], [x, ax - .02, z], .15, sides=20)
        s(U, [2.70, ax, z], [4.42, ax, z], .085, 'metal'); s(U, [3.55, ax + .9, z], [3.55, -1.8, z + (1.0 if tag == 'fore' else -1.0)], .07, sides=12); M.add(U, 'hose', 'gear', tube([[3.36, -1.8, z - .16], [3.40, ax + .5, z - .2], [3.36, ax + .1, z - .16]], .016, 6), None, True)
        for x in (2.90, 3.565, 4.23): roll(M, W, (x, ax, z), R, .50, True)
