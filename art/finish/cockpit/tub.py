"""What every single-seat jet has round the pilot's legs and behind his head. The Vector and the F-35A have their own; the older jets share these."""
from shell import *
from controls import *


def footwell(K, w=1.02, far=1.13, side='wall'):
    """floor with grip strips, the bulkheads ahead and behind, cables, two pedals"""
    K.box('black', (0, .05, -.80), (w, 2.2, .02), .002); K.box('panel', (0, -.56, -.47), (w - .02, .03, .66), .004); K.box(side, (0, far, -.57), (w - .02, .03, .50), .004); K.box('panel', (0, .62, -.7885), (.52, .62, .004), .001)
    for i in range(-5, 6):
        for j in range(12): K.box('rubber', (i * .046 + (j % 2) * .023, .34 + j * .050, -.786), (.030, .0055, .0026), .0012, (0, 0, .7 if (i + j) % 2 else -.7), 1, wear=.4)
    for x in (-.30, -.10, .10, .30): K.box('frame', (x, far - .025, -.57), (.022, .03, .50), .004)
    for z, r, m in ((-.34, .007, 'black'), (-.45, .005, 'webbing')): K.cable(bez([(-.42, far - .04, z), (-.1, far - .055, z - .05), (.2, far - .045, z - .02), (.42, far - .04, z - .06)], 30), r, range(4, 30, 6), m)
    for q in (-1, 1):
        K.box('steel', (q * .125, .84, -.62), (.105, .012, .10), .004, (R(-24), 0, 0))
        for i in range(6): K.box('rubber', (q * .125, .8315 - .0032 * i, -.655 + i * .014), (.094, .005, .005), .001, (R(-24), 0, 0))


def behind(K, S, boxes=('MISSION COMPUTER',), arch='frame', deck=-.145):
    """the arch, the deck behind it with its boxes, the seat and the spine of the aircraft"""
    a = [tuple(p) for p in S.data['arch']]; a = [(x * .985, y + .016, z - .016) for x, y, z in a]
    K.sweep(arch, a, [(-.024, -.010), (-.022, .010), (-.010, .014), (.010, .014), (.022, .010), (.024, -.010)], (0, 1, 0)); K.tube('rubber', [(x, y + .028, z - .004) for x, y, z in a], .0055, 8, up=(0, 1, 0))
    for i in range(3, 39, 5): n = Vector((-a[i][0], 0, .08 - a[i][2])).normalized(); K.lathe('steel', Vector(a[i]) + n * .0135, [(.0046, 0), (.0042, .0012), (0, .0015)], 10, n)
    K.loft('panel', [[(x, y - .02, z) for x, y, z in a], [(x * .8, y - .02, -.10) for x, y, z in a]], sheet=True); K.box('black', (0, -.95, deck), (.90, .95, .02), .004)
    for q in (-1, 1):
        blackbox(K.frame((q * .235, -.66, deck + .010)), .200, .280, .085, (boxes[(q > 0) % len(boxes)], 'UNIT %d' % (1 + (q > 0)), 'HANDLE WITH CARE'), 0); K.cable(bez([(q * .10, -.52, deck + .045), (q * .02, -.60, deck + .075), (q * .02, -.80, deck + .055), (q * .14, -.95, deck + .035)], 24), .0060, range(4, 24, 6))
    ejection_seat(K)


def centre_stick(K, at=(0, .335, -.375), elbow=(.285, .010, -.480), shoulder=(.195, -.090, -.215)):
    """a stick between the knees: the column from the floor, a fighter's grip, the right hand"""
    x, y, z = at; T = K.frame(at, part='stick', pivot=(0, 0, -.40)); T.tube('alloy', [(0, .012, -.420), (0, .012, -.220), (0, .004, -.070), (0, 0, 0)], .0145, 18)
    for i in range(7): K.lathe('rubber', (x, y + .012, z - .420 + i * .011), [(.062 - .0065 * i, 0), (.066 - .0065 * i, .004), (.056 - .0065 * i, .011)], 28, wear=.3)
    stick(T.frame((0, 0, -.004)), elbow, shoulder); K.rub((x, y, z + .06), .10)


