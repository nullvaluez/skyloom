"""What big aircraft share: turbofans with their cowls, pylons, flap tracks, bogies, rows of cabin windows. Pure numpy.

Stations s run aft from the nose, z = s - zc. Everything is built on the right and mirrored."""
import math
import numpy as np
from body import *
from fighter import roll


def turbofan(M, tag, c, cowl, inlet, fan_at, R, back, core, hot, plug, blades=38, arc=1.42, teeth=(0, 0.), chord=1., sweep=0., sleeve=None):
    """One engine at c (centre of the inlet lip). cowl, inlet, back, core, hot, plug: lines of (metres aft of the lip, radius) for the outer cowl, the
    duct behind the lip, the closed annulus round the core, the core cowl, its burning end and the plug. teeth = (chevrons, depth) of the cowl's end.
    sleeve = (metres aft of the lip where the thrust reverser's sleeve begins, metres it slides back and bares the vanes)."""
    x, y, z = c; zc = M.info['zc']; add = lambda mat, kind, p, d=None: M.add('airframe', mat, kind, orient(p, d), None, True)
    k = np.array(cowl); t = np.linspace(0, 1, 30); u = np.linspace(0, 1, len(k)); cut = int(np.argmin(np.abs(np.interp(t, u, k[:, 0]) - sleeve[0]))) if sleeve else None
    if sleeve: t[cut] = np.interp(sleeve[0], k[:, 0], u)
    a = np.linspace(0, 2 * PI, 73 if not teeth[0] else 8 * teeth[0] + 1)
    P = lathe([(float(q), float(r)) for q, r in zip(np.interp(t, u, k[:, 0]), Prof(u, k[:, 1], sigma=.04, tip=.05)(t))], c, sides=len(a) - 1)
    if teeth[0]: P.P[..., 2] += teeth[1] * (np.abs((a * teeth[0] / (2 * PI)) % 1 - .5) * 4 - 1) * sstep(.80, 1., t)[:, None]; P = Patch('cowl', P.P, closed_v=True)
    S = P.P[..., 2] + zc; P.uv = np.stack([S, np.broadcast_to((a - PI) * arc, S.shape)], -1); P.loc = np.stack([S, P.P[..., 0], np.broadcast_to(a, S.shape)], -1); P = orient(P); n = f'sleeve-{tag}-right'
    if sleeve: M.part(n, 'reverse', (x, y, z + sleeve[0]), (0, 0, 1), 0., (0, 0, sleeve[1])); reverser(M, n, c, k, sleeve)
    for part, r0, r1 in ((('airframe', 0, cut + 1), (n, cut, None)) if sleeve else (('airframe', 0, None),)): M.add(part, 'skin', 'nacelle', rows_of(P, r0, r1), f'nacelle-{tag}', True)
    r0, r1 = inlet[0][1], cowl[0][1]; q = min(1., R / 1.05) ** .5; add('metal', 'lip', lathe([(.10 * q, r0), (.03 * q, r0 + .02 * q), (-.015 * q, r0 + .057 * q), (0, r1 + .005), (.05 * q, float(cowl[1][1]) + .003)], c, sides=72), (0, 0, -1))
    ln = orient(lathe(inlet, c, sides=60)); ln.N, ln.flip = -ln.N, not ln.flip; M.add('airframe', 'duct', 'duct', ln, None, True)
    n = f'fan-{tag}-right'; q = (x, y, z + fan_at); M.part(n, 'fan', q, (0, 0, 1), 1.); bigfan(M, n, q, R, blades, chord, sweep)
    add('dark', 'fan', lathe(back, c, sides=60), (0, 0, 1)); add('steel', 'core', lathe(core, c, sides=56)); add('hot', 'core', lathe(hot, c, sides=40), (0, 0, 1)); add('petal', 'core', lathe(plug, c, sides=40))


