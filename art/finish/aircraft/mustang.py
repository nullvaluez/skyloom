"""P-51D Mustang: 9.83 m long, 11.28 m span, wing 21.8 m2, propeller 3.40 m. s = station in metres aft of the spinner's tip; z = s - 4.4.

The aircraft is modelled level; y 0 is the thrust line.
"""
from body import *
from deck import trunk
from fighter import canopy, main_leg, roll

L = 9.83
ZC = 4.4
Z = lambda s: s - ZC
half = Prof([.55, .8, 1.3, 2, 3, 4, 5, 6, 7, 8, 8.8, 9.35], [.335, .372, .405, .425, .435, .435, .415, .355, .270, .165, .085, .018], sigma=.18, tip=0)
top = Prof([.55, .8, 1.3, 2, 3, 3.6, 5.4, 6, 7, 8, 8.8, 9.35], [.345, .398, .440, .468, .500, .520, .500, .468, .398, .310, .240, .200], sigma=.18, tip=0)
bot = Prof([.55, .8, 1.3, 2, 3, 4, 5, 6, 7, 8, 8.8, 9.35], [-.375, -.455, -.540, -.615, -.670, -.690, -.665, -.585, -.450, -.300, -.155, -.045], sigma=.18, tip=0)
mid = Prof([.55, 2, 4, 6, 8, 9.35], [0, -.02, -.06, -.01, .06, .09], sigma=.4, tip=0)
qu = Prof([.55, 1.5, 4, 7, 9.35], [2.05, 2.35, 2.35, 2.15, 2.0], sigma=.4, tip=0)
ql = Prof([.55, 1.5, 4, 7, 9.35], [2.05, 2.7, 2.7, 2.2, 2.0], sigma=.4, tip=0)
hump_y = Prof([2.9, 3.06, 3.3, 3.62, 4.05, 4.5, 4.95, 5.4, 5.9], [.30, .50, .690, .845, .915, .895, .800, .650, .430], sigma=.10, tip=0)
hump_w = Prof([2.9, 3.06, 3.3, 3.62, 4.05, 4.5, 4.95, 5.4, 5.9], [.14, .235, .300, .335, .348, .338, .300, .235, .12], sigma=.12, tip=0)
sill = Prof([2.95, 3.12, 3.6, 4.4, 5.0, 5.4, 5.6], [.50, .535, .560, .565, .560, .545, .54], sigma=.06, tip=0)               # where glass meets metal
glass_end = lambda x: 5.30 - .4 * np.abs(x)
dorsal = Prof([6.6, 7.0, 7.5, 7.95, 8.25, 8.55, 9.35], [.36, .425, .505, .640, .740, .20, .0], sigma=.08, tip=0)
BODY = Body(ZC, half, top, bot, mid, qu, ql, [(2.9, hump_w, lambda s: top(s) - .16, hump_y, lambda s: .075), (6.6, lambda s: .050, lambda s: top(s) - .05, dorsal, lambda s: .05)])


def _glass():
    st = np.linspace(3.02, 5.42, 90); w = []
    for k in st: r = BODY.ring(k); r = r[(r[:, 0] > 0) & (r[:, 1] > float(sill(k)))]; w.append(r[:, 0].max() if len(r) else 0.)
    return lambda s: np.interp(s, st, w)


glass_w = _glass()
WING = Foil((.40, -.555, Z(2.66)), (5.64, -.095, Z(2.995)), 2.56, 1.27, .150, .114, (0, 1, 0), crop=(.962, .24))
FIN = Foil((0, .05, Z(7.98)), (0, 1.345, Z(8.60)), 1.80, .70, .105, .085, (1, 0, 0), crop=(.90, .30))
STAB = Foil((.05, .215, Z(7.96)), (2.01, .215, Z(8.235)), 1.24, .62, .105, .085, (0, 1, 0), crop=(.93, .28))
GND = -1.94
SCOOP = dict(x=Prof([4.15, 4.6, 5.3, 6.3, 6.95], [.285, .325, .335, .285, .20], sigma=.15, tip=0), top=Prof([4.15, 6.95], [-.725, -.50], sigma=0), bot=Prof([4.15, 4.6, 5.2, 5.8, 6.5, 6.95], [-.985, -1.045, -1.045, -.975, -.800, -.655], sigma=.15, tip=0))


