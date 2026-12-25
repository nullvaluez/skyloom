"""Parts every aircraft of the fleet can use: lifting surfaces with cut controls, jet nozzles, fans, seat and pilot."""
import math
import numpy as np
from skin import *

GAP = .0016                                                     # chord fraction left open at a hinge line


def surface(M, foil, kind, part, w0, w1, c0, c1, nw, nc, tip=False, share=(), mir=True, cap=True, work=None, tuck=0.):
    """One cut of a lifting surface: crisp upper and lower skins, rounded nose, flat spar face, end caps. c0, c1: chord fractions or functions of the span fraction.
    `work(tag, skin)` may cut the finished skin and returns what is left of it. tuck = metres a flap's nose reaches forward into the wing: seen in the slot when it slides out."""
    W = w0 + (w1 - w0) * (np.sin(np.linspace(0, PI / 2, nw)) if tip else np.linspace(0, 1, nw)); C0, C1 = (np.asarray(q(W), float) if callable(q) else np.full(nw, float(q)) for q in (c0, c1)); c = C0[:, None] + (C1 - C0)[:, None] * ((1 - np.cos(np.linspace(0, PI, nc))) * .5)[None]; nose = bool((C0 == 0).all())
    span = np.linalg.norm((foil.t - foil.r) - np.dot(foil.t - foil.r, foil.cd) * foil.cd); out = {}; e = .002
    for sd, tag in ((1, 'up'), (-1, 'lo')):
        g = foil.point(W[:, None], c, sd); shp = g.shape[:2]
        du = foil.point(np.minimum(W[:, None] + e, 1), c, sd) - foil.point(np.minimum(W[:, None] - e, .998), c, sd)
        dv = foil.point(W[:, None], np.clip(c + e, 0, 1), sd) - foil.point(W[:, None], np.clip(c - e, 0, 1), sd)
        N = np.cross(du, dv); N *= np.sign((N @ (foil.up * sd)).mean())
        if nose: N[:, 0] = N[:, 1] * .2 - foil.cd
        N /= np.linalg.norm(N, axis=-1, keepdims=True); full = lambda a: np.broadcast_to(a, shp)
        uv = np.stack([foil.le(full(W[:, None])) @ foil.cd + c * foil.chord(W)[:, None], full(W[:, None] * span)], -1)
        p = Patch(tag, g, uv=uv, loc=np.stack([full(c), full(W[:, None]), np.full(shp, float(sd))], -1), N=N)
        p.flip = bool((np.cross(np.gradient(g, axis=0), np.gradient(g, axis=1)) * N).sum(-1).mean() < 0); out[tag] = g
        M.add(part, 'skin', f'{kind}-{tag}', work(tag, tri(p)) if work else p, f'{kind}-{tag}', mir, tag in share)
    U, Lw = out['up'], out['lo']; put = lambda patch, d, mat='rail': M.add(part, mat, kind + '-edge', orient(patch, d), None, mir)      # dark, or slits and trailing edges sparkle at a distance
    if not nose:
        a, b = U[:, 0], Lw[:, 0]; mid = (a + b) / 2; r = np.linalg.norm(a - b, axis=1)[:, None] / 2
        put(Patch('n', np.stack([mid + (a - mid) * math.cos(t) - (tuck or .8 * r) * math.sin(t) * foil.cd for t in np.linspace(0, PI, 9)], 1)), -foil.cd, 'door' if tuck else 'rail')
    put(Patch('a', np.stack([U[:, -1], Lw[:, -1]], 1)), foil.cd)
    if cap:
        for i, sg in ((0, -1), (-1, 1)): put(Patch('c', np.stack([U[i], Lw[i]], 0)), (foil.t - foil.r) * sg, 'primer')


def tip_cap(M, foil, part, kind, nc=40, bulge=.045):
    c = (1 - np.cos(np.linspace(0, PI, nc))) * .5; one = np.ones(nc); a, b = foil.point(one, c, 1), foil.point(one, c, -1); mid = (a + b) / 2
    d = foil.t - foil.r; d = d - np.dot(d, foil.cd) * foil.cd; d /= np.linalg.norm(d); h = np.minimum(np.linalg.norm(a - b, axis=1) / 2, bulge) * 1.2
    M.add(part, 'primer', kind + '-tip', orient(Patch('t', np.array([mid + (a - mid) * math.cos(t) + d * (h * math.sin(t))[:, None] for t in np.linspace(0, PI, 7)])), d), None, True)


