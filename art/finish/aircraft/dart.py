"""Dart, a small delta of the first jet age: 12.0 m long, 8.6 m span. s = station in metres aft of the intake lip; z = s - 6.

One engine breathing through its nose, a bubble canopy running into a spine, a tall raked fin, a burner nozzle. Its grin is the paint's."""
from liner import *
from fighter import antennas, canopy, door, main_leg, nose_leg, well
from fighter import roll as _roll

L = 12.0
ZC = 6.0
Z = lambda s: s - ZC
P_ = lambda xs, ys, k=.18, tip=0.: Prof(xs, ys, sigma=k, tip=tip)
half = P_([0, .35, 1.2, 2.5, 4, 6, 8, 9.6, 11, 11.45], [.425, .487, .565, .63, .68, .70, .68, .62, .545, .52])
top = P_([0, .35, 1.2, 2.5, 4, 6, 8, 9.6, 11, 11.45], [.425, .487, .56, .61, .64, .66, .655, .61, .545, .52])
bot = P_([0, .35, 1.2, 2.5, 4.5, 7, 9, 11, 11.45], [-.445, -.52, -.62, -.70, -.74, -.73, -.66, -.55, -.52])
zero = lambda s: 0 * np.asarray(s, float)
hump_y = P_([2.0, 2.25, 2.65, 3.15, 3.8, 4.4, 5.0, 6.5, 8.5, 10.0, 10.9], [.40, .68, .95, 1.11, 1.13, 1.03, .93, .85, .75, .62, .46], .10)
hump_w = P_([2.0, 2.25, 2.65, 3.15, 3.8, 4.4, 5.5, 8.0, 10.9], [.15, .255, .335, .370, .375, .345, .27, .205, .11], .12)
sill = P_([2.05, 2.3, 2.9, 3.8, 4.4, 4.7], [.60, .640, .672, .685, .680, .675], .06)
glass_end = lambda x: 4.36 - .35 * np.abs(x)
BODY = Body(ZC, half, top, bot, zero, lambda s: 0 * np.asarray(s, float) + 2.05, lambda s: 0 * np.asarray(s, float) + 2.2, [(2.0, hump_w, lambda s: top(s) - .18, hump_y, lambda s: .085)])


def _glass():
    st = np.linspace(2.12, 4.5, 80); w = []
    for k in st: r = BODY.ring(k); r = r[(r[:, 0] > 0) & (r[:, 1] > float(sill(k)))]; w.append(r[:, 0].max() if len(r) else 0.)
    return lambda s: np.interp(s, st, w)


glass_w = _glass()
WING = Foil((.40, -.10, Z(3.95)), (4.30, -.16, Z(9.72)), 6.35, .80, .052, .042, (0, 1, 0), crop=(.965, .55))
FIN = Foil((0, .52, Z(7.55)), (0, 2.78, Z(10.50)), 3.75, 1.05, .048, .042, (1, 0, 0), crop=(.945, .45))
KEEL = Foil((0, -.60, Z(9.15)), (0, -1.02, Z(9.75)), 1.75, 1.05, .05, .05, (1, 0, 0), crop=(.8, .4))
GND = -1.66
BAY = (.17, 1.75, 3.05)


def build(M):
    M.info['zc'] = ZC; body(M); wings(M); cabin(M); gear(M)
    M.info.update(duct=.42, span=8.6, height=4.45, clearance=-GND, eye=[0, .86, Z(3.18)], engines=[dict(pos=[0, 0, Z(12.0)], radius=.38)], nozzle=[0, 0, Z(11.30), .70], tips=[[sg * 4.28, -.16, Z(10.4)] for sg in (-1, 1)],
                  lights=dict(tail=[0, .62, Z(11.25)], beacon=[0, -.75, Z(5.5)], landing=[[0, -.9, Z(2.4)], [0, -.9, Z(2.4)]]), gear=dict(points=[[-1.42, GND + .30, Z(7.05)], [1.42, GND + .30, Z(7.05)], [0, GND + .20, Z(2.45)]], radius=.30, noseRadius=.20),
                  house=[[.60, .61, .625], [.056, .060, .068], [.74, .155, .022]], metal=[.62, .63, .65], bare=.60)


