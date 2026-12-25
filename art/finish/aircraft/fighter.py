"""What the jets of the fleet share beyond their skins: doors and wells, canopy frame and cabin, gear legs, small fittings. Pure numpy.

Stations s run aft from the nose, z = s - zc. Everything is built on the right and mirrored."""
import math
import numpy as np
from parts import *


def door(M, name, piece, kind, island, pivot, angle, mirrored):
    """a gear door cut out of the finished skin: closed it is flush, and the paint runs on over the gap"""
    M.part(name, 'door', pivot, (0, 0, 1), angle, mirror='mirror' if mirrored else None)
    M.add(name, 'skin', kind, piece, island, mirrored); M.add(name, 'door', 'door', walls(piece, .024), None, mirrored); M.add(name, 'bay', 'door', inner(piece, .024), None, mirrored)
    lo, hi = piece.V.min(0), piece.V.max(0)                      # two stiffeners and a hinge arm on the inside
    for z in np.linspace(lo[2] + .35, hi[2] - .35, 3):
        j = np.abs(piece.V[:, 2] - z) < .09
        if j.sum() > 5: q = (piece.V - piece.N * .040)[j]; q = q[np.argsort(q[:, 0] + q[:, 1] * .5)]; q = q[np.linspace(2, len(q) - 3, 5).astype(int)]; q[:, 2] = z; M.add(name, 'bay', 'door', tube(q, .020, 6), None, mirrored)


def well(M, piece, depth, frames, mirrored):
    M.add('airframe', 'bay', 'well', plain(piece.V - piece.N * depth, piece.F, piece.N), None, mirrored); M.add('airframe', 'bay', 'well', walls(piece, depth, -1), None, mirrored)
    lo, hi = piece.V.min(0), piece.V.max(0)
    for z in np.linspace(lo[2] + .2, hi[2] - .2, frames):
        j = np.abs(piece.V[:, 2] - z) < .10
        if j.sum() > 5: q = (piece.V - piece.N * (depth - .02))[j]; q = q[np.argsort(q[:, 0])]; q = q[np.linspace(1, len(q) - 2, 5).astype(int)]; q[:, 2] = z; M.add('airframe', 'bay', 'well', tube(q, .030, 6), None, mirrored)
    for f in (.3, .7): M.add('airframe', 'hose', 'well', tube([[lo[0] * (1 - f) + hi[0] * f, hi[1] + depth * .55, z] for z in np.linspace(lo[2] + .1, hi[2] - .1, 6)], .014, 6), None, mirrored)


