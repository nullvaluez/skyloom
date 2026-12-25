"""LIFE: birds on the wing. Two bones a wing, a body, a head and a tail; one beat and one glide."""
from sculpt import *

BONES = lambda s, w, y: [(-1, (0, 0, 0)), (0, (-.055 * s, y, -.05 * s)), (1, (-w * s, y, -.07 * s)), (0, (.055 * s, y, -.05 * s)), (3, (w * s, y, -.07 * s)), (0, (0, 0, .13 * s)), (0, (0, .01 * s, -.16 * s))]


def wing(m, side, s, shape, top, under, tips, stations, wrist, y):
    """shape: [(share of the half span, leading edge z, chord)], in half spans."""
    xs = np.linspace(.04, 1, stations); a = np.array(shape)
    for face, base in ((1, top), (-1, under)):
        rows, cols, bones = [], [], []
        for x in xs:
            z0 = np.interp(x, a[:, 0], a[:, 1]); c = np.interp(x, a[:, 0], a[:, 2]); up = .045 * c + .003
            rows.append([V(side * x * s, y + face * .003 * s, z0 * s), V(side * x * s, y + (up + face * .006) * s, (z0 + .35 * c) * s), V(side * x * s, y + face * .002 * s, (z0 + c) * s)])
            col = base(x); cols += [col, col, tips(x, col)]; bones += [[1 if side < 0 else 3, 2 if side < 0 else 4] if x < wrist + .05 else [2 if side < 0 else 4, 1 if side < 0 else 3]] * 3
        m.loft(rows, bones, np.array(cols), 'matte', flip=(side * face) > 0)
        k = m.m[-1]; w = np.ones(len(k['p'])); x = np.abs(k['p'][:, 0]) / s; w[np.abs(x - wrist) < .06] = .5; k['w'] = w; k['n'] = np.where(k['n'][:, 1:2] * face < 0, -k['n'], k['n'])


def bird(folder, name, span, shape, top, under, tips, body, tail, wrist=.42, beat=(1.0, 1.0), dihedral=.12, head=None, glide_frames=8):
    s = span / 2; y = .02 * s; out = []
    for tris, st in ((220, 9), (90, 6), (28, 3)):
        m = Parts(); b = Body(.05 * s); body(b, s); trunk = b.levels([tris], .018 * s if tris > 100 else .03 * s)[0]
        for side in (-1, 1): wing(m, side, s, shape, top, under, tips, st, wrist, y)
        tz, tw, tl, tc = tail; m.loft([[V(-.03 * s, y, tz * s), V(.03 * s, y, tz * s)], [V(-tw * s, y, (tz + tl) * s), V(tw * s, y, (tz + tl) * s)]], 5, np.array([tc, tc, tc, tc]), flip=True); m.m[-1]['n'][:] = (0, 1, 0)
        out.append([trunk, m.done()])
    def flap(p):
        a = 2 * math.pi * p; inner = dihedral + .62 * beat[0] * math.sin(a); outer = -.16 + .72 * beat[1] * math.sin(a - 1.0); lift = -.045 * s * math.sin(a) * beat[0]
        return {0: (.03 * math.sin(a), 0, 0, 0, lift, 0), 1: (0, .10 * math.cos(a), -inner), 2: (0, 0, -outer), 3: (0, -.10 * math.cos(a), inner), 4: (0, 0, outer), 5: (.10 * math.sin(a + .6), 0, 0), 6: (-.05 * math.sin(a), 0, 0)}
    def glide(p):
        a = 2 * math.pi * p; q = .03 * math.sin(a); return {1: (0, 0, -(dihedral + q)), 2: (0, 0, .07 - q), 3: (0, 0, dihedral + .7 * q), 4: (0, 0, -.07 + q), 5: (0, 0, .12 * math.sin(a + 1)), 6: (.05 * math.sin(a), .25 * math.sin(a), 0)}
    save(folder, name, out, BONES(s, wrist, y), {'flap': (24, flap), 'glide': (glide_frames, glide)})


