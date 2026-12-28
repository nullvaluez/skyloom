"""The tail of a large transport, open in flight: the hall, its floor with rails and rings, the ramp that comes down level with it, the door that folds up under the roof, the slanting sills one looks past.
Our own drawing. X right, Y forward, Z up; the origin is the middle of the ramp's hinge on the floor. Drawn with ramp and door open; the game shuts them (doors.js)."""
from shapes import *
MATERIALS.update({
    'wall_':   ((.215, .222, .222), .56, 0, 0, 1.0, (.34, .34, .33), .5, 0),
    'rib':     ((.160, .168, .170), .50, 0, 0, 1.0, (.40, .40, .39), .8, 0),
    'blanket': ((.400, .402, .390), .90, 0, 3, 1.1, (.30, .30, .30), .2, 0),
    'deck':    ((.052, .055, .058), .72, 0, 6, 1.6, (.20, .20, .20), 1.0, 0),
    'rail':    ((.330, .335, .335), .36, 1, 5, 1.0, (.66, .66, .65), 1.0, 0),
    'seatweb': ((.060, .075, .070), .90, 0, 4, 1.2, (.12, .13, .12), .3, 0),
}); MAT.update({n: i for i, n in enumerate(MATERIALS)})

EYE = (0., 3.2, 1.65); W, LONG, UP, FORE = 2.72, 6.2, 4.12, 13.0       # half the floor, the ramp, the roof, how far forward the hall is drawn
SLOPE = (10.2, 4.05)                                       # where the slanting sills end: aft and up
VIEWS = [('in', EYE, (180, -4), 62, True), ('edge', (0, -4.8, 1.62), (180, -30), 62, True)]
low = lambda y: 0. if y > 0 else -y / SLOPE[0] * SLOPE[1]             # height of the sill aft of the hinge
wide = lambda y: 2.95 if y > 0 else 2.95 - 1.05 * (-y / SLOPE[0]) ** 1.3


def section(y, n=11):
    """the inside of the hull at a station: from its foot up the side and over to the middle, right half"""
    w = wide(y); pts = [(w, low(y))]
    for i in range(n): a = math.pi / 2 * i / (n - 1); pts.append((w - 1.25 + 1.25 * math.cos(a), max(low(y), UP - 1.35) + (UP - max(low(y), UP - 1.35)) * math.sin(a)))
    return pts + [(0., UP + .02)]


def pad(K, surf, us, vs, cell=.17, t=.020):
    """a blanket sewn in squares, four steps a square"""
    nu, nv = max(1, round((us[1] - us[0]) / cell)), max(1, round((vs[1] - vs[0]) / cell)); rows = []
    for i in range(4 * nu + 1):
        u = us[0] + (us[1] - us[0]) * i / (4 * nu); r = []
        for j in range(4 * nv + 1): v = vs[0] + (vs[1] - vs[0]) * j / (4 * nv); p, n = surf(u, v); h = t * (abs(math.sin(math.pi * i / 4)) * abs(math.sin(math.pi * j / 4))) ** .5; r.append(tuple(p + n * h))
        rows.append(r)
    K.loft('blanket', rows, sheet=True, wear=.3)