def body(M):
    st = np.concatenate([np.linspace(.03, 2.0, 44), np.linspace(2.0, 5.2, 110)[1:], np.linspace(5.2, 11.45, 84)[1:]]); t = tri(BODY.patch('body', st, 137))
    glass, t = cut_convex(t, [lambda l, V: glass_end(l[:, 1]) - l[:, 0], lambda l, V: V[:, 1] - sill(l[:, 0]), lambda l, V: l[:, 0] - 2.10, lambda l, V: V[:, 1] - .40]); w, b0, b1 = BAY; bay, t = cut_convex(t, [lambda l, V: w - np.abs(V[:, 0]), lambda l, V: l[:, 0] - b0, lambda l, V: b1 - l[:, 0], lambda l, V: -V[:, 1] - .3])
    M.part('canopy', 'canopy', (0, 0, 0), (1, 0, 0), 0., (0, .03, .80)); M.add('airframe', 'skin', 'body', t, 'body'); screen, bubble = trim(glass, lambda l, V: l[:, 0] - 2.80, -1), trim(glass, lambda l, V: l[:, 0] - 2.80, 1); M.add('airframe', 'glass', 'glass', screen); M.add('canopy', 'glass', 'glass', bubble); well(M, bay, .36, 5, False); yh = float(bay.V[np.argmax(np.abs(bay.V[:, 0])), 1])
    for sg, n in ((1, 'right'), (-1, 'left')): door(M, f'door-nose-{n}', trim(bay, lambda l, V: V[:, 0] * sg), 'body', 'body', (sg * w, yh, Z(2.4)), sg * 96 * D2R, False)
    a = 'airframe'; c = (0, -.010, Z(0)); r = float(half(.03)); M.add(a, 'skin', 'lip', orient(Patch('lip', lathe([(.03, r), (.0, r - .012), (-.012, r - .028), (-.004, r - .044), (.05, r - .054)], c, sides=72).P * [1, 1.022, 1], closed_v=True)), 'lip'); ln = orient(lathe([(.05, r - .054), (.5, .355), (1.5, .345)], c, sides=60)); ln.N, ln.flip = -ln.N, not ln.flip; M.add(a, 'duct', 'duct', ln)
    M.add(a, 'skin', 'cone', orient(Patch('cone', lathe([(-.40, .003), (-.30, .032), (-.12, .085), (.12, .142), (.45, .172), (1.4, .18)], c, sides=44).P, closed_v=True)), 'cone'); M.part('fan', 'fan', (0, 0, Z(1.45)), (0, 0, 1), 1.); fan(M, 'fan', (0, -.01, Z(1.45)), .345, 24, False)
    M.add(a, 'steel', 'probe', orient(tube([[0, -.47, Z(.10)], [0, -.485, Z(-.2)], [0, -.49, Z(-.52)]], [.022, .016, .006], 10))); M.part('nozzle', 'nozzle', (0, 0, Z(11.3)), (0, 0, 1)); nozzle(M, 'nozzle', (0, 0), Z(11.36), Z(12.0), .485, petals=14, mir=False); M.add(a, 'dark', 'cap', cap(np.concatenate([BODY.ring(11.44)[::16], np.full((75, 1), Z(11.44))], 1), (0, 0, 1)))
    antennas(M, ZC, lambda x, s: BODY.y_top(x, s), lambda x, s: float(bot(s)), ((6.4, .15, False), (4.6, .14, True))); [M.add(a, 'dark', 'gun', orient(lathe([(-.03, .034), (.25, .034)], (sg * .40, -.52, Z(1.35)), sides=16))) for sg in (1, -1)]


