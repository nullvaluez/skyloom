"""The sleigh, its load and the lines to the team. Metres; x right, y up, f forward; runners stand on y = 0, origin under the seat.
Bones: 0 the sleigh itself, 1 head, 2 tip of the hat, 3 scarf in the wind, 4 5 right arm, 6 7 left arm, 8 lanterns, 9 lines to the team (T = deer behind, deer before, share)."""
import numpy as np
from forms import A, Field, Set, ball, facing, grid, noise, spline, ss, tube, unit

RED, DEEP, GOLD, BRASS, GREEN, LEATHER = A(.250, .009, .012), A(.095, .006, .009), A(1.0, .56, .15), A(.86, .48, .13), A(.018, .062, .034), A(.060, .024, .013)
ROWS = [2.95, 5.50, 8.05, 10.60, 13.15]; SIDE = .64
TEAM = [(x, f) for f in ROWS[:4] for x in (-SIDE, SIDE)] + [(0., ROWS[4])]

STRIP = [(1.06, 1.05), (1.13, .975), (1.24, 1.00), (1.295, 1.12), (1.22, 1.245), (1.06, 1.255), (.94, 1.12), (.865, .90), (.77, .66), (.60, .49), (.32, .415), (-.05, .400), (-.45, .405), (-.76, .455), (-.95, .62), (-1.04, .88), (-1.09, 1.14), (-1.17, 1.36), (-1.31, 1.455), (-1.42, 1.375), (-1.375, 1.275)]
RAIL = [(1.06, 1.255), (.93, 1.185), (.76, 1.035), (.54, .895), (.26, .825), (-.05, .820), (-.36, .885), (-.64, 1.010), (-.87, 1.165), (-1.03, 1.300), (-1.17, 1.360)]


def shell(S):
    st = spline(STRIP, 51); n = len(st); w = np.interp(st[:, 1], [.40, .60, 1.0, 1.45], [.40, .455, .53, .60]); v = np.linspace(-1, 1, 6); crown = .030 * (1 - v ** 2)
    P = np.stack([np.outer(w, v), np.repeat(st[:, 1:], 6, 1), np.repeat(st[:, :1], 6, 1)], -1); d = np.gradient(st, axis=0); nrm = unit(np.stack([d[:, 0], -d[:, 1]], 1)); P[..., 1] -= crown * nrm[:, :1] * -1 * 0 + 0; P[..., 1] += crown * nrm[:, :1]; P[..., 2] += crown * nrm[:, 1:]
    m = grid(P, .030); c = np.tile(RED, (len(m[0]), 1)); S.add(m, c, .30, ao=ao_box(m[0], m[1]))
    # the sides, from the edge of that sheet up to the rail, bulging outward
    lo = spline([p for p in STRIP[5:18]], 33); hi = spline(RAIL, 33); wl = np.interp(lo[:, 1], [.40, .60, 1.0, 1.45], [.40, .455, .53, .60]); v = np.linspace(0, 1, 7); side = np.empty((33, 7, 3))
    for j, t in enumerate(v): side[:, j, 2], side[:, j, 1] = (lo * (1 - t) + hi * t).T; side[:, j, 0] = wl + (.585 - wl) * np.sin(t * np.pi / 2) + .055 * np.sin(t * np.pi) * ss(0, .25, np.hypot(*(hi - lo).T))
    for s in (1, -1): m = grid(side * A(s, 1, 1), .030); S.add(m, RED, .30, ao=ao_box(m[0], m[1]))
    rail3 = np.stack([side[:, -1, 0], hi[:, 1], hi[:, 0]], 1); edge = np.stack([w, st[:, 1], st[:, 0]], 1)
    for s in (1, -1): S.add(tube(rail3 * A(s, 1, 1), .027, 5), GOLD, .26, 1.); S.add(tube(edge * A(s, 1, 1) + A(s * .004, 0, 0), .018, 4), GOLD, .28, 1.)
    for i in (0, -1): S.add(tube(np.stack([np.linspace(-w[i], w[i], 3), np.full(3, st[i, 1]), np.full(3, st[i, 0])], 1), .021, 6), GOLD, .26, 1.)
    return side