def hull(K):
    ys = [FORE, 11, 9, 7, 5, 3.5, 2.2, 1, 0, -1, -2, -3, -4, -5, -6, -7, -8, -9, -SLOPE[0]]
    for s in (-1, 1): K.loft('wall_', [[(s * x, y, z) for x, z in section(y)] for y in ys], sheet=True, wear=.3)
    # Frames every two feet, a flange on a web; under the roof they carry the blankets.
    for i in range(38):
        y = FORE - .3 - .61 * i
        if y < -SLOPE[0] + .3: break
        for s in (-1, 1):
            p = [(s * (x - .055), y, z) for x, z in section(y, 8) if z > low(y) - .01]; near_ = y < 6
            K.sweep('rib', p, [(-.045, -.012), (.045, -.012), (.045, .012), (-.045, .012)] if near_ else [(-.03, -.01), (.03, -.01), (.03, .01), (-.03, .01)], up=(0, 1, 0), caps=False)
    for s in (-1, 1):                                       # stringers, a cable tray, air ducts, folded seats along the side
        for z in (.55, 1.05, 1.55, 2.05): K.box('rib', (s * 2.915, 6.4, z), (.05, 13., .035), .004)
        K.box('wall_', (s * 2.82, 6.2, 2.52), (.16, 13.4, .20), .02, None, 3); K.tube('blanket', [(s * 1.95, y, 3.74 - .01 * (i % 2)) for i, y in enumerate(np.linspace(FORE, -6.5, 30))], .155, 14)
        for y in np.arange(FORE - .5, -6.4, -.92): K.lathe('steel', (s * 1.95, y, 3.74), [(.158, -.011), (.162, .0), (.158, .011)], 14, (0, 1, 0))
        for i in range(17):
            y = 9.4 - .56 * i; K.box('seatweb', (s * 2.78, y, .96), (.055, .47, .78), .022, None, 2); K.box('steel', (s * 2.735, y, .575), (.03, .50, .03), .010); K.box('steel', (s * 2.735, y, 1.345), (.03, .50, .03), .010)
            for q in (-.13, .13): K.loft('webbing', [[(s * (2.735 - .012 * math.sin(j)), y + q - .022, 1.33 - .085 * j), (s * (2.735 - .012 * math.sin(j)), y + q + .022, 1.33 - .085 * j)] for j in (0, 3, 6, 8)], sheet=True)
    # Blankets between the frames over the ramp, sewn in squares.
    for s in (-1, 1):
        for i in range(9):
            y0 = 1.05 - .61 * i; ya, yb = y0 - .05, y0 - .56
            def surf(u, v, s=s, y0=y0):
                y = y0 - u; p = section(y, 14); L = [0]; [L.append(L[-1] + math.hypot(p[j + 1][0] - p[j][0], p[j + 1][1] - p[j][1])) for j in range(len(p) - 1)]; t = max(0, min(v + 2.35 - min(low(y), 1.6), L[-1] - .01)); j = next(j for j in range(len(L) - 1) if t <= L[j + 1]); f = (t - L[j]) / max(1e-6, L[j + 1] - L[j]); a, b = p[j], p[j + 1]
                x, z = a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f; d = Vector((-(b[1] - a[1]), 0, b[0] - a[0])).normalized(); d = d if d.x < 0 or d.z < 0 else -d; return Vector((s * x, y, z)) + Vector((s * d.x, 0, d.z)) * .015, Vector((s * d.x, 0, d.z))
            pad(K, surf, (.05, .56), (0., 1.9))


def deck(k, y0, y1, rings=True):
    """a stretch of floor from y0 aft to y1: dark plates, four rails, rings in their dishes"""
    long, mid = y0 - y1, (y0 + y1) / 2
    for i in range(max(1, round(long / 1.02))):
        a, b = y0 - long * i / round(long / 1.02), y0 - long * (i + 1) / round(long / 1.02); k.box('deck', (0, (a + b) / 2, -.012), (2 * W, a - b - .006, .024), .002, wear=1.4)
    for x in (-1.62, -.56, .56, 1.62):
        for q in (-1, 1): k.box('rail', (x + q * .058, mid, .010), (.012, long, .040), .003, wear=1.6)
        k.box('steel', (x, mid, -.001), (.104, long, .010), .001)
        for i in range(int(long / .255)): k.cyl('rail', (x, y0 - .13 - .255 * i, .004), .019, .092, 8, axis=(1, 0, 0), bevel=0) if abs(x) < 1 or i % 2 else None
    for s in (-1, 1): k.box('rail', (s * (W - .045), mid, .030), (.090, long, .085), .008, wear=1.4)
    if not rings: return
    for i in range(int(long / .508)):
        for x in (-2.18, -1.09, 0., 1.09, 2.18):
            y = y0 - .25 - .508 * i; k.lathe('steel', (x, y, .0), [(.066, .0015), (.052, .002), (.030, -.012), (0, -.013)], 12) if y < 5 else None; k.tube('steel', [(x + .034 * math.cos(a), y + .034 * math.sin(a), .002 + .003 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 9)], .0065, 4) if y < 2 else None


def ramp(K):
    r = K.frame((0, 0, 0), part='ramp'); deck(r, -.02, -LONG)
    for i in range(12): r.box('rib', (0, -.3 - .5 * i, -.16), (2 * W - .1, .05, .27), .006)
    for s in (-1, 1): r.box('rib', (s * (W - .06), -LONG / 2, -.16), (.10, LONG, .28), .01)
    r.box('hull', (0, -LONG / 2, -.312), (2 * W, LONG, .02), .004)
    for i in range(27): r.box('rail', (-W + .10 + .202 * i, -LONG - .055, -.020), (.128, .150, .030), .008, (R(8), 0, 0), wear=1.8)                 # its teeth
    r.box('yellow', (0, -LONG + .20, .0015), (2 * W - .3, .075, .003), .001, wear=1.2)
    for s in (-1, 1): r.box('yellow', (s * 2.40, -LONG / 2, .0015), (.05, LONG - .4, .003), .001, wear=1.2)
    d = K.frame((0, -SLOPE[0] + .1, UP - .05), part='door'); sheet(d.frame((0, 0, .0), (math.pi, 0, 0)), 'hull', [(-2.42, -4.98), (2.42, -4.98), (1.90, .0), (-1.90, .0)], z=.0, t=.0); sheet(d, 'wall_', [(-1.90, .0), (1.90, .0), (2.42, 4.98), (-2.42, 4.98)], z=.05); d.box('rib', (0, 4.94, .0), (4.82, .10, .13), .02, None, 3)                             # folded up under the roof, seen from below
    for i in range(9): d.box('rib', (0, .3 + .56 * i, .095), (3.62 + .10 * i, .06, .09), .008)
    for s in (-1, 0, 1): d.box('rib', (s * 1.55, 2.45, .090), (.07, 4.8, .08), .008)


