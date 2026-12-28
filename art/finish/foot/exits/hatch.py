"""A way out through the floor: the dim room behind the seats of a flying wing, racks and lamps, and a square of day in its floor with a ladder folded away beside it. Two doors: one that
drops open to the side, and one that swings down and aft and is the slide itself. Our own drawing. X right, Y forward, Z up; the origin is the middle of the hole, at the floor.
The hull below it is a hand thick: one sees it all round the hole."""
from shapes import *
from parts import quilt                                    # the cockpits' sewn blankets
MATERIALS.update({
    'blanket': ((.330, .345, .310), .90, 0, 3, 1.0, (.42, .42, .38), .3, 0),
    'dark_':   ((.270, .290, .275), .56, 0, 0, 1.0, (.42, .42, .40), .6, 0),                                                # grey with a breath of green, as such rooms are painted
    'rack_':   ((.150, .158, .156), .50, 0, 1, 1.0, (.34, .34, .33), .7, 0),
    'mat_':    ((.044, .047, .048), .84, 0, 6, 1.6, (.12, .12, .12), .6, 0),
    'edge_':   ((.640, .400, .030), .50, 0, 0, 1.0, (.14, .13, .12), 1.0, 0),
    'amber':   ((.900, .420, .080), .50, 0, 9, 0., (0, 0, 0), 0, 1),
    'skin_':   ((.050, .054, .060), .48, 0, 0, .5, (.12, .12, .12), .2, 0),
}); MAT.update({n: i for i, n in enumerate(MATERIALS)})
W, L_, DEEP = .78, 1.10, .34                                # the hole, across and along; how thick floor and hull are together
EYE = (.0, -.62, 1.02)
VIEWS = [('open', EYE, (0, -62), 66, True), ('in', EYE, (0, -40), 66, False)]


def hole(K):
    F = K.frame((0, 0, 0)); grow = lambda a, r=.09: rrect(W + 2 * a, L_ + 2 * a, r + a, n=7, cy=0)
    tunnel(F, 'dark_', [(grow(.0), -.012), (grow(.0), -.12), (grow(-.012), -.14), (grow(-.012), -.20), (grow(.0), -.22), (grow(.0), -DEEP + .03)], 'in', wear=.8); tunnel(F, 'skin_', [(grow(.0), -DEEP + .03), (grow(.02), -DEEP), (grow(.06), -DEEP - .004)], 'in'); tunnel(F, 'seal', [(grow(.0), -.205), (grow(-.018), -.212), (grow(-.020), -.226), (grow(.0), -.236)], 'in')
    tunnel(F, 'steel', [(grow(.0), -.014), (grow(.004), .004), (grow(.016), .010), (grow(.046), .010), (grow(.052), .0)], 'in', wear=1.4); sheet(F, 'mat_', [(-1.05, -1.75), (1.05, -1.75), (1.05, 1.55), (-1.05, 1.55)], [grow(.050)], z=.0, wear=.6)
    n = 26; ring = [Vector((x, y, .0125)) for x, y in grow(.115, .09)]; per = [0]; [per.append(per[-1] + (ring[(i + 1) % len(ring)] - ring[i]).length) for i in range(len(ring))]
    def along(d): d %= per[-1]; i = next(i for i in range(len(ring)) if d <= per[i + 1]); f = (d - per[i]) / max(1e-6, per[i + 1] - per[i]); return ring[i].lerp(ring[(i + 1) % len(ring)], f)
    for i in range(n): a, b = along(per[-1] * i / n), along(per[-1] * (i + .52) / n); u = (b - a).normalized(); v = Vector((-u.y, u.x, 0)); q = [a - v * .042 - u * .014, b - v * .042 - u * .014, b + v * .042 + u * .014, a + v * .042 + u * .014]; F.box('edge_', tuple((a + b) / 2 - Vector((0, 0, .012))), ((b - a).length, .084, .006), .0015, (0, 0, math.atan2(u.y, u.x)))
    for x in (-1, 1):
        for y in (-.36, .0, .36): F.box('steel', (x * (W / 2 - .012), y, -.165), (.030, .060, .030), .005)
        bar(F, 'edge_', [(x * .60, -.36, .0), (x * .60, -.36, .15), (x * .60, .36, .15), (x * .60, .36, .0)], .014, 14, feet=[(x * .60, -.36, .004), (x * .60, .36, .004)])
    # the lever, under a small cage; what it does stands beside it
    F.box('dark_', (.60, -.50, .25), (.080, .070, .50), .010, None, 3); F.box('steel', (.60, -.50, .006), (.150, .130, .012), .004); p = F.frame((.60, -.50, .46));                       # on a post beside whoever kneels at the hole: where his hand can reach it
    p.box('dark_', (0, 0, .045), (.18, .26, .09), .012, None, 3); h = p.frame((0, .03, .092), part='lever'); h.cyl('steel', (0, 0, .0), .030, .030, 24, axis=(1, 0, 0)); h.box('edge_', (0, -.085, .034), (.030, .170, .022), .007, (R(-14), 0, 0), 3); h.cyl('grip', (0, -.170, .058), .018, .075, 20, axis=(1, 0, 0), bevel=.005); letters(p, 'HATCH', 0, .108, .0912, .018, 'yellow'); letters(p, 'PULL', 0, -.108, .0912, .014, 'yellow')
    b = F.frame((-.70, .56, .0)); b.box('black', (0, 0, .035), (.16, .24, .07), .012, None, 3)
    for v, m in ((.055, 'jumpred'), (-.055, 'jumpgreen')): b.lathe(m, (0, v, .07), [(.042, .0), (.040, .010), (.026, .020), (0, .024)], 22); b.lathe('black', (0, v, .07), [(.052, .0), (.052, .018), (.046, .021), (.045, .0)], 22)