def hinge(foil, w0, w1, c):
    """pivot and axis of a control cut at chord fraction c: a positive turn moves the trailing edge down (or right)"""
    at = c if callable(c) else lambda w: c; a, b = foil.point(np.array(w0), np.array(at(w0)), 0), foil.point(np.array(w1), np.array(at(w1)), 0); return a, b - a


def nozzle(M, part, c, z0, z1, r0, petals=16, tooth=0., mir=True):
    """A variable nozzle: overlapping outer petals with thickness, inner petals to the throat, liner, flameholder."""
    cx, cy = c; add = lambda mat, p: M.add(part if mat in ('petal', 'seal') else 'airframe', mat, 'nozzle', p, None, mir); L = z1 - z0; M.info['leaves'] = petals
    add('steel', orient(lathe([(0, r0 + .008), (.03, r0 + .02), (.07, r0 + .02), (.09, r0 + .005)], (cx, cy, z0), sides=64)))
    r_out = lambda t: r0 - .012 * t - .18 * r0 * t ** 1.8
    ring = lambda th, r, z: np.stack([cx + r * np.cos(th), cy + r * np.sin(th), np.broadcast_to(z, np.shape(th))], -1)
    for k in range(petals):
        for layer, (hw, dr, mat) in enumerate(((PI / petals * .90, 0., 'petal'), (PI / petals * 1.25, -.016, 'seal'))):
            ac = 2 * PI * (k + .5 * layer) / petals; aa = np.linspace(-hw, hw, 9); tt = np.linspace(.06 + .02 * layer, 1 - .035 * layer, 16)
            rows = np.array([ring(ac + aa * (1 - .06 * t), r_out(t) + dr + .010 * (1 - (aa / hw) ** 2) * (.3 if layer else 1), z0 + L * t + tooth * (1 - 2 * np.abs(aa / hw)) * t ** 8) for t in tt])
            add(mat, orient(Patch('petal', rows), (math.cos(ac), math.sin(ac), 0)))
            if layer: continue
            for e, d in ((rows[:, 0], .014), (rows[:, -1], .014), (rows[-1], .02)):      # the edges of a petal
                q = e.copy(); v = e[:, :2] - [cx, cy]; q[:, :2] -= v / np.linalg.norm(v, axis=1, keepdims=True) * d; add('seal', Patch('e', np.stack([e, q], 1)))
    for t0, a, t1, b, wob in ((L - .008, r_out(1) - .021, .40 * L, .67 * r0, .012), (.40 * L, .67 * r0, .13 * L, .88 * r0, .010)):
        for k in range(petals):
            hw = PI / petals * .97; aa = np.linspace(-hw, hw, 5); ac = 2 * PI * k / petals
            add('inpetal', orient(Patch('in', np.array([ring(ac + aa, a + (b - a) * t - wob * (1 - (aa / hw) ** 2), z0 + t0 + (t1 - t0) * t) for t in np.linspace(0, 1, 7)])), (-math.cos(ac), -math.sin(ac), 0)))
    sl = orient(lathe([(L - .02, r_out(1) - .017), (.40 * L, .67 * r0 + .010), (.13 * L, .88 * r0 + .010)], (cx, cy, z0), sides=64)); sl.N, sl.flip = -sl.N, not sl.flip; add('seal', sl)      # behind the inner petals, or the sky shows between them
    R = .905 * r0; ln = orient(lathe([(.13 * L, R - .008), (-.6, R), (-1.7, R)], (cx, cy, z0), sides=64)); ln.N, ln.flip = -ln.N, not ln.flip; add('liner', ln)
    add('hot', orient(lathe([(-1.7, R), (-1.7, .34 * r0)], (cx, cy, z0), sides=48), (0, 0, 1))); add('hot', orient(lathe([(-1.7, .36 * r0), (-1.35, .29 * r0), (-1.1, .15 * r0), (-1., .004)], (cx, cy, z0), sides=32)))
    for rr in (.45 * r0, .69 * r0): add('hot', orient(lathe([(-1.26, rr - .030), (-1.215, rr), (-1.26, rr + .030)], (cx, cy, z0), sides=48), (0, 0, 1)))
    for k in range(12): a = PI * k / 6; add('hot', tube(ring(np.full(2, a), np.array([.34, .89]) * r0, np.array([z0 - 1.28, z0 - 1.22])), .015, 6))
    for k in range(20):                                          # guide vanes behind the turbine: paler than the dark between them
        a = PI * k / 10; e = np.array([-math.sin(a), math.cos(a), 0]); q = ring(np.full(2, a), np.array([.36 * r0, R]), np.full(2, z0 - 1.62)); d = e * .045 + np.array([0, 0, .06]); add('steel', orient(Patch('v', np.stack([q - d, q + d], 1)), -e * .8 + np.array([0, 0, .6])))


