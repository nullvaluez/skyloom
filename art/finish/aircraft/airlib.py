"""airlib: section-lofted airframe geometry in plain numpy (no bpy here).

Frame: the game's own. x right, y up, z aft (nose -Z), metres. `s` is the station
aft of the nose tip, s = z + L/2.

Every part is a Patch: a rows x cols grid of positions with analytic-quality normals,
a UV map in METRES (so one packer can give the whole airframe a uniform texel density)
and local coordinates the texture painter can address (chord fraction, span, ...).
"""
import numpy as np

PI = np.pi


# ---------------------------------------------------------------- 1-D profiles
def _pchip(x, y, q):
    x = np.asarray(x, float); y = np.asarray(y, float)
    h = np.diff(x); d = np.diff(y) / h
    m = np.zeros_like(y)
    m[1:-1] = np.where(d[:-1] * d[1:] > 0,
                       (3 * (h[:-1] + h[1:])) / ((2 * h[1:] + h[:-1]) / np.where(d[:-1] == 0, 1e-12, d[:-1])
                                                + (h[1:] + 2 * h[:-1]) / np.where(d[1:] == 0, 1e-12, d[1:])), 0)
    m[0], m[-1] = d[0], d[-1]
    i = np.clip(np.searchsorted(x, q, side='right') - 1, 0, len(x) - 2)
    t = (q - x[i]) / h[i]
    t2, t3 = t * t, t * t * t
    return ((2 * t3 - 3 * t2 + 1) * y[i] + (t3 - 2 * t2 + t) * h[i] * m[i]
            + (-2 * t3 + 3 * t2) * y[i + 1] + (t3 - t2) * h[i] * m[i + 1])


class Prof:
    """A smooth 1-D profile: monotone through its table, then faired.

    The fairing (a Gaussian over sigma metres) is what makes reflections run cleanly
    along the hull; it relaxes to zero over `tip` metres at the nose so points stay sharp.
    """
    def __init__(self, xs, ys, sigma=.25, tip=1.0, n=4000):
        a, b = float(xs[0]), float(xs[-1])
        self.x = np.linspace(a, b, n)
        y = _pchip(xs, ys, self.x)
        dx = self.x[1] - self.x[0]
        if sigma > 0:
            w = int(np.ceil(3 * sigma / dx))
            k = np.exp(-.5 * (np.arange(-w, w + 1) * dx / sigma) ** 2); k /= k.sum()
            # odd extension keeps the end slope
            pad = np.concatenate([2 * y[0] - y[w:0:-1], y, 2 * y[-1] - y[-2:-w - 2:-1]])
            f = np.convolve(pad, k, 'valid')
            t = np.clip((self.x - a) / max(tip, 1e-6), 0, 1) if tip > 0 else np.ones(n)
            t = t * t * (3 - 2 * t)
            y = y * (1 - t) + f * t
        self.y = y

    def __call__(self, q):
        return np.interp(q, self.x, self.y)


