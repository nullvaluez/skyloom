"""LIFE: small machines. The light aircraft one looks down on: a high wing, struts, fixed wheels, a turning propeller."""
from sculpt import *


def ring(z, w, h, y, n=12, top=1.0, square=.75):
    """A fuselage frame: half width, half height, middle."""
    out = []
    for a in np.arange(n) * 2 * math.pi / n:
        c, s = math.cos(a), math.sin(a); f = lambda v: math.copysign(abs(v) ** square, v); out.append(V(w * f(c) * (top if s > .3 else 1), y + h * f(s), z))
    return out


def lightplane(folder):
    out = []
    for lod in range(3):
        m = Parts(); n = (14, 8, 5)[lod]; white, red, grey = '#eef0ee', '#a81f22', '#8d9298'
        hull = [ring(-2.35, .12, .14, 0, n), ring(-2.25, .36, .36, 0, n), ring(-1.35, .52, .46, .02, n), ring(-.95, .55, .62, .12, n, .8), ring(.35, .54, .64, .14, n, .82), ring(1.4, .40, .42, .16, n), ring(3.2, .18, .22, .22, n), ring(4.75, .05, .12, .28, n)]
        if lod == 2: hull = [hull[i] for i in (0, 2, 4, 7)]
        cols = np.array([srgb(white) if q[1] > -.12 + .02 * q[2] else srgb(red) for r in hull for q in r]); m.loft(hull, 0, cols, 'gloss', closed=True, caps=True, flip=True)
        # The great window: windscreen, doors and the pane behind them, a little outside the hull.
        if lod < 2:
            for x in (-1, 1): m.raw([V(x * .53, .20, -.92), V(x * .45, .70, -.42), V(x * .45, .70, .95), V(x * .50, .24, 1.05)], [(0, 1, 2), (0, 2, 3)], 0, '#0c1116', 'glass')
            m.raw([V(-.50, .22, -1.05), V(.50, .22, -1.05), V(.42, .72, -.45), V(-.42, .72, -.45)], [(0, 1, 2), (0, 2, 3)], 0, '#0c1116', 'glass')
        def foil(x, z, c, y, th=.13):
            k = ((0, 0), (.12, .5), (.4, .62), (1, .02), (.4, -.32), (.12, -.3)) if lod < 2 else ((0, 0), (.35, .6), (1, 0), (.35, -.35)); return [V(x, y + b * th * c, z + a * c) for a, b in k]
        wing = [foil(-5.5, -.34, 1.10, .96), foil(-2.6, -.50, 1.63, .86), foil(0, -.50, 1.63, .82), foil(2.6, -.50, 1.63, .86), foil(5.5, -.34, 1.10, .96)]; ws = np.array([srgb(red) if abs(q[0]) > 5 else srgb(white) for r in wing for q in r]); m.loft(wing, 0, ws, 'gloss', closed=True, caps=True)
        m.loft([foil(-1.75, 3.95, .85, .30, .09), foil(0, 3.75, 1.15, .30, .09), foil(1.75, 3.95, .85, .30, .09)], 0, white, 'gloss', closed=True, caps=True)
        fin = [[V(.05 * a, .30, 3.3 + 1.45 * z) for a, z in ((0, 0), (1, .3), (0, 1), (-1, .3))], [V(.02 * a, 1.62, 4.35 + .75 * z) for a, z in ((0, 0), (1, .3), (0, 1), (-1, .3))]]; m.loft(fin, 0, red, 'gloss', closed=True, caps=True, flip=True)
        for x in (-1, 1):
            if lod < 2: m.tube([(x * .50, -.35, -.1), (x * 2.55, .84, -.02)], .045, 0, white, 'gloss', 4)
            m.tube([(x * .45, -.38, .25), (x * 1.2, -1.02, .30)], .05, 0, white, 'gloss', 4)
            m.lathe([(0, -.08), (.21, -.07), (.21, .07), (0, .08)], 0, '#17181a', sides=(12, 8, 5)[lod]); k = m.m[-1]; k['p'] = k['p'][:, [1, 0, 2]] + V(x * 1.24, -1.08, .30); k['n'] = k['n'][:, [1, 0, 2]]
        m.tube([(0, -.3, -1.85), (0, -1.0, -1.95)], .05, 0, grey, 'gloss', 4); m.lathe([(0, -.06), (.18, -.05), (.18, .05), (0, .06)], 0, '#17181a', sides=(12, 8, 5)[lod]); k = m.m[-1]; k['p'] = k['p'][:, [1, 0, 2]] + V(0, -1.1, -1.97); k['n'] = k['n'][:, [1, 0, 2]]
        m.lathe([(0, -.32), (.09, -.22), (.14, 0)], 1, red, 'gloss', sides=8, at=(0, 0, -2.36), axis='z')
        # The propeller at speed is a pale disc.
        disc = [V(.94 * math.cos(a), .94 * math.sin(a), -2.45) for a in np.arange(20 if lod < 2 else 8) * 2 * math.pi / (20 if lod < 2 else 8)]; m.raw([V(0, 0, -2.45)] + disc, [(0, i + 1, (i + 1) % len(disc) + 1) for i in range(len(disc))], 1, '#a0a4a8', 'spin')
        for x, c in ((-5.5, '#ff1408'), (5.5, '#10ff40')): m.box((x, .97, .1), (.12, .08, .3), 0, c, 'lamp')
        out.append(m.done())
    save(folder, 'lightplane', out, [(-1, (0, 0, 0)), (0, (0, 0, -2.4))], {'fly': (8, lambda p: {1: (0, 0, 2 * math.pi * p)})})


