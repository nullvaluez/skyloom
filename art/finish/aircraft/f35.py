"""F-35A: one deep body on one engine, bump intakes, a broad back, booms that carry the tail. Pure numpy.

15.67 m long, 10.67 m span, wing 42.7 m2, tail span 6.86 m, 4.38 m tall. s = station in metres aft of the nose; z = s - 7.835.
"""
from deck import arch, sheet, trunk
from fighter import *

L = 15.67
Z = lambda s: s - L / 2
XW, SW0, SW1 = 1.75, 6.30, 11.16          # wing root butt line and its chord
END = 12.90                               # where the skins end round the nozzle

# ---------------------------------------------------------------- outline and centre lines
edge_x = Prof([0, .15, .4, .8, 1.4, 2.0, 2.8, 3.6, 4.3, 4.9, 5.4, 5.9, 6.3], [.012, .082, .175, .295, .440, .565, .715, .845, .985, 1.21, 1.44, 1.63, XW], sigma=.14, tip=.8)
edge_y = Prof([0, .6, 1.2, 2, 3, 4, 5, 6.3, END], [-.215, -.185, -.150, -.095, -.030, .020, .060, .100, .100], sigma=.35, tip=.8)
top_c = Prof([0, .25, .6, 1.2, 1.8, 2.4, 3.2, 4, 5, 6, 7, 9, 11, END], [-.208, -.122, -.024, .108, .222, .318, .415, .490, .560, .605, .632, .640, .610, .560], sigma=.3, tip=.9)
bot_c = Prof([0, .25, .6, 1.2, 2, 3, 4, 5, 6, 7, 8, 9.5, 11, END], [-.224, -.306, -.392, -.520, -.665, -.800, -.890, -.935, -.930, -.860, -.720, -.500, -.350, -.280], sigma=.3, tip=.9)
hump_y = Prof([1.75, 2.20, 2.58, 3.08, 3.6, 4.1, 4.6, 5.2, 5.9, 6.7, 7.7, 9, 10.5, END], [-.25, .300, .600, .900, 1.075, 1.140, 1.130, 1.075, 1.015, .950, .865, .755, .660, .55], sigma=.22, tip=0)
hump_w = Prof([1.75, 2.20, 2.58, 3.08, 3.6, 4.2, 5.0, 5.8, 6.7, 8, 10, END], [.10, .285, .430, .550, .610, .630, .655, .735, .800, .760, .640, .50], sigma=.2, tip=0)
hump_k = Prof([1.75, 5.2, 7.0, END], [.18, .20, .34, .30], sigma=.3, tip=0)
glass_w = Prof([2.16, 2.26, 2.58, 3.08, 3.6, 4.2, 4.8, 5.15], [0, .115, .335, .480, .545, .560, .540, .525], sigma=.05, tip=0)
GLASS0, GLASS1 = 2.18, 4.86
glass_end = lambda x: GLASS1 + .05 - .22 * np.abs(x)
body_w = Prof([0, 3, 4, 5, 6, 7, 9, 11, END], [.7, .80, .87, .93, .97, .95, .85, .72, .60], sigma=.4, tip=0)
back_w = Prof([0, 5, 7, 9, 11, 12, END], [1.1, 1.18, 1.30, 1.24, 1.02, .84, .71], sigma=.35, tip=0)
# the trunk: intake box, then half of the belly, then the shroud round the engine
nx = Prof([4.6, 5.4, 6.5, 8, 10, 11.6, 12.6, END], [1.255, 1.235, 1.090, .800, .770, .560, .10, 0], sigma=.25, tip=0)
ny = Prof([4.6, 5.4, 6.5, 8, 10, 11.6, END], [-.410, -.420, -.440, -.455, -.400, -.250, -.055], sigma=.3, tip=0)
na = Prof([4.6, 5.4, 6.5, 8, 10, 11.6, 12.6, END], [.465, .495, .670, 1.010, 1.010, .950, .765, .705], sigma=.25, tip=0)
nb = Prof([4.6, 5.4, 6.5, 8, 10, 11.6, END], [.425, .460, .550, .630, .605, .550, .690], sigma=.3, tip=0)
nq = Prof([4.6, 5.4, 7, 9, 11, 12.3, END], [7.0, 7.0, 6.2, 5.2, 3.6, 2.2, 2.0], sigma=.3, tip=0)
nskew = Prof([4.6, 6, 8, END], [.24, .20, 0, 0], sigma=.4, tip=0)
BX = 1.455                                # tail booms
boom_y = Prof([9.6, 10.6, 11.6, 12.6, 14.2], [-.15, .12, .235, .235, .12], sigma=.35, tip=0)
boom_w = Prof([9.6, 11.0, 13.0, 14.3], [.20, .27, .255, .17], sigma=.35, tip=0)
_le_s = np.linspace(3.2, SW0, 800); _le_x = np.maximum.accumulate(edge_x(_le_s))


