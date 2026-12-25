"""Santa: a stout man of 1.8 m on a sleigh's seat, reins in his gloves, his beard, hat and scarf in the wind of the ride. Bones as in sled.py."""
import numpy as np
from forms import A, Field, Set, ball, facing, grid, noise, spline, ss, tube, unit

COAT, FUR, SKIN, LIP, BOOT, GLOVE, HAIR = A(.40, .013, .016), A(.70, .68, .64), A(.52, .27, .185), A(.30, .06, .05), A(.014, .012, .012), A(.012, .040, .024), A(.74, .73, .71)
SHOULDER, ELBOW, HAND, NECK = A(.235, 1.335, -.040), A(.385, 1.085, .110), A(.090, 1.050, .420), A(0, 1.440, -.010)


def fluffy(S, C, r, n=26, sides=7, bone=0, seed=1, squash=1.):
    """a roll of white fur along a closed line"""
    m = tube(C, r, sides, closed=True, flat=(1, squash)); k = noise(m[0] * 34 + seed) - .5; k2 = noise(m[0] * 75 + seed) - .5; V = m[0] + m[1] * (k * r * .55 + k2 * r * .3)[:, None]; N = unit(m[1] + (np.stack([noise(V * 50 + i * 9 + seed) for i in range(3)], 1) - .5) * .8); S.add((V, N, m[2]), FUR * (.80 + .5 * k)[:, None], .95, ao=np.clip(.75 + k, .4, 1), bone=bone, kind=1)


def loop(c, axis, rx, rz, n=22, start=(0, 0, 1)): axis = unit(np.asarray(axis, float)); u = unit(np.asarray(start, float) - axis * (np.asarray(start, float) @ axis)); v = np.cross(axis, u); a = np.linspace(0, 2 * np.pi, n, endpoint=False); return A(*c) + np.outer(np.cos(a) * rz, u) + np.outer(np.sin(a) * rx, v)


def blend(V, a, b, bone0, bone1, soft):
    """weight of bone1 rises along a joint at a in the direction b"""
    t = ss(-soft, soft, (V - a) @ unit(b)); return np.stack([np.full(len(V), bone0), np.full(len(V), bone1)], 1), np.stack([1 - t, t], 1)