def reverser(M, part, c, k, sleeve):
    """What the sleeve of a thrust reverser bares when it slides back: rings of vanes in a dark ditch, the sleeve's own rim and its inner wall."""
    x, y, z = c; s0, go = sleeve; rad = lambda s: float(np.interp(s, k[:, 0], k[:, 1])); ring = lambda s, r0, r1, d: orient(lathe([(s, r0), (s, r1)], c, sides=72), (0, 0, d)); put = lambda n, m, p: M.add(n, m, 'cascade', p, None, True)
    put('airframe', 'dark', orient(lathe([(s0 - .02, rad(s0) - .17), (s0 + go + .05, rad(s0 + go) - .17)], c, sides=72))); put('airframe', 'rail', ring(s0, rad(s0) - .17, rad(s0) - .004, 1))
    for s in np.linspace(s0 + .06, s0 + go - .03, 7): [put('airframe', 'steel', orient(lathe([(s + .034 - g, rad(s) - .15), (s - g, rad(s) - .055)], c, sides=40), (0, 0, d))) for g, d in ((0, 1), (.006, -1))]
    for a in np.linspace(0, 2 * PI, 21)[:-1]: e = np.array([math.cos(a), math.sin(a), 0]); t = np.array([-e[1], e[0], 0]) * .035; put('airframe', 'primer', orient(Patch('bar', np.array([[np.array([x, y, z + s]) + e * (rad(s) - .045) + t * g for g in (-1, 0, 1)] for s in (s0, s0 + go)])), e))
    put(part, 'rail', ring(s0 + .002, rad(s0) - .06, rad(s0) - .003, -1)); w = orient(lathe([(s, rad(s) - .06) for s in np.linspace(s0, float(k[-1, 0]) - .03, 12)], c, sides=60)); w.N, w.flip = -w.N, not w.flip; put(part, 'duct', w)


def bigfan(M, part, c, R, blades=38, chord=1., sweep=0.):
    """a fan you can look into: dark spinner with a white swirl, twisted blades; `sweep` bends wide blades back like a scimitar"""
    x, y, z = c; k = min(1., R / 1.05); whirl(M, part, c, R, .29 * R, -.20 * k * chord); M.add('airframe', 'cockpit', 'fan', orient(lathe([(-.612 * k, .003), (-.545 * k, .097 * k), (-.355 * k, .217 * k), (0, .354 * k)], c, sides=36)), None, True); M.add('airframe', 'rail', 'fan', orient(lathe([(.02 * k, R), (.06 * k, .2 * k)], c, sides=48), (0, 0, -1)), None, True); M.add(part, 'cockpit', 'fan', orient(lathe([(-.62 * k, .004), (-.55 * k, .10 * k), (-.36 * k, .22 * k), (0, .36 * k)], c, sides=36)), None, True)
    M.add(part, 'strip', 'fan', orient(tube([[x + .10 * k * math.cos(q) * (.4 + q * .28), y + .10 * k * math.sin(q) * (.4 + q * .28), z + (-.56 + .045 * q) * k] for q in np.linspace(0, 5.2, 16)], .018 * k, 5)), None, True)      # the white swirl
    for b in range(blades):
        a = 2 * PI * b / blades; e = np.array([-math.sin(a), math.cos(a), 0]); rows = []
        for ri in np.linspace(.30 * R, .985 * R, 6 if not sweep else 12): f = (ri / R - .3) / .7; tw = .35 + .75 * f; d = (e * math.sin(tw) + np.array([0, 0, math.cos(tw)])) * (.10 + .10 * f) * chord * k; q = np.array([x + ri * math.cos(a), y + ri * math.sin(a), z - .12 * k]) + (e * sweep * (f * f * .9 - f * .55) if sweep else 0); rows.append(np.stack([q - d, q + e * .02 * k, q + d]))
        M.add(part, 'blade', 'fan', orient(Patch('b', np.array(rows)), e * .6 + np.array([0, 0, -.8])), None, True)