def wings(M):
    a = 'airframe'; back = lambda m: (lambda w: 1 - m / WING.chord(w)); h = back(.62); cut = lambda n, w0, w1: M.part(n, 'elevon-right', *hinge(WING, w0, w1, h), 20 * D2R); cut('elevon-in-right', .10, .49); cut('elevon-out-right', .50, .90)
    f = lambda *q, **k: surface(M, WING, 'wing', *q, **k); f(a, -.02, .10, 0, 1, 4, 50); f(a, .10, .905, 0, back(.632), 40, 46); f(a, .49, .50, back(.632), 1, 2, 10); f(a, .905, 1, 0, 1, 14, 44, tip=True); f('elevon-in-right', .10, .49, back(.608), 1, 18, 12); f('elevon-out-right', .50, .90, back(.608), 1, 16, 12); tip_cap(M, WING, a, 'wing')
    r = lambda c: .05 + .12 * c; [M.add(a, 'skin', 'fillet', wing_fillet('wing-fillet', WING, BODY, sd, r, lambda c: .8 * r(c), 0., .99, w=(-.05, .3)), f'fillet{sd}', True, True) for sd in (1, -1)]
    c = np.linspace(.0, .56, 30); p = WING.point(np.full(30, .56), c, 1); p[0] = p[0] + [0, 0, -.09]; q = p + np.stack([0 * c, .012 + .092 * np.sin(np.linspace(0, PI, 30)) ** .5, 0 * c], -1)                 # a fence keeps the flow from sliding outboard
    for sg in (1, -1): M.add(a, 'skin', 'fence', orient(Patch('f', np.stack([p, p * .4 + q * .6, q]) + [sg * .008, 0, 0], uv=np.stack([np.broadcast_to(c * 3, (3, 30)), np.broadcast_to(np.array([[0], [.06], [.11]]), (3, 30))], -1)), (sg, 0, 0)), 'fence' + 'ab'[sg > 0], True, True)
    M.add(a, 'steel', 'fence-edge', orient(Patch('f', np.stack([q - [.008, 0, 0], q + [0, .006, 0], q + [.008, 0, 0]])), (0, 1, 0)), None, True)
    M.part('rudder', 'rudder', *hinge(FIN, .10, .92, .74), 25 * D2R); f = lambda *q, **k: surface(M, FIN, 'fin', *q, mir=False, **k); f(a, -.03, .10, 0, 1, 4, 44); f(a, .10, .925, 0, .74 - GAP, 26, 38); f(a, .925, 1, 0, 1, 10, 44, tip=True); f('rudder', .10, .92, .74 + GAP, 1, 24, 12); tip_cap(M, FIN, a, 'fin')
    f = lambda *q, **k: surface(M, KEEL, 'keel', *q, mir=False, **k); f(a, 0, .8, 0, 1, 8, 30); f(a, .8, 1, 0, 1, 6, 30, tip=True); tip_cap(M, KEEL, a, 'keel')
    for sg, m in ((1, 'lampgreen'), (-1, 'lampred')): c = WING.point(np.array(.975), np.array(.10), 0); M.add(a, m, 'lamp', ball((sg * c[0], c[1], c[2] + .03), (.030, .018, .09), 12))
    M.add(a, 'lampwhite', 'lamp', ball((0, .60, Z(11.28)), (.022, .022, .034), 12))


def cabin(M):
    canopy(M, ZC, lambda x, s: BODY.y_top(x, s), glass_w, 2.10, glass_end, (2.30, 2.65, 4.0, 4.34, .50), ((2.45, .15, .60), (2.60, .21, .665), (2.78, .27, .69), (2.96, .30, .66), (3.02, .30, .63)), (.86, 3.18), ((.060, .70, 2.78), (.060, .84, 2.84)), (2.80, .035))


def gear(M):
    nose_leg(M, .20, .13, GND, Z(2.45), (-.52, Z(2.50)), 100 * D2R, .42); main_leg(M, .30, .185, GND, 1.42, Z(7.05), (1.12, -.24), (.52, -.40), (0, 0, 1), -86 * D2R); M.add('gear-main-right', 'door', 'door', box((1.30, -.72, Z(7.05)), (.022, .80, .50)), None, True)
