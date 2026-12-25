"""Bodies in the round for jets: height-field decks that meet at a chine, and engine trunks with a rolled lip and a duct. Pure numpy."""
import numpy as np
from airlib import *


def arch(ax, w, base, top, p=2., q=.5):
    """a cambered bar over |x| < w that dives away outside it, ready for smax"""
    r = ax / w; inside = base + (top - base) * np.maximum(1 - np.minimum(r, 1) ** p, 0) ** q; return np.where(r < 1, inside, base - 2.5 * (ax - w))


def sheet(name, fn, edge, rim, zc, s0, s1, ns, nv, sgn, dense=1400, foot=None, counts=(10, 13, 49), span=(.80, 1.24)):
    """A full-width deck sheet y = fn(x, s) between -edge(s) and edge(s): stations x columns, left to right.

    `rim(s)` is the height of its edge (nan: whatever fn gives). Columns follow the crease at `foot(s)`: `counts` columns
    from the centre to span[0]*foot, then a dense band across the crease to span[1]*foot, then the rest to the edge.
    A highlight then runs along mesh lines instead of stepping across them."""
    Z = lambda s: s - zc
    if s0 <= .02:
        n1 = 34; a = 1.2 * (np.linspace(0, 1, n1) ** 1.7); a[0] = .003; st = np.concatenate([a, np.linspace(1.2, s1, ns - n1 + 1)[1:]])
    else: st = np.linspace(s0, s1, ns)
    t = np.sin(np.linspace(-PI / 2, PI / 2, dense)) * .35 + np.linspace(-1, 1, dense) * .65
    S_ = st[:, None]; X = edge(S_) * t[None]; Y = fn(X, np.broadcast_to(S_, X.shape))
    ye = rim(S_); ye = np.where(np.isnan(ye), Y[:, :1], ye); Y[:, :1] = ye; Y[:, -1:] = ye      # the two sheets meet exactly
    xy = np.stack([X, Y], -1)
    if foot is None: rs, arc = resample_rows(xy, nv)
    else:
        rs, arc = [], []
        for i, si in enumerate(st):
            d = np.linalg.norm(np.diff(xy[i], axis=0), axis=-1); a = np.concatenate([[0], np.cumsum(d)]); mid = np.interp(0, xy[i, :, 0], a)
            f = float(foot(np.array(si))); k = [0, span[0] * f, span[1] * f, xy[i, -1, 0]]; ka = [np.interp(v, xy[i, :, 0], a) - mid for v in k]
            half = np.concatenate([[0]] + [np.linspace(ka[j], ka[j + 1], counts[j] + 1)[1:] for j in range(3)])
            q = np.concatenate([-half[:0:-1], half]) + mid
            rs.append(np.stack([np.interp(q, a, xy[i, :, 0]), np.interp(q, a, xy[i, :, 1])], -1)); arc.append(q - mid)
        rs, arc = np.array(rs), np.array(arc); nv = rs.shape[1]
    P = np.stack([rs[..., 0], rs[..., 1], np.repeat(Z(st)[:, None], nv, 1)], -1)
    # normals from the analytic height field, not from the resampled grid
    eps = .004; x, s = P[..., 0], P[..., 2] + zc; lim = edge(s) - 1e-4; xa, xb = np.clip(x - eps, -lim, lim), np.clip(x + eps, -lim, lim); dx = (fn(xb, s) - fn(xa, s)) / np.maximum(xb - xa, 1e-6)
    at = lambda q: fn(np.clip(x, -edge(q) + 1e-4, edge(q) - 1e-4), q); ds = (at(s + eps) - at(np.maximum(s - eps, .001))) / (2 * eps)
    N = np.stack([-dx, np.ones_like(dx), -ds], -1) * sgn; N /= np.linalg.norm(N, axis=-1, keepdims=True)
    p = Patch(name, P, uv=np.stack([s, arc], -1), loc=np.stack([s, x, arc], -1), N=N); p.flip = sgn < 0; return p


def trunk(ring, lip, face, zc, s0, s1, st, rake, m=97, r0=.026):
    """An engine trunk from its intake: outer skin, rolled lip and duct as three patches that share edges and tangents.

    ring(s) -> closed (n, 2) outline at station s; lip(x, y) -> station of the lip there, faded out over `rake` metres;
    face = (x, y, radius, station) of the fan; st = stations aft of s0."""
    Z = lambda s: s - zc; dense = []
    def section(s):
        xy = ring(s); d = np.diff(xy, axis=0); l = np.linalg.norm(d, axis=1); t = np.unwrap(np.arctan2(d[:, 1], d[:, 0]))
        arc = np.concatenate([[0], np.cumsum(l)]); bend = np.concatenate([[0], np.cumsum(l + .30 * np.abs(np.diff(t, prepend=t[0])))])       # points crowd into the corners
        q = np.interp(np.linspace(0, bend[-1], m), bend, arc); return np.stack([np.interp(q, arc, xy[:, 0]), np.interp(q, arc, xy[:, 1])], -1), q - arc[-1] * .5
    outer, oarc = [], []
    for k in st:
        r, a = section(min(s0 + k, s1)); lead = lip(r[:, 0], r[:, 1]) - s0
        outer.append(np.stack([r[:, 0], r[:, 1], Z(s0 + k + lead * (1 - sstep(0, rake, k)))], -1)); oarc.append(a)
    P = np.array(outer); keep = P[:, :, 2].mean(1) <= Z(s1) + 1e-6; P, oarc = P[keep], np.array(oarc)[keep]; P[-1, :, 2] = Z(s1)
    S = P[..., 2] + zc; out = Patch('trunk', P, uv=np.stack([S, oarc], -1), loc=np.stack([S, P[..., 0], P[..., 1]], -1), closed_v=True)
    base = P[0]; cen = np.array([base[:, 0].mean(), base[:, 1].mean()]); d = base[:, :2] - cen; d /= np.linalg.norm(d, axis=1, keepdims=True); roll = []
    for t in np.linspace(0, PI, 9): roll.append(np.concatenate([base[:, :2] - d * (r0 * (1 - np.cos(t))), (base[:, 2] - r0 * np.sin(t) * 2.3)[:, None]], 1))
    inner = roll[-1]; ph = np.linspace(-PI / 2, 1.5 * PI, m); fx, fy, fr, fs = face; disc = np.stack([fx + fr * np.cos(ph), fy + fr * np.sin(ph)], -1); rows = []
    for u in np.linspace(0, 1, 26): w = sstep(0, 1, u); rows.append(np.concatenate([inner[:, :2] * (1 - w) + disc * w, (inner[:, 2] * (1 - u) + Z(fs) * u)[:, None]], 1))
    return out, Patch('trunk-lip', np.array(roll), closed_v=True), Patch('duct', np.array(rows), closed_v=True)


