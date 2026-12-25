"""Umbra, the flying wing: 18.0 m long, 44.0 m span. All edges run in four directions only. s = station in metres aft of the nose; z = s - 9.

One lifting surface with a body swelling out of it: buried engines behind toothed intakes on its back, flat exhaust troughs, no fin."""
from liner import *
from fighter import door, well

L = 18.0
ZC = L / 2
Z = lambda s: s - ZC
HALF, SWEEP = 22.0, .655                                              # half span; metres aft a metre outboard: every edge has this slope, one way or the other
CHORD, NOTCH = 3.62, 9.55                                             # chord of the outer wing; where the trailing edge turns
P_ = lambda xs, ys, k=.6, tip=0.: Prof(xs, ys, sigma=k, tip=tip)
thick = P_([0, 1.5, 3.0, 4.6, 6.2, 7.8, 9.6, 12, 17, 22], [1.55, 1.50, 1.28, .98, .74, .57, .455, .39, .345, .27], .5)      # full thickness under the bumps
high = P_([0, 3, 6, 10, 16, 22], [.12, .06, .0, .0, .10, .26], .8)     # height of the edge line, a little gull
hump = P_([1.55, 2.3, 3.2, 4.2, 5.4, 7.2, 9.6, 12.4, 15.2], [0, .16, .47, .62, .66, .62, .47, .22, 0], .35); hump_w = P_([1.55, 3, 4.6, 7, 11, 15.2], [.75, 1.25, 1.72, 1.80, 1.45, .8], .5)
TX, TW = 2.90, 1.12                                                   # exhaust trough: centre, half width
POD = 3.25                                                            # x of the engines
pod = P_([4.4, 5.2, 6.4, 7.8, 9.4, 11.0, 12.3], [0, .22, .42, .46, .36, .16, 0], .3); pod_w = P_([4.4, 6.4, 9, 12.3], [1.25, 1.55, 1.55, 1.35], .5)


class Kite(Foil):
    """the planform in one piece; w = x / half span"""
    def __init__(s): super().__init__((0, 0, 0), (HALF, 0, 0), 1, 1, .1, .1, (0, 1, 0), te=.010)
    def lead(s, x): return SWEEP * (np.sqrt(x * x + .30) - .30 ** .5)
    def trail(s, x): t = np.where(x > NOTCH, SWEEP * x + CHORD, SWEEP * (2 * NOTCH - x) + CHORD); return np.minimum(t, L - SWEEP * np.maximum(x - (L - CHORD) / SWEEP, 0) * 3.2)
    def chord(s, w): x = np.abs(np.asarray(w, float)) * HALF; return np.maximum(s.trail(x) - s.lead(x), .05)
    def le(s, w): w = np.asarray(w, float); x = np.abs(w) * HALF; return np.stack([w * HALF, high(x), Z(s.lead(x))], -1)
    def bumps(s, x, st):
        """what stands on the back: flight deck and spine, engine crowns"""
        g = lambda d: np.maximum(1 - d * d, 0) ** 1.6; return hump(st) * g(x / hump_w(st)) + pod(st) * g((x - POD) / pod_w(st)) * (st > 4.4)
    def point(s, w, c, side):
        w, c, side = np.broadcast_arrays(np.asarray(w, float), np.asarray(c, float), np.asarray(side, float)); x = np.abs(w) * HALF; ch = s.chord(w); st = s.lead(x) + c * ch; t = thick(x) * naca_(c); base = s.le(w); up = side > 0
        y = np.where(up, .60 * t + s.bumps(x, st) * ss_(0, .06, c), -.40 * t); y = np.where(up, np.maximum(y, .005 * np.clip(c * 60, 0, 1)), np.minimum(y, -.005 * np.clip(c * 60, 0, 1)))
        return base + (c * ch)[..., None] * s.cd + y[..., None] * s.up


ss_ = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
_nx = np.array([0, .01, .025, .05, .1, .18, .28, .38, .5, .62, .74, .86, 1.]); _ny = np.array([0, .085, .18, .31, .52, .77, .94, 1., .97, .83, .60, .31, .0]); _np = Prof(np.sqrt(_nx), _ny, sigma=.02, tip=.05, n=1000)
naca_ = lambda c: _np(np.sqrt(np.clip(c, 0, 1)))
WING = Kite()
GND = -2.40
NOSE_BAY, MAIN_BAY = (.42, 2.45, 4.75), (2.75, 4.38, 7.9, 11.2)      # half width, from, to; x from, to, s from, to
PANES = ((1.4, 26., .80, .84, 1.30, 1.31), (28.5, 52., .86, .93, 1.315, 1.27))


