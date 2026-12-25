"""Meridian, the business jet: 20.0 m long, 19.0 m span, 6.2 m tall, body 2.22 m across. s = station in metres aft of the nose; z = s - 10.

Six big cabin windows, a swept wing that ends in tall winglets, two fans on the tail, a T-tail."""
from liner import *
from fighter import antennas, door, well

L = 20.0
ZC = 10.0
Z = lambda s: s - ZC
P_ = lambda xs, ys, k=.22, tip=.6: Prof(xs, ys, sigma=k, tip=tip)
half = P_([0, .3, .8, 1.6, 2.6, 3.8, 5, 13.0, 15, 16.8, 18.3, 19.2], [.03, .33, .56, .80, .98, 1.08, 1.11, 1.11, .98, .68, .35, .13])
top = P_([0, .3, .8, 1.6, 2.2, 2.8, 3.4, 4.3, 5.6, 14, 16.5, 18.3, 19.2], [-.40, -.15, .06, .28, .47, .80, 1.00, 1.11, 1.14, 1.14, 1.06, .92, .80], .16)
bot = P_([0, .3, .8, 1.6, 2.8, 4.5, 12.4, 14.5, 16.5, 18.3, 19.2], [-.48, -.72, -.88, -1.01, -1.09, -1.12, -1.12, -.90, -.40, .18, .47], .3)
mid = P_([0, 1.6, 4, 13, 17, 19.2], [-.44, -.22, 0, 0, .50, .64], .3)
two = lambda s: np.full_like(np.asarray(s, float), 2.05)
BODY = Body(ZC, half, top, bot, mid, two, two)
WING = Foil((0, -.93, Z(7.25)), (9.05, -.40, Z(11.85)), 4.25, 1.38, .125, .095, (0, 1, 0), camber=.012)
WLT = Foil((9.07, -.385, Z(12.12)), (9.50, .98, Z(13.20)), 1.08, .52, .085, .075, (.95, -.30, 0), crop=(.90, .45))
FIN = Foil((0, .90, Z(14.10)), (0, 4.05, Z(17.05)), 4.30, 2.50, .105, .095, (1, 0, 0))
STAB = Foil((0, 4.12, Z(16.95)), (3.42, 4.05, Z(19.02)), 1.98, .92, .095, .085, (0, 1, 0), crop=(.95, .36))
ENG = (1.98, .46, 12.55)
GND = -2.05
PANES = ((1.6, 37.5, .49, .51, .905, .92), (40.5, 73., .51, .60, .925, .83))
W0 = .98 / 9.05


def build(M):
    M.info['zc'] = ZC; fuselage(M); wings(M); engine(M); gear(M)
    M.info.update(flex=[1.1, .32, 8.0], duct=.62, fan=.30, span=19.0, height=6.2, clearance=-GND, eye=[-.40, .70, Z(3.55)], engines=[dict(pos=[sg * ENG[0], ENG[1], Z(ENG[2] + 3.0)], radius=.30) for sg in (-1, 1)], nozzle=None, tips=[[sg * 9.48, .95, Z(13.7)] for sg in (-1, 1)],
                  lights=dict(tail=[0, 4.14, Z(19.1)], beacon=[0, -1.16, Z(8.5)], landing=[[-1.5, -.8, Z(8.3)], [1.5, -.8, Z(8.3)]]),
                  gear=dict(points=[[-1.48, GND + .34, Z(10.75)], [1.48, GND + .34, Z(10.75)], [0, GND + .225, Z(3.2)]], radius=.34, noseRadius=.225), house=[[.56, .565, .56], [.020, .080, .246], [.62, .30, .045]], metal=[.56, .56, .57])