def disc(m, at, r, bone, colour, sides, axis='y'):
    """A rotor at speed is a pale disc."""
    q = [V(math.cos(a), 0, math.sin(a)) if axis == 'y' else V(0, math.cos(a), math.sin(a)) if axis == 'x' else V(math.cos(a), math.sin(a), 0) for a in np.arange(sides) * 2 * math.pi / sides]
    m.raw([V(*at)] + [V(*at) + r * p for p in q], [(0, i + 1, (i + 1) % sides + 1) for i in range(sides)], bone, colour, 'spin')


def helicopter(folder):
    """A light twin on its rounds: round nose, a tail boom, skids, four blades. White with a red belly, no name on it."""
    out = []
    for lod in range(3):
        m = Parts(); n = (16, 10, 6)[lod]; white, red, dark, grey = '#eceeed', '#a51d20', '#23262a', '#8d9298'
        hull = [ring(-3.05, .10, .10, -.22, n), ring(-2.85, .46, .38, -.18, n), ring(-2.2, .80, .70, .02, n), ring(-1.2, .93, .94, .20, n, .9), ring(.6, .92, .97, .24, n, .9), ring(1.7, .68, .74, .42, n), ring(2.6, .30, .34, .64, n), ring(3.6, .19, .21, .72, n), ring(6.2, .13, .15, .84, n), ring(7.05, .09, .11, .88, n)]
        if lod == 2: hull = [hull[i] for i in (0, 2, 4, 6, 9)]
        cols = np.array([srgb(white) if q[1] > -.22 + .13 * max(0, q[2]) else srgb(red) for r in hull for q in r]); m.loft(hull, 0, cols, 'gloss', closed=True, caps=True, flip=True)
        if lod < 2:
            for x in (-1, 1):
                m.raw([V(x * .84, .16, -2.10), V(x * .70, .72, -1.72), V(x * .80, .86, -.95), V(x * .95, .20, -.95)], [(0, 1, 2), (0, 2, 3)], 0, '#0c1116', 'glass'); m.raw([V(x * .955, .22, -.80), V(x * .80, .88, -.80), V(x * .80, .90, .55), V(x * .95, .26, .55)], [(0, 1, 2), (0, 2, 3)], 0, '#0c1116', 'glass')
                m.raw([V(x * .02, -.05, -2.93), V(x * .02, .64, -2.12), V(x * .62, .62, -1.98), V(x * .66, .02, -2.42)], [(0, 1, 2), (0, 2, 3)], 0, '#0c1116', 'glass')
        cowl = [ring(-1.15, .22, .06, 1.10, n), ring(-.6, .46, .22, 1.22, n), ring(1.2, .50, .26, 1.24, n), ring(2.2, .20, .16, 1.02, n)]; m.loft(cowl, 0, white, 'gloss', closed=True, caps=True, flip=True)
        m.tube([(0, 1.35, 0), (0, 2.0, 0)], .09, 0, dark, 'gloss', 5)
        for x in (-1, 1):
            m.tube([(x * 1.08, -1.18, -2.15), (x * 1.08, -1.32, -1.80), (x * 1.08, -1.32, 1.35)], .05, 0, dark, 'gloss', 4)
            for z in (-1.15, .75): m.tube([(x * .62, -.55, z), (x * 1.08, -1.32, z)], .045, 0, dark, 'gloss', 4)
        fin = [[V(.06 * a, .70, 6.35 + 1.05 * z) for a, z in ((0, 0), (1, .3), (0, 1), (-1, .3))], [V(.03 * a, 2.05, 7.35 + .62 * z) for a, z in ((0, 0), (1, .3), (0, 1), (-1, .3))]]; m.loft(fin, 0, red, 'gloss', closed=True, caps=True, flip=True)
        m.loft([[V(x, .84 + .05 * b, 5.55 + .55 * a) for a, b in ((0, 0), (.35, .6), (1, 0), (.35, -.35))] for x in (-1.25, 0, 1.25)], 0, white, 'gloss', closed=True, caps=True)
        for i in range(4):
            a = i * math.pi / 2; c, s = math.cos(a), math.sin(a); m.raw([V(c * r - s * w, 2.02 + .012 * r, s * r + c * w) for r, w in ((.35, -.17), (.35, .17), (5.45, .17), (5.45, -.17))], [(0, 1, 2), (0, 2, 3), (2, 1, 0), (3, 2, 0)], 1, dark, 'matte')
        disc(m, (0, 2.03, 0), 5.5, 1, '#8b9095', (28, 18, 10)[lod]); disc(m, (.20, 1.42, 7.35), .98, 2, '#8b9095', (14, 10, 6)[lod], 'x')
        for x, c in ((-1.28, '#ff1408'), (1.28, '#10ff40')): m.box((x, .86, 5.8), (.08, .08, .22), 0, c, 'lamp')
        m.box((0, 2.10, 7.72), (.09, .12, .12), 0, '#ffffff', 'lamp'); m.box((0, -.72, -1.9), (.22, .12, .22), 0, '#fff2d8', 'lamp')
        out.append(m.done())
    save(folder, 'helicopter', out, [(-1, (0, 0, 0)), (0, (0, 2.0, 0)), (0, (.20, 1.42, 7.35))], {'fly': (8, lambda p: {1: (0, 2 * math.pi * p, 0), 2: (2 * math.pi * p, 0, 0)})})