def wicks(M, foil, part, at, length=.16, r=.006, mir=True):
    """static wicks on a trailing edge, at the span fractions `at`: a stub and a whip no thicker than a pencil"""
    for w in at: q, d = foil.point(np.array(float(w)), np.array(1.), 0), foil.cd; M.add(part, 'rail', 'wick', tube([q - d * .03, q + d * .045, q + d * .05, q + d * length], [r * 1.7, r * 1.7, r, r * .6], 6), None, mir)


def pod(M, part, c, r, length, mat='primer', mir=True):
    """a small fairing along the airflow, round in front and blunt behind; c = its middle"""
    M.add(part, mat, 'pod', orient(lathe([(t * length, q * r) for t, q in ((-.50, .01), (-.485, .28), (-.43, .56), (-.30, .84), (-.10, .99), (.10, 1.), (.32, .92), (.48, .70), (.50, .60), (.50, .01))], c, sides=18)), None, mir)


def scoop(M, top, zc, x, s0, width, height, length, mir=True):
    """a ram-air scoop on the upper skin: an open mouth and a back that sinks into the hull. top(x, s) = height of the skin there"""
    u, v = np.linspace(0, 1, 20)[:, None], np.linspace(-1, 1, 19)[None]; w = width / 2 * (1 - .30 * u); X, S = x + v * w, np.broadcast_to(s0 + u * length + .10 * width * v * v, (20, 19)); Y = top(X, S) - .008 + height * np.cos(u * PI / 2) ** .8 * (1 - np.abs(v) ** 3.4) ** .55
    M.add('airframe', 'skin', 'scoop', orient(Patch('scoop', np.stack([X, Y, S - zc], -1), uv=np.stack([S, v * (w + height * .8)], -1), loc=np.stack([S, X, Y], -1)), (0, 1, 0)), f'scoop-{s0:.2f}', mir, True)
    rim = np.stack([X[0], Y[0], S[0] - zc], -1); c = np.array([x, Y[0].min() + .35 * height, 0]); lip = rim + (c - rim) * [.13, .13, 0] + [0, 0, .010]; deep = lip + [0, 0, .16]
    M.add('airframe', 'lip', 'scoop', orient(Patch('l', np.stack([rim, lip])), (0, 0, -1)), None, mir); m = orient(Patch('m', np.stack([lip, deep])), (0, 1, 0)); m.N, m.flip = -m.N, not m.flip; M.add('airframe', 'dark', 'scoop', m, None, mir); M.add('airframe', 'dark', 'scoop', cap(deep, (0, 0, -1)), None, mir)


