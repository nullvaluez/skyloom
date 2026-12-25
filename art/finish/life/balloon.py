"""LIFE: hot-air balloons, small ones for four and the great ones of Cappadocia for twenty.

The envelope is cut like a real one: gores that bulge between their load tapes, wide above the
middle, drawn in at the mouth, folds near the skirt. Its cloth knows only where it is (the gore
and how far up): the shader lays one of endless patterns on it from the balloon's own number.
Bones: 0 envelope, 1 basket and all below, 2 the flame, 3.. arms and heads of those who ride.
"""
from sculpt import *

# Half width against height above the mouth, both in shares of the whole height (a natural shape).
SHAPE = [(0, .115), (.03, .150), (.08, .205), (.16, .285), (.26, .362), (.37, .418), (.48, .446), (.58, .447), (.68, .420), (.78, .356), (.86, .272), (.93, .165), (.975, .070), (1, .0)]


def envelope(m, tall, foot, gores, across, rows, bulge):
    """aCoat of cloth: red = where around (0..1), green = how far up, blue = 1 on a tape. Colour bytes are squared by the shader, so roots are stored."""
    ys = np.linspace(0, 1, rows) ** .92; xs, rs = np.array([s[0] for s in SHAPE]), np.array([s[1] for s in SHAPE])
    k = gores * across; P, C = [], []
    fine = np.interp(np.linspace(0, 1, 400), xs, rs); fine = np.convolve(np.pad(fine, 12, mode='edge'), np.ones(25) / 25, 'valid'); fine[-1] = 0
    for y in ys:
        r = np.interp(y, np.linspace(0, 1, 400), fine) * tall
        for i in range(k + 1):
            u = i / k; q = (u * gores) % 1; b = math.sin(math.pi * q) if across > 1 else .5; fold = .018 * math.sin(u * gores * 4 * math.pi) * max(0, 1 - y / .14)
            rr = r * (1 + bulge * (b - .6) * min(1, 6 * (1 - y)) + fold); a = 2 * math.pi * u; P.append((rr * math.cos(a), foot + y * tall * (1 - .012 * b), rr * math.sin(a))); C.append((u, y, 1 if across > 1 and i % across == 0 else 0))
    t = []; w = k + 1
    for j in range(rows - 1):
        for i in range(k): a, b, c, d = j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i; t += [(a, c, b), (a, d, c)]
    m.raw(P, t, 0, np.array(C, float) ** 2 * .999 + 1e-6, 'balloon', split=False); q = m.m[-1]; q['c'] = np.array(C, float) ** 2 # the file stores the root, the shader squares it: what arrives is the number itself squared once
    n = q['n']; out = np.sign((n * (q['p'] - np.array([0, foot + tall * .5, 0]))).sum(1)); q['n'] = n * out[:, None]
    for j in range(rows): q['n'][j * w] = q['n'][j * w + k] = (lambda v: v / max(np.linalg.norm(v), 1e-9))(q['n'][j * w] + q['n'][j * w + k])


def basket(m, long, wide, high, lod):
    cane, rim, frame = '#8a6236', '#4a2c18', '#70757a'
    m.box((0, high * .5, 0), (long, high, wide), 1, cane, taper=(1.03, 1.03)); m.box((0, high, 0), (long + .14, .12, wide + .14), 1, rim); m.box((0, .06, 0), (long + .04, .12, wide + .04), 1, rim)
    if lod: return
    for x in np.linspace(-long / 2, long / 2, max(2, int(long / .9) + 1))[1:-1]: m.box((x, high * .5, 0), (.07, high * .96, wide + .05), 1, '#6e4a26')
    for y in (.3, .55, .8): m.box((0, high * y, 0), (long + .05, .05, wide + .05), 1, '#75522b')