def airship(folder):
    """Sixty metres of silver cloth over a small cabin. Rare, slow, seen from miles away: midnight-blue belly, a golden line, no name on it."""
    out, L, R = [], 62., 7.4
    def girth(u): return R * (math.sqrt(max(0., 1 - ((.40 - u) / .40) ** 2)) if u < .40 else math.cos((u - .40) / .60 * math.pi / 2) ** .62)
    for lod in range(3):
        m = Parts(); n, many = (30, 18, 10)[lod], (26, 14, 8)[lod]; silver, blue, gold = '#e3e6ea', '#132f57', '#d99a1e'
        us = [.002 + .996 * (.5 - .5 * math.cos(math.pi * i / (many - 1))) for i in range(many)]; hull = [[V(girth(u) * math.cos(a), girth(u) * math.sin(a), (u - .46) * L) for a in np.arange(n) * 2 * math.pi / n] for u in us]
        def paint(q):
            line = -.10 * R - .22 * R * math.cos(math.pi * (q[2] / L + .46)) # sweeps up from the nose to the tail
            return srgb(silver) if q[1] > line + .10 * R else srgb(gold) if q[1] > line - .04 * R else srgb(blue)
        m.loft(hull, 0, np.array([paint(q) for r in hull for q in r]), 'cloth', closed=True, caps=True, flip=True)
        for a in (.25, .75, 1.25, 1.75):
            c, s = math.cos(a * math.pi), math.sin(a * math.pi); rim = lambda r, z: V(c * r, s * r, z); w = V(-s, c, 0) * .16
            f = [[rim(3.2, 20.5) + w * k * .8 + V(0, 0, 11.0 * z) for k, z in ((0, 0), (1, .25), (0, 1), (-1, .25))], [rim(9.3, 26.2) + w * k * .4 + V(0, 0, 5.2 * z) for k, z in ((0, 0), (1, .25), (0, 1), (-1, .25))]]; m.loft(f, 0, blue if s < 0 else silver, 'gloss', closed=True, caps=True); m.loft([list(reversed(r)) for r in f], 0, blue if s < 0 else silver, 'gloss', closed=True, caps=True)
        y = -R - .55; cab = [ring(-10.5, .2, .25, y + .15, 10), ring(-9.8, 1.0, .85, y, 10), ring(-6.8, 1.15, 1.05, y, 10), ring(-2.6, 1.05, .9, y + .1, 10), ring(-1.2, .3, .3, y + .35, 10)]; m.loft(cab, 0, silver, 'gloss', closed=True, caps=True, flip=True)
        if lod < 2:
            for x in (-1, 1): m.raw([V(x * 1.16, y + .02, -9.4), V(x * 1.02, y + .62, -9.2), V(x * 1.02, y + .62, -3.4), V(x * 1.12, y + .02, -3.2)], [(0, 1, 2), (0, 2, 3)], 0, '#0c1116', 'glass')
        for i, x in enumerate((-1, 1)):
            m.tube([(x * 6.0, -4.3, -3.0), (x * 8.3, -5.0, -3.0)], .16, 0, silver, 'gloss', 5); m.lathe([(0, -1.3), (.45, -.9), (.55, .2), (.2, 1.3), (0, 1.35)], 0, blue, 'gloss', sides=8, at=(x * 8.5, -5.0, -3.0), axis='z'); disc(m, (x * 8.5, -5.0, -4.4), 1.35, 1 + i, '#a0a4a8', (16, 10, 6)[lod], 'z')
        for x, c in ((-7.2, '#ff1408'), (7.2, '#10ff40')): m.box((x, 0, -4.0), (.3, .3, .5), 0, c, 'lamp')
        m.box((0, 0, (.998 - .46) * L + .2), (.35, .35, .35), 0, '#ffffff', 'lamp'); m.box((0, R + .15, -4.0), (.35, .3, .35), 0, '#ff2a10', 'lamp')
        out.append(m.done())
    save(folder, 'airship', out, [(-1, (0, 0, 0)), (0, (-8.5, -5.0, -4.4)), (0, (8.5, -5.0, -4.4))], {'fly': (8, lambda p: {1: (0, 0, 2 * math.pi * p), 2: (0, 0, 2 * math.pi * p)})})


