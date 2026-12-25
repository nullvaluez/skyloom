"""VECTOR, the house interceptor: section curves, then the parts cut from them. Pure numpy.

20 m long, 14.2 m span. Chined forebody, LEX running into a cropped 44 degree wing, two widely
spaced engines in blended humps with a tunnel between, canted fins and slab tailplanes on booms.
s = station in metres aft of the nose tip; z = s - 10.
"""
import math
import numpy as np
from deck import arch, sheet, trunk
from fighter import *
from liner import tracks

L = 20.0
Z = lambda s: s - L / 2
XW, SW0, SW1 = 2.30, 8.40, 15.90          # wing root butt line and its chord

# ---------------------------------------------------------------- outline and centre lines
edge_x = Prof([0, .15, .4, .8, 1.4, 2.2, 3.2, 4.2, 5.0, 5.8, 6.6, 7.4, 8.0, 8.4],
              [.014, .080, .165, .275, .405, .545, .690, .815, .915, 1.06, 1.29, 1.62, 1.985, XW], sigma=.16, tip=.8)
edge_y = Prof([0, .6, 1.2, 2, 3, 4, 5, 7, 8.4, 17.3], [-.32, -.285, -.24, -.175, -.11, -.06, -.02, .035, .06, .06], sigma=.4, tip=.8)
top_c = Prof([0, .25, .6, 1.2, 2, 3, 3.6, 4.5, 5.5, 7, 9, 12, 14, 17.3],
             [-.314, -.262, -.198, -.100, .010, .130, .195, .280, .350, .415, .450, .44, .40, .30], sigma=.3, tip=.9)
bot_c = Prof([0, .25, .6, 1.2, 2, 3, 4, 5, 6, 8, 10, 13, 15, 17.3],
             [-.328, -.372, -.418, -.480, -.550, -.625, -.690, -.735, -.755, -.735, -.665, -.56, -.50, -.40], sigma=.3, tip=.9)
# canopy and spine are one hump
hump_y = Prof([3.0, 3.75, 4.3, 5.0, 5.7, 6.4, 7.2, 8.2, 10, 12, 14, 16, 17.3],
              [-.24, .290, .545, .765, .868, .862, .800, .735, .670, .610, .530, .420, .33], sigma=.26, tip=0)
hump_w = Prof([3.0, 3.75, 4.3, 5.0, 6, 7.2, 9, 12, 15, 17.3], [.10, .300, .440, .540, .575, .535, .445, .355, .30, .27], sigma=.2, tip=0)
hump_k = Prof([3.0, 6.8, 8.6, 17.3], [.20, .20, .26, .20], sigma=.3, tip=0)
glass_w = Prof([3.58, 3.7, 4.0, 4.5, 5.2, 6.0, 6.95, 7.3], [.0, .085, .235, .385, .485, .515, .492, .485], sigma=.05, tip=0)
GLASS0, GLASS1 = 3.60, 6.95
glass_end = lambda x: GLASS1 + .06 - .36 * np.abs(x)      # the canopy's aft frame is an arrow, like its front
# bodies under the deck
body_w = Prof([0, 4, 5, 6, 7, 9, 11, 13, 15, 17.3], [.7, .74, .82, .865, .88, .86, .78, .66, .56, .50], sigma=.4, tip=0)
# engines: trunk centre line, half axes, squareness
nx = Prof([6.9, 9, 12, 15, 17.6], [1.53, 1.52, 1.46, 1.425, 1.42], sigma=.3, tip=0)
ny = Prof([6.9, 9, 12, 14, 15.5, 17.6], [-.53, -.47, -.27, -.13, -.07, -.04], sigma=.4, tip=0)
na = Prof([6.9, 9, 12, 15, 17.6], [.475, .515, .585, .615, .592], sigma=.3, tip=0)
nb = Prof([6.9, 9, 12, 15, 17.6], [.495, .535, .635, .62, .592], sigma=.3, tip=0)
nq = Prof([6.9, 9, 11, 13, 15, 17.6], [7.5, 6, 4.0, 2.7, 2.05, 2.0], sigma=.4, tip=0)
nskew = Prof([6.9, 9, 12, 17.6], [.30, .20, 0, 0], sigma=.4, tip=0)
crown_y = Prof([6.8, 7.6, 8.4, 9.5, 11, 13, 15, 17.3], [-.52, -.24, .04, .25, .42, .535, .58, .567], sigma=.35, tip=0)
crown_w = Prof([6.8, 9.5, 13, 15, 17.3], [.55, .66, .68, .655, .612], sigma=.4, tip=0)
crown_k = Prof([6.8, 9.5, 14, 16, 17.3], [.40, .40, .30, .12, .05], sigma=.3, tip=0)
BX = 2.02
boom_y = Prof([11.5, 12.6, 13.6, 15, 17.3, 19], [-.10, .07, .20, .275, .245, .12], sigma=.35, tip=0)
boom_w = Prof([11.5, 13.5, 16.5, 19], [.20, .255, .25, .15], sigma=.35, tip=0)