def section(n, a, b, r):
    """A rectangle of half width a and half height b with corners of radius r, once round from the middle of the right flank over the top: x, y, 1 on the upper side and -1 on the lower one, how far across (-1..1)."""
    w, h, arc = a - r, b - r, PI / 2 * r; seg = np.cumsum([0, h, arc, 2 * w, arc, 2 * h, arc, 2 * w, arc, h]); at = np.cumsum([0, .04, .07, .25, .07, .08, .07, .25, .07, .10]); d = np.interp(np.linspace(0, 1, n), at / at[-1], seg)
    x, y, top = np.zeros(n), np.zeros(n), np.zeros(n); i = np.clip(np.searchsorted(seg, d, 'right') - 1, 0, 8); e = d - seg[i]
    for k, (cx, cy) in enumerate(((w, h), (-w, h), (-w, -h), (w, -h))): m = i == 1 + 2 * k; t = PI / 2 * k + e[m] / max(r, 1e-6); x[m], y[m] = cx + r * np.cos(t), cy + r * np.sin(t); top[m] = 1 if k < 2 else -1
    for k, fx, fy, sg in ((0, lambda e: 0 * e + a, lambda e: e, 0), (2, lambda e: w - e, lambda e: 0 * e + b, 1), (4, lambda e: 0 * e - a, lambda e: h - e, 0), (6, lambda e: -w + e, lambda e: 0 * e - b, -1), (8, lambda e: 0 * e + a, lambda e: -h + e, 0)): m = i == k; x[m], y[m], top[m] = fx(e[m]), fy(e[m]), sg
    return x, y, top, np.clip(x / a, -1, 1)


def ease(t): return t * t * (3 - 2 * t)


def slot_nozzle(M, part, root, exit_, z0, z1, teeth=2, notch=.20, throat=(.60, .115), deep=1.7, mir=True, n=180):
    """A flat nozzle that grows out of the hull. root, exit_ = (x, y, half width, half height, corner) of its section where it leaves the nacelle and at its lips. One shell of burnt titanium that closes to a wedge,
    its flanks part of it, the edges above and below cut into `teeth`; behind the lips the flame side, narrow at the throat (metres ahead of the lips, half height), then a dark duct with vanes and the heat far down in it."""
    root, exit_ = np.array(root, float), np.array(exit_, float); f = lambda t: root + (exit_ - root) * np.array([t, t, t ** 1.2, t ** 1.25, min(1, t * 1.5)]); add = lambda mat, p, moves=True: M.add(part if moves else 'airframe', mat, 'nozzle', p, None, mir); L, skin_ = z1 - z0, .024
    saw = lambda u, top: np.where(top != 0, notch * (np.abs(((u + 1) / 2 * teeth + .5) % 1 - .5) * 2 - 1), -notch)      # points between, notches where the flaps meet the flanks; those end where the notches do
    def ring(t, inset=0.): x, y, a, b, r = f(t); X, Y, top, u = section(n, a - inset, b - inset, max(r - inset, .006)); return np.stack([x + X, y + Y, z0 + L * t + saw(u, top) * t ** 5], -1)
    def inward(p): orient(p); p.N, p.flip = -p.N, not p.flip; return p
    add('petal', orient(Patch('shell', np.array([ring(t) for t in np.linspace(0, 1, 30) ** .9])))); add('seal', orient(Patch('lip', np.stack([ring(1.), ring(1., skin_)])), (0, 0, 1)))
    x1, y1, a1, b1, r1 = exit_; x0, y0, a0, b0, r0 = root; (zt, bt), flame, duct = throat, [], []
    for t in np.linspace(0, 1, 9): X, Y, top, u = section(n, a1 - skin_ - .02 * t, (b1 - skin_) * (1 - t ** 1.4) + bt * t ** 1.4, .012 + .03 * t); flame.append(np.stack([x1 + X, y1 + Y, z1 + saw(u, top) * (1 - t) ** 3 - zt * t], -1))      # from the lips in to the throat
    for t in np.linspace(0, 1, 10): k = ease(t); X, Y, _, _ = section(n, a1 - skin_ - .02 + (a0 * .90 - a1) * t, bt + (b0 * .92 - bt) * k, .042 + (b0 * .80 - .04) * k); duct.append(np.stack([x1 + (x0 - x1) * t + X, y1 + (y0 - y1) * t + Y, np.full(n, z1 - zt - (deep - zt) * t)], -1))      # and on, round again toward the engine
    add('inpetal', inward(Patch('flame', np.array(flame)))); add('liner', inward(Patch('duct', np.array(duct))), False); q = duct[-1]; c = np.array([x0, y0, q[0, 2]]); add('hot', orient(Patch('wall', np.stack([q, c + (q - c) * .02])), (0, 0, 1)), False)
    for r_ in (.36, .66): add('hot', tube((c + (q - c) * r_ + [0, 0, .30])[::6], .022, 6), False)
    for a in np.linspace(0, PI, 5)[:-1]: d = np.array([a0 * .8 * math.cos(a), b0 * .84 * math.sin(a), 0]); add('hot', tube([c - d + [0, 0, .26], c + d + [0, 0, .26]], .015, 6), False)
    lift = lambda p: p + np.sign(p - p.mean(0)) * [.0022, .0022, 0]; add('seal', orient(Patch('hinge', np.stack([lift(ring(.36)), lift(ring(.372))]))))      # where the flaps hinge, and the joints between their plates
    for u in (-.36, .36):
        for sg in (1, -1): add('seal', orient(Patch('joint', np.array([[[f(t)[0] + (u + d) * f(t)[2], f(t)[1] + sg * (f(t)[3] + .0022), z0 + L * t] for d in (-.011, .011)] for t in np.linspace(.39, .86, 12)])), (0, sg, 0)))