def crowd(m, n, long, wide, high, lod):
    """Those who look: shoulders and heads over the rim, a cap, a scarf; some raise an arm."""
    heads = []
    for i in range(n):
        side = -1 if i % 2 else 1; x = (-.5 + (i // 2 + .5) / max(1, (n + 1) // 2)) * long * .92; z = side * wide * .26; c = 'own' if i % 3 else 'own2'; m.box((x, high + .12, z), (.44, .62, .28), 1, '#c4c4c4', c, taper=(.8, .8)); b = 3 + i % 4
        if lod < 2: m.box((x, high + .58, z), (.20, .25, .22), b, ('#b98463', '#8a5b3f', '#d3a27f')[i % 3]); m.box((x, high + .72, z), (.23, .10, .25), b, ('#9c2f26', '#e8e4da', '#22324a', '#c98f2d')[i % 4])
        if lod == 0 and i % 5 == 1: m.tube([V(x + .2, high + .35, z), V(x + .42, high + .62, z + side * .16), V(x + .40, high + 1.0, z + side * .2)], .05, 7, '#a9a9a9', 'own', 4)


def balloon(folder, name, tall, gores, load, seats):
    long, wide, high = load; foot = high + 2.9; out = []
    for lod, (across, rows) in enumerate(((4, 22), (2, 13), (1, 9), (1, 5))):
        m = Parts(); g = gores if lod < 2 else gores // 2 if lod == 2 else 8; envelope(m, tall, foot, g, across, rows, .055 if lod < 2 else 0); mouth = .115 * tall
        if lod < 3:
            basket(m, long, wide, high, lod); crowd(m, seats if lod < 2 else seats // 3, long, wide, high, lod)
        else: m.box((0, high * .5, 0), (long, high, wide), 1, '#7a5530')
        if lod < 2:
            for sx, sz in itertools.product((-1, 1), repeat=2): m.tube([V(sx * long * .46, high, sz * wide * .46), V(sx * .62, high + 1.75, sz * .42)], .03, 1, '#777c81', sides=4); [m.tube([V(sx * .62, high + 1.75, sz * .42), V(mouth * math.cos(a), foot + .1, mouth * math.sin(a))], .012, 1, '#2b2d30', 'rope', 3) for a in (math.atan2(sz, sx) + np.array((-.5, -.17, .17, .5)))]
            m.box((0, high + 1.75, 0), (1.35, .06, .95), 1, '#777c81')
            for x in (-.28, .28): m.lathe([(.05, 0), (.16, .10), (.17, .34), (.12, .36)], 1, '#b7bcc0', 'gloss', 8, at=(x, high + 1.80, 0))
            # The skirt, and the flame that is there while the burner roars.
            m.lathe([(mouth * .98, foot - .9), (mouth * 1.0, foot + .06)], 0, '#1f2126', 'matte', gores if lod == 0 else 10)
        for x in ((-.28, .28) if lod < 2 else (0,)): m.lathe([(.05, high + 2.1), (.26, high + 2.9), (.20, high + 4.2), (0, high + 5.6)], 2, '#ff9a3c', 'flame', 7 if lod < 2 else 4, at=(x, 0, 0))
        out.append(m.done())
    def sway(p):
        a = 2 * math.pi * p; return {0: (.012 * math.sin(a), 0, .010 * math.cos(a)), 1: (.022 * math.sin(a + .8), 0, .02 * math.cos(a + .5)), 2: (0, 0, 0), **{3 + i: (.06 * math.sin(a * (i % 2 + 1)), (.9, -.7, .5, -1.1)[i] * math.sin(a + i * 1.9), 0) for i in range(4)}, 7: (0, 0, .35 * math.sin(4 * a))}
    top = (0, foot + tall * .5, 0); save(folder, name, out, [(-1, top), (0, top), (1, (0, high + 2.1, 0))] + [(1, (0, high + .5, 0))] * 5, {'sway': (32, sway)}, pixels=3, body=tall, gores=gores, mouth=round(foot / (tall + foot), 3), bands=[0, 9, 34, 120])


KINDS = {'balloon': lambda f: balloon(f, 'balloon', 21, 24, (1.5, 1.2, 1.1), 4), 'greatballoon': lambda f: balloon(f, 'greatballoon', 33, 28, (4.6, 1.7, 1.15), 18)}