_le_s = np.linspace(4.6, 8.4, 800)
_le_x = np.maximum.accumulate(edge_x(_le_s))


def edge(s):
    """half width of the deck: chine, LEX, wing root line, boom shelf."""
    return np.where(s < 8.4, edge_x(np.minimum(s, 8.4)), XW - .035 * sstep(15.9, 16.6, s))


def plate(x, s):
    """half thickness of the LEX + wing-stub plate at a butt line (the wing's own section)."""
    ax = np.abs(x)
    s0 = np.interp(ax, _le_x, _le_s)
    ch = SW1 - s0
    c = (s - s0) / ch
    t = .05 * (SW1 - SW0)
    return np.where(c <= 0, 0, half64a(c, .06) / .06 * t * np.where(c >= 1, 0, 1)) + .004 * (1 - sstep(8.1, 8.5, s))


def deck_top(x, s, canopy=True):
    x, s = np.broadcast_arrays(np.asarray(x, float), np.asarray(s, float))
    ax = np.abs(x)
    e, ye, yc = edge(s), edge_y(s), top_c(s)
    t = np.minimum(ax / e, 1)
    fore = ye + (yc - ye) * np.maximum(1 - t * t, 0) ** 1.16
    arc = arch(ax, body_w(s) * 1.02, ye - .22, yc, 2.2, .5)
    aft = smax(arc, ye + plate(ax, s), .30)
    crown = arch(np.abs(ax - nx(s)), crown_w(s), crown_y(s) - .62, crown_y(s))
    aft = np.where(s > 6.8, smax(aft, crown, crown_k(s)), aft)
    boom = arch(np.abs(ax - BX), boom_w(s), boom_y(s) - .25, boom_y(s))
    aft = np.where(s > 11.5, smax(aft, boom, .10), aft)
    w = sstep(4.0, 6.3, s)
    y = fore * (1 - w) + aft * w
    if canopy:
        hb = yc - .20
        hump = arch(ax, hump_w(s), hb, hump_y(s))
        y = np.where(s > 3.0, smax(y, hump, hump_k(s)), y)
    # the shroud edge rides 12 mm proud of what emerges from under it
    return y + .012 * sstep(15.5, 17.0, s) * (ax < e)


def deck_bot(x, s):
    x, s = np.broadcast_arrays(np.asarray(x, float), np.asarray(s, float))
    ax = np.abs(x)
    e, ye, yb = edge(s), edge_y(s), bot_c(s)
    t = np.minimum(ax / e, 1)
    fore = ye - (ye - yb) * np.maximum(1 - t ** 2.5, 0)
    arc = -arch(ax, body_w(s), -(ye + .10), -yb, 2.6, .5)
    aft = smin(arc, ye - plate(ax, s), .22)
    w = sstep(4.0, 6.0, s)
    return fore * (1 - w) + aft * w


foot_top = lambda s: np.minimum(hump_w(np.maximum(s, 3.0)), .66 * edge(s))      # where canopy and spine meet the deck
foot_bot = lambda s: np.minimum(body_w(s) * 1.0, .72 * edge(s))                  # where the belly meets the chine plate


# ---------------------------------------------------------------- engine trunk
def lip_station(x, y):
    """swept in plan with the LEX, raked back toward the bottom."""
    return 6.95 + (x - 1.05) * 1.00 + (-.08 - y) * .64


def ring(s):
    ex, ey = superellipse(np.linspace(-PI / 2, 1.5 * PI, 1200), float(na(s)), float(nb(s)), float(nq(s)))      # from the bottom, outboard and up
    return np.stack([float(nx(s)) + ex + float(nskew(s)) * ey, float(ny(s)) + ey], -1)