def hawk(folder):
    brown, pale, rust = srgb('#4a3626'), srgb('#d9cdb7'), srgb('#9a4a22'); dark = srgb('#2a2019')
    bird(folder, 'hawk', 1.28, [(0, -.16, .34), (.25, -.19, .36), (.5, -.20, .36), (.75, -.13, .34), (.92, -.03, .28), (1, .06, .12)],
         lambda x: brown * (1 - .25 * x) + .02 * math.sin(40 * x), lambda x: pale * (.95 - .2 * x) if x < .8 else dark * 1.6, lambda x, c: c * .55 if x > .3 else c * .8,
         lambda b, s: (b.add((0, 0, -.18 * s), .075 * s, (0, 0, .12 * s), .06 * s, 0, '#cdbfa6'), b.add((0, .02 * s, -.18 * s), .07 * s, (0, .03 * s, .10 * s), .06 * s, 0, '#4d3828'), b.add((0, .015 * s, -.27 * s), .055 * s, (0, .012 * s, -.33 * s), .035 * s, 6, '#54402f'), b.add((0, .005 * s, -.35 * s), .02 * s, (0, -.01 * s, -.375 * s), .006 * s, 6, '#2d2a28')),
         (.11, .17, .30, rust), dihedral=.16, wrist=.40, beat=(.8, .9))


def gull(folder):
    grey, white, black = srgb('#a7b0b8'), srgb('#f2f3f2'), srgb('#1b1b1c')
    bird(folder, 'gull', 1.36, [(0, -.10, .24), (.3, -.19, .24), (.5, -.20, .22), (.8, -.04, .15), (1, .14, .03)],
         lambda x: grey if x < .84 else black, lambda x: white * .97 if x < .86 else black * 1.5, lambda x, c: white if x < .8 else c,
         lambda b, s: (b.add((0, 0, -.16 * s), .07 * s, (0, .005 * s, .14 * s), .045 * s, 0, '#f4f4f2'), b.add((0, .02 * s, -.27 * s), .05 * s, (0, .02 * s, -.30 * s), .038 * s, 6, '#f6f6f4'), b.add((0, .01 * s, -.34 * s), .014 * s, (0, 0, -.39 * s), .008 * s, 6, '#d9a21b')),
         (.14, .09, .17, white), wrist=.46, dihedral=.10, beat=(.75, .9))


def goose(folder):
    grey, under, black = srgb('#5d5348'), srgb('#8e8577'), srgb('#1d1b1a')
    bird(folder, 'goose', 1.66, [(0, -.14, .30), (.3, -.20, .30), (.5, -.20, .27), (.8, -.06, .20), (1, .12, .05)],
         lambda x: grey * (1 - .35 * x), lambda x: under * (1 - .3 * x), lambda x, c: c * .6,
         lambda b, s: (b.add((0, 0, -.16 * s), .10 * s, (0, 0, .12 * s), .075 * s, 0, '#7d6f5e'), b.add((0, .01 * s, -.27 * s), .05 * s, (0, .05 * s, -.62 * s), .03 * s, 6, '#1c1a19'), b.add((0, .055 * s, -.64 * s), .038 * s, (0, .055 * s, -.69 * s), .032 * s, 6, '#201d1b'), b.egg((0, .035 * s, -.655 * s), (.04 * s, .028 * s, .03 * s), 6, '#e8e6e0'), b.add((0, .05 * s, -.72 * s), .018 * s, (0, .04 * s, -.77 * s), .010 * s, 6, '#1a1a1a'), b.egg((0, .02 * s, .17 * s), (.05 * s, .045 * s, .06 * s), 0, '#e9e7e2')),
         (.2, .07, .12, black), wrist=.45, dihedral=.06, beat=(.95, 1.0))


KINDS = {'hawk': hawk, 'gull': gull, 'goose': goose}
