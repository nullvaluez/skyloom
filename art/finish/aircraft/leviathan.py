"""Leviathan, a 747-400F: 70.66 m long, 64.44 m span, 19.4 m tall, body 6.50 x 7.85 m. s = station in metres aft of the nose; z = s - 35.33.

Two lobes for a body, two-piece wing with a kink at the inboard engine, four big fans on pylons, eighteen wheels.
"""
from liner import *
from fighter import door, well

L = 70.66
ZC = L / 2
Z = lambda s: s - ZC
half = Prof([0, .35, 1, 2, 3.2, 5, 7, 9.5, 12, 49, 53, 58, 63, 67, 68.63], [.05, .62, 1.18, 1.76, 2.26, 2.78, 3.08, 3.22, 3.25, 3.25, 3.10, 2.52, 1.70, .82, .24], sigma=.5, tip=1.5)
top = Prof([0, .35, 1, 2, 3.2, 5, 7, 10, 24, 50, 57, 63, 67, 68.63], [-.92, -.30, .30, .98, 1.62, 2.38, 2.92, 3.22, 3.25, 3.25, 3.22, 3.02, 2.72, 2.45], sigma=.5, tip=1.5)
bot = Prof([0, .35, 1, 2, 3.2, 5, 7, 9.5, 44, 48, 52, 57, 62, 66, 68.63], [-1.04, -1.62, -2.08, -2.52, -2.84, -3.08, -3.20, -3.25, -3.25, -3.10, -2.55, -1.40, .02, 1.12, 1.93], sigma=.6, tip=1.5)
mid = Prof([0, 2, 6, 12, 48, 58, 68.63], [-.98, -.72, -.25, 0, 0, .75, 2.10], sigma=.8, tip=1.)
two = lambda s: np.full_like(np.asarray(s, float), 2.05)
deck_y = Prof([1.2, 2.4, 3.2, 4.2, 5.4, 7, 9, 12, 16.5, 19, 21.5, 24, 27], [-.30, 1.42, 2.40, 3.28, 3.92, 4.36, 4.55, 4.60, 4.58, 4.38, 3.92, 3.42, 2.95], sigma=.5, tip=0)
deck_w = Prof([1.2, 2.4, 3.2, 4.2, 5.4, 7, 9, 16, 21, 27], [1.25, 1.80, 2.06, 2.28, 2.48, 2.64, 2.74, 2.74, 2.66, 2.4], sigma=.5, tip=0)      # nearly as wide as the lobe below it ahead of the flight deck, so the nose is one egg
BODY = Body(ZC, half, top, bot, mid, two, two, [(1.2, deck_w, lambda s: deck_y(s) - 3.2, deck_y, lambda s: 1.9)])
# the wing in two pieces: to the kink at the inboard pylon, and out to the tip
K = 12.1
IN = Foil((0, -2.62, Z(17.30)), (K, -1.50, Z(28.60)), 17.40, 9.00, .134, .100, (0, 1, 0), camber=.010)
OUT = Foil((K, -1.50, Z(28.60)), (31.70, .92, Z(45.60)), 9.00, 4.06, .100, .080, (0, 1, 0), camber=.010)
WLT = Foil((31.72, .94, Z(46.55)), (32.20, 2.86, Z(48.90)), 3.05, 1.15, .080, .070, (.97, -.24, 0), crop=(.90, .45))
FIN = Foil((0, 2.55, Z(51.70)), (0, 13.88, Z(63.50)), 13.60, 4.00, .110, .090, (1, 0, 0), crop=(.965, .40))
STAB = Foil((0, 1.25, Z(56.90)), (11.08, 2.75, Z(66.90)), 10.20, 2.62, .100, .085, (0, 1, 0), crop=(.955, .40))
ENG = ((11.70, -3.25, 23.60), (20.85, -2.18, 31.60))                 # x, y, station of the inlet lip
GND = -5.50                                                          # the fin's tip then stands 19.4 m up, the inner cowls .7 m
PANES = ((1.6, 28.5, 3.05, 3.10, 3.70, 3.74), (31., 55.5, 3.11, 3.19, 3.75, 3.76), (58., 77., 3.20, 3.32, 3.755, 3.62))      # half a windscreen, see body.windscreen