def edge(s):
    """half width of the deck: chine, top of the intake, wing root line, boom shelf"""
    return np.where(s < SW0, edge_x(np.minimum(s, SW0)), XW - .12 * sstep(10.9, 11.7, s))


rim = lambda s: np.where(s < SW0, edge_y(s), np.nan)


def plate(x, s):
    """half thickness of the shelf that carries the wing, at a butt line"""
    s0 = np.interp(np.abs(x), _le_x, _le_s); c = (s - s0) / (SW1 - s0); t = .055 * (SW1 - SW0)
    return np.where(c <= 0, 0, half64a(c, .06) / .06 * t * np.where(c >= 1, 0, 1)) + .004 * (1 - sstep(6.0, 6.4, s))


def deck_top(x, s):
    x, s = np.broadcast_arrays(np.asarray(x, float), np.asarray(s, float)); ax = np.abs(x); e, ye, yc = edge(s), edge_y(s), top_c(s); t = np.minimum(ax / e, 1)
    fore = ye + (yc - ye) * np.maximum(1 - t * t, 0) ** 1.10
    aft = smax(arch(ax, back_w(s), ye - .30, yc, 2.6, .5), ye + plate(ax, s), .30)
    aft = np.where(s > 9.6, smax(aft, boom_y(s) - .30 * ((ax - BX) / boom_w(s)) ** 2, .30), aft)
    w = sstep(3.8, 6.2, s); y = fore * (1 - w) + aft * w; y = np.where(s > 1.75, smax(y, arch(ax, hump_w(s), yc - .20, hump_y(s)), hump_k(s)), y)
    return y + .012 * sstep(11.6, 12.7, s) * (ax < e)


def deck_bot(x, s):
    x, s = np.broadcast_arrays(np.asarray(x, float), np.asarray(s, float)); ax = np.abs(x); e, ye, yb = edge(s), edge_y(s), bot_c(s); t = np.minimum(ax / e, 1)
    fore = ye - (ye - yb) * np.maximum(1 - t ** 3.2, 0) ** .92; aft = smin(-arch(ax, body_w(s), -(ye + .10), -yb, 3.4, .5), ye - plate(ax, s), .16)
    w = sstep(3.9, 5.2, s); return fore * (1 - w) + aft * w


foot_top = lambda s: np.minimum(hump_w(np.maximum(s, 1.85)) + (back_w(s) * .985 - hump_w(np.maximum(s, 1.85))) * sstep(6.2, 8.8, s), (.66 + .16 * sstep(6.2, 8.8, s)) * edge(s))      # the crease the mesh follows: canopy, then the edge of the back
foot_bot = lambda s: np.minimum(body_w(s), .78 * edge(s))
lip_station = lambda x, y: 4.52 + (x - .95) * .80 + (.02 - y) * .62       # the cowl's lip runs back outboard and down