def build(M):
    body(M); wings(M); engine(M); cabin(M); gear(M)
    M.info.update(zc=ZC, span=11.28, height=3.28, clearance=-GND, eye=[0, .74, Z(4.02)], engines=[], nozzle=None, tips=[[sg * 5.64, -.09, Z(3.9)] for sg in (-1, 1)], lights=dict(tail=[0, .45, Z(9.78)], beacon=[0, -.70, Z(3.6)], landing=[[-2.2, -.5, Z(2.8)], [2.2, -.5, Z(2.8)]]),
                  prop=dict(pos=[0, 0, Z(.36)], radius=1.70, blades=4), stacks=[[sg * .47, .10, Z(s)] for sg in (-1, 1) for s in (1.2, 2.2)], tail=dict(angle=.20, wheel=[0, GND + 1.16, Z(7.80)]),
                  gear=dict(points=[[-1.80, GND + .343, Z(2.86)], [1.80, GND + .343, Z(2.86)], [0, GND + 1.16, Z(7.80)]], radius=.343, noseRadius=.16), house=[[.62, .63, .64], [.072, .084, .058], [.60, .035, .028]], metal=[.66, .67, .69], bare=.62)


def body(M):
    st = np.concatenate([np.linspace(.58, 2.9, 60), np.linspace(2.9, 5.8, 130)[1:], np.linspace(5.8, 9.35, 80)[1:]]); t = tri(BODY.patch('body', st, 145)); up = lambda l, V: V[:, 1] - .40
    glass, t = cut_convex(t, [lambda l, V: glass_end(l[:, 1]) - l[:, 0], lambda l, V: np.minimum(V[:, 1] - sill(l[:, 0]), l[:, 0] - 3.03), up])
    M.part('canopy', 'canopy', (0, 0, 0), (1, 0, 0), 0., (0, .02, .95)); M.add('airframe', 'skin', 'body', t, 'body'); screen, bubble = trim(glass, lambda l, V: l[:, 0] - 3.60, -1), trim(glass, lambda l, V: l[:, 0] - 3.60, 1); M.add('airframe', 'glass', 'glass', screen); M.add('canopy', 'glass', 'glass', bubble)
    M.add('airframe', 'dark', 'cap', cap(BODY.ring(.585)[None].repeat(1, 0)[0][:, [0, 1]] @ np.array([[1, 0, 0], [0, 1, 0]]) + [0, 0, Z(.60)], (0, 0, -1)))
    s = SCOOP; q = np.linspace(-PI / 2, 1.5 * PI, 1200)
    def ring(k): a, t_, b = (float(s[n](k)) for n in ('x', 'top', 'bot')); ex, ey = superellipse(q, a, (t_ - b) / 2, 3.2 - 1. * sstep(5.6, 6.9, k)); return np.stack([ex, (t_ + b) / 2 + ey], -1)
    out, lip, duct = trunk(ring, lambda x, y: 4.15 + (-.72 - y) * .35, (0, -.80, .20, 5.1), ZC, 4.15, 6.95, np.linspace(0, 1, 70) ** 1.1 * 2.8, .8, m=73, r0=.012); orient(out); orient(lip); orient(duct); duct.N, duct.flip = -duct.N, not duct.flip
    M.add('airframe', 'skin', 'scoop', trim(tri(out), lambda l, V: V[:, 1] - np.interp(l[:, 0], st, [float(bot(k)) for k in st]) - .05, -1), 'scoop'); M.add('airframe', 'skin', 'scoop-lip', lip, 'scoop-lip'); M.add('airframe', 'duct', 'duct', duct); M.add('airframe', 'dark', 'duct', cap(duct.P[-1], (0, 0, -1)))
    r = ring(6.93); M.add('airframe', 'dark', 'cap', cap(np.stack([r[::12, 0], r[::12, 1], np.full(len(r[::12]), Z(6.93))], -1), (0, 0, 1)))
    # chin intake of the carburettor, just below the spinner
    ring2 = lambda k: np.stack(superellipse(q, .155 + .05 * k, .085 + .03 * k, 2.6), -1) + [0, -.375 - .055 * k]; o2, l2, d2 = trunk(lambda k: ring2(float(np.clip((k - .52) / 1.2, 0, 1))), lambda x, y: .52 + (-.33 - y) * .25, (0, -.36, .07, 1.1), ZC, .52, 1.75, np.linspace(0, 1, 30) * 1.23, .4, m=49, r0=.010); orient(o2); orient(l2); orient(d2); d2.N, d2.flip = -d2.N, not d2.flip
    M.add('airframe', 'skin', 'chin', o2, 'chin'); M.add('airframe', 'skin', 'chin-lip', l2, 'chin-lip'); M.add('airframe', 'dark', 'duct', d2)