def still(folder, name, levels, bones=None, clips=None, **more): save(folder, name, levels, bones or [(-1, (0, 0, 0))], clips or {'still': (1, lambda p: {})}, **more)


def rider(m, x, y, z, seed, bone=0, small=False):
    """Somebody who sits, skis on: from a few boxes, for those who ride by the dozen."""
    c = ('own', 'own2')[seed % 2]; m.box((x, y + .30, z), (.42, .56, .28), bone, '#c6c6c6', c, taper=(.86, .9)); m.box((x, y + .72, z - .01), (.22, .25, .24), bone, ('#23252b', '#e4e2dc', '#9c2f26')[seed % 3])
    if not small: m.box((x, y - .02, z - .26), (.38, .18, .56), bone, '#8d8d8d', 'own2'); m.box((x, y - .32, z - .50), (.34, .52, .16), bone, '#7c7c7c', 'own2'); m.box((x, y - .60, z - .62), (.26, .05, 1.65), bone, ('#d04a28', '#2a6fb0', '#e2c02f')[seed % 3])


def rope(m, y, half): m.box((0, y, 0), (.06, .06, half * 2), 0, '#2b2d30', 'rope')


def chair(folder):
    out = []
    for lod in range(3):
        m = Parts(); steel, seat = '#8f959b', '#20242a'; rope(m, 0, 13)
        m.box((0, -.10, 0), (.16, .22, .5), 0, steel); m.box((0, -1.35, .10), (.09, 2.4, .09), 0, steel)
        if lod < 2: m.box((0, -2.5, .10), (2.1, .07, .07), 0, steel); m.box((-1.03, -2.9, .02), (.06, .8, .06), 0, steel); m.box((1.03, -2.9, .02), (.06, .8, .06), 0, steel); m.box((0, -2.78, -.48), (2.1, .05, .05), 0, steel)
        m.box((0, -3.22, -.12), (2.1, .10, .50), 0, seat); m.box((0, -2.92, .14), (2.1, .55, .07), 0, seat)
        for i, x in enumerate((-.75, .0, .75) if lod < 2 else (-.4, .5)): rider(m, x, -3.12, -.10, i + 1, small=lod == 2)
        out.append(m.done())
    still(folder, 'chair', out, pixels=2.2, body=4, hang=1)


