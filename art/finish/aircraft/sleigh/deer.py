"""One reindeer (Rangifer tarandus), 1.17 m at the shoulder, standing: deep chest and hump, tucked belly, a white mane under a neck carried low, long blunt face, broad cloven hooves.
x right, y up, f forward. Bones as in gallop.py."""
import numpy as np
from forms import A, Field, Set, ball, grid, noise, spline, ss, tube, unit, weights

BONES = ['pelvis', 'loin', 'chest', 'neck1', 'neck2', 'head', 'tail'] + [f'{l}{s}' for l in ('hum', 'rad', 'can', 'pas', 'fem', 'tib', 'met', 'toe') for s in 'RL']
POLL, AXIS, TOP = A(0, 1.300, .905), A(0, -.500, .866), A(0, .866, .500)
hd = lambda x, s, h: POLL + A(1, 0, 0) * x + AXIS * s + TOP * h


def body():
    d = Field()
    # trunk
    d.ball('chest', (0, .910, .22), (.202, .272, .40), .05).ball('chest', (0, 1.000, .36), (.112, .205, .27), .08).ball('chest', (0, .775, .47), (.105, .13, .16), .07)
    d.ball('loin', (0, .895, -.12), (.192, .218, .34), .08).ball('loin', (0, 1.035, -.12), (.095, .095, .36), .07)
    d.ball('pelvis', (0, .985, -.46), (.156, .176, .24), .08).ball('pelvis', (0, 1.065, -.42), (.090, .080, .20), .06)
    # shoulder and upper arm
    d.cone('humR', (.100, 1.10, .35), (.142, .82, .50), .070, .082, .045, .72).cone('humR', (.118, .99, .31), (.148, .69, .345), .086, .054, .04, .72).cone('humR', (.150, .80, .515), (.150, .67, .37), .066, .050, .035)
    d.cone('radR', (.149, .685, .352), (.139, .42, .395), .056, .0300, .03).ball('radR', (.150, .605, .372), (.038, .10, .052), .025).ball('radR', (.137, .386, .402), (.031, .046, .034), .018)
    d.cone('canR', (.136, .365, .400), (.132, .165, .396), .0245, .0225, .015, .9).cone('canR', (.136, .365, .376), (.132, .165, .370), .0150, .0145, .012).ball('canR', (.131, .140, .392), (.031, .034, .036), .015)
    d.cone('pasR', (.131, .135, .395), (.131, .062, .438), .0255, .0265, .015)
    # haunch
    d.cone('femR', (.098, .97, -.45), (.160, .705, -.285), .122, .072, .05, .74).cone('femR', (.102, .95, -.575), (.134, .665, -.505), .092, .052, .045, .66).ball('femR', (.130, .83, -.42), (.066, .17, .155), .045)
    d.cone('tibR', (.156, .695, -.292), (.130, .505, -.588), .066, .0330, .035, .76).cone('tibR', (.143, .665, -.42), (.130, .525, -.600), .050, .020, .03, .8).cone('tibR', (.133, .63, -.555), (.128, .507, -.652), .016, .017, .02)
    d.ball('metR', (.128, .472, -.622), (.030, .048, .041), .018).cone('metR', (.128, .505, -.652), (.128, .455, -.640), .018, .017, .015).cone('metR', (.128, .455, -.614), (.126, .165, -.566), .0275, .0235, .015, .9).cone('metR', (.128, .460, -.643), (.126, .165, -.592), .0155, .0150, .012).ball('metR', (.126, .140, -.568), (.031, .034, .036), .015)
    d.cone('toeR', (.126, .135, -.565), (.126, .062, -.522), .0255, .0265, .015)
    # neck, mane, head
    d.cone('neck1', (0, 1.00, .46), (0, 1.115, .69), .180, .132, .07, .70).cone('neck2', (0, 1.115, .69), (0, 1.268, .895), .132, .092, .05, .74)
    d.cone('neck1', (0, .835, .575), (0, .985, .775), .108, .088, .07, .60).cone('neck2', (0, .985, .775), (0, 1.150, .915), .088, .050, .06, .60)
    at = lambda b, x, s, h, r, k, turn=.5236: d.ball(b, hd(x, s, h), r, k, turn, 0)                 # turned so that the long side lies along the face
    d.cone('head', hd(0, .02, .0), hd(0, .15, .004), .083, .073, .04, .82).cone('head', hd(0, .15, .002), hd(0, .355, -.004), .068, .046, .03, .86)
    d.ball('head', hd(0, .372, -.006), (.045, .046, .046), .025).cone('head', hd(0, .08, -.052), hd(0, .345, -.040), .046, .026, .025, .74)
    at('head', .040, .095, -.045, (.026, .055, .068), .025); at('head', .047, .148, .034, (.023, .019, .036), .018)
    d.cone('head', hd(.036, .050, .055), hd(.044, .030, .100), .023, .0195, .015)
    d.ball('head', hd(.066, .172, .012), .018, .010, cut=True).ball('head', hd(.024, .408, .006), (.0095, .008, .011), .008, cut=True)
    d.cone('tail', (0, 1.055, -.665), (0, .955, -.745), .040, .034, .03, .8)
    hoofs(d); return d