def fuselage(M):
    st = np.concatenate([.006 + 4.994 * np.linspace(0, 1, 84) ** 1.3, np.linspace(5, 13, 44)[1:], np.linspace(13, 19.2, 56)[1:]]); t = tri(BODY.patch('body', st, 131, crowd=.18, tip=True)); w, b0, b1 = .27, 2.35, 3.75
    bay, t = cut_convex(t, [lambda l, V: w - np.abs(V[:, 0]), lambda l, V: np.minimum(l[:, 0] - b0, b1 - l[:, 0]), lambda l, V: -V[:, 1] - .5]); t = windscreen(M, t, BODY, PANES, 3.95, (1.7, 4.55, .02, .035), ((.40, .70, 3.55), (-.40, .70, 3.55)), .010)
    M.add('airframe', 'skin', 'body', t, 'body'); well(M, bay, .42, 5, False); yh = float(bay.V[np.argmax(np.abs(bay.V[:, 0])), 1])
    for sg, n in ((1, 'right'), (-1, 'left')): door(M, f'door-nose-{n}', trim(bay, lambda l, V: V[:, 0] * sg), 'body', 'body', (sg * w, yh, Z(3.05)), sg * 94 * D2R, False)
    M.add('airframe', 'steel', 'cap', cap(np.concatenate([BODY.ring(19.19)[::20], np.full((60, 1), Z(19.19))], 1), (0, 0, 1))); windows(M, BODY, 6.35 + .98 * np.arange(6), .24, (.36, .46), square=.55)
    st = np.linspace(6.6, 13.0, 48); f = np.sin(np.clip((st - 6.6) / 6.4, 0, 1) * PI) ** .5; M.add('airframe', 'skin', 'belly', body_loft(st, ZC, st * 0, st * 0 - .84, .35 + .86 * f, .10 + .40 * f, 2.4 + .9 * f, 73), 'belly')
    antennas(M, ZC, lambda x, s: BODY.y_top(x, s), lambda x, s: float(bot(s)), ((6.9, .16, False), (10.4, .16, False), (5.2, .15, True), (13.6, .15, True))); [M.add('airframe', 'steel', 'probe', tube([[sg * .69, -.18, Z(1.30)], [sg * .755, -.19, Z(1.31)], [sg * .77, -.19, Z(1.14)]], [.012, .010, .005], 8)) for sg in (1, -1)]


def wings(M):
    a = 'airframe'; cut = lambda n, dr, f, w0, w1, c, r, mode='span', go=(0, 0, 0): M.part(n, dr, *hinge(f, w0, w1, c), r, go, mirror='mirror' if mode == 'span' else 'same')
    cut('slat-right', 'slat', WING, W0 + .07, .965, .115, -20 * D2R); cut('flap-right', 'flap', WING, W0 + .02, .62, .735, 30 * D2R, go=(0, -.03, .18)); cut('aileron-right', 'aileron-right', WING, .64, .955, .76, 18 * D2R); cut('spoiler-right', 'spoiler-right', WING, .20, .60, .60, -45 * D2R)
    f = lambda *q, **k: surface(M, WING, 'wing', *q, cap=False, **k); f(a, W0 - .06, W0 + .02, 0, 1, 4, 44); f(a, W0 + .02, W0 + .07, 0, .735 - GAP, 3, 44); f(a, W0 + .07, .62, .115 + GAP, .735 - GAP, 26, 32); f(a, .62, .64, .115 + GAP, 1, 2, 40); f(a, .64, .955, .115 + GAP, .76 - GAP, 16, 32); f(a, .955, .965, .115 + GAP, 1, 2, 40); f(a, .965, 1, 0, 1, 4, 44)
    f('slat-right', W0 + .07, .965, 0, .115 - GAP, 40, 14); f('flap-right', W0 + .02, .62, .735 + GAP, 1, 26, 14, tuck=.20); f('aileron-right', .64, .955, .76 + GAP, 1, 18, 14)
    f = lambda *q, **k: surface(M, WLT, 'winglet', *q, **k); f(a, 0, .90, 0, 1, 14, 30); f(a, .90, 1, 0, 1, 10, 30, tip=True); tip_cap(M, WLT, a, 'winglet'); tip_cap(M, WING, a, 'wing')
    r = lambda c: .16 + .40 * c; M.add(a, 'skin', 'fillet', wing_fillet('wing-fillet', WING, BODY, 1, r, lambda c: .85 * r(c), 0., .995, w=(.03, .6)), 'fillet', True, True); tracks(M, WING, (.27, .52), .30, .62, .72, .02, [('flap-right', 0, 1)])
    M.part('rudder', 'rudder', *hinge(FIN, .04, .93, .70), 24 * D2R); f = lambda *q, **k: surface(M, FIN, 'fin', *q, mir=False, cap=False, **k); f(a, -.02, .04, 0, 1, 3, 40); f(a, .04, .93, 0, .70 - GAP, 28, 34); f(a, .93, 1.0, 0, 1, 4, 40); f('rudder', .04, .93, .70 + GAP, 1, 26, 14)
    cut('elevator-right', 'elevator', STAB, .08, .945, .70, 20 * D2R); f = lambda *q, **k: surface(M, STAB, 'stab', *q, share=('up', 'lo'), **k); f(a, .0, .08, 0, 1, 4, 40); f(a, .08, .947, 0, .70 - GAP, 22, 32); f(a, .947, 1, 0, 1, 10, 40, tip=True); f('elevator-right', .08, .945, .70 + GAP, 1, 20, 14); tip_cap(M, STAB, a, 'stab')
    st = np.linspace(16.55, 19.35, 50); u = (st - 16.55) / 2.8; r = np.sin(np.clip(u, 0, 1) ** .62 * PI) ** .6; M.add(a, 'skin', 'bullet', body_loft(st, ZC, st * 0, st * 0 + 4.10, .008 + .135 * r, .008 + .17 * r, st * 0 + 2.2, 41), 'bullet'); M.add(a, 'lampwhite', 'lamp', ball((0, 4.10, Z(19.34)), (.03, .03, .05), 12))
    for sg, m in ((1, 'lampgreen'), (-1, 'lampred')): c = WING.point(np.array(.985), np.array(.04), 0); M.add(a, m, 'lamp', ball((sg * c[0], c[1], c[2] + .03), (.05, .035, .12), 12))