def doors(K):
    # it drops: hinged on the left edge, hanging in the wind
    d = K.frame((-W / 2, 0, -DEEP + .06), part='drop'); a = d.frame((0, 0, 0), (0, R(97), 0)); plate_ = [(x + W / 2 + .004, y) for x, y in rrect(W - .012, L_ - .012, .085, n=7, cy=0)]; sheet(a, 'dark_', plate_, z=.045, wear=.8); tunnel(a, 'steel', [(plate_, -.045), (plate_, .045)], wear=.6); back = a.frame((0, 0, 0)); back.M = a.M @ Matrix.Rotation(math.pi, 4, 'Y'); sheet(back, 'skin_', [(-x, y) for x, y in plate_][::-1], z=.045)
    for y in (-.36, 0, .36): a.box('dark_', (W / 2, y, .065), (W - .10, .040, .045), .008)
    for x in (.16, .62): a.box('dark_', (x, 0, .062), (.040, L_ - .12, .040), .008)
    # it is the slide: hinged forward, down and aft, polished by those who went before
    s = K.frame((0, L_ / 2, -DEEP + .05), part='slide'); c = s.frame((0, 0, 0), (R(38), 0, 0)); long = 1.62; rim = [(x, y - long / 2) for x, y in rrect(W - .04, long, .10, n=7, cy=0)]; sheet(c, 'steel', rim, z=.0, wear=.5); tunnel(c, 'dark_', [(rim, -.09), (rim, .0)], wear=.6); under = c.frame((0, 0, 0)); under.M = c.M @ Matrix.Rotation(math.pi, 4, 'Y'); sheet(under, 'skin_', [(-x, y) for x, y in rim][::-1], z=.09)
    for x in (-1, 1): c.box('dark_', (x * (W / 2 - .040), -long / 2, .060), (.036, long - .10, .120), .012, None, 3); c.box('edge_', (x * (W / 2 - .040), -long / 2, .122), (.022, long - .14, .008), .003)
    for x in (-1, 1): K.frame((0, 0, 0), part='rams').tube('steel', [(x * (W / 2 - .02), .30, -.10), (x * (W / 2 - .02), -.35, -.62)], .020, 12)