def tail_hook(M, pivot, tip, stow, r=.042):
    """an arresting hook, striped as crews paint it: pivot and tip = (y, z) of its ends when it hangs, stow = height of the tip when it lies under the tail"""
    a, b = np.array([0, *pivot]), np.array([0, *tip]); ln = float(np.linalg.norm(b - a)); down, up = math.atan2(a[1] - b[1], b[2] - a[2]), math.asin((a[1] - stow) / ln); M.part('hook', 'hook', tuple(a), (1, 0, 0), down - up)
    at = lambda t, y=0., x=0.: np.array([x, a[1] - math.sin(up) * ln * t - math.cos(up) * y, a[2] + math.cos(up) * ln * t - math.sin(up) * y]); put = lambda mat, p: M.add('hook', mat, 'hook', p)
    for i, (t0, t1) in enumerate(zip(np.linspace(.10, .92, 9)[:-1], np.linspace(.10, .92, 9)[1:])): put('gear' if i % 2 else 'black', tube([at(t0), at(t1)], r * (1.1 - .25 * t0), 14))
    put('steel', tube([at(-.02, .0, -.09), at(-.02, 0, .09)], r * 1.5, 14)); put('steel', tube([at(0, 0, -.07), at(.12)], r, 10)); put('steel', tube([at(0, 0, .07), at(.12)], r, 10)); put('chrome', tube([at(.05, -.10), at(.30, -.02)], r * .5, 10))
    put('steel', tube([at(.91), at(.955, .010), at(.985, .045), at(1., .11)], [r * .9, r * 1.25, r * 1.3, r * .5], 12)); put('steel', box(at(.96, .02), (.13, .055, .16)))


def whirl(M, part, c, R, hub, z0, mir=True):
    """What the eye sees of a fan that turns: a disc as bright as blades and gaps together, whose slope is that of the blades, so one side of it catches the sun. Drawn instead of them (hero-rig.js, k.spun)."""
    n = part.replace('fan', 'whirl'); M.part(n, 'whirl', c, (0, 0, 1), 0.); d = orient(lathe([(z0 - .05 * R, hub), (z0 - .02 * R, .55 * R), (z0, .985 * R)], c, sides=48), (0, 0, -1)); t = np.stack([-(d.P[..., 1] - c[1]), d.P[..., 0] - c[0], np.zeros(d.P.shape[:2])], -1)
    d.N = np.array([0, 0, -1.]) + .62 * t / np.maximum(np.linalg.norm(t, axis=-1, keepdims=True), 1e-6); d.N /= np.linalg.norm(d.N, axis=-1, keepdims=True); M.add(n, 'whirl', 'fan', d, None, mir)