def engine(M):
    x, y, s0 = ENG
    turbofan(M, 'main', (x, y, Z(s0)), [(0, .505), (.03, .535), (.12, .575), (.42, .625), (.9, .640), (1.5, .625), (2.1, .555), (2.62, .465)], [(.045, .452), (.22, .445), (.62, .462), (.78, .462)], .60, .455, [(2.60, .455), (2.42, .40), (2.42, .28)], [(2.3, .375), (2.62, .36), (2.95, .315), (3.02, .30)], [(2.98, .285), (2.85, .12)], [(2.85, .15), (3.05, .135), (3.3, .08), (3.45, .01)], 22, .60, (0, 0.), 1.15, .10)
    st = np.linspace(13.0, 15.35, 30); u = (st - 13.0) / 2.35; h = .075 * np.sin(np.clip(u, .01, .99) * PI) ** .45; q = np.linspace(-1, 1, 9)                # the stub that carries it
    rows = []
    for si, hi in zip(st, h): lo = .55 * float(half(si)); xx = np.concatenate([np.linspace(lo, x - .52, 7), np.linspace(x - .52, lo, 7)]); yy = np.concatenate([np.full(7, hi), np.full(7, -hi)]) + .40; rows.append(np.stack([np.append(xx, xx[0]), np.append(yy, yy[0]), np.full(15, Z(si))], -1))
    P = np.array(rows); arc = np.concatenate([np.zeros((30, 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=-1), 1)], 1); S = P[..., 2] + ZC; p = Patch('stub', P, uv=np.stack([S, arc], -1), loc=np.stack([S, P[..., 0], P[..., 1]], -1), closed_v=True); M.add('airframe', 'skin', 'pylon', orient(p), 'pylon', True, True)


def gear(M):
    nosewheels(M, Z(3.2), -.78, GND, .225, .16, .135, 100 * D2R, (.17, -.92, -.62), .50); bogie(M, 'main', 1.48, Z(10.75), -.80, GND, .34, .22, .185, (0,), (.75, -.92), ((0, 0, 1), -88 * D2R), .085, .42); M.add('gear-main-right', 'door', 'door', box((1.72, -1.28, Z(10.75)), (.025, .72, .60)), None, True)