def pylon(M, tag, x, crown, foil, w, s0, s1, half=.23, reach=.62, drop=.11):
    """a thin body from the cowl's crown to the wing: crown = height of the cowl's top line, s0 its station there, s1 where it leaves the cowl"""
    zc = M.info['zc']; Z = lambda s: s - zc; at = lambda c, sd: foil.point(np.array(w), np.array(c), sd); le = at(0., 0); ch = float(foil.chord(np.array(w))); rows = []
    for u in np.linspace(0, 1, 26):
        zz = Z(s0) * (1 - u) + (le[2] + reach * ch) * u; cc = (zz - le[2]) / ch; hi = crown + (le[1] + .10 - crown) * sstep(0, 1, np.clip((zz - Z(s0)) / (le[2] + .3 - Z(s0)), 0, 1)) if cc < .03 else float(at(cc, -1)[1]) + .12
        lo = crown - drop if zz < Z(s1) else crown - drop + (float(at(max(cc, reach), -1)[1]) - .02 - crown + drop) * sstep(0, 1, (zz - Z(s1)) / (le[2] + reach * ch - Z(s1)))
        hi = max(hi, lo + .01); h = half * math.sin(PI * min(max(u, .015), .985)) ** .42; v = np.linspace(0, 1, 9); prof = np.minimum(1, np.sin(PI * np.clip(v, .02, .98)) * 2.6) ** .5; rows.append(np.stack([x + h * prof, lo + (hi - lo) * v, np.full(9, zz)], -1))
    R = np.array(rows); Lf = R[:, ::-1].copy(); Lf[..., 0] = 2 * x - Lf[..., 0]; Q = np.concatenate([R, Lf[:, 1:]], 1); arc = np.concatenate([np.zeros((26, 1)), np.cumsum(np.linalg.norm(np.diff(Q, axis=1), axis=-1), 1)], 1); M.add('airframe', 'skin', 'pylon', orient(Patch('pylon', Q, uv=np.stack([Q[..., 2] + zc, arc], -1), loc=np.stack([Q[..., 2] + zc, Q[..., 0], Q[..., 1]], -1))), f'pylon-{tag}', True, True)


def tracks(M, foil, ws, size=1., length=.62, at=.70, depth=.10, flaps=()):
    """flap-track fairings under a wing, at the span fractions ws. flaps = (part, from, to): the rear half hangs on that flap and goes down with it"""
    zc = M.info['zc']
    for w in ws:
        q = foil.point(np.array(w), np.array(at), -1); st = np.linspace(0, 1, 22); ln = length * foil.chord(np.array(w)); r_ = np.sin(PI * st ** .8) ** .7; p = body_loft(st * ln + (q[2] - .22 * ln) + zc, zc, st * 0 + q[0], q[1] - .16 * size - depth * st, (.05 + .27 * r_) * size, (.06 + .40 * r_) * size, st * 0 + 2.3, 33); p.P[..., 1] = np.minimum(p.P[..., 1], .5 * (q[1] + foil.point(np.array(w), np.array(at), 1)[1])); flap = next((n for n, a, b in flaps if a < w < b), None); i = int(np.argmin(np.abs(p.P[:, 0, 2] - foil.point(np.array(w), np.array(at + .055), 0)[2]))) if flap else None; M.add('airframe', 'skin', 'track', rows_of(p, 0, i and i + 1), 'track', True, True)
        if flap: M.add(flap, 'skin', 'track', rows_of(p, i, None), 'track', True, True); [M.add(n, 'rail', 'track', cap(p.P[i], (0, 0, d)), None, True) for n, d in (('airframe', 1), (flap, -1))]


def bogie(M, tag, x, z, top, ground, R, w, spread, axles, side, swing, r=.22, k=1., truck=0.):
    """A main leg and its truck, mirrored: top = height of the trunnion, side = (x, y) where the side brace ends, axles = z of each pair from the leg, swing = (axis, angle), k scales its joints."""
    s = lambda p, *q, **o: strut(M, p, *q, **o); ax = ground + R; U, D = f'gear-{tag}-right', f'gear-{tag}-lower-right'; M.part(U, 'gear', (x, top, z), *swing); M.part(D, 'oleo', (x, ax, z), (0, 1, 0), 0., (0, 1, 0), U)
    s(U, [x, top, z], [x, ax + 1.0 * k, z], r, sides=26); s(U, [x, ax + 1.12 * k, z], [x, ax + .96 * k, z], r * 1.18, sides=26); s(D, [x, min(ax + 1.1 * k + .35, top), z], [x, ax, z], r * .66, 'chrome', 24); s(U, [x, ax + 1.5 * k, z], [side[0], side[1], z - .1], r * .39, sides=14); s(U, [x, ax + 1.6 * k, z], [x, top, z - 1.7 * k], r * .39, sides=14)
    K = f'gear-truck-{tag}-right' if truck else D      # truck: rad its beam hangs askew by, + the rear wheels low; it tips level when the first ones touch
    if truck: M.part(K, 'truck-right', (x, ax, z), (1, 0, 0), truck, parent=D)
    if len(axles) > 1: s(K, [x, ax, z + axles[0] - .08], [x, ax, z + axles[-1] + .08], r * .64, sides=18)
    M.add(U, 'gear', 'gear', tube([[x, ax + 1.0 * k, z + r], [x, ax + .55 * k, z + r + .34 * k], [x, ax + .14 * k, z + r * .7]], r * .28, 10), None, True); [M.add(U, 'hose', 'gear', tube([[x + g * r * .9, top - .1, z - r * .8], [x + g * r * 1.05, ax + 1.2 * k, z - r * .8], [x + g * r, ax + .3 * k, z - r * 1.3], [x + g * spread * .5, ax + .08 * k, z - .12 * k]], .018 * k, 6), None, True) for g in (1, -1)]
    for i, dz in enumerate(axles):
        q = f'wheel-{tag}-{"fmab"[i] if len(axles) > 2 else "fa"[i]}-right'; M.part(q, 'wheel', (x, ax, z + dz), (1, 0, 0), 1., parent=K); s(K, [x - spread, ax, z + dz], [x + spread, ax, z + dz], r * .3, 'metal', 12)
        for g in (1, -1): roll(M, q, (x + g * spread, ax, z + dz), R, w, True)