def cabin(folder):
    out = []
    for lod in range(3):
        m = Parts(); rope(m, 0, 20); m.box((0, -.12, 0), (.2, .3, 1.1), 0, '#7f858c'); m.box((0, -.9, 0), (.14, 1.4, .14), 0, '#7f858c')
        k = 12 if lod == 0 else 8; f = lambda y, w, d: [V(w * math.copysign(abs(math.cos(a)) ** .5, math.cos(a)), y, d * math.copysign(abs(math.sin(a)) ** .5, math.sin(a))) for a in (np.arange(k) + .5) * 2 * math.pi / k]
        rows = [f(-3.95, .72, .72), f(-3.75, .98, 1.02), f(-3.05, 1.04, 1.10)]; m.loft(rows, 0, '#b02a22', 'gloss', closed=True, caps=True); m.loft([f(-3.05, 1.04, 1.10), f(-1.95, .93, .98)], 0, '#10161c', 'glass', closed=True); m.loft([f(-1.95, .93, .98), f(-1.68, .70, .74), f(-1.60, .3, .3)], 0, '#b02a22', 'gloss', closed=True, caps=True)
        if lod < 2: m.box((1.08, -3.0, .55), (.06, .7, .5), 0, '#d8d8d8')
        out.append(m.done())
    still(folder, 'cabin', out, pixels=2.2, body=5, hang=1)


def pylon(folder):
    """A lift's tower: a round mast twelve metres high, its arm and the rollers on both sides. The ground is at -14."""
    out = []
    for lod in range(2):
        m = Parts(); m.lathe([(.46, -14), (.44, -11), (.34, 0), (.34, .5), (0, .5)], 0, '#8d9399', sides=(10, 5)[lod]); m.box((0, .12, 0), (7.6, .34, .42), 0, '#7e848a')
        for x in (-3.5, 3.5):
            m.box((x, -.16, 0), (.16, .26, 2.6), 0, '#5b6167')
            if lod == 0: m.box((x * 1.12, .30, 0), (.7, .04, 2.6), 0, '#6c7278')
        out.append(m.done())
    still(folder, 'pylon', [out[0], out[0], out[1]], body=9)


def station(folder):
    out = []
    for lod in range(2):
        m = Parts(); m.box((0, 1.6, 0), (9.5, 3.2, 13), 0, '#8a6a4a'); m.box((0, 5.0, -1), (9.0, 1.5, 17), 0, '#c4c8cb', 'gloss', taper=(.82, .95)); m.box((0, 5.95, -1), (7.6, .5, 16), 0, '#eef1f4'); m.box((0, 1.5, -6.6), (6.5, 2.1, .1), 0, '#10151b', 'glass')
        if lod == 0: m.box((-3.6, 3.7, -7.6), (.4, 1.3, .4), 0, '#5f656b'); m.box((3.6, 3.7, -7.6), (.4, 1.3, .4), 0, '#5f656b'); m.box((0, 2.5, -6.62), (6.5, .12, .14), 0, '#ffd9a0', 'night')
        out.append(m.done())
    still(folder, 'station', [out[0], out[0], out[1]])


def groomer(folder):
    out = []
    for lod in range(3):
        m = Parts(); red = '#c2281f'
        for s in (-1, 1):
            m.box((s * 1.55, .55, .1), (1.25, .9, 5.0), 0, '#17191c', taper=(1, .82))
            if lod == 0:
                for i in range(9): m.box((s * 1.55, 1.0, -2.0 + i * .5), (1.3, .08, .10), 0, '#5d6268')
        m.box((0, 1.25, .5), (2.2, .8, 3.8), 0, red, 'gloss'); m.box((0, 2.25, -.75), (2.1, 1.3, 1.9), 0, '#10151b', 'glass', taper=(.86, .8)); m.box((0, 2.95, -.7), (1.9, .12, 1.7), 0, red, 'gloss'); m.box((0, 1.0, -3.4), (4.9, 1.05, .25), 0, red, 'gloss', turn=(-.25, 0, 0)); m.box((0, .75, 3.6), (4.6, .8, 1.3), 0, '#2a2d31')
        for x in (-.8, -.3, .3, .8): m.box((x, 3.12, -1.45), (.26, .18, .1), 0, '#fff2d0', 'night')
        m.box((0, 3.15, 0), (.18, .2, .18), 0, '#ff9a1a', 'lamp')
        # What its lamps light: a pale fan on the snow before it.
        m.raw([V(-1.2, .06, -3.9), V(1.2, .06, -3.9), V(7.5, .06, -26), V(-7.5, .06, -26)], [(0, 1, 2), (0, 2, 3)], 0, '#ffe9bd', 'night'); out.append(m.done())
    still(folder, 'groomer', out, pixels=2.4, body=8)