def wings(M):
    a = 'airframe'; cut = lambda n, dr, f, w0, w1, c, r, mode='same': M.part(n, dr, *hinge(f, w0, w1, c), r, mirror='mirror' if mode == 'span' else 'same')
    cut('flap-right', 'flap', WING, .030, .560, .765, 40 * D2R, 'span'); cut('aileron-right', 'aileron-right', WING, .575, .958, .790, 14 * D2R, 'span')
    f = lambda *q, **k: surface(M, WING, 'wing', *q, **k); f(a, -.0763, .027, 0, 1, 7, 44); f(a, .027, .563, 0, .765 - GAP, 30, 48); f(a, .563, .960, 0, .790 - GAP, 22, 48); f(a, .5615, .5735, .765 - GAP, 1, 3, 12); f(a, .960, 1, 0, 1, 12, 48, tip=True); f('flap-right', .030, .560, .765 + GAP, 1, 26, 14); f('aileron-right', .575, .958, .790 + GAP, 1, 18, 14); tip_cap(M, WING, a, 'wing')
    r = lambda c: .05 + .30 * c ** 1.4; M.add(a, 'skin', 'fillet', wing_fillet('wing-fillet', WING, BODY, 1, r, lambda c: .8 * r(c), 0., .995), 'fillet', True, True)
    M.part('rudder', 'rudder', *hinge(FIN, .0, .955, .60), 27 * D2R); f = lambda *q, **k: surface(M, FIN, 'fin', *q, mir=False, **k); f(a, .12, .957, 0, .60 - GAP, 24, 34); f(a, .957, 1, 0, .60 - GAP, 8, 34, tip=True); f('rudder', .0, .955, .60 + GAP, 1, 26, 16); f('rudder', .955, 1, .60 + GAP, 1, 8, 16, tip=True)
    cut('elevator-right', 'elevator', STAB, .05, .93, .60, 25 * D2R, 'span'); f = lambda *q, **k: surface(M, STAB, 'stab', *q, share=('up', 'lo'), **k); f(a, 0, .045, 0, 1, 3, 36); f(a, .045, .935, 0, .60 - GAP, 18, 32); f(a, .935, 1, 0, 1, 9, 36, tip=True); f('elevator-right', .05, .93, .60 + GAP, 1, 18, 14); tip_cap(M, STAB, a, 'stab')
    for sg, m in ((1, 'lampgreen'), (-1, 'lampred')): c = WING.point(np.array(.985), np.array(.10), 0); M.add(a, m, 'lamp', ball((sg * c[0], c[1], c[2]), (.030, .025, .07), 12))
    M.add('rudder', 'lampwhite', 'lamp', ball((0, .45, Z(9.76)), (.018, .020, .030), 10))
    for sg in (1, -1):                                             # three gun ports a side: closed, as on every surviving aircraft
        for i in range(3): p = WING.point(np.array(.335 + .036 * i), np.array(.0), 0) + [0, .0, .02]; M.add(a, 'dark', 'gun', orient(lathe([(-.02, .030), (.03, .030)], (sg * p[0], p[1], p[2]), sides=18))); M.add(a, 'steel', 'gun', orient(lathe([(-.022, .030), (-.022, .001)], (sg * p[0], p[1], p[2]), sides=18), (0, 0, -1)))


def engine(M):
    M.part('prop', 'prop', (0, 0, Z(.36)), (0, 0, 1), 1.); M.part('blades', 'blades', (0, 0, Z(.36)), (0, 0, 1), 0., parent='prop')      # the blades go when the disc takes over
    sp = np.linspace(0, 1, 26); M.add('prop', 'skin', 'spinner', orient(Patch('spinner', (lambda q: q.P)(lathe([(.585 * t ** 1.55, max(.342 * math.sin(PI / 2 * t) ** .82, .002)) for t in sp], (0, 0, Z(0)), sides=56)), uv=None, closed_v=True)), 'spinner'); M.add('prop', 'dark', 'cap', orient(lathe([(.585, .342), (.585, .05)], (0, 0, Z(0)), sides=40), (0, 0, 1)))
    chord = lambda r: np.interp(r, [0, .18, .30, .45, .62, .80, .92, .975, 1.], [.20, .22, .29, .335, .335, .305, .255, .19, .06]); propeller(M, 'blades', (0, 0, Z(.36)), 1.70, 4, chord, lambda r: np.interp(r, [0, .2, .5, 1], [74, 60, 38, 22]), lambda r: np.interp(r, [0, .2, .4, 1], [.42, .28, .12, .06]))
    for i in range(6):                                             # exhaust stubs, flattened and turned back
        s = 1.20 + .205 * i; x = float(BODY.x_side(np.array(.10), s)); p = np.array([[x - .05, .10, Z(s)], [x + .035, .10, Z(s + .03)], [x + .070, .098, Z(s + .10)], [x + .078, .095, Z(s + .17)]])
        t = tube(p, [.036, .036, .034, .030], 14, cap=False); t.P[..., 1] = .10 + (t.P[..., 1] - .10) * 1.35; M.add('airframe', 'petal', 'stack', orient(t), None, True); M.add('airframe', 'hot', 'stack', cap(t.P[-1], (0, 0, 1)), None, True)