def build(M):
    M.info['zc'] = ZC; hull(M); engines(M); gear(M); eye_y = float(WING.point(np.array(0.), np.array(.27), 1)[1])
    M.info.update(flex=[4.0, .9, 18.0], span=44.0, height=4.1, clearance=-GND, eye=[-.48, eye_y - .42, Z(4.55)], engines=[dict(pos=[sg * POD, .62, Z(12.9)], radius=.52) for sg in (-1, 1)], nozzle=None, tips=[[sg * 21.7, .26, Z(17.2)] for sg in (-1, 1)],
                  lights=dict(tail=[0, .16, Z(16.2)], beacon=[0, -.68, Z(7.)], landing=[[-2.6, -.35, Z(3.6)], [2.6, -.35, Z(3.6)]]),
                  gear=dict(points=[[-3.55, GND + .50, Z(9.7)], [3.55, GND + .50, Z(9.7)], [0, GND + .38, Z(3.55)]], radius=.50, noseRadius=.38), house=[[.078, .081, .086], [.043, .045, .049], [.52, .235, .045]], metal=[.30, .275, .25])


def hull(M):
    a = 'airframe'; W = lambda x: x / HALF; aft = lambda m: (lambda w: 1 - m / WING.chord(w)); M.part('canopy', 'canopy', (0, 0, 0)); M.part('cabin', 'cabin', (0, 0, 0)); az = lambda V: np.degrees(np.arctan2(V[:, 0], 5.3 - ZC - V[:, 2])); glass = []
    nb, mb = NOSE_BAY, MAIN_BAY
    def work(tag, t):
        if tag == 'up':
            for a0, a1, b0, b1, t0, t1 in PANES:
                at = lambda V, p, q: p + (q - p) * (az(V) - a0) / (a1 - a0); g, t = cut_convex(t, [lambda l, V: az(V) - a0, lambda l, V: a1 - az(V), lambda l, V: V[:, 1] - at(V, b0, b1), lambda l, V: at(V, t0, t1) - V[:, 1], lambda l, V: 5.0 - ZC - V[:, 2]]); glass.append(g)
            return cut_convex(t, [lambda l, V: V[:, 0] - (TX - TW), lambda l, V: TX + TW - V[:, 0], lambda l, V: V[:, 2] + ZC - 11.75 - .40 * (V[:, 0] - TX) / TW, lambda l, V: V[:, 2] + ZC - 11.75 + .40 * (V[:, 0] - TX) / TW, lambda l, V: WING.trail(np.abs(V[:, 0])) - .16 - V[:, 2] - ZC])[1]      # open for the exhaust trough
        w, b0, b1 = nb; bay, t = cut_convex(t, [lambda l, V: w - V[:, 0], lambda l, V: np.minimum(V[:, 2] + ZC - b0 - V[:, 0], b1 - V[:, 0] - V[:, 2] - ZC)]); well(M, bay, .72, 6, True); e = bay.V[np.argmax(bay.V[:, 0])]; door(M, 'door-nose-right', bay, 'body-lo', 'body-lo', (float(e[0]), float(e[1]), Z(3.6)), 95 * D2R, True)
        x0, x1, b0, b1 = mb; bay, t = cut_convex(t, [lambda l, V: V[:, 0] - x0, lambda l, V: x1 - V[:, 0], lambda l, V: V[:, 2] + ZC - b0 - .35 * np.abs(V[:, 0] - 3.56), lambda l, V: b1 - .35 * np.abs(V[:, 0] - 3.56) - V[:, 2] - ZC]); well(M, bay, .46, 8, True); e = bay.V[np.argmax(bay.V[:, 0])]; door(M, 'door-main-right', bay, 'body-lo', 'body-lo', (float(e[0]), float(e[1]), Z(9.55)), 97 * D2R, True)
        return t
    surface(M, WING, 'body', a, 0, W(NOTCH), 0, 1, 130, 170, cap=False, work=work)
    f = lambda *q, **k: surface(M, WING, 'wing', *q, cap=False, **k); cuts = ((9.55, 9.60), (9.60, 13.10), (13.10, 13.15), (13.15, 16.65), (16.65, 16.70), (16.70, 20.05), (20.05, 21.98)); hinge_ = aft(.92)
    f(a, W(9.55), W(20.05), 0, aft(.934), 60, 60)
    for i, (x0, x1) in enumerate(cuts):
        if i in (1, 3): n = ('elevon-in-right', 'elevon-out-right')[i // 2]; M.part(n, 'elevon-right', *hinge(WING, W(x0), W(x1), hinge_), 20 * D2R); f(n, W(x0), W(x1), aft(.906), 1, 18, 10)
        elif i == 5:                                                  # split surfaces: brake and rudder in one
            for sd, n, sg in ((1, 'split-up-right', -1), (-1, 'split-lo-right', 1)):
                M.part(n, 'split-right', *hinge(WING, W(x0), W(x1), hinge_), sg * 42 * D2R); w, c = np.linspace(W(x0), W(x1), 18), np.linspace(0, 1, 9); C = (1 - .906 / WING.chord(w))[:, None] + (.906 / WING.chord(w))[:, None] * c; g = WING.point(w[:, None], C, sd); mid_ = WING.point(w[:, None], C, 0); uv = np.stack([g[..., 2] + ZC, g[..., 0]], -1); shp = C.shape
                M.add(n, 'skin', f'split-{"up" if sd > 0 else "lo"}', orient(Patch('split', g, uv=uv, loc=np.stack([C, np.broadcast_to(w[:, None], shp), np.full(shp, float(sd))], -1)), (0, sd, 0)), f'split-{"up" if sd > 0 else "lo"}', True); M.add(n, 'primer', 'split-in', orient(Patch('split', mid_ + [0, sd * .004, 0]), (0, -sd, 0)), None, True)
        elif i < 6: f(a, W(x0), W(x1), aft(.934), 1, 2, 10)
    f(a, W(20.05), W(21.98), 0, 1, 26, 60)
    q = lambda w: WING.point(np.array(w), np.array(.03), 0)
    for sg, m in ((1, 'lampgreen'), (-1, 'lampred')): c = q(.985); M.add(a, m, 'lamp', ball((sg * c[0], c[1], c[2] + .02), (.10, .035, .10), 14))
    M.add(a, 'lampwhite', 'lamp', ball((0, .135, Z(16.0)), (.05, .03, .08), 12)); deck(M, glass)


def deck(M, glass):
    """what stands behind the four panes"""
    for g in glass:
        for t in (g, mirror(g)): M.add('canopy', 'rail', 'rail', walls(t, .04, -1)); M.add('canopy', 'glass', 'glass', plain(t.V - t.N * .012, t.F, t.N))
    x, s = np.linspace(-1.75, 1.75, 41), np.linspace(2.6, 6.6, 40); X, S_ = np.meshgrid(x, s); ch = WING.chord(X / HALF); c = (S_ - WING.lead(np.abs(X))) / ch; top = WING.point(X / HALF, c, 1); lid = Patch('lid', np.stack([X, np.maximum(top[..., 1] - .07, .02), Z(S_)], -1)); M.add('cabin', 'cockpit', 'tub', orient(lid, (0, -1, 0))); M.add('cabin', 'cockpit', 'tub', orient(Patch('floor', np.stack([X, np.full(X.shape, .02), Z(S_)], -1)), (0, 1, 0)))
    y = float(WING.point(np.array(0.), np.array(.27), 1)[1]) - .42; q = np.linspace(-1, 1, 21); M.add('cabin', 'cockpit', 'crew', orient(Patch('shield', np.array([np.stack([q * 1.05, h - .09 * q ** 4, Z(st + .10 * q ** 2)], -1) for h, st in ((y - .42, 3.05), (y - .30, 3.35), (y - .28, 3.65), (y - .33, 3.85))])), (0, 1, .1))); M.add('cabin', 'panel', 'crew', orient(Patch('panel', np.array([np.stack([q * 1.0, h - .08 * q ** 4, Z(st + .10 * q ** 2)], -1) for h, st in ((y - .35, 3.80), (y - .80, 3.74))])), (0, 0, 1)))
    for sg in (1, -1): crew(M, sg * .48, y, Z(4.55), -sg)


def engines(M):
    """toothed intakes standing off the skin, and the flat trough behind each engine"""
    a = 'airframe'; back = lambda X, S_: WING.point(X / HALF, (S_ - WING.lead(np.abs(X))) / WING.chord(X / HALF), 1); u = np.linspace(-1, 1, 65); teeth = .62 * np.abs(((u + 1) * 1.5) % 1 - .5) * 2
    rows = []; hw = lambda v: 1.30 - .10 * v; rise = lambda v: .40 * (1 - ss_(.15, 1., v))
    for v in np.linspace(0, 1, 34): s = 5.05 + teeth * (1 - ss_(0, .5, v)) + 4.4 * v; X = POD + u * hw(v); b = back(X, s); rows.append(np.stack([X, b[..., 1] + rise(v) * np.maximum(1 - np.abs(u) ** 3.2, 0) ** .55 + .003, Z(s)], -1))
    P = np.array(rows); S_ = P[..., 2] + ZC; arc = np.concatenate([np.zeros((34, 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=-1), 1)], 1); cowl = orient(Patch('cowl', P, uv=np.stack([S_, arc], -1), loc=np.stack([S_, P[..., 0], arc], -1)), (0, 1, 0)); M.add(a, 'skin', 'cowl', cowl, 'cowl', True)
    lip = np.stack([P[0], P[0] - [0, .035, -.02]]); M.add(a, 'lip', 'lip', orient(Patch('l', lip), (0, 0, -1)), None, True); roof = np.array([P[i] - [0, .035, 0] for i in range(0, 14)]); M.add(a, 'duct', 'duct', orient(Patch('r', roof, uv=np.stack([S_[:14], arc[:14]], -1)), (0, -1, 0)), None, True)
    r = P[13]; b = back(r[:, 0], r[:, 2] + ZC); M.add(a, 'hot', 'duct', orient(Patch('w', np.stack([r, np.stack([r[:, 0], b[..., 1] - .05, r[:, 2]], -1)])), (0, 0, -1)), None, True)
    X = TX + np.linspace(-1, 1, 33) * TW; T = []; end = WING.trail(X) - .16; front = 11.75 + .40 * np.abs(np.linspace(-1, 1, 33))      # the trough: tiles sunk behind a slot, down to the trailing edge
    for q in np.linspace(0, 1, 28): st = front + (end - front) * q; b = back(X, st); e = np.minimum(1, (1 - np.abs(np.linspace(-1, 1, 33))) / .05); T.append(np.stack([X, b[..., 1] + .006 - .10 * e * (1 - ss_(.05, .9, q)), Z(st)], -1))
    T = np.array(T); S2 = T[..., 2] + ZC; M.add(a, 'skin', 'trough', orient(Patch('t', T, uv=np.stack([S2, T[..., 0]], -1), loc=np.stack([S2, T[..., 0], T[..., 0] * 0], -1)), (0, 1, 0)), 'trough', True); f0 = T[0]; M.add(a, 'hot', 'nozzle', orient(Patch('n', np.stack([f0 + [0, .012, 0], f0 + [0, .20, -.05]])), (0, 0, 1)), None, True)
    H = np.stack([f0 + [0, .20, -.05], f0 + [0, .225, .10], f0 + [0, .16, -.55], np.stack([f0[:, 0], back(f0[:, 0], f0[:, 2] + ZC - 1.3)[..., 1] + .004, f0[:, 2] - 1.3], -1)]); M.add(a, 'petal', 'nozzle', orient(Patch('h', H), (0, 1, .2)), None, True)


def gear(M):
    R = .38; ax = GND + R; z = Z(3.55); s = lambda p, *q, **k: strut(M, p, *q, **k); M.part('gear-nose', 'gear', (0, -.25, z), (1, 0, 0), 98 * D2R); M.part('gear-nose-lower', 'steer', (0, ax, z), (0, 1, 0), -.8, (0, 1, 0), 'gear-nose'); M.part('wheel-nose', 'wheel', (0, ax, z), (1, 0, 0), 1., parent='gear-nose-lower')
    s('gear-nose', [0, -.25, z], [0, ax + .55, z], .10, sides=22); s('gear-nose-lower', [0, ax + 1.0, z], [0, ax + .06, z], .062, 'chrome', 22); s('gear-nose-lower', [-.24, ax, z], [.24, ax, z], .042, 'metal'); s('gear-nose-lower', [0, ax + .22, z], [0, ax - .05, z], .085, sides=18); [s('gear-nose', [g * .06, ax + .75, z], [g * .30, -.35, z - .95], .035, sides=12) for g in (1, -1)]
    M.add('gear-nose', 'gear', 'gear', tube([[0, ax + .52, z + .10], [0, ax + .34, z + .30], [0, ax + .14, z + .08]], .030, 10)); M.add('gear-nose', 'gear', 'gear', box((0, ax + .85, z - .09), (.26, .18, .08))); [M.add('gear-nose', 'lampwhite', 'lamp', ball((g * .07, ax + .85, z - .14), (.055, .055, .03), 14)) for g in (1, -1)]
    for g in (1, -1): roll(M, 'wheel-nose', (g * .22, ax, z), R, .24, False)
    bogie(M, 'main', 3.55, Z(9.7), -.18, GND, .50, .34, .32, (-.56, .56), (2.75, -.35), ((1, 0, 0), 92 * D2R), .15)