def build(S):
    creases = lambda P, d: d + .007 * np.sin(P[:, 1] * 46 + 5 * np.sin(P[:, 0] * 9) + P[:, 2] * 12) * ss(.98, .86, P[:, 1]) + .010 * (noise(P * 11) - .5)
    c = Field(); c.ball('c', (0, .87, -.01), (.262, .19, .250), .05).ball('c', (0, 1.035, .055), (.272, .235, .262), .08).ball('c', (0, 1.215, -.035), (.240, .215, .190), .10).cone('c', (.09, 1.350, -.045), (.205, 1.325, -.045), .100, .092, .08).cone('c', (.110, .840, .02), (.150, .815, .300), .160, .130, .05); c.after.append(creases)
    V, N, T = c.mesh((-.36, .60, -.34), (.36, 1.50, .56), .0165, 1250); S.add((V, N, T), COAT * (.85 + .3 * noise(V * 60))[:, None], .86, ao=c.ao(V, N, .25), kind=1)
    leg = Field(); leg.cone('l', (.145, .800, .20), (.170, .815, .375), .108, .094, .04).cone('l', (.170, .815, .375), (.170, .660, .430), .094, .080, .03); V, N, T = leg.mesh((-.30, .54, .12), (.30, .95, .60), .015, 340); S.add((V, N, T), COAT * .9, .88, ao=.7, kind=1)
    boot = Field(); boot.cone('b', (.170, .690, .415), (.172, .520, .440), .086, .068, .03).cone('b', (.172, .503, .445), (.182, .490, .580), .062, .054, .03, 1.05).ball('b', (.183, .488, .610), (.056, .046, .055), .02); boot.after.append(lambda P, d: np.maximum(d, .452 - P[:, 1])); V, N, T = boot.mesh((-.27, .43, .31), (.27, .79, .70), .0125, 420); S.add((V, N, T), BOOT, .22, ao=.8)
    for s in (1, -1):
        fluffy(S, loop((s * .170, .700, .415), (0, .97, -.22), .094, .094, 14), .027, seed=3 + s); skirt = loop((s * .150, .816, .300), (0, .10, .99), .136, .136, 16, (0, 1, 0)); fluffy(S, skirt, .026, seed=5 + s)
    fluffy(S, np.concatenate([spline([(-.012, 1.36, .115), (-.010, 1.22, .215), (0, 1.06, .318), (.005, .92, .262)], 9), spline([(.050, .92, .262), (.052, 1.06, .318), (.046, 1.22, .215), (.040, 1.36, .115)], 9)]) - A(.02, 0, .006), .020, seed=9)
    belt = Field(); belt.parts = c.parts; belt.after = [creases]; a = np.linspace(0, 2 * np.pi, 26, endpoint=False); D = np.stack([np.sin(a), np.zeros(26), np.cos(a)], 1); R = []
    for y in (.925, .990):
        t = np.full(26, .6)
        for _ in range(26): t = t - np.maximum(c(A(0, y, .02) + D * t[:, None]), -.05) * .8
        R.append(A(0, y, .02) + D * (t + .010)[:, None])
    P = np.stack([R[0] - D * .02, R[0], R[1], R[1] - D * .02], 1); P = np.concatenate([P, P[:1]]); S.add(grid(P), BOOT * 1.3, .25); front = (R[0][0] + R[1][0]) / 2 + A(0, 0, .010); S.add(tube(front + np.array([(-.048, -.040, 0), (.048, -.040, 0), (.048, .040, 0), (-.048, .040, 0)]), .0095, 5, closed=True), A(.90, .58, .21), .22, 1.)
    # arms: the sleeve is a body of its own, its ball sits in the shoulder and turns there
    arm = Field(False); arm.cone('u', SHOULDER, ELBOW, .102, .080, .03).cone('f', ELBOW, HAND + (ELBOW - HAND) * .16, .078, .066, .03); arm.after.append(lambda P, d: d + .006 * np.sin((P @ A(.4, .7, .6)) * 70 + 4 * noise(P * 9)) + .008 * (noise(P * 13) - .5)); V, N, T = arm.mesh((.02, .92, -.18), (.52, 1.48, .48), .0135, 540); cuff = HAND + (ELBOW - HAND) * .20; to = unit(HAND - ELBOW)
    hand = Field(False); g = HAND; side = unit(np.cross(to, A(0, 1, 0))); hand.cone('h', g - to * .05, g + to * .015, .036, .044, .02).ball('h', g + to * .030 + A(0, -.004, 0), (.042, .046, .044), .02).cone('h', g + A(-.012, .030, .0), g + to * .055 + A(-.022, .042, 0), .017, .014, .012); hv = hand.mesh(tuple(g - .11), tuple(g + .11), .0085, 260)
    for s, up, fore in ((1, 4, 5), (-1, 6, 7)):
        M = A(s, 1, 1); flip = lambda m: (m[0] * M, m[1] * M, m[2] if s > 0 else m[2][:, ::-1]); q = flip((V, N, T)); w = blend(V, ELBOW, unit(ELBOW - SHOULDER) + unit(HAND - ELBOW), up, fore, .05); S.add(q, COAT * (.85 + .3 * noise(V * 60))[:, None], .86, ao=np.clip(arm.ao(V, N, .1), .5, 1), weights=w, kind=1); fluffy(S, loop(cuff * M, to * M, .072, .072, 13), .027, bone=fore, seed=11 + s); S.add(flip(hv), GLOVE, .7, bone=fore, kind=1)
    # head: a broad warm face
    h = Field(); h.ball('h', (0, 1.600, -.005), (.099, .125, .112), .02).ball('h', (.048, 1.574, .086), (.038, .032, .032), .022).ball('h', (0, 1.587, .130), (.029, .027, .029), .014).ball('h', (0, 1.625, .100), (.011, .030, .018), .014).ball('h', (0, 1.648, .080), (.070, .017, .032), .018).ball('h', (.037, 1.616, .108), (.019, .012, .015), .010, cut=True); h.cone('h', (0, 1.46, -.01), (0, 1.55, -.005), .062, .070, .03); V, N, T = h.mesh((-.13, 1.44, -.14), (.13, 1.76, .18), .0068, 640)
    r = lambda c, w: np.exp(-(((V - A(*c)) / w) ** 2).sum(1)); glow = np.clip(r((.054, 1.570, .10), .036) + r((-.054, 1.570, .10), .036) + 1.1 * r((0, 1.584, .15), .030), 0, 1); S.add((V, N, T), SKIN + (A(.62, .085, .055) - SKIN) * (glow * .90)[:, None], .55, ao=np.clip(h.ao(V, N, .07), .45, 1), bone=1)
    for s in (1, -1): S.add(ball((s * .0365, 1.6135, .0935), .0145, 7, 5), A(.34, .32, .29), .15, bone=1); S.add(ball((s * .0365, 1.6130, .1010), .0112, 7, 5), A(.012, .022, .040), .08, bone=1)
    strands = lambda k, a: (lambda P, d: d + a * np.sin(P[:, 0] * k + 6 * np.sin(P[:, 1] * 16 + 2 * np.sign(P[:, 0])) + 3 * noise(P * 16)) + a * 1.4 * (noise(P * A(46, 16, 46)) - .5))
    b = Field(); b.ball('b', (0, 1.478, .066), (.104, .068, .070), .03).ball('b', (0, 1.400, .115), (.110, .130, .080), .05).ball('b', (0, 1.290, .165), (.070, .095, .055), .05).ball('b', (.090, 1.545, .000), (.030, .072, .058), .03).ball('b', (.090, 1.590, -.055), (.034, .085, .055), .03).ball('b', (0, 1.530, -.095), (.092, .080, .045), .04); b.after.append(strands(95, .0050)); V, N, T = b.mesh((-.16, 1.16, -.17), (.16, 1.70, .27), .0080, 1200); S.add((V, N, T), HAIR * (.82 + .22 * noise(V * A(90, 22, 90)))[:, None], .85, ao=np.clip(b.ao(V, N, .06), .35, 1), weights=blend(V, A(0, 1.36, .1), A(0, 1, 0), 0, 1, .12), kind=1)
    m = Field(); m.cone('m', (.012, 1.540, .142), (.058, 1.522, .124), .0200, .0200, .01).cone('m', (.058, 1.522, .124), (.104, 1.532, .088), .0190, .0080, .012); m.after.append(strands(150, .0018)); V, N, T = m.mesh((-.13, 1.49, .05), (.13, 1.59, .18), .0056, 320); S.add((V, N, T), HAIR * 1.04, .8, ao=np.clip(m.ao(V, N, .05), .5, 1), bone=1, kind=1)
    for s in (1, -1): P = spline([(s * .016, 1.642, .122), (s * .044, 1.650, .116), (s * .072, 1.634, .090)], 6); S.add(tube(P, [.006, .0105, .0115, .0105, .008, .003], 6, flat=(1, .8)), HAIR * 1.05, .85, bone=1, kind=1)
    # the hat, its tail blown back
    q = Field(False); q.ball('q', (0, 1.700, -.010), (.112, .070, .122), .03).cone('q', (0, 1.740, -.030), (0, 1.840, -.110), .096, .070, .04).cone('q', (0, 1.840, -.110), (.015, 1.850, -.235), .068, .045, .04).cone('q', (.015, 1.850, -.235), (.030, 1.790, -.350), .045, .026, .03); q.after.append(lambda P, d: d + .006 * np.sin(P[:, 2] * 75 + 4 * noise(P * 12))); V, N, T = q.mesh((-.15, 1.62, -.41), (.15, 1.93, .15), .0105, 480); w = blend(V, A(0, 1.845, -.17), A(0, -.1, -1), 1, 2, .07); S.add((V, N, T), COAT * (.85 + .3 * noise(V * 60))[:, None], .86, ao=np.clip(q.ao(V, N, .1), .5, 1), weights=w, kind=1)
    fluffy(S, loop((0, 1.694, -.006), (0, .96, .26), .113, .124, 20), .029, bone=1, seed=21, squash=1.15); p = ball((.034, 1.765, -.395), .052, 9, 7); k = noise(p[0] * 60) - .5; S.add((p[0] + p[1] * (k * .024)[:, None], unit(p[1] + (np.stack([noise(p[0] * 70 + i * 9) for i in range(3)], 1) - .5)), p[2]), FUR, .95, bone=2, ao=np.clip(.8 + k, .4, 1), kind=1)
    # the scarf: twice round the neck, and an end of a metre and a half that the wind has
    WOOL = [A(.030, .150, .062), A(.62, .57, .46), A(.42, .020, .022), A(.62, .57, .46)]
    for y, r, d in ((1.405, .150, 0), (1.440, .128, 1)):
        L = loop((0, y, .010), (0, 1, .16), r, r * 1.05, 28)
        m = tube(L, .037, 6, flat=(.62, 1.15), up=A(0, 1, 0), closed=True); S.add(m, np.repeat(np.array([WOOL[(i // 2 + d) % 4] for i in range(28)]), 6, 0), .95, ao=.85, kind=1)
    n = 28; start = A(-.115, 1.425, -.075); ts = []
    for i in range(n):
        a, b_ = i / n, (i + 1) / n; g = [start + A(-.06 * t - .035 * q_, .06 * np.sin(t * 2) + .10 * q_, -1.55 * t) for t in (a, b_) for q_ in (-1, 0, 1)]; g = np.array(g).reshape(2, 3, 3); m_ = grid(g, .012); S.add(m_, WOOL[(i // 2) % 4], .95, ao=.95, bone=3, kind=1); ts.append((m_[0][:, 2] - start[2]) / -1.55)
    for i in range(5): z = i / 4 * 2 - 1; e = start + A(-.06 - .035 * z, .06 * np.sin(2) + .10 * z, -1.55); m_ = tube(np.array([e, e + A(0, -.004, -.05), e + A(0, -.012, -.10)]), [.010, .010, .004], 4); S.add(m_, WOOL[1], .95, bone=3, kind=1)


if __name__ == '__main__':
    import sys, time; t = time.time(); S = Set(); build(S); m = S.join(); print({k: v.shape for k, v in m.items()}, '%.1f s' % (time.time() - t)); np.savez(sys.argv[1], **m)