def ao_box(P, N):
    """darker inside, below the rail and under the floor"""
    inside = (np.abs(P[:, 0]) < .60) & (P[:, 1] > .39) & (P[:, 1] < 1.2) & (P[:, 2] > -1.1) & (P[:, 2] < 1.0); inward = np.where(np.abs(N[:, 0]) > .5, -N[:, 0] * np.sign(P[:, 0]), N[:, 1]); o = np.where(inside & (inward > .3), np.interp(P[:, 1], [.4, .7, 1.1], [.25, .5, .95]), 1.); return np.where(N[:, 1] < -.6, .45, o)


def carve(S, side):
    """gold leafwork on both sides: scrolls that roll out of one long wave, lying on the bulge of the panel"""
    Q = side.reshape(-1, 3)
    def on(K, lift=.017):
        K = np.asarray(K, float); d2 = ((K[:, None, :] - Q[None][:, :, [2, 1]]) ** 2).sum(-1); i = np.argsort(d2, 1)[:, :4]; w = 1 / (np.take_along_axis(d2, i, 1) + 1e-5); return np.stack([(Q[i, 0] * w).sum(1) / w.sum(1) + lift, K[:, 1], K[:, 0]], 1)
    def roll(c, r, turns, a0, n=17): t = np.linspace(0, 1, n); a = a0 + turns * 2 * np.pi * t; q = r * (1 - t) ** .8 + .010; return np.stack([c[0] + q * np.cos(a), c[1] + q * np.sin(a)], 1)
    wave = spline([(.70, .84), (.52, .70), (.30, .60), (.05, .60), (-.20, .68), (-.44, .74), (-.68, .76), (-.90, .92), (-1.02, 1.14)], 27); L = [(wave, .0170)]
    for c, r, turns, a0 in [((.42, .755), .085, 1.55, -2.3), ((.10, .715), .078, -1.55, -1.4), ((-.14, .560), .066, 1.5, 1.4), ((-.40, .880), .082, -1.5, -1.5), ((-.60, .620), .080, 1.55, 1.6), ((-.82, 1.060), .080, -1.5, -1.0), ((.62, .930), .056, 1.4, -2.0), ((-.86, .690), .055, 1.4, 1.2)]: L.append((roll(c, r, turns, a0), .0145))
    for s in (1, -1):
        for K, r in L: P = on(K); n = len(P); S.add(tube(P * A(s, 1, 1), r * np.interp(np.linspace(0, 1, n), [0, .15, .8, 1], [.45, 1.1, .85, .7]), 4, flat=(1, .9)), GOLD, .27, 1.)
        for f, y, a, l in [(.36, .655, .5, .085), (.22, .560, -.6, .080), (.02, .665, 1.9, .080), (-.28, .770, 1.0, .080), (-.30, .640, -2.2, .075), (-.52, .705, -1.9, .080), (-.56, .830, 1.6, .085), (-.74, .860, 2.0, .085), (-.95, .960, 2.6, .075), (.60, .720, -.4, .070), (.52, .830, .9, .070), (-.72, .70, -2.4, .070)]:
            l *= 1.35; t = np.linspace(0, 1, 5); K = np.stack([f + l * t * np.cos(a + .7 * t), y + l * t * np.sin(a + .7 * t)], 1); S.add(tube(on(K) * A(s, 1, 1), .026 * np.sin(np.pi * np.clip(t * .92 + .06, 0, 1)) + .002, 5, flat=(1, .5)), GOLD, .27, 1.)
        for f, y in [(.78, .985), (.40, .845 - .02), (0, .775), (-.34, .83), (-.66, .965), (-.93, 1.17)]: S.add(ball(on([(f, y)])[0] * A(s, 1, 1), .0175, 6, 4), GOLD, .22, 1.)