def canopy(M, zc, top, half, s0, end, tub, shield, pilot_at, posts=None, bow=None, seat='ejection', rail=(.020, .034, .013), hoop=(.055, .04, .016)):
    """frame, tub, coaming and crew under a bubble. top(x, s) is the deck, half(s) the glass half width, end(x) its aft edge;
    tub = (front, deep from, deep to, back, depth), shield = [(station, half width, height)], pilot_at = (helmet height, station), seat = a kind of seat or a function(M, y, z)
    that puts the crew in, rail and hoop = widths (inside, outside) and height of the frame along the sill and behind the glass"""
    M.part('cabin', 'cabin', (0, 0, 0)); Z = lambda s: s - zc; se = tub[3]                                    # folds away in the seat view, where COCKPIT draws its own
    for _ in range(30): se = float(end(half(se)))
    ss = np.concatenate([np.linspace(s0 + .012, s0 + .30, 14), np.linspace(s0 + .35, se, 46)]); pr = np.sin(np.linspace(0, PI, 7)) ** .55; rows = []
    for s in ss: w = float(half(s)); x = np.linspace(max(w - rail[0], 0), w + rail[1], 7); rows.append(np.stack([x, top(x, s) + rail[2] * pr, np.full(7, Z(s))], -1))
    M.add('canopy', 'rail', 'rail', orient(Patch('r', np.array(rows)), (0, 1, 0)), None); q = np.array(rows) * [-1, 1, 1]; M.add('canopy', 'rail', 'rail', orient(Patch('r', q), (0, 1, 0)))
    x = np.linspace(-1, 1, 61) * float(half(se)); s = end(x); arch_ = lambda sc, d, h: np.stack([x * sc, top(x, s + d) + h, Z(s + d)], -1)
    M.add('canopy', 'rail', 'rail', orient(Patch('a', np.array([arch_(1, d, h) for d, h in zip(np.linspace(-hoop[0], hoop[1], 7), hoop[2] * pr)])), (0, 1, 0))); M.add('canopy', 'dark', 'rail', orient(Patch('a', np.array([arch_(.97, -.10 - d, -.03 - .05 * d) for d in (0, .10)])), (0, -1, 0)))
    if bow:                                                        # a windscreen bow inside the glass: (station, width)
        x = np.linspace(-1, 1, 41) * float(half(np.array(bow[0]))); ring_ = lambda d, h: np.stack([x * (1 + h / 2), top(x, np.full(41, bow[0] + d)) + h, np.full(41, Z(bow[0] + d))], -1); w = bow[1] / 2
        for h, up in ((-.006, 1), (-.040, -1)): M.add('canopy', 'rail', 'rail', orient(Patch('b', np.array([ring_(-w, h), ring_(w, h)])), (0, up, 0)))
        for d, z in ((-w, -1), (w, 1)): M.add('canopy', 'rail', 'rail', orient(Patch('b', np.array([ring_(d, -.006), ring_(d, -.040)])), (0, 0, z)))
    rows = []                                                      # the tub: sill, side consoles, floor
    for s in np.linspace(tub[0], tub[3], 40): w = max(float(half(s)) - .02, .01); d = tub[4] * sstep(tub[1], tub[1] + .5, s) * (1 - sstep(tub[2], tub[3] - .03, s)) + .02; rows.append(np.stack([np.array([-1, -1, -.94, -.5, 0, .5, .94, 1, 1]) * w, float(top(w, s)) - np.array([0, .03, d, d, d, d, d, .03, 0]), np.full(9, Z(s))], -1))
    M.add('cabin', 'cockpit', 'tub', orient(Patch('tub', np.array(rows)), (0, 1, 0))); rows = []
    for s, w, h in shield: x = np.linspace(-1, 1, 17) * w; rows.append(np.stack([x, h + .055 * (1 - (x / w) ** 2) - .10 * np.abs(x / w) ** 6, np.full(17, Z(s))], -1))
    M.add('cabin', 'cockpit', 'crew', orient(Patch('shield', np.array(rows)), (0, 1, 0))); seat(M, pilot_at[0], Z(pilot_at[1])) if callable(seat) else pilot(M, 0, pilot_at[0], Z(pilot_at[1]), seat)
    if posts:                                                      # head-up display posts: (x, height, station) at foot and head
        for sg in (1, -1): M.add('cabin', 'metal', 'crew', tube([[sg * posts[0][0], posts[0][1], Z(posts[0][2])], [sg * posts[1][0], posts[1][1], Z(posts[1][2])]], .006, 8))


def antennas(M, zc, top, bot, rows, mat='primer', chord=.30):
    """blade antennas: (station, height, on the belly?)"""
    Z = lambda s: s - zc
    for s, h, down in rows:
        y = float(bot(0, s)) + .01 if down else float(top(0, s)) - .01; b = Foil((0, y, Z(s)), (0, y + (-h if down else h), Z(s) + .8 * h), chord, .55 * chord, .10, .10, (1, 0, 0), half=naca4, te=.002)
        for sd in (1, -1): M.add('airframe', mat, 'antenna', orient(Patch('b', b.point(np.linspace(0, 1, 6)[:, None], (1 - np.cos(np.linspace(0, PI, 14)))[None] * .5, sd)), (sd, 0, 0)))


def roll(M, part, c, R, w, mir):
    for mat, p in wheel(c, R, w): M.add(part, mat, 'gear', p, None, mir)