def build(M):
    M.info['zc'] = ZC; fuselage(M); wings(M); [engine(M, *e, tag) for e, tag in zip(ENG, ('in', 'out'))]; gear(M)
    M.info.update(flex=[3.3, 1.5, 28.9], duct=1.5, fan=.30, span=64.44, height=19.4, clearance=-GND, eye=[-.55, 3.55, Z(5.9)], engines=[dict(pos=[sg * x, y, Z(s + 5.6)], radius=.62) for x, y, s in ENG for sg in (-1, 1)], nozzle=None, tips=[[sg * 32.2, 2.8, Z(49.6)] for sg in (-1, 1)],
                  lights=dict(tail=[0, 2.52, Z(68.55)], beacon=[0, -3.30, Z(30)], landing=[[-3.6, -1.9, Z(21.5)], [3.6, -1.9, Z(21.5)]]),
                  gear=dict(points=[[-5.5, GND + .62, Z(32.6)], [5.5, GND + .62, Z(32.6)], [0, GND + .62, Z(9.4)]], radius=.62, noseRadius=.62), house=[[.53, .54, .54], [.022, .078, .226], [.62, .30, .035]], metal=[.52, .52, .53])


def fuselage(M):
    st = np.concatenate([.012 + 12 * np.linspace(0, 1, 95) ** 1.35, np.linspace(12, 28, 70)[1:], np.linspace(28, 48, 40)[1:], np.linspace(48, 68.63, 90)[1:]]); t = tri(BODY.patch('body', st, 151, crowd=.5, tip=True)); w, b0, b1 = 1.02, 7.15, 10.60
    bay, t = cut_convex(t, [lambda l, V: w - np.abs(V[:, 0]), lambda l, V: np.minimum(l[:, 0] - b0, b1 - l[:, 0]), lambda l, V: -V[:, 1] - 1.5]); t = windscreen(M, t, BODY, PANES, 6.9, (3.3, 8.3, 2.12, .10), ((.54, 3.52, 5.85), (-.54, 3.52, 5.85))); M.add('airframe', 'skin', 'body', t, 'body'); well(M, bay, 1.35, 9, False)
    yh = float(bay.V[np.argmax(np.abs(bay.V[:, 0])), 1])
    for sg, n in ((1, 'right'), (-1, 'left')): door(M, f'door-nose-{n}', trim(bay, lambda l, V: V[:, 0] * sg), 'body', 'body', (sg * w, yh, Z(8.9)), sg * 92 * D2R, False)
    M.add('airframe', 'steel', 'cap', cap(np.concatenate([BODY.ring(68.62)[::20], np.full((60, 1), Z(68.62))], 1), (0, 0, 1))); M.add('airframe', 'hot', 'cap', orient(lathe([(0, .225), (.10, .215), (.12, .18), (-.5, .175)], (0, 2.19, Z(68.58)), sides=32)))
    windows(M, BODY, (8.85, 9.55, 10.25, 14.35), 3.30, (.27, .37)); windows(M, BODY, (9.53,), .78, (.23, .32), 'visor'); windows(M, BODY, (58.5,), 1.15, (.23, .32), 'visor')
    # belly fairing over the wing's centre section
    st = np.linspace(17.6, 42.5, 60); f = np.sin(np.clip((st - 17.6) / 24.9, 0, 1) * PI) ** .45; p = body_loft(st, ZC, st * 0, st * 0 - 2.55, 1.2 + 2.52 * f, .35 + .78 * f, 2.4 + 1.0 * f, 81); M.add('airframe', 'skin', 'belly', p, 'belly')