def hull(m, L, W, D, F, colour, inside, bow=.0, stern=.0, n=9, full=.62, deck=.1, bone=0, stripe=None):
    """A boat's shell: length, beam, draught, freeboard; how far bow and stern rise and how full it is."""
    rings, cols = [], []; c, i_, s_ = srgb(colour), srgb(inside), srgb(stripe or colour)
    for i in range(n):
        t = i / (n - 1); z = (t - .5) * L; w = W / 2 * max(.02, (1 - abs(2 * t - 1) ** (1 / max(.12, 1 - full)))) if stern <= 0 or t < .5 else W / 2 * max(.45, 1 - abs(2 * t - 1) ** 3 * .5); up = bow * max(0, 1 - 2 * t) ** 2.4 + abs(stern) * max(0, 2 * t - 1) ** 2.4; k = -D * (1 - abs(2 * t - 1) ** 3)
        rings.append([V(-w, F + up, z), V(-w * .82, .12 * F + up * .5, z), V(0, k + up * .4, z), V(w * .82, .12 * F + up * .5, z), V(w, F + up, z), V(w * .90, F + up, z), V(0, F * .45 + up * .7, z), V(-w * .90, F + up, z)]); cols += [s_, c, c, c, s_, s_, i_, s_]
    m.loft(rings, bone, np.array(cols), 'gloss', closed=True, caps=True, smooth=False, flip=True)


def wake(m, L, W, long, far=0):
    """The white it draws behind itself: two arms and a trail; the shader lets it fray (flag foam)."""
    c = '#dfe8ea'; z0 = L * .5
    m.raw([V(-W * .4, .05, z0 - L * .1), V(W * .4, .05, z0 - L * .1), V(W * .9, .05, z0 + long), V(-W * .9, .05, z0 + long)], [(0, 1, 2), (0, 2, 3)], 0, c, 'foam')
    if far < 2:
        for s in (-1, 1): m.raw([V(s * W * .1, .06, -z0 * .96), V(s * W * .62, .06, -z0 * .55), V(s * (W * .5 + long * .24), .06, z0 + long * .6), V(s * (W * .5 + long * .17), .06, z0 + long * .62)], [(0, 1, 2), (0, 2, 3), (0, 2, 1), (0, 3, 2)], 0, c, 'foam')


def lateen(m, foot, head, clew, colour, belly=.5, n=5, bone=0):
    """A three-cornered sail that the wind fills."""
    a, b, c = (np.array(v, float) for v in (foot, head, clew)); rows = []
    for i in range(n):
        u = i / (n - 1); p, q = a + (b - a) * u, a + (c - a) * u; rows.append([p + (q - p) * v + V(belly * math.sin(math.pi * v) * math.sin(math.pi * min(1, u * .8 + .1)), 0, 0) for v in np.linspace(0, 1, n)])
    m.loft(rows, bone, colour, 'cloth')


def sailor(m, x, y, z, i): m.box((x, y + .35, z), (.4, .7, .3), 0, ('#e8e2d4', '#8c2f2a', '#2e4a6e')[i % 3], taper=(.8, .8)); m.box((x, y + .85, z), (.22, .25, .22), 0, '#7a5139')


def boats(folder, name, make, speed, **more):
    out = []
    for lod in range(3): m = Parts(); make(m, lod); out.append(m.done())
    still(folder, name, out, pixels=2.4, **more)


def dhow(m, lod):
    wood = '#5a3a22'; hull(m, 19, 5.2, 1.3, 1.7, wood, '#7b5a38', bow=2.6, stern=1.4, n=(11, 7, 5)[lod], stripe='#c9b48a'); m.box((0, 2.6, 6.8), (3.4, 1.5, 3.6), 0, '#6e4a2c'); m.tube([V(0, .6, -1), V(0, 11.5, -2.2)], .16, 0, wood, sides=4); m.tube([V(.1, 2.2, -8.6), V(.1, 14.5, 2.8)], .12, 0, '#6e4a2c', sides=3); lateen(m, (.1, 2.4, -8.4), (.1, 14.3, 2.6), (.4, 2.9, 6.0), '#ede3cc', 1.4)
    if lod < 2: [sailor(m, x, 1.7, z, i) for i, (x, z) in enumerate(((-.9, 3.6), (.8, 1.2), (.2, 5.4)))]
    wake(m, 19, 5.2, 26, lod)