def big_lever(L, text, tip='red', part=None, length=.072):
    """a striped lever on its own plate: canopy locks, brakes, emergency gear"""
    L.box('black', (0, 0, -.006), (.124, .062, .012), .003); L.box('panel', (0, 0, .001), (.120, .058, .006), .002); hazard(L.frame((0, .0232, .0040)), .112, .0062)
    J = L.frame((-.032, -.004, .006), (0, 0, R(-12)), part=part); J.lathe('steel', (0, 0, 0), [(.0120, 0), (.0120, .008), (.0095, .010), (0, .010)], 20); J.box(tip, (length * .47, 0, .012), (length * .97, .0125, .008), .003, None, 3)
    J.lathe(tip, (length, 0, .012), [(0, -.010), (.0085, -.009), (.010, 0), (.0085, .009), (0, .010)], 20); L.text(text, (.030, -.0200, .0043), .0058)


def hose(K, S, at=.60):
    """the oxygen hose from the right wall to the vest"""
    p = bez([(S.sill(at)[0] - .062, at, S.sill(at)[1] - .14), (.385, at - .08, -.33), (.34, .36, -.40), (.25, .20, -.42), (.14, .06, -.36)], 60); corrugated(K, p)


def lamp_on_cord(K, S, f=.455):
    """the utility lamp under the right rail, on its coiled cord"""
    x, z = S.sill(f); N = K.frame((x - .046, f, z - .030), (R(20), R(-24), 0))
    N.lathe('black', (0, 0, 0), [(0, -.034), (.0070, -.034), (.0085, -.031), (.0085, -.012), (.0095, -.011), (.0095, .008), (.0085, .009), (.0088, .012), (.0112, .016), (.0112, .030), (.0100, .032), (.0092, .029)], 28, (0, 1, 0)); N.lathe('white', (0, .0285, 0), [(.0092, 0), (0, .001)], 24, (0, 1, 0), wear=0); N.lathe('red', (0, .0205, .0112), [(.0028, 0), (.0024, .0012), (0, .0014)], 12)
    cord = [(x - .050 + .0070 * math.cos(i * .33), f - .003 - .00060 * i, z - .072 - .00040 * i + .0070 * math.sin(i * .33)) for i in range(228)]; K.tube('black', cord, .0016, 8, slack=swing); K.tube('black', bez([cord[0], (x - .052, f - .009, z - .058), (x - .048, f - .019, z - .040)], 10), .0016, 8)


def pocket(K, S, f=.300, d=-.132, cards=(('NORMAL PROCEDURES', 'BEFORE TAKEOFF'), ('APPROACH CHARTS', 'SHEET 4 OF 9'))):
    """a canvas pocket with two dog-eared cards"""
    M = S.wall_frame(K, 1, f, d); M.box('canvas', (0, -.012, .006), (.180, .092, .018), .008, None, 4, wear=.3); M.box('canvas', (0, .0245, .0150), (.183, .034, .0036), .0016, (R(-3), 0, 0)); M.box('steel', (0, .012, .0178), (.018, .010, .0024), .001)
    for y in (.0105, .0385):
        for i in range(27): M.box('webbing', ((i - 13) * .0066, y, .0171), (.0040, .0007, .0005), 0, (0, 0, .06), wear=0)
    for (dx, dy, a, w_), lines in zip(((-.030, .047, .05, .100), (.044, .043, -.07, .072)), cards):
        C = M.frame((dx, dy - .011, .004 + (dx > 0) * .0022), (0, 0, a)); C.box('paper', (0, 0, 0), (w_, .050, .0011), .0005); C.box('red' if dx < 0 else 'frame', (0, .0215, .0006), (w_ - .004, .0044, .0002), 0, wear=.3)
        for i, t in enumerate(lines): C.text(t, (0, .0145 - i * .0058, .0007), .0036 - i * .0008, ink='printShade')