class Deck:
    """The blended body of a jet as two height fields over its planform, for aircraft described by tables alone.

    edge, rim_y: half width and height of the chine up to the wing root (XW, SW0..SW1); top, bot: centre lines; back, belly: half widths of
    the bars they carry; hump = (from, height, half width, softness) of canopy and spine; ridges = [(from, x, height, half width, softness)]
    engine crowns and tail booms; blend = stations where the round forebody turns into bars on a plate; shelf(s) narrows the edge aft."""
    def __init__(d, zc, end, edge, rim_y, top, bot, back, belly, wing, hump, ridges=(), blend=(3.8, 6.2), fore=(1.10, 3.0), thick=.055, shelf=lambda s: 0 * s, square=2.6):
        d.zc, d.end, d.edge_x, d.rim_y, d.top_c, d.bot_c, d.back, d.belly, d.hump, d.ridges, d.blend, d.fore, d.thick, d.shelf, d.square = zc, end, edge, rim_y, top, bot, back, belly, hump, ridges, blend, fore, thick, shelf, square; d.XW, d.S0, d.S1 = wing
        d._s = np.linspace(d.S0 * .45, d.S0, 800); d._x = np.maximum.accumulate(edge(d._s))

    def edge(d, s): return np.where(s < d.S0, d.edge_x(np.minimum(s, d.S0)), d.XW - d.shelf(s))
    def rim(d, s): return np.where(s < d.S0, d.rim_y(s), np.nan)

    def plate(d, x, s):
        s0 = np.interp(np.abs(x), d._x, d._s); c = (s - s0) / (d.S1 - s0); return np.where(c <= 0, 0, half64a(c, .06) / .06 * d.thick * (d.S1 - d.S0) * np.where(c >= 1, 0, 1)) + .004 * (1 - sstep(d.S0 - .3, d.S0 + .1, s))

    def up(d, x, s, hump=True):
        x, s = np.broadcast_arrays(np.asarray(x, float), np.asarray(s, float)); ax = np.abs(x); e, ye, yc = d.edge(s), d.rim_y(s), d.top_c(s); t = np.minimum(ax / e, 1); fore = ye + (yc - ye) * np.maximum(1 - t * t, 0) ** d.fore[0]
        y = smax(arch(ax, d.back(s), ye - .30, yc, d.square, .5), ye + d.plate(ax, s), .30)
        for s0, rx, ry, rw, k in d.ridges: y = np.where(s > s0, smax(y, ry(s) - .30 * ((ax - rx(s)) / rw(s)) ** 2, k), y)
        w = sstep(*d.blend, s); y = fore * (1 - w) + y * w; h0, hy, hw, hk = d.hump
        return np.where(s > h0, smax(y, arch(ax, hw(s), yc - .20, hy(s)), hk(s)), y) if hump else y

    def lo(d, x, s):
        x, s = np.broadcast_arrays(np.asarray(x, float), np.asarray(s, float)); ax = np.abs(x); e, ye, yb = d.edge(s), d.rim_y(s), d.bot_c(s); t = np.minimum(ax / e, 1); fore = ye - (ye - yb) * np.maximum(1 - t ** d.fore[1], 0) ** .94
        aft = smin(-arch(ax, d.belly(s), -(ye + .10), -yb, 3., .5), ye - d.plate(ax, s), .18); w = sstep(d.blend[0], d.blend[1] - .6, s); return fore * (1 - w) + aft * w

    def sheets(d, ns=(250, 200), foot_top=None, foot_bot=None, counts=((10, 30, 38), (16, 22, 12)), span=((.70, 1.32), (.80, 1.18))):
        a = sheet('deck-top', d.up, d.edge, d.rim, d.zc, 0, d.end, ns[0], 145, 1, foot=foot_top, counts=counts[0], span=span[0]); b = sheet('deck-bot', d.lo, d.edge, d.rim, d.zc, 0, d.end, ns[1], 85, -1, foot=foot_bot, counts=counts[1], span=span[1]); return a, b