def runners(S):
    K = [(-1.52, .235), (-1.44, .115), (-1.24, .030), (-.90, .0), (-.30, .0), (.40, .0), (.86, .018), (1.20, .115), (1.47, .32), (1.62, .60), (1.60, .88), (1.44, 1.05), (1.24, 1.05), (1.13, .92), (1.18, .78), (1.31, .76), (1.37, .85), (1.31, .91)]
    c = spline(K, 50); wide = np.interp(np.linspace(0, 1, 50), [0, .1, .75, 1], [.6, 1, 1, .55])
    for s in (1, -1):
        x = s * np.interp(c[:, 1], [0, .4, 1.1], [.53, .53, .50]); S.add(tube(np.stack([x, c[:, 1] + .030, c[:, 0]], 1), .031 * wide, 5, flat=(.66, 1.)), BRASS, np.interp(c[:, 1], [0, .05], [.16, .33]).repeat(5).tolist() + [.3, .3], 1.)
        for f, lean in ((-.80, -.10), (-.10, .0), (.56, .12)):
            P = spline([(s * .53, .05, f + lean * .2), (s * .50, .16, f + .055), (s * .47, .27, f - .02), (s * .40, .41, f - lean * .6)], 7); S.add(tube(P, .0180, 4), BRASS, .34, 1.)
            for q, r in ((.20, .048), (.31, .036)): a = np.linspace(0, 2 * np.pi, 8, endpoint=False); S.add(tube(np.stack([np.full(8, s * .487), q + r * np.sin(a), f + .02 + r * np.cos(a)], 1), .0100, 4, closed=True), BRASS, .34, 1.)
    for f, y in ((-.78, .37), (-.10, .37), (.49, .40)): S.add(tube(np.stack([np.linspace(-.45, .45, 4), np.full(4, y), np.full(4, f)], 1), .020, 6), LEATHER * .8, .6, ao=.5)


def box(size, bevel=.012):
    a = np.array(size) / 2; V, N, T = [], [], []
    for ax in range(3):
        for s in (-1, 1):
            u, v = (ax + 1) % 3, (ax + 2) % 3; o = len(V)
            for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1)): p = np.zeros(3); p[ax], p[u], p[v] = s * a[ax], i * (a[u] - bevel), j * (a[v] - bevel); n = np.zeros(3); n[ax] = 1.6 * s; n[u], n[v] = i * .35, j * .35; V.append(p); N.append(n)
            T += [(o, o + 1, o + 2), (o, o + 2, o + 3)]
    V, N = np.array(V), unit(np.array(N)); face = {}
    for i, p in enumerate(V): face.setdefault(tuple(np.sign(np.round(p, 6))), []).append(i)
    for k, q in face.items():
        if len(q) == 3: T.append(tuple(q))
    K = list(face)
    for i, p in enumerate(K):
        for q in K[i + 1:]:
            if sum(a_ != b_ for a_, b_ in zip(p, q)) == 1:
                ax = [a_ != b_ for a_, b_ in zip(p, q)].index(True); P, R = face[p], face[q]; e = lambda L: sorted((j for j in L if np.argmax(np.abs(N[j])) != ax), key=lambda j: np.argmax(np.abs(N[j]))); a1, b1 = e(P); a2, b2 = e(R); T += [(a1, b1, b2), (a1, b2, a2)]
    T = np.array(T); return V, N, facing(V, N, T)


def turn(ax, a): ax = unit(np.asarray(ax, float)); K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]]); return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K


