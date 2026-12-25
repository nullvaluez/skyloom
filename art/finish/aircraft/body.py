"""Round bodies and what grows from their sides: fuselage tubes with a different belly and back, low-wing fairings, propellers. Pure numpy."""
import math
import numpy as np
from deck import arch
from parts import *


class Body:
    """A closed tube along stations s (z = s - zc): half width, top, bottom, height of the widest line, squareness above and below.

    `humps`: [(s from, half width, base, top, k)] profiles of cambered bars faired into the back (canopy, spine)."""
    def __init__(b, zc, half, top, bot, mid, qu, ql, humps=()): b.zc, b.half, b.top, b.bot, b.mid, b.qu, b.ql, b.humps = zc, half, top, bot, mid, qu, ql, humps

    def ring(b, s, n=1200):
        ph = np.linspace(-PI / 2, 1.5 * PI, n); c, d = np.cos(ph), np.sin(ph); a, t, u, m = (float(f(s)) for f in (b.half, b.top, b.bot, b.mid)); q = np.where(d > 0, float(b.qu(s)), float(b.ql(s)))
        x = a * np.sign(c) * np.abs(c) ** (2 / q); y = m + np.where(d > 0, t - m, m - u) * np.sign(d) * np.abs(d) ** (2 / q)
        for s0, w, base, h, k in b.humps:
            if s > s0: y = np.where(d > .05, smax(y, arch(np.abs(x), float(w(s)), float(base(s)), float(h(s))), float(k(s))), y)
        return np.stack([x, y], -1)

    def patch(b, name, st, m=121, crowd=.22, tip=False):
        """`tip` closes the nose in a point ahead of the first station"""
        rows, arcs = [], []
        for s in st:
            xy = b.ring(s); d = np.diff(xy, axis=0); l = np.linalg.norm(d, axis=1); t = np.unwrap(np.arctan2(d[:, 1], d[:, 0])); arc = np.concatenate([[0], np.cumsum(l)]); bend = np.concatenate([[0], np.cumsum(l + crowd * np.abs(np.diff(t, prepend=t[0])))])
            half = np.linspace(0, bend[-1] / 2, m // 2 + 1); q = np.interp(np.concatenate([half, bend[-1] - half[-2::-1]]), bend, arc); rows.append(np.stack([np.interp(q, arc, xy[:, 0]), np.interp(q, arc, xy[:, 1]), np.full(len(q), s - b.zc)], -1)); arcs.append(q - arc[-1] / 2)
        if tip: rows.insert(0, np.tile([0, float(b.mid(0)), -b.zc], (m, 1))); arcs.insert(0, arcs[0])
        P, arcs = np.array(rows), np.array(arcs); S = P[..., 2] + b.zc; return orient(Patch(name, P, uv=np.stack([S, arcs], -1), loc=np.stack([S, P[..., 0], arcs], -1), closed_v=True))

    def y_top(b, x, s):
        x, s = np.broadcast_arrays(np.asarray(x, float), np.asarray(s, float)); out = np.empty(x.shape)
        for i in np.ndindex(x.shape): r = b.ring(float(s[i]), 600); r = r[(r[:, 0] >= 0) & (r[:, 1] > float(b.mid(s[i])))]; j = np.argsort(r[:, 0]); out[i] = np.interp(abs(x[i]), r[j, 0], r[j, 1])
        return out

    def half_at(b, y, s):
        """half width of the whole section, humps and all, at a height above the widest line"""
        r = b.ring(float(s), 800); r = r[(r[:, 0] >= 0) & (r[:, 1] > float(b.mid(s)))]; r = r[np.argsort(r[:, 1])]; return float(np.interp(y, r[:, 1], r[:, 0]))

    def x_side(b, y, s):
        """half width at a height"""
        a, t, u, m = (float(f(s)) for f in (b.half, b.top, b.bot, b.mid)); up = y > m; r = np.clip(np.abs(y - m) / np.where(up, t - m, m - u), 0, 1); q = np.where(up, float(b.qu(s)), float(b.ql(s))); return a * (1 - r ** q) ** (1 / q)


def windscreen(M, t, body, quads, sc, room, crew_at, seal=.018):
    """Flight-deck windows cut out of a round nose, and the dim room behind them. Returns the nose without them.

    A pane is (from, to, bottom, bottom, top, top): degrees of azimuth round the upright line through station sc (0 = ahead) and the heights
    at its two posts. room = (front, back, floor, shell depth); crew_at = [(x, height, station)] of two heads."""
    M.part('canopy', 'canopy', (0, 0, 0), range=0); M.part('cabin', 'cabin', (0, 0, 0)); az = lambda V: np.degrees(np.arctan2(np.abs(V[:, 0]), sc - body.zc - V[:, 2])); Z = lambda s: s - body.zc
    for a0, a1, b0, b1, t0, t1 in quads:
        at = lambda V, p, q: p + (q - p) * (az(V) - a0) / (a1 - a0)
        for sg in (1, -1):
            g, t = cut_convex(t, [lambda l, V: V[:, 0] * sg, lambda l, V: az(V) - a0, lambda l, V: a1 - az(V), lambda l, V: V[:, 1] - at(V, b0, b1), lambda l, V: at(V, t0, t1) - V[:, 1]])
            M.add('canopy', 'rail', 'rail', walls(g, seal * 2, -1)); M.add('canopy', 'glass', 'glass', plain(g.V - g.N * seal * .6, g.F, g.N))
    s0, s1, y0, d = room; st = np.linspace(s0, s1, 24); shell = tri(body.patch('room', st, 61)); M.add('cabin', 'cockpit', 'tub', inner(trim(shell, lambda l, V: V[:, 1] - y0 + d), d))
    for s, f in ((s0, 1), (s1, -1)): r = body.ring(s)[::20]; r = r[r[:, 1] > y0 - .02]; r = np.concatenate([r, r[:1]]); M.add('cabin', 'cockpit', 'tub', cap(np.concatenate([r * [.985, 1] + [0, -.04], np.full((len(r), 1), Z(s))], 1), (0, 0, f)))
    w = np.array([body.half_at(y0 + .1, s) for s in st]) - .16; M.add('cabin', 'cockpit', 'tub', orient(Patch('floor', np.stack([np.stack([w * g, np.full(24, y0), Z(st)], -1) for g in (-1, 1)])), (0, 1, 0)))
    x, y, s = crew_at[0]; q = np.linspace(-1, 1, 21); dy, ds = -.30, -1.18; rows = lambda t, cut: orient(Patch('shield', np.array([np.stack([q * (w - cut), y + dy + h - .10 * q ** 4, Z(s + ds + e + .16 * q ** 2)], -1) for h, e, w in ((h, e, min(x + .62, body.half_at(y + dy + h, s + ds + e) - .12)) for h, e in t)])), (0, 1, .1) if not cut else (0, 0, 1))
    M.add('cabin', 'cockpit', 'crew', rows(((-.13, -.30), (0, -.18), (.012, .02), (-.02, .17), (-.05, .18)), 0)); M.add('cabin', 'panel', 'crew', rows(((-.05, .12), (-.52, .05)), .04))      # coaming over a lit panel
    M.add('cabin', 'panel', 'crew', box((0, y - .66, Z(s - .52)), (.40, .10, 1.0), .12)); M.add('cabin', 'cockpit', 'crew', box((0, y - .86, Z(s - .45)), (.44, .40, 1.2)))
    for x, y, s in crew_at: crew(M, x, y, Z(s), -np.sign(x)); M.add('cabin', 'black', 'crew', tube([[x, y - .52, Z(s - .60)], [x, y - .46, Z(s - .50)], [x + .11, y - .42, Z(s - .48)], [x + .15, y - .33, Z(s - .48)]], .014, 6)); M.add('cabin', 'black', 'crew', tube([[x, y - .46, Z(s - .50)], [x - .11, y - .42, Z(s - .48)], [x - .15, y - .33, Z(s - .48)]], .014, 6))
    return t


def side_panes(M, t, polys, zc, seal=.012, part='canopy'):
    """Windows cut into both sides of a cabin along straight lines of the side view: polys = convex outlines [(station, height), ...], clockwise or not. Returns the skin without them."""
    for poly in polys:
        q = np.array(poly, float); c = q.mean(0); nxt = np.roll(q, -1, 0)
        for sg in (1, -1):
            fs = [lambda l, V: V[:, 0] * sg - .12]
            for a, b in zip(q, nxt): n = np.array([-(b - a)[1], (b - a)[0]]); n *= np.sign(n @ (c - a)) / np.linalg.norm(n); fs.append(lambda l, V, a=a, n=n: (V[:, 2] + zc - a[0]) * n[0] + (V[:, 1] - a[1]) * n[1])
            g, t = cut_convex(t, fs); M.add(part, 'rail', 'rail', walls(g, seal * 2, -1)); M.add(part, 'glass', 'glass', plain(g.V - g.N * seal * .5, g.F, g.N))
    return t


def wing_fillet(name, foil, body, side, rw, rb, c0=0., c1=1., n=60, k=9, w=(-.2, .5)):
    """the fairing between a wing's upper (+1) or lower (-1) skin and the wall of a body, tangent to both"""
    rows = []; W = np.linspace(*w, 900); span = np.linalg.norm(foil.t - foil.r)
    for c in c0 + (c1 - c0) * (1 - np.cos(np.linspace(0, PI, n))) * .5:
        p = foil.point(W, np.full_like(W, c), side); s = float(p[0, 2] + body.zc); f = p[:, 0] - body.x_side(p[:, 1], s); j = np.where((f[:-1] <= 0) & (f[1:] > 0))[0]
        if not len(j): continue
        w0 = W[j[-1]]; C = foil.point(np.array(w0), np.array(c), side); B = foil.point(np.array(w0 + rw(c) / span), np.array(c), side); y = C[1] + side * rb(c); A = np.array([float(body.x_side(np.array(y), s)), y, C[2]]); t = np.linspace(0, 1, k)[:, None]; rows.append((1 - t) ** 2 * A + 2 * t * (1 - t) * C + t ** 2 * B)
    p = Patch(name, np.array(rows)); p.loc = np.stack([p.P[..., 2] + body.zc, p.P[..., 0], p.P[..., 1]], -1); return orient(p, (.5, side, 0))


def blade(R, chord, twist, thick, n=30, m=16, r0=.0):
    """one propeller blade along +y, hub at the origin, axis z: chord(r), twist(r) in degrees from the disc plane, thick(r) share of chord"""
    rr = np.linspace(r0, 1, n) ** .9 * R; u = (1 - np.cos(np.linspace(0, PI, m))) * .5; out = []
    for sd in (1, -1):
        rows = []
        for r in rr: c, a, t = chord(r / R), twist(r / R) * D2R, thick(r / R); x = (u - .35) * c; h = naca4(u, t) * c * sd + .03 * c * 4 * u * (1 - u); rows.append(np.stack([-(x * math.cos(a) + h * math.sin(a)), np.full(m, r), x * math.sin(a) - h * math.cos(a)], -1))
        out.append(np.array(rows))
    return out


def propeller(M, part, c, R, blades, chord, twist, thick, mat='black', tip='yellow', tip_at=.93):
    for b in range(blades):
        a = 2 * PI * b / blades; rot = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1.]])
        for i, g in enumerate(blade(R, chord, twist, thick)):
            P = g @ rot.T + np.asarray(c); k = int(np.searchsorted(np.linspace(0, 1, len(P)) ** .9, tip_at)); f = rot @ np.array([0, 0, (-1, 1)[i]])
            for q, m in ((P[:k + 1], mat), (P[k:], tip)): M.add(part, m, 'prop', orient(Patch('b', q), f))