def fan(M, part, c, R, blades=30, mir=True):
    """first compressor stage: disc, spinner, twisted blades"""
    whirl(M, part, c, R, .24 * R, -.12, mir); M.add('airframe', 'metal', 'fan', orient(lathe([(-.335, .003), (-.295, .043), (-.175, .098), (0, .295 * R)], c, sides=32)), None, mir)
    x, y, z = c; M.add('airframe', 'rail', 'fan', orient(lathe([(0, R), (.02, .1)], c, sides=48), (0, 0, -1)), None, mir)
    M.add(part, 'metal', 'fan', orient(lathe([(-.34, .003), (-.30, .045), (-.18, .10), (0, .3 * R)], c, sides=32)), None, mir)
    for b in range(blades):
        a = 2 * PI * b / blades; e = np.array([-math.sin(a), math.cos(a), 0]); rows = []
        for ri in np.linspace(.28 * R, .985 * R, 5): f = (ri / R - .28) / .7; tw = .35 + f; d = (e * math.sin(tw) + np.array([0, 0, math.cos(tw)])) * (.052 + .03 * f); q = np.array([x + ri * math.cos(a), y + ri * math.sin(a), z - .07]); rows.append(np.stack([q - d, q, q + d]))
        M.add(part, 'blade', 'fan', orient(Patch('b', np.array(rows)), e * .6 + np.array([0, 0, -.8])), None, mir)


def sitter(M, x, y, z, lean=0.):
    """puts the pieces of a pilot into the cabin: the head on a neck that turns and nods; `lean` (radians) lays what is below back, feet forward"""
    i = sum(r['name'].startswith('neck') for r in M.rig); M.part(f'neck-{i}', 'look', (x, y - .10, z + .04), (0, -1, 0), (45 if i % 2 else 75) * D2R, parent='cabin'); M.part(f'head-{i}', 'nod', (x, y - .09, z + .03), (1, 0, 0), 35 * D2R, parent=f'neck-{i}'); c, s, neck = math.cos(lean), math.sin(lean), np.array([0, y - .13, z + .04]); turn = np.array([[1, 0, 0], [0, c, s], [0, -s, c]])
    def put(mat, p):
        head = mat in ('helmet', 'visor', 'mask', 'face', 'hair', 'dark', 'shirt') and p.P[..., 1].mean() > y - .15
        if lean and not head: p.P = (p.P - neck) @ turn + neck; p.N = p.N @ turn
        M.add(f'head-{i}' if head else 'cabin', mat, 'crew', p)
    return put


def pilot(M, x, y, z, seat='ejection'):
    """A pilot in an ejection seat or a bucket seat; (x, y, z) is the centre of the helmet. Seen through tinted glass."""
    put = sitter(M, x, y, z); v = lambda *q: np.array([x, y, z]) + q; bar = lambda mat, a, b, r: put(mat, tube([v(*a), v(*((np.array(a) + b) / 2)), v(*b)], r, 10)); jet = seat == 'ejection'
    put('helmet', ball(v(0, .01, .012), (.128, .142, .152), 28)); put('helmet', ball(v(0, .055, -.02), (.133, .062, .150), 24, lon=(-1.5, 1.5)))          # shell and brow
    put('visor', ball(v(0, .002, -.004), (.129, .118, .160), 24, lat=(-.42, .46), lon=(-1.18, 1.18))); put('mask', ball(v(0, -.088, -.118), (.050, .058, .062), 16)); put('mask', tube([v(0, -.12, -.15), v(.03, -.23, -.19), v(.10, -.34, -.10)], .017, 10))
    bar('suit', (0, -.10, .03), (0, -.20, .045), .062); put('suit', box(v(0, -.36, .05), (.40, .36, .24), q=4)); put('suit', box(v(0, -.215, .045), (.44, .11, .17), q=3)); e = .215 if jet else .18
    for g in (1, -1):
        put('suit', ball(v(g * .205, -.245, .03), (.075, .072, .08), 14)); bar('suit', (g * .215, -.26, .02), (g * (e + .02), -.50, -.09), .050); bar('suit', (g * (e + .02), -.50, -.09), (g * .17, -.47, -.33), .040); put('mask', ball(v(g * .165, -.465, -.36), (.040, .045, .055), 12))
        bar('suit', (g * .10, -.56, -.02), (g * .13, -.50, -.48), .075); bar('seat', (g * .085, -.19, -.045), (g * .075, -.50, -.105), .018)
        if jet: put('metal', box(v(g * .20, -.24, .27), (.030, .98, .085), -.22)); put('yellow', box(v(g * .10, .165, .235), (.045, .055, .05), -.22)); put('cockpit', box(v(g * .335, -.47, -.12), (.16, .12, .95)))
    put('seat', box(v(0, -.27, .245), (.36, .86, .10), -.22)) if jet else put('gear', box(v(0, -.22, .25), (.40, .66, .025), -.12))
    put('seat', box(v(0, .055, .215), (.30, .20, .13) if jet else (.20, .15, .07), -.22 if jet else -.12, 5)); put('seat', box(v(0, -.60, .0), (.38, .10, .42)))