def smax(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.maximum(a, b) + h * h * k * .25


def smin(a, b, k):
    return -smax(-a, -b, k)


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- aerofoils
# NACA 64A006 half thickness (Abbott & von Doenhoff, Theory of Wing Sections, appendix I),
# scaled to other thicknesses. Straight aft portion, closed here to a 3 mm trailing edge.
_64A_X = np.array([0, .5, .75, 1.25, 2.5, 5, 7.5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100]) / 100
_64A_Y = np.array([0, .485, .585, .739, 1.016, 1.399, 1.684, 1.919, 2.283, 2.557, 2.757, 2.896, 2.977, 2.999, 2.945, 2.825,
                   2.653, 2.438, 2.188, 1.907, 1.602, 1.285, .967, .649, .331, .013]) / 100
_sq = np.sqrt(_64A_X)


def half64a(c, tc):
    """half thickness / chord at chord fraction c for thickness ratio tc (NACA 64A family)."""
    c = np.clip(c, 0, 1)
    u = np.linspace(0, 1, 2001)
    y = _pchip(_sq, _64A_Y, u)
    k = np.exp(-.5 * (np.arange(-40, 41) / 14.) ** 2); k /= k.sum()
    pad = np.concatenate([-y[40:0:-1], y, 2 * y[-1] - y[-2:-42:-1]])
    y = np.convolve(pad, k, 'valid')
    return np.interp(np.sqrt(c), u, y) * (tc / .06)


def naca4(c, tc):
    c = np.clip(c, 0, 1)
    return 5 * tc * (.2969 * np.sqrt(c) - .1260 * c - .3516 * c ** 2 + .2843 * c ** 3 - .1036 * c ** 4)


# ---------------------------------------------------------------- patches
class Patch:
    """P: (n, m, 3) grid. uv in metres (n, m, 2). loc: (n, m, 3) painter coordinates."""
    def __init__(self, name, P, uv=None, loc=None, N=None, mat='skin', flip=False, closed_v=False, island=None, faces=None):
        self.name, self.P, self.mat, self.closed_v = name, np.asarray(P, float), mat, closed_v
        self.island = island or name
        n, m = P.shape[:2]
        self.N = N if N is not None else grid_normals(self.P, closed_v)
        if flip:
            self.N = -self.N
        self.flip = flip
        self.uv = uv if uv is not None else arc_uv(self.P)
        self.loc = loc if loc is not None else np.zeros((n, m, 3))

    def mirrored(self, name):
        P = self.P.copy(); P[..., 0] *= -1
        N = self.N.copy(); N[..., 0] *= -1
        q = Patch(name, P, self.uv.copy(), self.loc.copy(), N, self.mat, False, self.closed_v)
        q.flip = not self.flip
        q.loc = q.loc.copy(); q.mirror = True
        return q


def rows_of(p, a, b):
    """some rows of a patch on their own, normals and texels kept"""
    q = Patch(p.name, p.P[a:b], p.uv[a:b], p.loc[a:b], p.N[a:b], closed_v=p.closed_v); q.flip = p.flip; return q


def grid_normals(P, closed_v=False):
    du = np.gradient(P, axis=0)
    if closed_v:
        body = P[:, :-1]
        dv = (np.roll(body, -1, 1) - np.roll(body, 1, 1)) * .5
        dv = np.concatenate([dv, dv[:, :1]], 1)
        # the closing column repeats the first
        du = np.concatenate([du[:, :-1], du[:, :1]], 1)
    else:
        dv = np.gradient(P, axis=1)
    N = np.cross(du, dv)
    L = np.linalg.norm(N, axis=-1, keepdims=True)
    bad = L[..., 0] < 1e-12
    if bad.any():
        # collapsed rows (a tip): borrow the neighbouring row
        for i in np.unique(np.where(bad)[0]):
            j = i + 1 if i + 1 < P.shape[0] and not bad[min(i + 1, P.shape[0] - 1)].all() else i - 1
            N[i] = N[j]; L[i] = L[j]
    return N / np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-12)


def arc_uv(P):
    """U along rows' mean arc length, V along columns' own arc length (metres)."""
    n, m = P.shape[:2]
    du = np.linalg.norm(np.diff(P, axis=0), axis=-1).mean(1)
    U = np.concatenate([[0], np.cumsum(du)])
    dv = np.linalg.norm(np.diff(P, axis=1), axis=-1)
    V = np.concatenate([np.zeros((n, 1)), np.cumsum(dv, 1)], 1)
    V = V - V[:, -1:] * .5
    return np.stack([np.repeat(U[:, None], m, 1), V], -1)


def resample_rows(xy, m, bias=None):
    """Each row of a dense section polyline (n, k, d) resampled to m points by arc length."""
    n, k = xy.shape[:2]
    out = np.empty((n, m, xy.shape[2])); arc = np.empty((n, m))
    for i in range(n):
        d = np.linalg.norm(np.diff(xy[i], axis=0), axis=-1)
        a = np.concatenate([[0], np.cumsum(d)])
        q = np.linspace(0, 1, m) if bias is None else bias
        q = q * a[-1]
        for c in range(xy.shape[2]):
            out[i, :, c] = np.interp(q, a, xy[i, :, c])
        arc[i] = q - a[-1] * .5
    return out, arc


def superellipse(phi, a, b, n):
    c, s = np.cos(phi), np.sin(phi)
    return a * np.sign(c) * np.abs(c) ** (2 / n), b * np.sign(s) * np.abs(s) ** (2 / n)