def ring(s):
    ex, ey = superellipse(np.linspace(-PI / 2, 1.5 * PI, 1200), float(na(s)), float(nb(s)), float(nq(s))); return np.stack([float(nx(s)) + ex + float(nskew(s)) * ey, float(ny(s)) + ey], -1)


# ---------------------------------------------------------------- lifting surfaces: every edge lies on one of two sweeps
WING = Foil((XW, .100, Z(SW0)), (5.335, .02, Z(8.72)), SW1 - SW0, 1.51, .055, .045, (0, 1, 0), crop=(.965, .30))
CANT = 25 * D2R; _fd = np.array([np.sin(CANT), np.cos(CANT), 0]); _fr = np.array([1.40, .12, Z(9.20)])
FIN = Foil(_fr, _fr + _fd * 2.42 + np.array([0, 0, 2.18]), 3.75, 1.58, .050, .045, (np.cos(CANT), -np.sin(CANT), 0), crop=(.94, .30))
STAB = Foil((1.712, .030, Z(11.86)), (3.43, -.03, Z(13.02)), 3.81, 2.20, .045, .040, (0, 1, 0), crop=(.95, .22))
NOZ = (0., -.055)
SLOT = .0034                                                    # the sky shows through the gap before a rudder

GND = -2.02
NOSE_BAY = (.24, 1.62, 3.62)
MAIN_BAY = (-38., 40., 8.02, 9.62, .0060)                        # centre and half width in degrees round the trunk, front, back, slant
trunk_deg = lambda V: np.degrees(np.arctan2(V[:, 1] - ny(V[:, 2] + L / 2), V[:, 0] - nx(V[:, 2] + L / 2)))


def build(M):
    hull(M); wings(M); cockpit(M); gear(M)
    M.part('nozzle', 'nozzle', (NOZ[0], NOZ[1], Z(END)), (0, 0, 1)); nozzle(M, 'nozzle', NOZ, Z(END) + .04, Z(14.22), .665, petals=15, tooth=.075, mir=False)
    M.info.update(span=10.67, height=4.38, clearance=-GND, eye=[0, .75, Z(3.65)], engines=[dict(pos=[0, NOZ[1], Z(14.15)], radius=.53)], nozzle=[0., NOZ[1], Z(END) + .04, 1.30],
                  tips=[[sg * 5.33, .02, Z(9.6)] for sg in (-1, 1)], lights=dict(tail=[0, .55, Z(13.0)], beacon=[0, -1.0, Z(8.2)], landing=[[0, -.95, Z(2.8)], [0, -.95, Z(2.8)]]),
                  gear=dict(points=[[-1.56, GND + .37, Z(9.28)], [1.56, GND + .37, Z(9.28)], [0, GND + .245, Z(2.93)]], radius=.37, noseRadius=.245),
                  house=[[.200, .203, .198], [.145, .147, .142], [.330, .335, .330]], metal=[.36, .335, .31])