def parcel(S, at, size, col, rib, yaw, tilt=(0, 0), rough=.38):
    R = turn((0, 1, 0), yaw) @ turn((1, 0, 0), tilt[0]) @ turn((0, 0, 1), tilt[1]); put = lambda m, c, r=rough, mt=0.: S.add((m[0] @ R.T + A(*at), m[1] @ R.T, m[2]), c, r, mt, ao=np.interp((m[0] @ R.T)[:, 1], [-size[1] / 2, size[1] / 2], [.62, 1.])); put(box(size), col); w, h, d = size; e = .006; b = min(size) * .16
    for q in ((b, h + e, d + e), (w + e, h + e, b)): put(box(q, .003), rib, .25, .0)
    for s in (-1, 1):
        a = np.linspace(-2.5, 2.5, 6); L = np.stack([s * b * (.35 + 1.25 * (1 + np.cos(a)) / 2 * 1.3), h / 2 + b * .55 + b * .62 * np.sin(a), b * .25 * np.sin(a)], 1); P = tube(L, b * .46, 4, flat=(1., .30), up=np.stack([-np.cos(a) * s * 0 + s * 0, np.cos(a), np.sin(a) * 0], 1) + 1e-3); put(P, rib, .25)
    put(ball((0, h / 2 + b * .45, 0), b * .36, 5, 4), rib, .25)


PAPER = dict(teal=A(.012, .150, .170), red=A(.42, .016, .020), cream=A(.62, .52, .36), blue=A(.020, .060, .260), green=A(.030, .165, .050), plum=A(.170, .020, .120), snow=A(.62, .64, .66), gold=A(.60, .36, .08))


def load(S):
    # the sack: heavy at the bottom, tied loosely, with folds that run to its mouth
    f = Field(False); f.ball('s', (0, .93, -.70), (.445, .44, .330), .05).ball('s', (.03, 1.20, -.73), (.400, .36, .310), .12).ball('s', (-.20, .84, -.62), (.23, .30, .26), .10).ball('s', (.24, .86, -.64), (.22, .30, .25), .10).cone('s', (.02, 1.42, -.74), (.02, 1.60, -.75), .260, .285, .08)
    def folds(P, d): a = np.arctan2(P[:, 0] - .02, P[:, 2] + .73); up = ss(.95, 1.45, P[:, 1]); return d + (.030 * np.sin(a * 11 + 1.5 * np.sin(P[:, 1] * 5)) * up + .012 * np.sin(a * 23 + P[:, 1] * 9) * up + .026 * (noise(P * 5.5) - .5) * (1 - up)) * 1. + .10 * ss(.050, .0, np.abs(P[:, 1] - 1.40)) * .32
    f.after.append(folds); f.after.append(lambda P, d: np.maximum(d, P[:, 1] - 1.565)); V, N, T = f.mesh((-.62, .38, -1.12), (.62, 1.62, -.22), .017, 1300); BURLAP = A(.330, .215, .110); w = noise(V * [150, 60, 150]); S.add((V, N, T), BURLAP * (.80 + .35 * noise(V * 7) + .10 * w)[:, None], .92, ao=f.ao(V, N, .4))
    a = np.linspace(0, 2 * np.pi, 20, endpoint=False)
    for q in (0, .024): R = np.stack([.02 + .5 * np.sin(a), np.full(20, 1.392 + q), -.735 + .5 * np.cos(a)], 1); C = A(.02, 1.392 + q, -.735); D = unit(R - C); t = np.full(20, .5); [t.__isub__(np.maximum(f(C + D * t[:, None]), -.04) * .8) for _ in range(24)]; S.add(tube(C + D * (t + .008)[:, None], .0150, 4, closed=True), GOLD * .8, .5, .25)
    p = lambda *a, **k: parcel(S, *a, **k)
    p((-.15, 1.66, -.66), (.25, .22, .22), PAPER['teal'], PAPER['gold'], .5, (.15, .22)); p((.17, 1.65, -.62), (.21, .27, .21), PAPER['red'], PAPER['snow'], -.4, (.10, -.16)); p((.02, 1.80, -.80), (.23, .22, .23), PAPER['cream'], PAPER['red'], .9, (-.12, .06)); p((-.20, 1.60, -.92), (.20, .20, .22), PAPER['plum'], PAPER['gold'], .2, (-.35, .30)); p((.23, 1.60, -.90), (.24, .17, .20), PAPER['blue'], PAPER['snow'], 1.2, (-.2, -.28))
    p((-.37, 1.06, -.36), (.20, .26, .20), PAPER['green'], PAPER['red'], .35); p((.40, 1.02, -.36), (.18, .20, .22), PAPER['snow'], PAPER['green'], -.25); p((-.33, .56, .42), (.22, .24, .24), PAPER['blue'], PAPER['gold'], .3); p((.36, .53, .40), (.20, .20, .22), PAPER['gold'], PAPER['red'], -.2)
    # a bear looks out over the rail behind
    b = Field(); g = A(0, 1.76, -1.02); at = lambda x, y, z: g + A(x, y, z); b.ball('b', at(0, -.03, 0), (.075, .095, .070), .02).ball('b', at(0, .115, .005), (.066, .062, .060), .012).ball('b', at(.050, .168, .0), .024, .010).ball('b', at(0, .100, -.058), (.028, .024, .024), .010).cone('b', at(.060, .030, 0), at(.125, .085, -.045), .026, .024, .012); V, N, T = b.mesh((-.17, 1.60, -1.14), (.17, 1.98, -.92), .0085, 440); S.add((V, N, T), A(.250, .135, .058) * (.8 + .4 * noise(V * 40))[:, None], .9, ao=b.ao(V, N, .1))
    for x in (-1, 1): S.add(ball(at(.023 * x, .125, -.054), .0072, 6, 4), A(.01, .008, .007), .1)
    S.add(ball(at(0, .108, -.082), .0085, 6, 4), A(.01, .008, .007), .2); S.add(tube(np.stack([.070 * np.sin(a[::2]), np.full(10, 1.823), -1.02 + .066 * np.cos(a[::2])], 1), .013, 5, closed=True), PAPER['red'], .5)