def nosewheels(M, z, top, ground, R, w, spread, turn, brace, k=1., lamps=True):
    """A steered nose leg with twin wheels: top = height of the trunnion, turn = angle it swings through, brace = (x, y, z from the leg) where its stays end."""
    s = lambda p, *q, **o: strut(M, p, *q, **o); ax = ground + R; M.part('gear-nose', 'gear', (0, top, z), (1, 0, 0), turn); M.part('gear-nose-lower', 'steer', (0, ax, z), (0, 1, 0), -.9, (0, 1, 0), 'gear-nose'); M.part('wheel-nose', 'wheel', (0, ax, z), (1, 0, 0), 1., parent='gear-nose-lower')
    s('gear-nose', [0, top, z], [0, ax + .72 * k, z], .125 * k, sides=24); s('gear-nose', [0, ax + .84 * k, z], [0, ax + .68 * k, z], .15 * k, sides=24); s('gear-nose-lower', [0, min(ax + .82 * k + .35, top), z], [0, ax + .08 * k, z], .085 * k, 'chrome', 24); s('gear-nose-lower', [-spread, ax, z], [spread, ax, z], .055 * k, 'metal'); s('gear-nose-lower', [0, ax + .26 * k, z], [0, ax - .06 * k, z], .115 * k, sides=20)
    [s('gear-nose', [g * .08 * k, ax + 1.0 * k, z], [g * brace[0], brace[1], z + brace[2]], .045 * k, sides=12) for g in (1, -1)]; g = -np.sign(brace[2]); M.add('gear-nose', 'gear', 'gear', tube([[0, ax + .70 * k, z + g * .12 * k], [0, ax + .44 * k, z + g * .34 * k], [0, ax + .17 * k, z + g * .10 * k]], .038 * k, 10))
    if lamps: M.add('gear-nose', 'gear', 'gear', box((0, ax + 1.2 * k, z - .11 * k), (.36 * k, .22 * k, .10 * k))); [M.add('gear-nose', 'lampwhite', 'lamp', ball((q * .10 * k, ax + 1.2 * k, z - .18 * k), (.08 * k, .08 * k, .04 * k), 14)) for q in (1, -1)]
    for q in (1, -1): roll(M, 'wheel-nose', (q * spread, ax, z), R, w, False)


def windows(M, body, stations, y, size=(.27, .42), mat='cabin', skip=(), square=.62, sides=(1, -1)):
    """Cabin windows set into the sides of a round body: a dark frame and a pane that glows at night. size = width, height."""
    zc = body.zc; a = np.linspace(0, 2 * PI, 17); c, d = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** square, np.sign(np.sin(a)) * np.abs(np.sin(a)) ** square; wall = (lambda h, s: np.array([body.half_at(v, s) for v in h])) if body.humps else body.x_side
    for s in stations:
        if any(lo < s < hi for lo, hi in skip): continue
        ring = lambda k, out: np.stack([wall(y + d * size[1] / 2 * k, s) + out, y + d * size[1] / 2 * k, s - zc + c * size[0] / 2 * k], -1)
        for sg in sides:
            for m, p in (('rail', Patch('f', np.stack([ring(1.16, .002), ring(1.0, .006)]))), (mat, Patch('g', np.stack([ring(k, .005) for k in (1., .62, .02)])))): p.P = p.P * [sg, 1, 1]; p.N = p.N * [sg, 1, 1]; M.add('airframe', m, 'window', orient(p, (sg, 0, 0)), None)