def hoofs(d):
    for bone, x, f in (('pasR', .131, .438), ('toeR', .126, -.522)):
        for s in (-1, 1): d.cone(bone, (x + s * .019, .050, f + .012), (x + s * .026, .021, f + .078), .0265, .0165, .006).cone(bone, (x + s * .017, .098, f - .058), (x + s * .021, .074, f - .078), .010, .008, .008)
    cut = lambda P, v: np.where((P[:, 1] < .06), np.maximum(v, .004 - P[:, 1]), v); d.after.append(cut)


# colours of the coat, linear
BACK, FLANK, PALE, MANE, FACE, LEG, SOCK, HORN, HOOF = A(.115, .072, .043), A(.205, .135, .084), A(.43, .36, .28), A(.60, .55, .48), A(.105, .064, .040), A(.105, .068, .046), A(.50, .45, .39), A(.30, .215, .135), A(.030, .026, .024)
RED, GOLD, HIDE = A(.270, .012, .016), A(1.0, .56, .15), A(.080, .030, .016)


def coat(P):
    x, y, f = np.abs(P[:, 0]), P[:, 1], P[:, 2]; n = noise(P * 9) - .5; n2 = noise(P * 23 + 5) - .5; mix = lambda a, b, t: a + (b - a) * np.asarray(t)[..., None]
    c = mix(np.tile(FLANK, (len(P), 1)), BACK, ss(.98, 1.14, y + .10 * n) * (f < .9)); belly = ss(.80, .70, y + .05 * n + .02 * n2) * ss(-.62, -.40, f) * ss(.62, .40, f); c = mix(c, PALE, .85 * belly)
    band = ss(.060, .0, np.abs(y - .845 - .10 * (f + .1) ** 2 + .05 * n)) * ss(-.40, -.2, f) * ss(.34, .14, f); c = mix(c, PALE, .55 * band)                                                              # the light stripe along the flank
    along = (f - .46) / .45; low = 1.0 + .30 * along; mane = ss(.10, -.07, y - low + .09 * n) * ss(.40, .60, f + .10 * (1 - y)) * ss(.62, .74, y); neck = ss(.50, .68, f); c = mix(c, mix(np.tile(FLANK, (len(P), 1)), MANE, .55), .7 * neck * (f < 1.02)); c = mix(c, MANE, mane * (f < 1.0))
    s = (P - POLL) @ AXIS; h = (P - POLL) @ TOP; head = ss(-.02, .06, s) * (f > .85); c = mix(c, FACE, head); c = mix(c, MANE, head * ss(-.02, -.07, h) * ss(.22, .10, s)); c = mix(c, PALE, .75 * head * ss(.335, .365, s + .02 * n)); eye = np.linalg.norm(np.stack([x - .062, s - .168, h - .010], 1), axis=1); c = mix(c, PALE, .55 * head * ss(.050, .030, eye)); c = mix(c, A(.02, .014, .012), ss(.0265, .0215, eye) * head)
    rump = ss(.13, .06, np.sqrt((x * .8) ** 2 + (y - .955) ** 2)) * ss(-.60, -.655, f); c = mix(c, MANE, rump); c = mix(c, MANE, ss(-.675, -.70, f) * ss(1.03, 1.0, y))
    leg = ss(.66, .52, y + .06 * n) * (y < .7); c = mix(c, LEG, leg); c = mix(c, SOCK, ss(.215, .165, y + .05 * n) * .9); c = mix(c, HOOF, ss(.074, .064, y)); return c * (1 + .35 * n2)[:, None]