def felucca(m, lod):
    hull(m, 11.5, 3.4, .7, .85, '#e8e4da', '#3f6d8c', bow=.7, stern=.25, n=(9, 7, 5)[lod], stripe='#2d6b94'); m.tube([V(0, .3, -1.8), V(0, 6.6, -1.8)], .10, 0, '#8a6a45', sides=4); m.tube([V(.05, 1.4, -4.8), V(.05, 14.2, 2.2)], .08, 0, '#8a6a45', sides=3); lateen(m, (.05, 1.6, -4.6), (.05, 14.0, 2.0), (.35, 1.7, 4.0), '#f6f2e6', 1.2)
    if lod < 2: [sailor(m, x, .7, z, i) for i, (x, z) in enumerate(((-.6, 2.6), (.7, .6), (.5, 3.6)))]
    wake(m, 11.5, 3.4, 12, lod)


def longtail(m, lod):
    hull(m, 12.5, 1.9, .35, .55, '#7a4a26', '#a8713f', bow=2.3, stern=.5, n=(11, 7, 5)[lod], stripe='#b9d3c9'); m.box((0, 2.05, 1.6), (1.9, .07, 4.6), 0, ('#2f6fae')); m.tube([V(0, 1.1, 5.6), V(.3, .15, 9.8)], .06, 0, '#4a4d50', sides=3)
    if lod < 2:
        for x in (-.85, .85): [m.box((x, 1.3, z), (.05, 1.5, .05), 0, '#7a4a26') for z in (-.6, 3.8)]
        m.box((0, 2.5, -6.0), (.25, .5, .12), 0, '#e0527c'); [sailor(m, x, .5, z, i) for i, (x, z) in enumerate(((0, 4.8), (-.3, 1.0), (.3, 2.2)))]
    wake(m, 12.5, 1.9, 34, lod)


def junk(m, lod):
    wood = '#4a2c1c'; hull(m, 22, 6, 1.4, 1.6, wood, '#7a4f2f', bow=1.5, stern=2.6, n=(11, 7, 5)[lod], full=.8); m.box((0, 3.2, 6.4), (4.4, 2.0, 6), 0, '#6b3f25'); m.box((0, 4.4, 6.4), (4.9, .2, 6.6), 0, '#8c5a35')
    for z, h, w in ((-5.8, 9.5, 3.6), (.2, 14.5, 5.6), (7.4, 8.5, 3.0)):
        m.tube([V(0, 1, z), V(0, h + 1.2, z)], .14, 0, wood, sides=4); n = 5 if lod < 2 else 2; rows = [[V(.12 + .5 * math.sin(math.pi * u) * math.sin(math.pi * v), 2.6 + h * .9 * v + .5 * u * v, z - w * .42 + w * (u * (1 + .22 * math.sin(v * 2.6)))) for u in np.linspace(0, 1, 4)] for v in np.linspace(0, 1, n + 1)]; m.loft(rows, 0, '#9a3b23', 'cloth')
        if lod == 0: [m.tube([r[0], r[-1]], .05, 0, '#5c2a18', sides=3) for r in rows]
    wake(m, 22, 6, 18, lod)


def outrigger(m, lod):
    hull(m, 10.5, 1.2, .35, .5, '#f0eadc', '#2f7f86', bow=.8, stern=.8, n=(9, 7, 5)[lod], stripe='#1f8a93')
    for s in (-1, 1): m.tube([V(s * 3.0, .12, -3.4), V(s * 3.05, .04, 0), V(s * 3.0, .12, 3.2)], .09, 0, '#d9c79a', sides=4); [m.tube([V(0, .75, z), V(s * 1.8, .72, z), V(s * 3.0, .14, z)], .05, 0, '#b89a62', sides=3) for z in (-1.8, 1.8)]
    m.tube([V(0, .4, -1.2), V(0, 6.4, -1.0)], .07, 0, '#a5844f', sides=3); lateen(m, (.05, .9, -3.2), (.05, 6.6, -.2), (.3, 1.3, 3.0), '#f3c33c', .7)
    if lod < 2: [sailor(m, 0, .45, z, i) for i, z in enumerate((2.4, 3.8))]
    wake(m, 10.5, 1.2, 12, lod)


def narrowboat(m, lod):
    g, r = '#1d3f2e', '#8e2420'; hull(m, 17.5, 2.1, .45, .75, '#17191c', '#4a3320', bow=.35, stern=.1, n=(9, 7, 5)[lod], full=.93, stripe=r); m.box((0, 1.25, .9), (1.75, 1.05, 12.2), 0, g, 'gloss', taper=(.9, 1)); m.box((0, 1.80, .9), (1.65, .08, 12.4), 0, '#a9a294')
    if lod < 2:
        for x in (-.86, .86): [m.box((x, 1.35, z), (.05, .42, .75), 0, '#0f1418', 'glass') for z in (-3.6, -1.6, .6, 2.8, 5)]
        m.lathe([(.10, 1.8), (.12, 2.6), (0, 2.6)], 0, '#17191c', sides=6, at=(0, 0, 3)); m.box((.4, 1.95, -1), (.5, .3, 1.2), 0, '#c23b4a'); sailor(m, 0, .8, 7.8, 1)
    wake(m, 17.5, 2.1, 7, 2)