def cabin(M):
    y = lambda x, s: BODY.y_top(x, s)
    canopy(M, ZC, y, glass_w, 3.03, glass_end, (3.16, 3.45, 4.75, 5.18, .50), ((3.34, .16, .46), (3.44, .22, .53), (3.62, .28, .575), (3.68, .28, .50)), (.735, 4.14), bow=(3.60, .05), seat='bucket', rail=(.004, .010, .006))
    for sg in (1, -1): q = np.stack([np.interp(np.linspace(0, 1, 9), [0, 1], [.10, .235]) * sg, *(lambda k: (y(np.interp(k, [3.13, 3.60], [.10, .235]), k) + .004, Z(k)))(np.linspace(3.13, 3.60, 9))], -1); M.add('cabin', 'rail', 'rail', tube(q, .013, 8))
    M.add('airframe', 'metal', 'probe', tube([[3.9, WING.point(np.array(.67), np.array(.25), -1)[1], Z(3.35)], [3.9, -.42, Z(3.30)], [3.9, -.42, Z(3.0)]], [.012, .012, .008], 8)); M.add('airframe', 'hose', 'probe', tube([[0, float(top(5.75)) - .02, Z(5.75)], [0, float(top(5.75)) + .55, Z(5.82)]], [.010, .005], 6))


def gear(M):
    R, z, x = .343, Z(2.86), 1.80; ax = GND + R; U, D = 'gear-main-right', 'gear-main-lower-right'; t = np.array([1.93, -.52, Z(3.02)]); m, b = np.array([1.93, ax + .50, Z(2.90)]), np.array([1.93, ax + .03, z])
    M.part(U, 'gear', tuple(t), (0, 0, 1), -87 * D2R); M.part(D, 'oleo', tuple(b), (0, 1, 0), 0., (0, 1, 0), U); M.part('wheel-right', 'wheel', (x, ax, z), (1, 0, 0), 1., parent=D); s = lambda p, *q, **k: strut(M, p, *q, **k)
    s(U, t, m, .062, sides=22); s(U, m + [0, .05, 0], m - [0, .03, 0], .072, sides=22); s(D, m + (t - m) * .75, b + [0, .05, 0], .040, 'chrome', 22); s(D, b + [0, .08, 0], b - [0, .05, 0], .055, sides=18); s(D, b, [x - .09, ax, z], .032, 'metal'); s(U, t - [0, .12, 0], [1.35, -.50, Z(3.05)], .026, sides=10)
    for p, q in ((U, [m + [0, .04, .06], m + [0, -.09, .17]]), (D, [m + [0, -.09, .17], b + [0, .10, .05]])): M.add(p, 'gear', 'gear', tube(q, .020, 8), None, True)
    roll(M, 'wheel-right', (x, ax, z), R, .21, True)
    w = np.linspace(-1, 1, 7); rows = [np.stack([np.full(7, 2.035 + .010 * (1 - k * k)), np.full(7, yy), Z(2.98) + k * ww - .04 * (yy + .5)], -1) for yy, ww in ((-.50, .17), (-.80, .17), (-1.10, .155), (-1.36, .13)) for k in [w]]; M.add(U, 'door', 'door', orient(Patch('d', np.array(rows)), (1, 0, 0)), None, True); M.add(U, 'bay', 'door', orient(Patch('d', np.array(rows) - [.012, 0, 0]), (-1, 0, 0)), None, True)
    M.part('gear-tail', 'gear', (0, -.36, Z(7.55)), (1, 0, 0), -75 * D2R); M.part('wheel-tail', 'wheel', (0, GND + 1.16, Z(7.80)), (1, 0, 0), 1., parent='gear-tail'); q = GND + 1.16      # the tail stands high in level flight attitude
    s('gear-tail', [0, -.34, Z(7.55)], [0, q + .22, Z(7.72)], .030, sides=12); [M.add('gear-tail', 'gear', 'gear', tube([[0, q + .24, Z(7.71)], [g * .075, q + .16, Z(7.74)], [g * .085, q, Z(7.80)]], .016, 8)) for g in (1, -1)]; roll(M, 'wheel-tail', (0, q, Z(7.80)), .16, .11, False)