def antler(set_, side, W):
    """one beam that sweeps back, out and round to the front, with brow and bez tines over the face, a point behind and a small palm at the top. (x, back to front, up) from the poll"""
    O = POLL + A(0, .070, .055); S = lambda K, n: spline([O + A(x, y, f) for x, f, y in K], n) * A(side, 1, 1)
    beam = S([(.040, .000, .000), (.085, -.085, .095), (.170, -.215, .245), (.255, -.300, .450), (.300, -.270, .660), (.285, -.130, .830), (.225, .035, .930)], 13); r = np.interp(np.linspace(0, 1, 13), [0, .08, .5, .8, 1], [.0240, .0205, .0175, .0160, .0060])
    tines = [([(.052, -.012, .030), (.056, .090, .060), (.040, .205, .040), (.026, .285, .065)], .0145), ([(.050, .170, .045), (.052, .225, .090), (.060, .255, .140)], .0095),
             ([(.120, -.140, .160), (.150, -.020, .235), (.150, .100, .290), (.135, .185, .365)], .0140), ([(.151, .060, .270), (.175, .140, .280), (.185, .205, .320)], .0095),
             ([(.254, -.299, .445), (.290, -.385, .480), (.315, -.440, .545)], .0120), ([(.298, -.255, .690), (.335, -.300, .785), (.345, -.295, .875)], .0120),
             ([(.294, -.180, .785), (.325, -.185, .885), (.320, -.150, .970)], .0115), ([(.262, -.050, .880), (.280, -.030, .970), (.268, .015, 1.045)], .0110)]
    for P, rad in [(beam, r)] + [(S(k, 5 if len(k) > 3 else 4), q) for k, q in tines]:
        rr = rad if np.ndim(rad) else rad * np.interp(np.linspace(0, 1, len(P)), [0, .25, .7, 1], [1.25, 1.0, .8, .32]); m = tube(P, rr, 6 if np.ndim(rad) else 4); t = noise(m[0] * 40)
        set_.add(m, HORN * (.75 + .5 * t[:, None]) + (A(.62, .55, .44) - HORN) * (ss(.45, .95, m[0][:, 1] - O[1]) * .75)[:, None], .55, bone=W, ao=.95, kind=5)
    palm = np.stack([S([(.298, -.262, .680), (.302, -.190, .770), (.282, -.110, .845)], 4), S([(.318, -.285, .735), (.318, -.190, .845), (.280, -.070, .905)], 4)], 1); set_.add(grid(palm, .014), HORN * 1.25, .55, bone=W, ao=.95, kind=5)


def ruff(set_, field):
    """the mane hangs in tufts: what makes the neck a reindeer's from afar"""
    r = np.random.default_rng(7); names = BONES
    for i in range(24):
        t = r.random(); x = (r.random() * 2 - 1) * (.085 - .035 * t); low = A(0, .845, .600) + (A(0, 1.120, .930) - A(0, .845, .600)) * t; p = field.onto(np.array([low + A(x, -.10 + .9 * abs(x), .02)]), 6, -.012)[0]; long = (.150 - .070 * t) * (.75 + .5 * r.random()); way = unit(A(x * 1.2, -1.0, -.55 + .3 * r.random()))
        P = np.stack([p, p + way * long * .5 + A(0, 0, .010), p + way * long]); m = tube(P, np.array([.032, .020, .003]) * (1.1 - .3 * t), 4); Q = np.tile(p, (len(m[0]), 1)); set_.add(m, MANE * (.72 + .5 * r.random()), .95, weights=both(field, Q), ao=np.interp(m[0][:, 1], [p[1] - long, p[1]], [.8, .55]), kind=1)