def hull(M):
    top = tri(sheet('deck-top', deck_top, edge, rim, L / 2, 0, END, 250, 145, 1, foot=foot_top, counts=(10, 30, 38), span=(.70, 1.32)))
    glass, top = cut_convex(top, [lambda l, V: glass_end(np.maximum(l[:, 1], 0)) - l[:, 0], lambda l, V: glass_end(np.minimum(l[:, 1], 0)) - l[:, 0], lambda l, V: np.minimum(glass_w(l[:, 0]) - np.abs(l[:, 1]), l[:, 0] - GLASS0)])
    M.part('canopy', 'canopy', (0, .28, Z(2.16)), (1, 0, 0), -34 * D2R); M.add('airframe', 'skin', 'deck-top', top, 'deck-top'); M.add('canopy', 'glass', 'glass', glass)      # hinged at the front
    low = sheet('deck-bot', deck_bot, edge, rim, L / 2, 0, END, 230, 85, -1, foot=foot_bot, counts=(16, 24, 12), span=(.80, 1.16))
    sl, xl, yl = low.loc[..., 0], np.abs(low.P[..., 0]), low.P[..., 1]; d = np.where(sl < 5.2, np.exp(-((sl - 5.2) / .52) ** 2), 1.) * (1 - sstep(5.6, 6.6, sl)) * np.exp(-((yl + .42) / .24) ** 2) * sstep(.45, .75, xl)
    low.P = low.P + low.N * (.23 * d)[..., None]; n = grid_normals(low.P); n *= np.sign((n * low.N).sum(-1, keepdims=True)); low.N = np.where(d[..., None] > .01, n, low.N)      # the swelling that keeps slow air out of the intake
    bot = trim(tri(low), lambda l, V: np.minimum(l[:, 0] - 7.4, 1.1 - np.abs(l[:, 1])), -1)
    w, b0, b1 = NOSE_BAY; bay, bot = cut_convex(bot, [lambda l, V: w - l[:, 1], lambda l, V: w + l[:, 1], lambda l, V: l[:, 0] - b0 - l[:, 1], lambda l, V: l[:, 0] - b0 + l[:, 1], lambda l, V: b1 - l[:, 0] - l[:, 1], lambda l, V: b1 - l[:, 0] + l[:, 1]])
    M.add('airframe', 'skin', 'deck-bot', bot, 'deck-bot'); well(M, bay, .42, 6, False); yh = float(deck_bot(w, 2.6))
    for sg, n in ((1, 'right'), (-1, 'left')): door(M, f'door-nose-{n}', trim(bay, lambda l, V: l[:, 1] * sg), 'deck-bot', 'deck-bot', (sg * w, yh, Z(2.6)), sg * 97 * D2R, False)
    st = np.concatenate([np.linspace(0, 1, 26) ** 1.4 * 2.2, np.linspace(2.2, 8.6, 60)[1:]]); tr, lip, duct = trunk(ring, lip_station, (.12, -.10, .56, 9.4), L / 2, 4.55, END, st, 2.1); orient(tr); orient(lip); orient(duct); duct.N, duct.flip = -duct.N, not duct.flip
    t = trim(tri(tr), lambda l, V: V[:, 0] - .0, 1); under = lambda V: (lambda x, s: np.minimum(deck_bot(x, s) + .12, deck_top(x, s) - .02))(np.minimum(V[:, 0], edge(V[:, 2] + L / 2) - .01), V[:, 2] + L / 2); t = trim(t, lambda l, V: np.minimum(V[:, 1] - under(V), l[:, 0] - 6.6), -1); qm, qh, m0, m1, sl = MAIN_BAY
    bay, t = cut_convex(t, [lambda l, V: np.cos((trunk_deg(V) - qm) * D2R) - math.cos(qh * D2R), *[(lambda l, V, a=a, g=g: a * (V[:, 2] + L / 2 - (m0 if a > 0 else m1)) - g * sl * (trunk_deg(V) - qm)) for a in (1, -1) for g in (1, -1)]])
    M.add('airframe', 'skin', 'trunk', t, 'trunk', True); well(M, bay, .22, 6, True); top_ = bay.V[np.argmax(bay.V[:, 1])]; door(M, 'door-main-right', bay, 'trunk', 'trunk', (top_[0], top_[1], Z(8.8)), 92 * D2R, True)
    M.add('airframe', 'lip', 'lip', lip, None, True); M.add('airframe', 'duct', 'duct', trim(tri(duct), lambda l, V: V[:, 0] + .02, 1), None, True); M.part('fan', 'fan', (0, -.10, Z(9.36)), (0, 0, 1), 1.); fan(M, 'fan', (0, -.10, Z(9.36)), .60, mir=False)
    x = np.linspace(-1, 1, 121) * (float(edge(np.array(END))) - .001); M.add('airframe', 'rail', 'cap', orient(Patch('b', np.stack([np.stack([x, np.maximum(deck_bot(x, END), -.75), np.full(121, Z(END - .03))], -1), np.stack([x, deck_top(x, END) - .012, np.full(121, Z(END - .03))], -1)])), (0, 0, 1)))
    ph = np.linspace(-PI / 2, 1.5 * PI, 65); o = np.ones(10); M.add('airframe', 'skin', 'shroud', body_loft(np.linspace(12.35, END + .06, 10), L / 2, o * NOZ[0], o * NOZ[1], np.linspace(.700, .682, 10), np.linspace(.700, .682, 10), o * 2, 65), 'shroud')
    st = np.linspace(10.8, 14.30, 36); p = body_loft(st, L / 2, st * 0 + BX, boom_y(st) - .240, boom_w(st) * np.interp(st, [10.8, 11.7, 13.6, 14.3], [.80, 1.02, .96, .62]), np.interp(st, [10.8, 11.6, 12.4, 13.6, 14.3], [.14, .225, .225, .19, .11]), st * 0 + 3.4)
    M.add('airframe', 'skin', 'boom', p, 'boom', True, True); q = np.linspace(SW1 - .3, END, 40); e = edge(q) - 1e-4; yt, yb = deck_top(e, q), deck_bot(e, q)      # the side of the shelf behind the wing
    M.add('airframe', 'skin', 'boom', orient(Patch('w', np.stack([np.stack([e, yb + (yt - yb) * f, Z(q)], -1) for f in (0, .5, 1)]), uv=np.stack([np.stack([q, .9 + (yt - yb) * f], -1) for f in (0, .5, 1)]), loc=np.stack([np.stack([q, e, yt], -1)] * 3)), (1, 0, 0)), 'boom', True, True); M.add('airframe', 'dark', 'cap', cap(p.P[-1], (0, 0, 1)), None, True)
    # faceted window of the targeting sensor under the nose
    a = float(deck_bot(0, 1.72)); q = np.array([[0, a + .03, 1.36], [.13, a - .00, 1.44], [.175, a - .015, 1.72], [.13, a - .05, 2.0], [0, a - .06, 2.08], [0, a - .135, 1.50], [.085, a - .125, 1.60], [.085, a - .135, 1.80], [0, a - .14, 1.92]]) * [1, 1, 1]; q[:, 2] = Z(q[:, 2])
    for ids in ((0, 1, 6, 5), (1, 2, 7, 6), (2, 3, 7, 7), (3, 4, 8, 7), (5, 6, 7, 8)): f = q[list(ids)]; M.add('airframe', 'eots', 'eots', orient(Patch('e', np.array([[f[0], f[1]], [f[3], f[2]]])), (.4, -1, 0)), None, True)
    for i, j in ((0, 1), (1, 2), (2, 3), (3, 4), (5, 6), (6, 7), (7, 8), (1, 6), (3, 7), (0, 5), (4, 8)): M.add('airframe', 'rail', 'eots', tube([q[i], q[j]], .011, 6), None, True)