def trawler(m, lod):
    hull(m, 23, 6.6, 2.4, 2.0, '#1f4e79', '#8a5f3c', bow=2.4, stern=.4, n=(11, 7, 5)[lod], full=.75, stripe='#e9ebe8'); m.box((0, 4.1, -3.4), (4.6, 3.6, 4.2), 0, '#eef0ee', 'gloss', taper=(.92, .9)); m.box((0, 5.1, -5.45), (3.9, .9, .1), 0, '#0f1418', 'glass'); m.tube([V(0, 5.8, -2.6), V(0, 10.6, -2.6)], .10, 0, '#d8a02c', sides=4); m.box((0, 4.9, 9.4), (5.6, .3, .3), 0, '#d8a02c')
    for x in (-2.6, 2.6): m.tube([V(x, 2.2, 9.4), V(x, 6.4, 9.4)], .13, 0, '#d8a02c', sides=4); m.tube([V(x * .3, 6.2, -1.5), V(x * 3.0, 5.6, 1.8)], .08, 0, '#c9ccce', sides=3)
    if lod < 2: m.box((0, 2.6, 5.5), (3.2, .8, 3), 0, '#3c7a4c'); m.box((1.2, 2.5, 1.5), (1, .7, 1.4), 0, '#d2622a'); [sailor(m, x, 2.1, z, i) for i, (x, z) in enumerate(((-1.6, 3.5), (1.8, 6.8)))]
    m.box((0, 10.7, -2.6), (.2, .2, .2), 0, '#fff4da', 'night'); wake(m, 23, 6.6, 38, lod)


def turbine(folder):
    """A hundred metres to the hub, three blades of sixty, a red lamp on top. The rotor is its own bone."""
    out = []
    for lod in range(3):
        m = Parts(); white = '#e6e9ea'; k = (12, 7, 4)[lod]; m.lathe([(2.3, 0), (1.9, 40), (1.45, 97), (0, 98)], 0, white, 'gloss', k); hub = V(0, 99, -5.2)
        m.box((0, 99.2, 1.0), (3.6, 3.8, 11.5), 0, white, 'gloss', taper=(.9, .95)); m.lathe([(0, -3.0), (1.3, -2.0), (1.8, -.2), (1.7, .6)], 1, white, 'gloss', (10, 6, 4)[lod], at=hub, axis='z'); m.box((0, 101.6, 4.4), (.5, .7, .5), 0, '#ff1a10', 'night')
        for b in range(3):
            a = 2 * math.pi * b / 3; up, side = V(math.sin(a), math.cos(a), 0), V(math.cos(a), -math.sin(a), 0); rows = []
            for r, c, tw in ((1.2, 2.2, .9), (12, 4.0, .45), (32, 2.6, .16), (60, .5, .0)) if lod < 2 else ((1.2, 2.6, .6), (14, 3.8, .3), (60, .7, 0)):
                f = side * math.cos(tw) + V(0, 0, 1) * math.sin(tw); q = hub + up * r; rows.append([q - f * c * .3, q + V(0, 0, -.12 * c) * (1 - r / 80), q + f * c * .7, q + V(0, 0, .12 * c) * (1 - r / 80)])
            m.loft(rows, 1, white, 'gloss', closed=True)
        out.append(m.done())
    save(folder, 'turbine', out, [(-1, (0, 0, 0)), (0, (0, 99, -5.2))], {'spin': (12, lambda p: {1: (0, 0, -2 * math.pi / 3 * p)})}, pixels=2, body=60)


KINDS = {'lightplane': lightplane, 'helicopter': helicopter, 'airship': airship, 'turbine': turbine, 'chair': chair, 'cabin': cabin, 'pylon': pylon, 'station': station, 'groomer': groomer, **{f.__name__: (lambda folder, f=f, long=long: boats(folder, f.__name__, f, 1, body=long)) for f, long in ((dhow, 19), (felucca, 13), (longtail, 12), (junk, 22), (outrigger, 10), (narrowboat, 17), (trawler, 23))}}