def sills(K):
    """the slanting edges of the open tail, beams with round holes"""
    for s in (-1, 1):
        path = [(s * (wide(-t * SLOPE[0]) - .10), -t * SLOPE[0], low(-t * SLOPE[0]) + .06) for t in np.linspace(.0, 1., 15)]; K.sweep('rib', path, [(-.11, -.13), (.11, -.13), (.11, .15), (-.11, .15)], up=(0, 0, 1))
        for i in range(24):
            t = .03 + i * .0395; a = Vector((s * (wide(-t * SLOPE[0]) - .215), -t * SLOPE[0], low(-t * SLOPE[0]) + .07)); K.lathe('black', a, [(.052, .0005), (0, .0008)], 16, (-s, 0, 0)); K.lathe('rail', a, [(.062, .000), (.062, .004), (.054, .006), (.050, .000)], 16, (-s, 0, 0))
        for t in (.12, .55): p = Vector((s * (wide(-t * SLOPE[0]) - .34), -t * SLOPE[0], low(-t * SLOPE[0]) + .55)); K.tube('steel', [tuple(p), tuple(p + Vector((s * .02, -1.1, 1.05)))], .042, 14); K.tube('black', [tuple(p + Vector((0, -.1, .1))), tuple(p + Vector((s * .01, -.55, .52)))], .058, 14)
        # Red and green, a box on each side by the ramp; the loadmaster's panel; a bottle; a net.
        b = K.on((s * 2.44, -2.5, 2.46), (-.6, -s * .8, 0), (0, 0, 1)); b.box('black', (0, 0, .03), (.20, .36, .06), .012, None, 3)
        for v, m in ((.085, 'jumpred'), (-.085, 'jumpgreen')): b.lathe(m, (0, v, .06), [(.066, .0), (.062, .018), (.040, .034), (0, .040)], 24); b.lathe('black', (0, v, .06), [(.080, .0), (.080, .030), (.070, .034), (.069, .0)], 24)
    p = K.on((-2.72, -.35, 1.42), (0, 1, 0), (0, 0, 1)); p.box('panel', (0, 0, .03), (.52, .64, .06), .010, None, 3)
    for i in range(5):
        for j in range(5): p.toggle(-.19 + .095 * i, -.22 + .10 * j, .061, 1 if (i + j) % 3 else -1, r=.006)
    p.box('screen', (.06, .275, .062), (.30, .055, .003), .001)
    for s in (-1, 1):                                       # steel cables for whoever hooks on
        for x in (.62, 1.38): K.tube('steel', [(s * x, y, 2.98 - .05 * math.sin(math.pi * (FORE - y) / (FORE + 5.4))) for y in np.linspace(FORE, -5.4, 26)], .0065, 6)
        for i in range(5): K.loft('grip', [[(s * .62 - .016, -4.4 + .20 * i + .05 * math.sin(j + i), 2.93 - .085 * j), (s * .62 + .016, -4.4 + .20 * i + .05 * math.sin(j + i + .4), 2.93 - .085 * j)] for j in range(4 + i % 3)], sheet=True)


def build():
    K = Kit(); hull(K); deck(K, FORE, 0.); ramp(K); sills(K)
    K.box('wall_', (0, FORE + .05, UP / 2), (6., .1, UP), .01); K.box('black', (1.6, FORE - .02, 1.05), (.86, .05, 1.95), .02); K.box('lampface', (1.6, FORE - .03, 2.25), (.5, .04, .08), .01)
    for y in np.arange(FORE - 1.2, -2.6, -2.44):
        for s in (-1, 1): K.box('black', (s * 1.18, y, UP - .06), (.24, .34, .10), .02, None, 3); K.box('lampface', (s * 1.18, y, UP - .114), (.17, .26, .012), .004); K.lamp('cabin', (s * 1.18, y, UP - .13), .17, .26, 16.)
    return K


INFO = dict(slope=SLOPE, long=LONG)
OPEN = {}; SHUT = {'ramp': dict(turn=(-21.65, (1, 0, 0))), 'door': dict(turn=(-21.65, (1, 0, 0)))}
GRAIN = lambda p: .24 + .05 * max(0, (p - Vector((0, -2, 1))).length - 3)