def wings(M):
    a = 'airframe'; cut = lambda n, dr, f, w0, w1, c, r, mode='span', go=(0, 0, 0): M.part(n, dr, *hinge(f, w0, w1, c), r, go, mirror='mirror' if mode == 'span' else 'same')
    r0 = 2.9 / K; cut('slat-in-right', 'slat', IN, r0 + .10, .955, .10, -20 * D2R); cut('slat-out-right', 'slat', OUT, .035, .965, .13, -22 * D2R); cut('flap-in-right', 'flap', IN, r0 + .03, .90, .735, 32 * D2R, go=(0, -.16, .85)); cut('flap-out-right', 'flap', OUT, .085, .52, .735, 32 * D2R, go=(0, -.11, .60)); cut('aileron-right', 'aileron-right', OUT, .60, .955, .755, 18 * D2R)
    cut('spoiler-in-right', 'spoiler-right', IN, r0 + .10, .86, .60, -45 * D2R); cut('spoiler-out-right', 'spoiler-right', OUT, .10, .50, .60, -45 * D2R)
    f = lambda *q, **k: surface(M, IN, 'wing', *q, cap=False, **k)
    f(a, r0 - .08, r0 + .03, 0, 1, 5, 46); f(a, r0 + .03, r0 + .10, 0, .735 - GAP, 3, 44); f(a, r0 + .10, .955, .10 + GAP, .735 - GAP, 26, 34); f(a, .955, 1, 0, .735 - GAP, 3, 40); f(a, .905, 1, .735 - GAP, 1, 4, 12); f('slat-in-right', r0 + .10, .955, 0, .10 - GAP, 26, 14); f('flap-in-right', r0 + .03, .90, .735 + GAP, 1, 24, 14, tuck=.90)
    f = lambda *q, **k: surface(M, OUT, 'wingtip', *q, cap=False, **k)
    f(a, 0, .035, 0, 1, 3, 46); f(a, .035, .965, .13 + GAP, .735 - GAP, 40, 32); f(a, .035, .083, .735 - GAP, 1, 3, 12); f(a, .523, .597, .735 - GAP, 1, 4, 12); f(a, .597, .958, .735 - GAP, .755 - GAP, 14, 3); f(a, .958, 1, .735 - GAP, 1, 4, 12); f(a, .965, 1, 0, .735 - GAP, 3, 40); f('slat-out-right', .035, .965, 0, .13 - GAP, 40, 14); f('flap-out-right', .085, .52, .735 + GAP, 1, 20, 14, tuck=.64); f('aileron-right', .60, .955, .755 + GAP, 1, 18, 14)
    f = lambda *q, **k: surface(M, WLT, 'winglet', *q, **k); f(a, 0, .90, 0, 1, 14, 30); f(a, .90, 1, 0, 1, 10, 30, tip=True); tip_cap(M, WLT, a, 'winglet'); tip_cap(M, OUT, a, 'wingtip')
    r = lambda c: .5 + 1.5 * c; M.add(a, 'skin', 'fillet', wing_fillet('wing-fillet', IN, BODY, 1, r, lambda c: .85 * r(c), 0., .995, w=(.05, .75)), 'fillet', True, True)
    M.part('rudder', 'rudder', *hinge(FIN, .10, .955, .69), 24 * D2R); f = lambda *q, **k: surface(M, FIN, 'fin', *q, mir=False, **k); f(a, 0, .10, 0, 1, 5, 40); f(a, .10, .957, 0, .69 - GAP, 34, 36); f(a, .957, 1, 0, 1, 10, 40, tip=True); f('rudder', .10, .955, .69 + GAP, 1, 34, 14); tip_cap(M, FIN, a, 'fin')
    cut('elevator-right', 'elevator', STAB, .16, .955, .71, 22 * D2R); f = lambda *q, **k: surface(M, STAB, 'stab', *q, share=('up', 'lo'), **k); f(a, .05, .16, 0, 1, 5, 40); f(a, .16, .957, 0, .71 - GAP, 26, 34); f(a, .957, 1, 0, 1, 10, 40, tip=True); f('elevator-right', .16, .955, .71 + GAP, 1, 26, 14); tip_cap(M, STAB, a, 'stab')
    tracks(M, IN, (.36, .62, .86), flaps=[('flap-in-right', 0, 1)]); tracks(M, OUT, (.12, .31, .49), flaps=[('flap-out-right', 0, 1)])
    for sg, m in ((1, 'lampgreen'), (-1, 'lampred')): c = OUT.point(np.array(.985), np.array(.04), 0); M.add(a, m, 'lamp', ball((sg * c[0], c[1], c[2] + .10), (.10, .07, .24), 14))
    M.add(a, 'lampwhite', 'lamp', ball((0, 2.47, Z(68.35)), (.06, .05, .14), 14))