def tube(path, radii, sides=12, name='tube', mat='metal', cap=True):
    """A swept round section along a polyline (struts, probes, hoses)."""
    path = np.asarray(path, float); radii = np.broadcast_to(np.asarray(radii, float), (len(path),))
    keep = np.concatenate([[True], np.linalg.norm(np.diff(path, axis=0), axis=1) > 1e-6]); path, radii = path[keep], radii[keep]
    T = np.gradient(path, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
    up = np.array([0, 1, 0.]) if abs(T[0, 1]) < .9 else np.array([1, 0, 0.])
    a = np.linspace(0, 2 * PI, sides + 1)
    rows = []; e1 = np.cross(up, T[0])
    for p, t, r in zip(path, T, radii):                   # the frame is carried along, so a bend never turns it over
        e1 = e1 - t * np.dot(e1, t); e1 /= np.linalg.norm(e1); e2 = np.cross(t, e1)
        rows.append(p + r * (np.cos(a)[:, None] * e1 - np.sin(a)[:, None] * e2))      # wound so that the outside faces out
    P = np.array(rows)
    if cap:
        P = np.concatenate([np.repeat(path[:1][:, None], sides + 1, 1), P, np.repeat(path[-1:][:, None], sides + 1, 1)])
    return Patch(name, P, mat=mat, closed_v=True)


def lathe(profile, centre, axis='z', sides=48, name='lathe', mat='metal', a0=0, a1=2 * PI, flip=False):
    """profile: [(t, r)] along +axis from centre."""
    a = np.linspace(a0, a1, sides + 1)
    t = np.array([p[0] for p in profile]); r = np.array([p[1] for p in profile])
    cx, cy, cz = centre
    if axis == 'z':
        P = np.stack([cx + r[:, None] * np.cos(a), cy + r[:, None] * np.sin(a), np.repeat((cz + t)[:, None], len(a), 1)], -1)
    elif axis == 'x':
        P = np.stack([np.repeat((cx + t)[:, None], len(a), 1), cy + r[:, None] * np.cos(a), cz + r[:, None] * np.sin(a)], -1)
    else:
        P = np.stack([cx + r[:, None] * np.sin(a), np.repeat((cy + t)[:, None], len(a), 1), cz + r[:, None] * np.cos(a)], -1)
    return Patch(name, P, mat=mat, closed_v=abs(a1 - a0 - 2 * PI) < 1e-6, flip=flip)


# ---------------------------------------------------------------- lifting surfaces
class Foil:
    """A lifting surface: root/tip frames, straight tapered, any aerofoil, real hinge gaps.

    root, tip: leading-edge points (x, y, z); rc, tc_: chords; span direction is root -> tip.
    `up` is the thickness direction. Sections are cut along the chord (streamwise, +z).
    """
    def __init__(self, root, tip, root_chord, tip_chord, t_root, t_tip, up, half=half64a, te=.004, chord_dir=(0, 0, 1), camber=0., crop=None):
        self.r, self.t = np.asarray(root, float), np.asarray(tip, float)
        self.cr, self.ct, self.tr, self.tt = root_chord, tip_chord, t_root, t_tip
        self.up = np.asarray(up, float) / np.linalg.norm(up)
        self.cd = np.asarray(chord_dir, float) / np.linalg.norm(chord_dir)
        self.half, self.te, self.camber = half, te, camber
        self.crop = crop                          # (span fraction where the tip starts to curve, share of tip chord it takes)

    def shift(self, w):
        """the leading edge curls back over the last few percent of span: a cropped, rounded tip"""
        if self.crop is None: return np.zeros_like(np.asarray(w, float))
        w1, a = self.crop
        u = np.clip((np.asarray(w, float) - w1) / (1 - w1), 0, 1)
        return a * self.ct * (1 - np.sqrt(1 - u * u))

    def chord(self, w):
        return self.cr + (self.ct - self.cr) * w - self.shift(w)

    def le(self, w):
        w = np.asarray(w, float)
        return self.r + (self.t - self.r) * w[..., None] + self.shift(w)[..., None] * self.cd

    def point(self, w, c, side):
        """w span fraction, c chord fraction, side +1 upper / -1 lower (arrays broadcast)."""
        w, c, side = np.broadcast_arrays(np.asarray(w, float), np.asarray(c, float), np.asarray(side, float))
        ch = self.chord(w); tc = self.tr + (self.tt - self.tr) * w
        h = np.empty_like(ch)
        # half thickness is linear in tc for the 64A table
        h = self.half(c, .06) * (tc / .06) * ch
        h = np.maximum(h, self.te * .5 * np.clip(c * 8, 0, 1))
        cam = self.camber * 4 * c * (1 - c) * ch
        return self.le(w) + (c * ch)[..., None] * self.cd + (side * h + cam)[..., None] * self.up

    def panel(self, name, w0, w1, c0, c1, nw=12, nc=14, nose=True, mat='skin', shrink=0.0, hinge=None):
        """A closed segment of the surface between span and chord fractions.

        A cut leading face is rounded (a control surface's nose), a cut trailing face is a
        flat spar face, both ends are capped. Returns upper+lower as one wrapped patch.
        c0/c1 may be callables of w (hinge lines that are not constant-percent).
        """
        W = np.linspace(w0, w1, nw)
        C0 = c0 if callable(c0) else (lambda w: np.full_like(w, c0))
        C1 = c1 if callable(c1) else (lambda w: np.full_like(w, c1))
        u = (1 - np.cos(np.linspace(0, PI, nc))) * .5
        rows, locs = [], []
        for w in W:
            a, b = float(C0(np.array([w]))[0]), float(C1(np.array([w]))[0])
            # upper, TE -> LE
            cu = a + (b - a) * u[::-1]
            up = self.point(w, cu, 1); lo = self.point(w, cu[::-1], -1)
            loop = [up]
            lc = [np.stack([cu, np.full(nc, w), np.ones(nc)], -1)]
            if a > 1e-4 and nose:
                # rounded nose between upper and lower at c = a
                p, q = up[-1], lo[0]; mid = (p + q) * .5; r = np.linalg.norm(p - q) * .5
                th = np.linspace(0, PI, 8)[1:-1]
                arc = mid + r * (np.cos(th)[:, None] * (p - q) / max(2 * r, 1e-9)) - .75 * r * np.sin(th)[:, None] * self.cd
                loop.append(arc); lc.append(np.stack([np.full(6, a), np.full(6, w), np.cos(th)], -1))
            loop.append(lo); lc.append(np.stack([cu[::-1], np.full(nc, w), -np.ones(nc)], -1))
            loop = np.concatenate(loop); lc = np.concatenate(lc)
            loop = np.concatenate([loop, loop[:1]]); lc = np.concatenate([lc, lc[:1]])
            rows.append(loop); locs.append(lc)
        P, loc = np.array(rows), np.array(locs)
        # planform UV: x along the chord, y along the span; lower side mirrored by the packer
        ch = self.chord(loc[..., 1])
        spanm = np.linalg.norm((self.t - self.r) - np.dot(self.t - self.r, self.cd) * self.cd)
        zle = (self.le(loc[..., 1]) @ self.cd)
        uv = np.stack([zle + loc[..., 0] * ch, loc[..., 1] * spanm], -1)
        n = Patch(name, P, uv=uv, loc=loc, mat=mat, closed_v=True)
        n.foil = True
        return n


def fillet(name, foil, side_sign, deck_y, r_wing, r_deck, c0=.004, c1=.999, n=60, k=7, x_of=None, mat='skin'):
    """Tangent-continuous root fairing between a Foil and a height-field deck y = deck_y(x, s).

    For each chord station: C is where the foil's ruling meets the deck, B lies r_wing up the
    ruling, A lies r_deck out along the deck. A quadratic Bezier A-C-B is tangent to both.
    """
    u = (1 - np.cos(np.linspace(0, PI, n))) * .5
    c = c0 + (c1 - c0) * u
    ruling = foil.t - foil.r
    rows = []
    for ci in c:
        # walk the ruling to the deck
        w = np.linspace(-.25, .6, 700)
        p = foil.point(w, np.full_like(w, ci), side_sign)
        d = p[:, 1] - deck_y(p[:, 0], p[:, 2])
        j = np.where((d[:-1] <= 0) & (d[1:] > 0))[0]
        if len(j) == 0:
            rows.append(None); continue
        j = j[-1]; f = -d[j] / (d[j + 1] - d[j]); wc = w[j] + f * (w[j + 1] - w[j])
        rw = r_wing(ci) if callable(r_wing) else r_wing
        rd = r_deck(ci) if callable(r_deck) else r_deck
        C = foil.point(np.array(wc), np.array(ci), side_sign)
        B = foil.point(np.array(wc + rw / np.linalg.norm(ruling)), np.array(ci), side_sign)
        # outward along the deck, square to the surface's planform normal
        nrm = side_sign * foil.up * np.array([1, 0, 1.]); nrm /= np.linalg.norm(nrm)
        # follow the nose round so the fairing wraps the leading edge
        e = 1e-3
        t1 = foil.point(np.array(wc), np.array(min(ci + e, 1)), side_sign) - foil.point(np.array(wc), np.array(max(ci - e, 0)), side_sign)
        t1 = t1 * np.array([1, 0, 1.]); t1 /= max(np.linalg.norm(t1), 1e-9)
        out = np.array([t1[2], 0, -t1[0]]); out *= np.sign(np.dot(out, nrm)) or 1
        A = C + rd * out; A[1] = deck_y(np.array([A[0]]), np.array([A[2]]))[0]
        t = np.linspace(0, 1, k)[:, None]
        rows.append((1 - t) ** 2 * A + 2 * t * (1 - t) * C + t ** 2 * B)
    rows = [r for r in rows if r is not None]
    P = np.array(rows)
    return Patch(name, P, mat=mat)