def seat(S):
    c = Field(False); c.ball('c', (0, .66, -.02), (.47, .085, .30), .03); c.after.append(lambda P, d: np.maximum(np.maximum(np.abs(P[:, 0]) - .455, np.abs(P[:, 2] + .02) - .275), np.abs(P[:, 1] - .655) - .070) * .5 + d * .5); V, N, T = c.mesh((-.52, .54, -.36), (.52, .78, .32), .022, 260); S.add((V, N, T), GREEN, .8, ao=.5)
    u, v = np.meshgrid(np.linspace(-1, 1, 15), np.linspace(0, 1, 8), indexing='ij'); tuft = .5 + .5 * np.cos((u * 3.5 + v * 2) * np.pi) * np.cos((u * 3.5 - v * 2) * np.pi); P = np.stack([u * .47, .70 + v * (.50 + .07 * (1 - u * u)), -.285 - .10 * v + .036 * tuft * np.sqrt(np.clip(1 - np.abs(u) ** 6, 0, 1))], -1); m = grid(P, .02); S.add(m, GREEN * 1.1, .72, ao=np.interp(m[0][:, 1], [.7, 1.2], [.35, .95])); S.add(tube(np.stack([P[:, -1, 0], P[:, -1, 1] + .012, P[:, -1, 2] - .02], 1), .021, 6), GOLD, .27, 1.)


LAMPS = [(.655, 1.36, 1.02), (-.655, 1.36, 1.02), (.665, 1.56, -1.20), (-.665, 1.56, -1.20)]     # the flames, metres