rim = lambda s: np.where(s < SW0, edge_y(s), np.nan)


# ---------------------------------------------------------------- lifting surfaces
WING = Foil((XW, .060, Z(SW0)), (7.0, -.02, Z(12.94)), SW1 - SW0, 1.62, .05, .045, (0, 1, 0), crop=(.955, .46))
CANT = 27 * D2R
_fd = np.array([np.sin(CANT), np.cos(CANT), 0])
FIN = Foil(np.array([BX - .02, .16, Z(12.75)]), np.array([BX - .02, .16, Z(12.75)]) + _fd * 2.95 + np.array([0, 0, 2.72]),
           4.25, 1.85, .055, .05, (np.cos(CANT), -np.sin(CANT), 0), crop=(.90, .52))
STAB = Foil((2.285, .055, Z(16.22)), (4.92, -.05, Z(18.57)), 3.05, 1.38, .05, .045, (0, 1, 0), crop=(.90, .50))
NOZ = (1.42, -.04)
SLOT = .0036                                                    # the sky shows through the gap before a rudder


# ---------------------------------------------------------------- the aircraft
GND = -2.36                                                     # the ground under the wheels
NOSE_BAY = (.275, 4.22, 6.50)                                    # half width, front, back
MAIN_BAY = (-57., 47., 10.42, 12.30, .0064)                      # centre and half width in degrees round the trunk, front, back, slant
trunk_deg = lambda V: np.degrees(np.arctan2(V[:, 1] - ny(V[:, 2] + 10), V[:, 0] - nx(V[:, 2] + 10)))


def build(M):
    M.info['zc'] = L / 2; hull(M); wings(M); engines(M); cockpit(M); gear(M); fittings(M)
    M.info.update(span=14.0, height=5.2, clearance=-GND, eye=[0, .60, Z(5.42)], engines=[dict(pos=[sg * NOZ[0], NOZ[1], Z(18.72)], radius=.46) for sg in (-1, 1)], nozzle=[NOZ[0], NOZ[1], Z(17.42), 1.36],
                  tips=[[sg * 7.0, -.02, Z(13.9)] for sg in (-1, 1)], lights=dict(tail=[0, -.012, Z(19.2)], beacon=[0, float(deck_bot(0, 12.2)) - .03, Z(12.1)], landing=[[0, -1.02, Z(5.92)], [0, -1.02, Z(5.92)]]),
                  gear=dict(points=[[-1.88, GND + .42, Z(12.05)], [1.88, GND + .42, Z(12.05)], [0, GND + .29, Z(6.05)]], radius=.42, noseRadius=.29),
                  house=[[.585, .600, .600], [.160, .185, .218], [.539, .144, .0357]], metal=[.455, .466, .478])