def engine(M, x, y, s0, tag):
    turbofan(M, tag, (x, y, Z(s0)), [(0, 1.30), (.05, 1.355), (.22, 1.415), (.8, 1.475), (1.7, 1.49), (2.6, 1.45), (3.3, 1.36), (3.72, 1.27)], [(.10, 1.205), (.5, 1.185), (1.35, 1.215), (1.6, 1.215)], 1.2, 1.20,
             [(3.70, 1.255), (3.55, 1.10), (3.55, .80)], [(3.3, 1.00), (3.72, .96), (4.4, .82), (5.05, .665), (5.06, .63)], [(5.0, .60), (4.8, .30)], [(4.8, .36), (5.1, .335), (5.6, .20), (5.95, .02)], sleeve=(1.62, .55))
    F, w = (IN, x / K) if x < K else (OUT, (x - K) / (31.70 - K)); pylon(M, tag, x, y + 1.47, F, w, s0 + .95, s0 + 3.2)


def gear(M):
    R = .62; ax = GND + R; s = lambda p, *q, **k: strut(M, p, *q, **k)
    z = Z(9.4); M.part('gear-nose', 'gear', (0, -2.35, z), (1, 0, 0), 100 * D2R); M.part('gear-nose-lower', 'steer', (0, ax, z), (0, 1, 0), -.9, (0, 1, 0), 'gear-nose'); M.part('wheel-nose', 'wheel', (0, ax, z), (1, 0, 0), 1., parent='gear-nose-lower')
    s('gear-nose', [0, -2.35, z], [0, ax + .95, z], .16, sides=24); s('gear-nose-lower', [0, ax + 1.45, z], [0, ax + .1, z], .105, 'chrome', 24); s('gear-nose-lower', [-.42, ax, z], [.42, ax, z], .07, 'metal'); s('gear-nose-lower', [0, ax + .35, z], [0, ax - .08, z], .15, sides=20)
    [s('gear-nose', [g * .10, ax + 1.35, z], [g * .55, -2.5, z - 1.35], .055, sides=12) for g in (1, -1)]; M.add('gear-nose', 'gear', 'gear', tube([[0, ax + .95, z - .14], [0, ax + .62, z - .42], [0, ax + .25, z - .12]], .05, 10)); M.add('gear-nose', 'lampwhite', 'lamp', ball((0, ax + 1.6, z - .22), (.13, .13, .05), 18)); M.add('gear-nose', 'gear', 'gear', box((0, ax + 1.6, z - .13), (.42, .30, .12)))
    for g in (1, -1): roll(M, 'wheel-nose', (g * .46, ax, z), R, .46, False)
    for tag, x, st, y0, side in (('wing', 5.50, 32.6, -1.9, 3.6), ('body', 1.92, 35.8, -2.5, .6)):      # two bogies a side
        z = Z(st); U, D, W = f'gear-{tag}-right', f'gear-{tag}-lower-right', f'wheel-{tag}-right'; M.part(U, 'gear', (x, y0, z), (0, 0, 1) if tag == 'wing' else (1, 0, 0), (-88 if tag == 'wing' else 96) * D2R); M.part(D, 'oleo', (x, ax, z), (0, 1, 0), 0., (0, 1, 0), U)
        s(U, [x, y0, z], [x, ax + 1.0, z], .22, sides=26); s(U, [x, ax + 1.12, z], [x, ax + .96, z], .26, sides=26); s(D, [x, ax + 1.45, z], [x, ax, z], .145, 'chrome', 24); s(D, [x, ax, z - .82], [x, ax, z + .82], .14, sides=18); s(U, [x, ax + 1.5, z], [side, y0 - .1, z - .1], .085, sides=14); s(U, [x, ax + 1.6, z], [x, y0, z - 1.7], .085, sides=14)
        for dz in (-.74, .74):
            q = f'wheel-{tag}-{"f" if dz < 0 else "a"}-right'; M.part(q, 'wheel', (x, ax, z + dz), (1, 0, 0), 1., parent=D); s(D, [x - .55, ax, z + dz], [x + .55, ax, z + dz], .065, 'metal', 12)
            for g in (1, -1): roll(M, q, (x + g * .54, ax, z + dz), R, .46, True)
        M.add(U, 'door', 'door', box((x + (.42 if tag == 'wing' else .0), (y0 + ax + 1.2) / 2 - .1, z + (0 if tag == 'wing' else -.42)), ((.05, abs(y0 - ax - 1.2), 1.5) if tag == 'wing' else (.9, abs(y0 - ax - 1.2), .05))), None, True)