def lanterns(S):
    for x, y, f in LAMPS:
        o = A(x, y, f); s = np.sign(x); foot = A(s * .545, 1.20 if f > 0 else 1.38, f - .06 if f > 0 else f + .05); P = spline([foot, foot + A(s * .06, .10, .02), o + A(-s * .035, .24, 0), o + A(0, .215, 0)], 8); S.add(tube(P, .0130, 4), BRASS, .3, 1.)
        a = np.arange(6) * np.pi / 3; hexa = lambda r, h: np.stack([o[0] + r * np.sin(a), np.full(6, o[1] + h), o[2] + r * np.cos(a)], 1)
        def lathe(prof, **k):
            R = np.stack([hexa(r, h) for r, h in prof]); idx = np.arange(len(prof) * 6).reshape(-1, 6); q = np.stack([idx[:-1], np.roll(idx[:-1], -1, 1), np.roll(idx[1:], -1, 1), idx[1:]], -1).reshape(-1, 4); T = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); V = R.reshape(-1, 3); t = np.gradient(np.array(prof, float), axis=0); nr, nh = t[:, 1], -t[:, 0]; N = unit(np.stack([np.outer(nr, np.sin(a)), np.repeat(nh[:, None], 6, 1), np.outer(nr, np.cos(a))], -1).reshape(-1, 3)); S.add((V, N, facing(V, N, T)), bone=8, **k)
        lathe([(.006, -.118), (.040, -.100), (.066, -.088), (.066, -.070), (.052, -.062)], col=BRASS, rough=.28, metal=1.); lathe([(.074, .070), (.078, .080), (.050, .120), (.020, .150), (.018, .170), (.004, .190)], col=BRASS, rough=.28, metal=1.); lathe([(.050, -.064), (.056, .0), (.052, .072)], col=A(1., .62, .26), rough=.2, kind=4)
        for i in range(6): p = hexa(.058, -.07)[i]; S.add(tube(np.stack([p, p + A(0, .145, 0)]), .0058, 4), BRASS, .3, 1., bone=8)


def lines(S):
    """reins from his hands and the traces of the team; T tells the shader between which two deer a point hangs"""
    out = []
    def line(P, owner, r, col, n=5, sag=.05):
        P, V, O = np.asarray(P, float), [], []
        for i in range(len(P) - 1):
            t = np.linspace(0, 1, n, endpoint=i == len(P) - 2); q = P[i] + (P[i + 1] - P[i]) * t[:, None]; q[:, 1] -= sag * np.linalg.norm(P[i + 1] - P[i]) * 4 * t * (1 - t) * .5; V.append(q); O += [(owner[i], owner[i + 1], k) for k in t]
        m = tube(np.concatenate(V), r, 4); o = np.array(O); k = len(o); full = np.concatenate([np.repeat(o, 4, 0), o[:1], o[-1:]]); out.append(full); S.add(m, col, .55, ao=.95, bone=9, kind=5)
    NONE = 15
    for s, side in ((-1, 0), (1, 1)):
        pts, own = [A(s * .075, 1.055, .47), A(s * .20, 1.335, 1.13)], [NONE, NONE]
        for r in range(4): i = 2 * r + side; x, f = TEAM[i]; pts.append(A(x + s * .02, 1.255, f + .155)); own.append(i)
        pts += [A(s * .16, 1.20, TEAM[8][1] + .155), A(s * .062, 1.135, TEAM[8][1] + 1.13)]; own += [8, 8]; line(pts, own, .0085, LEATHER * 1.4, 5, .035)
    gang = [A(0, .47, .95), A(0, .70, ROWS[0] - .9)] + [A(0, .74, f - .95) for f in ROWS[1:4]] + [A(0, .74, ROWS[4] - .80)]; line(gang, [NONE, NONE, 0, 2, 4, 6], .0125, LEATHER, 4, .02)
    for i, (x, f) in enumerate(TEAM):
        for q in (-1, 1): line([A(x + q * .205, .80, f + .52), A(x + q * .225, .84, f - .10), A(x + q * .185, .80, f - .55), A(0, .74, f - .95 if i < 8 else f - .80)], [i, i, i, i], .0085, LEATHER, 3, .0)
    return out


def build():
    S = Set(); side = shell(S); carve(S, side); runners(S); seat(S); load(S); lanterns(S); at = len(S.q); T = lines(S); return S, at, T


if __name__ == '__main__':
    import sys, time; t = time.time(); S, at, T = build(); m = S.join(); print({k: v.shape for k, v in m.items()}, '%.1f s' % (time.time() - t)); np.savez(sys.argv[1], **m)