def hull(M):
    top = tri(sheet('deck-top', deck_top, edge, rim, L / 2, 0, 17.2, 270, 145, 1, foot=foot_top, counts=(9, 22, 44), span=(.76, 1.22)))
    glass, top = cut_convex(top, [lambda l, V: glass_end(np.maximum(l[:, 1], 0)) - l[:, 0], lambda l, V: glass_end(np.minimum(l[:, 1], 0)) - l[:, 0], lambda l, V: np.minimum(glass_w(l[:, 0]) - np.abs(l[:, 1]), l[:, 0] - GLASS0)])
    M.part('canopy', 'canopy', (0, .55, Z(7.02)), (1, 0, 0), 38 * D2R); M.add('airframe', 'skin', 'deck-top', top, 'deck-top'); M.add('canopy', 'glass', 'glass', glass)
    bot = trim(tri(sheet('deck-bot', deck_bot, edge, rim, L / 2, 0, 17.2, 200, 77, -1, foot=foot_bot, counts=(14, 18, 14), span=(.80, 1.20))), lambda l, V: np.minimum(l[:, 0] - 9., .40 - np.abs(np.abs(l[:, 1]) - nx(l[:, 0]))), -1)
    w, b0, b1 = NOSE_BAY; bay, bot = cut_convex(bot, [lambda l, V: w - l[:, 1], lambda l, V: w + l[:, 1], lambda l, V: l[:, 0] - b0 - l[:, 1], lambda l, V: l[:, 0] - b0 + l[:, 1], lambda l, V: b1 - l[:, 0] - l[:, 1], lambda l, V: b1 - l[:, 0] + l[:, 1]])
    M.add('airframe', 'skin', 'deck-bot', bot, 'deck-bot'); well(M, bay, .48, 7, False); yh = float(deck_bot(w, 5.5))
    for sg, n in ((1, 'right'), (-1, 'left')): door(M, f'door-nose-{n}', trim(bay, lambda l, V: l[:, 1] * sg), 'deck-bot', 'deck-bot', (sg * w, yh, Z(5.4)), sg * 97 * D2R, False)
    st = np.concatenate([np.linspace(0, 1, 26) ** 1.4 * 2.4, np.linspace(2.4, 10.2, 62)[1:]]); tr, lip, duct = trunk(ring, lip_station, (1.40, -.20, .455, 11.4), L / 2, 7.0, 17.2, st, 2.6); orient(tr); orient(lip); orient(duct); duct.N, duct.flip = -duct.N, not duct.flip
    t = trim(tri(tr), lambda l, V: np.minimum(V[:, 1] - (deck_bot(V[:, 0], V[:, 2] + 10) + .14), l[:, 0] - 9.4), -1); qm, qh, m0, m1, sl = MAIN_BAY
    bay, t = cut_convex(t, [lambda l, V: np.cos((trunk_deg(V) - qm) * D2R) - math.cos(qh * D2R), *[(lambda l, V, a=a, g=g: a * (V[:, 2] + 10 - (m0 if a > 0 else m1)) - g * sl * (trunk_deg(V) - qm)) for a in (1, -1) for g in (1, -1)]])
    M.add('airframe', 'skin', 'trunk', t, 'trunk', True); well(M, bay, .24, 6, True); top_ = bay.V[np.argmax(bay.V[:, 1])]; door(M, 'door-main-right', bay, 'trunk', 'trunk', (top_[0], top_[1], Z(11.36)), 88 * D2R, True)
    M.add('airframe', 'lip', 'lip', lip, None, True); M.add('airframe', 'duct', 'duct', duct, None, True)
    M.part('fan-right', 'fan', (1.40, -.20, Z(11.38)), (0, 0, 1), 1.); fan(M, 'fan-right', (1.40, -.20, Z(11.38)), .455)
    y = np.linspace(-.80, .02, 12); r = .62 * (-.08 - y); xo = 1.05 + .27 * (y + .53); edge_ = np.stack([(.84 + xo) / 2, y, Z(7.50 + r)], 1); bk = np.array([0, 0, 1.2])        # boundary-layer diverter
    for x, sg in ((np.full(12, .82), -1), (xo, 1)): q = np.stack([x, y, Z(8.25 + r)], 1); M.add('airframe', 'primer', 'diverter', orient(Patch('d', np.stack([edge_, q, q + bk])), (sg, 0, -.3)), None, True)
    x = np.linspace(-1, 1, 121) * (float(edge(np.array(17.2))) - .001); M.add('airframe', 'dark', 'cap', orient(Patch('b', np.stack([np.stack([x, deck_bot(x, 17.2), np.full(121, Z(17.17))], -1), np.stack([x, deck_top(x, 17.2) - .012, np.full(121, Z(17.17))], -1)])), (0, 0, 1)))
    st = np.linspace(16.2, 19.15, 26); at = [16.2, 17.2, 18.2, 19.15]; yt, yb = np.interp(st, at, [.29, .315, .195, .045]), np.interp(st, at, [-.44, -.395, -.225, -.07])
    p = body_loft(st, 10, st * 0, (yt + yb) / 2, np.interp(st, at, [.50, .47, .36, .17]), (yt - yb) / 2, np.interp(st, [16.2, 17.2, 18, 19.15], [2., 2.05, 2.6, 3.])); M.add('airframe', 'skin', 'stinger', p, 'stinger'); M.add('airframe', 'dark', 'cap', cap(p.P[-1], (0, 0, 1)))
    st = np.linspace(16.4, 19., 24); p = body_loft(st, 10, st * 0 + BX - .01, boom_y(st) - .215, boom_w(st) * np.interp(st, [16.4, 18.4, 19], [1.02, .92, .45]), np.interp(st, [16.4, 17.2, 18.4, 19], [.215, .205, .15, .07]), st * 0 + 3.)
    M.add('airframe', 'skin', 'boom', p, 'boom', True, True); M.add('airframe', 'dark', 'cap', cap(p.P[-1], (0, 0, 1)), None, True); o = np.ones(14)
    M.add('airframe', 'skin', 'shroud', body_loft(np.linspace(16.4, 17.42, 14), 10, o * NOZ[0], o * NOZ[1], np.linspace(.598, .588, 14), np.linspace(.598, .588, 14), o * 2, 65), 'shroud', True, True)