def wings(M):
    both = ('up', 'lo'); a = 'airframe'; cut = lambda n, dr, f, w0, w1, c, r, mode='same': M.part(n, dr, *hinge(f, w0, w1, c), r, mirror='mirror' if mode == 'span' else 'same')
    cut('slat-right', 'slat', WING, .030, .955, .130, -22 * D2R, 'span'); cut('flaperon-right', 'flaperon-right', WING, .040, .740, .755, 30 * D2R, 'span'); cut('rudder-right', 'rudder-right', FIN, .110, .880, .70, 27 * D2R); M.part('stab-right', 'stab-right', (1.712, .03, Z(13.95)), (1, 0, 0), 24 * D2R)
    f = lambda *q, **k: surface(M, WING, 'wing', *q, **k)
    f(a, 0, .028, 0, 1, 4, 44); f(a, .028, .957, .130 + GAP, .755 - GAP, 32, 28); f(a, .742, .957, .755 - GAP, 1, 8, 12); f(a, .957, 1, 0, 1, 12, 44, tip=True); f('slat-right', .030, .955, 0, .130 - GAP, 32, 14); f('flaperon-right', .040, .740, .755 + GAP, 1, 26, 14); tip_cap(M, WING, a, 'wing')
    f = lambda *q, **k: surface(M, FIN, 'fin', *q, share=('lo',), **k); f(a, 0, .107, 0, 1, 5, 40); f(a, .107, .883, 0, .70 - SLOT, 24, 32); f(a, .883, 1, 0, 1, 14, 40, tip=True); f('rudder-right', .110, .880, .70 + SLOT, 1, 22, 12); tip_cap(M, FIN, a, 'fin')
    f = lambda *q, **k: surface(M, STAB, 'stab', 'stab-right', *q, share=both, **k); f(0, .94, 0, 1, 20, 40); f(.94, 1, 0, 1, 10, 40, tip=True); tip_cap(M, STAB, 'stab-right', 'stab')
    deck = lambda x, z: np.maximum(deck_top(np.asarray(x), np.asarray(z) + L / 2), -1)
    for sd in (1, -1): p = orient(fillet('fin-fillet', FIN, sd, deck, lambda c: .08 + .04 * c, lambda c: .09 + .03 * c, c0=0., c1=.985, n=56, k=8), (sd * .7, .7, 0)); p.loc = np.stack([p.P[..., 2] + L / 2, p.P[..., 0], p.P[..., 1]], -1); M.add(a, 'skin', 'fin-fillet', p, f'fin-fillet{sd}', True, True)
    for sg, m in ((1, 'lampgreen'), (-1, 'lampred')): c = WING.point(np.array(.985), np.array(.05), 0); M.add(a, m, 'lamp', ball((sg * c[0], c[1], c[2] + .05), (.036, .018, .12), 14))
    M.add(a, 'lampwhite', 'lamp', ball((0, .55, Z(13.02)), (.030, .030, .040), 14))
    st = np.linspace(2.75, 3.30, 7); M.add(a, 'strip', 'strip', orient(Patch('st', np.stack([np.stack([edge(st) - o, deck_bot(edge(st) - o, st) - .003, Z(st)], -1) for o in (.115, .070)])), (1, -.6, 0)), None, True)
    q = np.linspace(-1, 1, 5); c0, w0 = np.meshgrid(.55 / FIN.chord(np.array(.62)) + q * .09, np.array([.61, .632])); M.add(a, 'strip', 'strip', orient(Patch('st', FIN.point(w0, c0, 1) + FIN.up * .004), FIN.up), None, True)


def cockpit(M):
    canopy(M, L / 2, deck_top, glass_w, GLASS0, glass_end, (2.28, 2.73, 4.25, 4.80, .55), ((2.60, .20, .45), (2.73, .29, .505), (2.93, .37, .550), (3.16, .43, .555), (3.24, .43, .48)), (.700, 3.75), bow=(3.20, .055))
    t = lambda *p: M.add('airframe', 'metal', 'probe', tube(*p)); t([[0, -.215, Z(.02)], [0, -.214, Z(-.14)], [0, -.213, Z(-.30)]], [.011, .0075, .004], 10)
    for sg in (1, -1): t([[sg * .30, -.19, Z(1.02)], [sg * .365, -.205, Z(1.0)], [sg * .378, -.207, Z(.84)]], [.012, .009, .005], 8)
    antennas(M, L / 2, deck_top, deck_bot, ((3.55, .11, True),))


def gear(M):
    nose_leg(M, .245, .17, GND, Z(2.93), (-.60, Z(3.02)), 98 * D2R)
    main_leg(M, .37, .24, GND, 1.56, Z(9.28), (1.30, -.70), (.75, -.72))