def crew(M, x, y, z, side=1, lean=0., hat=False):
    """A pilot of a flight deck: shirt, headset, chair; (x, y, z) is the centre of the head, `side` the way the thrust levers are. A glider pilot lies back under a sun hat."""
    put = sitter(M, x, y, z, lean); v = lambda *q: np.array([x, y, z]) + q; bar = lambda mat, a, b, r: put(mat, tube([v(*a), v(*b)], r, 10))
    put('face', ball(v(0, 0, 0), (.078, .112, .098), 20)); put('hair', ball(v(0, .028, .016), (.086, .096, .096), 20, lat=(-.35, PI / 2))); put('face', ball(v(0, -.02, -.098), (.014, .022, .02), 8)); bar('face', (0, -.08, .02), (0, -.19, .035), .052)
    if hat:
        put('shirt', ball(v(0, .055, .012), (.098, .075, .110), 22, lat=(-.1, PI / 2))); put('shirt', orient(lathe([(.0, .094), (-.022, .135), (-.030, .150), (-.024, .150), (.006, .094)], v(0, .052, .008), 'y', 28), (0, 1, 0))); [put('visor', ball(v(g * .034, .012, -.082), (.032, .022, .022), 12)) for g in (1, -1)]; put('visor', box(v(0, .018, -.098), (.10, .008, .008)))
    else: put('dark', tube([v(.088 * math.sin(t), .112 * math.cos(t) + .006, .01) for t in np.linspace(-1.6, 1.6, 13)], .010, 6)); [put('dark', ball(v(g * .090, -.005, .01), (.020, .040, .036), 10)) for g in (1, -1)]; put('dark', tube([v(-side * .09, -.02, 0), v(-side * .075, -.06, -.07), v(-side * .03, -.066, -.10)], .005, 6))
    put('shirt', box(v(0, -.42, .06), (.40, .42, .23), q=3.5)); put('shirt', box(v(0, -.235, .045), (.42, .10, .16), q=3)); put('dark', box(v(0, -.36, -.056), (.045, .28, .012)))
    for g in (1, -1): put('shirt', ball(v(g * .20, -.255, .04), (.068, .062, .072), 12)); put('dark', box(v(g * .185, -.20, .04), (.09, .012, .05))); bar('shirt', (g * .215, -.27, .03), (g * .245, -.52, -.05), .046); bar('face', (g * .245, -.52, -.05), (g * .13, -.50, -.34), .032); bar('hair', (g * .10, -.62, 0), (g * .12, -.60, -.45), .075)
    if hat: put('seat', box(v(0, -.40, .17), (.36, .52, .05), -.06)); put('seat', box(v(0, .02, .165), (.17, .13, .05), -.10, 5)); return      # the shell of a glider holds the rest
    put('seat', box(v(0, -.30, .22), (.46, .74, .12), -.10)); put('seat', box(v(0, .10, .215), (.26, .19, .09), -.10, 5)); put('seat', box(v(0, -.68, .02), (.48, .12, .46))); [put('seat', box(v(g * .27, -.47, .04), (.05, .04, .34))) for g in (1, -1)]


def strut(M, part, a, b, r, mat='gear', sides=16): M.add(part, mat, 'gear', tube([a, b], r, sides), None, part.endswith('-right'))