def wings(M):
    both = ('up', 'lo'); a = 'airframe'; cut = lambda n, dr, f, w0, w1, c, r, mode='same': M.part(n, dr, *hinge(f, w0, w1, c), r, mirror='mirror' if mode == 'span' else 'same')
    # along the span the hinge axes of left and right are mirror images: 'span' keeps "down is down" on both
    cut('slat-right', 'slat', WING, .037, .953, .118, -24 * D2R, 'span'); cut('flap-right', 'flap', WING, .038, .503, .765, 34 * D2R, 'span'); cut('aileron-right', 'aileron-right', WING, .527, .953, .765, 25 * D2R, 'span')
    cut('rudder-right', 'rudder-right', FIN, .093, .897, .69, 27 * D2R); M.part('stab-right', 'stab-right', (2.285, .055, Z(18.05)), (1, 0, 0), 24 * D2R)
    W = WING; f = lambda *q, **k: surface(M, W, 'wing', *q, **k)
    f(a, 0, .035, 0, 1, 4, 44); f(a, .035, .955, .118 + GAP, .765 - GAP, 34, 30); f(a, .505, .525, .765 - GAP, 1, 3, 12); f(a, .955, 1, 0, 1, 12, 44, tip=True)
    f('slat-right', .037, .953, 0, .118 - GAP, 34, 14); f('flap-right', .038, .503, .765 + GAP, 1, 18, 14); f('aileron-right', .527, .953, .765 + GAP, 1, 16, 14); tip_cap(M, W, a, 'wing')
    f = lambda *q, **k: surface(M, FIN, 'fin', *q, share=('lo',), **k)
    f(a, 0, .09, 0, 1, 5, 40); f(a, .09, .90, 0, .69 - SLOT, 26, 32); f(a, .90, 1, 0, 1, 14, 40, tip=True); f('rudder-right', .093, .897, .69 + SLOT, 1, 24, 12); tip_cap(M, FIN, a, 'fin')
    f = lambda *q, **k: surface(M, STAB, 'stab', 'stab-right', *q, share=both, **k); f(0, .90, 0, 1, 22, 40); f(.90, 1, 0, 1, 12, 40, tip=True); tip_cap(M, STAB, 'stab-right', 'stab')
    deck = lambda x, z: np.maximum(deck_top(np.asarray(x), np.asarray(z) + 10), -1)
    for sd in (1, -1): p = orient(fillet('fin-fillet', FIN, sd, deck, lambda c: .10 + .05 * c, lambda c: .11 + .04 * c, c0=0., c1=.985, n=56, k=8), (sd * .7, .7, 0)); p.loc = np.stack([p.P[..., 2] + 10, p.P[..., 0], p.P[..., 1]], -1); M.add(a, 'skin', 'fin-fillet', p, f'fin-fillet{sd}', True, True)
    for sg, m in ((1, 'lampgreen'), (-1, 'lampred')): c = W.point(np.array(.985), np.array(.05), 0); M.add(a, m, 'lamp', ball((sg * c[0], c[1], c[2] + .06), (.045, .022, .15), 14))
    M.add(a, 'lampwhite', 'lamp', ball((0, -.012, Z(19.17)), (.035, .035, .045), 14))
    st = np.linspace(2.35, 2.95, 7); M.add(a, 'strip', 'strip', orient(Patch('st', np.stack([np.stack([edge(st) - o, deck_bot(edge(st) - o, st) - .003, Z(st)], -1) for o in (.082, .040)])), (1, -.6, 0)), None, True)      # inside the dark chine
    q = np.linspace(-1, 1, 5); c0, w0 = np.meshgrid(.42 / FIN.chord(np.array(.60)) + q * .09, np.array([.585, .605])); M.add(a, 'strip', 'strip', orient(Patch('st', FIN.point(w0, c0, 1) + FIN.up * .004), FIN.up), None, True)