def ear(set_, side, W):
    n, m = 5, 8; t = np.linspace(0, 1, n); mid = spline([hd(.062, .030, .040), hd(.115, .0, .072), hd(.175, -.030, .085), hd(.215, -.050, .080)], n); wide = np.interp(t, [0, .2, .5, .8, 1], [.022, .037, .043, .028, .004]); out = unit(np.gradient(mid, axis=0)); face = unit(A(.35, 0, 0) + AXIS * .75 + TOP * .25); face = unit(face - out * (out @ face)[:, None]); across = np.cross(out, face)
    a = np.arange(m) * 2 * np.pi / m; P = mid[:, None] + across[:, None] * (wide[:, None] * np.cos(a))[..., None] + face[:, None] * ((.007 * np.sin(a)) * np.interp(t, [0, 1], [1.4, .5])[:, None] + (np.cos(a) ** 2 - .4) * wide[:, None] * .55)[..., None]
    P = P * A(side, 1, 1); idx = np.arange(n * m).reshape(n, m); q = np.stack([idx[:-1], np.roll(idx[:-1], -1, 1), np.roll(idx[1:], -1, 1), idx[1:]], -1).reshape(-1, 4); T = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); V = P.reshape(-1, 3); N = np.repeat((face * A(side, 1, 1))[:, None], m, 1) * np.sin(a)[None, :, None] + np.repeat((across * A(side, 1, 1))[:, None], m, 1) * np.cos(a)[None, :, None] * .6; N = unit(N.reshape(-1, 3))
    inner = np.tile(np.sin(a) > .3, n); T = T if side > 0 else T[:, ::-1]; set_.add((V, N, T), np.where(inner[:, None], A(.40, .33, .27), BACK * 1.2), .8, bone=W, ao=np.where(inner, .6, .95))


def strap(field, c, axis, start, wide, lift, n=30, thick=.012, arc=None):
    """a band that lies on the coat: rays from c, square to axis, walk in from outside until they meet it"""
    axis = unit(axis); u = unit(start - axis * (start @ axis)); v = np.cross(axis, u); a = np.linspace(0, 2 * np.pi, n, endpoint=False) if arc is None else np.linspace(*arc, n); D = np.cos(a)[:, None] * u + np.sin(a)[:, None] * v; rows = []
    for w in (-.5, .5):
        o = c + axis * w * wide; t = np.full(n, .5)
        for _ in range(28): t = t - np.maximum(field(o + D * t[:, None]), -.05) * .8
        rows.append((o + D * (t + lift)[:, None], D))
    edge = [rows[0][0] - rows[0][1] * (lift + .01), rows[0][0], rows[0][0] + axis * wide * .12 + rows[0][1] * thick * .5, rows[1][0] - axis * wide * .12 + rows[1][1] * thick * .5, rows[1][0], rows[1][0] - rows[1][1] * (lift + .01)]
    P = np.stack(edge, 1); closed = arc is None; m = P.shape[1]; idx = np.arange(n * m).reshape(n, m); up = np.roll(idx, -1, 0) if closed else idx[1:]; lo = idx if closed else idx[:-1]; q = np.stack([lo[:, :-1], up[:, :-1], up[:, 1:], lo[:, 1:]], -1).reshape(-1, 4); T = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); V = P.reshape(-1, 3); side = np.array([-1, -.8, -.25, .25, .8, 1]); N = unit((D[:, None] * (1 - np.abs(side))[None, :, None] + axis * side[None, :, None]).reshape(-1, 3)); from forms import facing
    return (V, N, facing(V, N, T)), (rows[0][0], rows[1][0]), D


def gilt(n):
    """colours of a strap: red leather between two gold edges"""
    g = np.tile([1, 1, 0, 0, 1, 1], n).astype(float); return np.where(g[:, None] > 0, GOLD, RED), np.where(g > 0, .30, .42), g