def room(K):
    for x in (-1, 1):
        K.loft('dark_', [[(x * 1.05, y, 0.), (x * 1.10, y, .55), (x * 1.02, y, 1.05), (x * .70, y, 1.42), (0, y, 1.50)] for y in (1.55, .5, -.6, -1.75)], sheet=True, wear=.4)
        for y in (1.30, .62, -.06, -.74, -1.42): K.sweep('dark_', [(x * .99, y, .02), (x * 1.04, y, .55), (x * .97, y, 1.03), (x * .67, y, 1.375), (x * .10, y, 1.455)], [(-.035, -.012), (.035, -.012), (.035, .02), (-.035, .02)], up=(0, 1, 0), caps=False, wear=1.2)
        for i, y in enumerate((.96, .28, -.40, -1.08)):
            r = K.on((x * .985, y, .30), (0, -x, 0), (0, 0, 1)); r.box('rack_', (0, .17, .05), (.52, .42, .12), .008, None, 3, wear=1.4); r.box('panel', (0, .17, .113), (.46, .34, .006), .002)
            for j in range(4):
                for q in range(3): r.cyl('steel', (-.17 + .11 * j, .06 + .11 * q, .118), .011, .010, 12)
            for j in range(5): r.box('screen' if (i + j) % 3 else 'amber', (-.02 + .034 * j, .345, .118), (.022, .009, .003), .001)
            placard(r, .12, .275, .13, .060, 3, z=.1165)
            for q in (-1, 1): r.tube('black', [(q * .16, -.05, .05), (q * .17, -.16, .06), (q * .12, -.26, .03), (q * .15, -.32, .0)], .014, 8)
        K.tube('black', [(x * .90, y, 1.06 + .012 * math.sin(3 * y)) for y in np.linspace(1.55, -1.75, 14)], .022, 8); K.tube('edge_', [(x * .84, y, 1.12) for y in np.linspace(1.55, -1.75, 6)], .012, 8)
    # sewn blankets between the ribs, over the racks
    prof = [Vector((1.10, .55)), Vector((1.02, 1.05)), Vector((.70, 1.42)), Vector((.12, 1.496))]
    def skin(x):
        def surf(u, v):
            for a, b in zip(prof, prof[1:]):
                l = (b - a).length
                if v <= l or b == prof[-1]: break
                v -= l
            d = (b - a) / l; p = a + d * v; return (x * p.x, u, p.y), (-x * d.y, 0, d.x)
        return surf
    for x in (-1, 1):
        for y0, y1 in ((.68, 1.24), (.00, .56), (-.68, -.12), (-1.36, -.80)): quilt(K, skin(x), (y0, y1), (.18, .88), t=.022, cell=.14, mat='blanket')
    # the backs of the seats before one, the glow of the flight deck past them; behind one a wall
    for x in (-.50, .50): s = K.frame((x, 1.42, 0)); s.box('dark_', (0, 0, .62), (.50, .14, 1.05), .05, (R(8), 0, 0), 4); s.box('seatpad' if 'seatpad' in MAT else 'black', (0, -.075, .72), (.40, .03, .70), .02, (R(8), 0, 0), 3); s.box('black', (0, .02, 1.22), (.30, .12, .20), .04, None, 4)
    for x in (-.62, -.22, .22, .62): K.box('screen', (x, 2.55, .98), (.30, .01, .20), .004)
    K.box('black', (0, 2.62, .80), (2.1, .06, 1.6), .01); K.box('dark_', (0, -1.78, .75), (2.2, .05, 1.5), .01)
    for y in (.75, -.55): K.box('black', (0, y, 1.452), (.12, .30, .05), .014, None, 3); K.box('amber', (0, y, 1.424), (.075, .24, .008), .003); K.lamp('cabin', (0, y, 1.41), .08, .24, 3.2)
    # a ladder folded on the wall
    for q in (-1, 1): K.box('alloy', (-.905, -1.28 + q * .15, .62), (.030, .030, .92), .006)
    for i in range(4): K.cyl('alloy', (-.905, -1.28, .28 + .24 * i), .012, .30, 12, axis=(0, 1, 0))


def build():
    K = Kit(); hole(K); doors(K); room(K); return K


SHUT = {'drop': dict(turn=(-97, (0, 1, 0))), 'slide': dict(turn=(-38, (1, 0, 0))), 'rams': dict(gone=1)}; OPEN = {}
LIFT, GAIN = .52, 1.55
GRAIN = lambda p: .11 + .08 * max(0, p.length - 1.0)