def engines(M):
    M.part('nozzle-right', 'nozzle', (NOZ[0], NOZ[1], Z(17.42)), (0, 0, 1)); nozzle(M, 'nozzle-right', NOZ, Z(17.42), Z(18.78), .580)


def cockpit(M):
    canopy(M, L / 2, deck_top, glass_w, GLASS0, glass_end, (3.72, 4.25, 6.35, 6.93, .52), ((4.10, .16, .33), (4.25, .25, .375), (4.5, .35, .415), (4.80, .42, .425), (4.90, .42, .36)), (.545, 5.55), ((.088, .43, 4.60), (.090, .625, 4.705)))
    t = lambda *p: M.add('airframe', 'metal', 'probe', tube(*p)); t([[0, -.32, Z(.02)], [0, -.318, Z(-.18)], [0, -.316, Z(-.52)]], [.013, .0085, .005], 10)
    for sg in (1, -1): t([[sg * .40, -.30, Z(1.55)], [sg * .475, -.325, Z(1.53)], [sg * .49, -.328, Z(1.33)]], [.013, .010, .006], 8)
    top = float(deck_top(.17, 3.22)); M.add('airframe', 'visor', 'irst', ball((.17, top + .004, Z(3.22)), (.080, .072, .092), 26)); M.add('airframe', 'metal', 'irst', orient(lathe([(-.012, .096), (.010, .090), (.016, .078)], (.17, top + .004, Z(3.22)), 'y', 32), (0, 1, 0)))
    antennas(M, L / 2, deck_top, deck_bot, ((9.3, .20, False), (4.0, .15, True), (12.6, .16, True)))


def gear(M):
    nose_leg(M, .29, .20, GND, Z(6.05), (-.62, Z(6.10)), 98 * D2R)
    main_leg(M, .42, .27, GND, 1.88, Z(12.05), (1.62, -.86), (1.02, -.80))


def fittings(M):
    """what airflow, radios and mechanics need: scoops, wicks, warning receivers, actuator fairings, a fuel dump"""
    a = 'airframe'; Zc = L / 2; scoop(M, deck_top, Zc, 1.26, 11.75, .30, .145, 1.05); scoop(M, deck_top, Zc, .60, 9.95, .17, .085, .62)
    wicks(M, WING, 'aileron-right', (.66, .80, .92), .19); wicks(M, WING, a, (.985,), .19); wicks(M, STAB, 'stab-right', (.52, .70, .86), .17); wicks(M, FIN, 'rudder-right', (.38, .58, .78), .17); wicks(M, FIN, a, (.955,), .17)
    q = FIN.point(np.array(.915), np.array(.90), 0); pod(M, a, q, .060, .62); q = FIN.point(np.array(.915), np.array(.90), 0) + [0, 0, .315]; M.add(a, 'visor', 'pod', ball(q, (.040, .040, .055), 16), None, True)
    q = FIN.point(np.array(.055), np.array(1.), 0); pod(M, a, q + [0, .04, .02], .075, .80)
    tracks(M, WING, (.17, .37), .34, .30, .735, .015, (('flap-right', .03, .51),)); tracks(M, WING, (.66, .84), .26, .34, .735, .012, (('aileron-right', .52, .96),))
    M.add(a, 'steel', 'pipe', tube([[BX - .01, float(boom_y(18.9)) - .20, Z(18.9)], [BX - .01, float(boom_y(19.)) - .205, Z(19.16)]], [.040, .034], 14, cap=False), None, True); M.add(a, 'black', 'pipe', cap(np.stack([BX - .01 + .034 * np.cos(np.linspace(0, 2 * PI, 15)), float(boom_y(19.)) - .205 + .034 * np.sin(np.linspace(0, 2 * PI, 15)), np.full(15, Z(19.13))], 1), (0, 0, 1)), None, True)
    y = float(deck_top(0, 10.35)); M.add(a, 'lampred', 'lamp', ball((0, y, Z(10.35)), (.045, .055, .075), 16, lat=(0, PI / 2))); M.add(a, 'primer', 'pod', ball((0, float(deck_top(0, 14.6)) - .01, Z(14.6)), (.085, .05, .13), 20, lat=(0, PI / 2)))