def nose_leg(M, R, w, ground, z, pivot, turn, brace=-.62):
    """turns forward into its bay; R, w the wheel, pivot = (height, z) of the trunnion"""
    s = lambda p, *q, **k: strut(M, p, *q, **k); ax, U, D = ground + R, 'gear-nose', 'gear-nose-lower'; top = pivot[0] + .02
    M.part(U, 'gear', (0, pivot[0], pivot[1]), (1, 0, 0), turn); M.part(D, 'steer', (0, ax, z), (0, 1, 0), -.6, (0, 1, 0), U); M.part('wheel-nose', 'wheel', (0, ax, z + .05), (1, 0, 0), 1., parent=D)
    s(U, [0, top, z + .02], [0, ax + .62, z], .058, sides=20); s(U, [0, ax + .66, z], [0, ax + .60, z], .068, sides=20); s(D, [0, ax + .99, z], [0, ax + .28, z + .015], .038, 'chrome', 20)      # the piston reaches far up inside: in the air the leg hangs out by .4 m
    for g in (1, -1):
        M.add(D, 'gear', 'gear', tube([[0, ax + .34, z + .015], [g * .10, ax + .30, z + .03], [g * .135, ax + .16, z + .04], [g * .135, ax, z + .05]], [.040, .036, .030, .034], 12))
        s(U, [g * .05, ax + .78, z], [g * .13, top + .02, z + brace], .022, sides=10); M.add(U, 'hose', 'gear', tube([[g * .05, top, z - .07], [g * .065, ax + .9, z - .07], [g * .05, ax + .62, z - .06]], .008, 6))
    s(D, [-.16, ax, z + .05], [.16, ax, z + .05], .022, 'metal', 12); M.add(D, 'gear', 'gear', tube([[0, ax + .60, z - .05], [0, ax + .47, z - .20], [0, ax + .32, z - .03]], [.02, .024, .02], 8))
    M.add(U, 'gear', 'gear', box((0, ax + .98, z - .09), (.13, .13, .06))); M.add(U, 'lampwhite', 'lamp', ball((0, ax + .98, z - .12), (.052, .052, .02), 16)); roll(M, 'wheel-nose', (0, ax, z + .05), R, w, False)


def main_leg(M, R, w, ground, x, z, top, side, axis=(1, 1, 1), turn=120 * D2R):
    """a skewed trunnion turns it forward and lays the wheel flat under the duct; top = (x, y) of the trunnion, side = (x, y) where the side brace ends"""
    s = lambda p, *q, **k: strut(M, p, *q, **k); ax, U, D = ground + R, 'gear-main-right', 'gear-main-lower-right'; tx, ty = top; t, m, b = np.array([tx, ty + .02, z - .02]), np.array([tx + .055, ax + .46, z]), np.array([tx + .075, ax + .02, z + .02])
    M.part(U, 'gear', (tx, ty, z), axis, turn); M.part(D, 'oleo', tuple(b), (0, 1, 0), 0., (0, 1, 0), U); M.part('wheel-right', 'wheel', (x, ax, z + .03), (1, 0, 0), 1., parent=D)
    s(U, t, m, .080, sides=24); s(U, m + [0, .06, 0], m - [0, .03, 0], .094, sides=24); s(D, m + (t - m) * .68, b + [0, .12, 0], .054, 'chrome', 24); s(D, b + [0, .16, 0], b - [0, .05, 0], .075, sides=20); s(D, b, [x + .10, ax, z + .03], .045, 'metal')
    for p, q in ((U, [m + [0, .04, .08], m + [0, -.10, .22]]), (D, [m + [0, -.10, .22], b + [0, .10, .07]])): M.add(p, 'gear', 'gear', tube(q, .028, 10), None, True)
    s(U, m + [0, .20, 0], [side[0], side[1], z - .10], .034, sides=12); s(U, m + [0, .24, 0], [tx, ty + .06, z - .85], .034, sides=12); M.add(U, 'hose', 'gear', tube([t + [.09, 0, .03], m + [.11, .1, .04], m + [.10, -.12, .10]], .010, 6), None, True)
    roll(M, 'wheel-right', (x, ax, z + .03), R, w, True)