def harness(set_, field):
    names = BONES; W = lambda P, soft=.03: weights(field(P, bones=True)[1] | {}, names, soft)
    def put(m, *a, **k): Q = field.onto(m[0]); set_.add(m, *a, weights=both(field, Q), **k)
    # breast collar round the root of the neck, girth behind the elbows, a strap along the back
    collar, line, D = strap(field, A(0, 1.0, .545), A(0, .42, .91), A(0, 1, 0), .062, .012, 24, .022); put(collar, *gilt(24))
    line = (line[0] + line[1]) / 2
    for a in range(-4, 5):
        i = (12 + a * 1.18) % 24; j = int(i); f = i - j; p = line[j % 24] * (1 - f) + line[(j + 1) % 24] * f; dd = unit(D[j % 24] * (1 - f) + D[(j + 1) % 24] * f); put(ball(p + dd * .040 + A(0, -.006, .010), .0235 if a % 2 else .028, 6, 4), GOLD, .22, 1., kind=3)
    girth, gl, gd = strap(field, A(0, .93, .155), A(0, .05, 1), A(0, 1, 0), .058, .008, 24, .014); put(girth, *gilt(24))
    gl = (gl[0] + gl[1]) / 2
    for i in (4, 6, 18, 20): put(ball(gl[i] + gd[i] * .026, .020, 6, 4), GOLD, .22, 1., kind=3)
    for i in (3, 21): put(tube(gl[i] + gd[i] * .040 + (np.stack([np.zeros(8), np.cos(np.arange(8) * np.pi / 4), np.sin(np.arange(8) * np.pi / 4)], 1)) * .026, .0055, 5, closed=True), GOLD, .25, 1.)      # the ring the rein runs through
    f = np.linspace(.50, -.50, 12); ridge = np.stack([np.zeros(12), np.full(12, 1.35), f], 1)
    for _ in range(30): ridge[:, 1] -= np.maximum(field(ridge), -.05) * .9
    b = grid(np.stack([ridge + A(x, .003 - 9. * x * x, 0) for x in (-.021, 0, .021)], 1), .012); put(b, RED, .45)
    # a small cloth over the back with a gold hem
    s, g = np.linspace(-1, 1, 9), np.linspace(.115, -.26, 5); P = np.empty((5, 9, 3)); o = A(0, .93, 0)
    for i, q in enumerate(g):
        a = s * 1.08; d = np.stack([np.sin(a), np.cos(a), np.zeros(9)], 1); t = np.full(9, .5); c = A(0, .93, q)
        for _ in range(28): t = t - np.maximum(field(c + d * t[:, None]), -.05) * .8
        P[i] = c + d * (t + .010)[:, None]
    hem = np.zeros((5, 9)); hem[0] = hem[-1] = 1; hem[:, 0] = hem[:, -1] = 1; m = grid(P, .010); h = np.concatenate([hem.ravel()] * 2 + [np.ones(len(m[0]) - 90)]); put(m, np.where(h[:, None] > .5, GOLD * .8, A(.020, .070, .038)), np.where(h > .5, .45, .85), metal=np.where(h > .5, .6, 0.))
    # headstall
    for c, ax, st, n in ((hd(0, .285, -.018), AXIS, TOP, 10), (hd(0, .055, -.03), unit(AXIS + TOP * .35), TOP, 10)): m, *_ = strap(field, c, ax, st, .020, .004, n, .007); put(m, RED, .5)
    for sx in (-1, 1): e = np.linspace(.06, .285, 5); P = np.stack([hd(.12 * sx, s_, -.028) for s_ in e]); P = field.onto(P, 6, .006); put(tube(P, .0075, 4), RED, .5)


def both(field, P, most=3):
    """weights left and right: the field knows only the right half"""
    near = field(P, bones=True)[1]; full = {}
    for b, d in near.items():
        if b[-1] == 'R': full[b] = np.where(P[:, 0] >= 0, d, d + np.abs(P[:, 0]) * 2.2); full[b[:-1] + 'L'] = np.where(P[:, 0] < 0, d, d + np.abs(P[:, 0]) * 2.2)
        else: full[b] = d
    return weights(full, BONES, .022, most)


def build(faces=2150, h=.0125):
    field = body(); V, N, T = field.mesh((-.30, -.01, -.82), (.30, 1.42, 1.36), h, faces); S = Set(); c = coat(V); ao = field.ao(V, N); sole = V[:, 1] < .066
    s = (V - POLL) @ AXIS; hh = (V - POLL) @ TOP; nose = ss(.385, .405, s - .15 * np.abs(hh - .008)) * ss(-.030, -.012, hh) * (V[:, 2] > 1.1)
    c = c + (A(.022, .016, .015) - c) * nose[:, None]; S.add((V, N, T), c, np.where(sole, .45, .88 - .45 * nose), ao=ao, weights=both(field, V), kind=np.where(nose > .5, 2, np.where(sole, 0, 1)))
    for side in (1, -1):
        W = BONES.index('head'); S.add(ball(hd(.0535, .170, .011) * A(side, 1, 1), .0190, 6, 5), A(.012, .007, .005), .06, bone=W); antler(S, side, W); ear(S, side, W)
    ruff(S, field); harness(S, field); return S.join(), field


if __name__ == '__main__':
    import sys, time; t = time.time(); m, f = build(); print({k: v.shape for k, v in m.items()}, '%.1f s' % (time.time() - t)); np.savez(sys.argv[1], **m)
