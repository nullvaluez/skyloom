"""The cockpit of a sailplane as its pilot sees it lying down: a white rim close round him, a small panel on its stalk, a stick, two red knobs; and the frame of its canopy, which flies off.
Our own drawing. X right, Y forward, Z up; the origin is the pilot's eye."""
from shapes import *
MATERIALS.update({
    'gel':     ((.640, .642, .640), .22, 0, 9, 0., (.5, .5, .5), .0, 0),
    'cloth_':  ((.105, .112, .122), .94, 0, 3, 1.2, (.16, .16, .17), .3, 0),
    'shell':   ((.260, .266, .272), .60, 0, 0, .8, (.2, .2, .2), .2, 0),
    'blue_':   ((.020, .070, .300), .40, 0, 0, .5, (.2, .2, .3), .4, 0),
    'green_':  ((.020, .200, .060), .40, 0, 0, .5, (.2, .3, .2), .4, 0),
    'needle':  ((.900, .890, .850), .50, 0, 9, 0., (0, 0, 0), 0, 0),
}); MAT.update({n: i for i, n in enumerate(MATERIALS)})
EYE = (0., 0., 0.)
VIEWS = [('in', EYE, (0, -20), 66, False), ('side', EYE, (-45, -35), 66, True)]
RIM = -.185                                                 # m the rim lies under the eye


def width(y):
    """half the opening at a place along it"""
    if y > .15: return .288 * math.sqrt(max(0., 1 - ((y - .15) / 1.10) ** 2)) ** .9
    return .288 * math.sqrt(max(0., 1 - ((.15 - y) / .78) ** 2)) ** .6
def outline(a=0., n=30):
    ys = [.15 + 1.095 * math.sin(math.pi / 2 * i / n) for i in range(n + 1)] ; back = [.15 - .775 * math.sin(math.pi / 2 * i / n) for i in range(1, n + 1)]
    right = [(width(y) + a, y + a * (1 if y > 1. else 0)) for y in reversed(back)] + [(width(y) + a, y + (a if y > 1.1 else 0)) for y in ys]
    return right + [(-x, y) for x, y in reversed(right)][1:-1]
high = lambda y: RIM + .030 * max(0, -y) - .055 * max(0, (y - .35)) ** 1.3


def rim(K):
    rows = lambda a, dz: [(x, y, high(y) + dz) for x, y in outline(a)]
    def skin(mat, list_, K=K): K.loft(mat, [rows(a, dz) for a, dz in list_], close=True, sheet=True)
    skin('gel', [(.085, -.075), (.052, -.026), (.030, -.006), (.012, .0), (.0, -.004), (-.004, -.012)]); skin('seal', [(-.003, -.010), (-.010, -.006), (-.014, -.014), (-.012, -.022)]); skin('shell', [(-.012, -.018), (-.014, -.09), (-.010, -.20), (.004, -.34), (-.016, -.56)], K.frame((0, 0, 0), part='tub'))   # down to under the edge of the floor; tub: what one sees through the opening only
    for s in (-1, 1):                                       # belts, side pockets, the knobs that let the canopy go
        p = K.frame((s * .262, .30, -.300)); p.box('cloth_', (0, 0, 0), (.022, .300, .150), .010, None, 3)
        k = K.on((s * .268, .385, RIM - .030), (0, -s, 0), (0, 0, 1)).frame((0, 0, 0), part='knob%d' % (s > 0)); k.cyl('steel', (0, 0, .010), .006, .050, 14); k.lathe('grip', (0, 0, .030), [(.0, .0), (.013, .002), (.019, .010), (.019, .017), (.012, .025), (0, .027)], 24)
    K.box('steel', (-.250, .12, -.262), (.010, .46, .010), .003); l = K.frame((-.243, .10, -.255)); l.cyl('blue_', (0, 0, .020), .014, .070, 20, axis=(.25, .1, 1)); K.cyl('green_', (-.246, .34, -.292), .010, .026, 18, axis=(1, 0, 0)); K.cyl('yellow', (.030, .60, -.452), .016, .022, 20, axis=(0, -1, 0))


def panel(K):
    P = K.on((0, .640, -.330), (1, 0, 0), (0, -.20, 1)); face = [(-.150, -.150), (.150, -.150), (.172, -.020), (.160, .080), (.110, .136), (0, .150), (-.110, .136), (-.160, .080), (-.172, -.020)]; face = [tuple(p) for p in face]
    dials = [(-.082, .050, .040), (.082, .050, .040), (-.050, -.050, .0285), (.050, -.050, .0285), (0, .098, .0285)]; hole = lambda x, y, r: [(x + r * math.cos(a), y + r * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 25)[:-1]]
    sheet(P, 'panel', face, [hole(*d) for d in dials], z=.0, grain=.05); tunnel(P, 'shell', [(face, -.10), (face, .0)], wear=.4)
    for n, (x, y, r) in enumerate(dials):
        d = P.frame((x, y, 0)); d.lathe('black', (0, 0, 0), [(r + .003, .001), (r + .001, .005), (r - .003, .0035), (r - .0035, -.006), (0, -.0065)], 30)
        for i in range(25): a = R(225 - 270 * i / 24 if n != 1 else 90 - 360 * i / 25); q = .0045 if i % 4 == 0 else .0028; m = r - .008; d.box('needle', (m * math.cos(a), m * math.sin(a), -.0055), (.0009 if i % 4 else .0016, q * 1.6, .0004), 0, (0, 0, a - math.pi / 2))
        a = R((140, 40, 200, 180, 95)[n]); h = d.frame((0, 0, -.0045), part='hand%d' % n); h.box('needle', (.36 * r * math.cos(a), .36 * r * math.sin(a), .0), (.0026, r * .78, .0008), .0003, (0, 0, a - math.pi / 2)); d.cyl('black', (0, 0, -.003), r * .13, .004, 16)
        for t in (45, 135, 225, 315): d.screw((r + .009) * math.cos(R(t)), (r + .009) * math.sin(R(t)), 0, .0022) if r > .03 else None
    P.box('black', (0, .012, .010), (.092, .060, .022), .006, None, 3); P.box('screen', (0, .013, .0215), (.080, .048, .002), .0005); P.box('panel', (0, -.108, .006), (.200, .040, .012), .003)
    for i in range(4): P.knob(-.066 + .044 * i, -.108, .012, .008, .012)
    K.loft('cloth_', [[(x * w, y, z) for x, z in ((-1, -.055), (-.9, -.020), (-.55, .010), (0, .022), (.55, .010), (.9, -.020), (1, -.055))] for w, y in ()] or [[(.178 * math.sin(a) * w, y, -.205 + dz + .040 * math.cos(a)) for a in np.linspace(-1.45, 1.45, 13)] for w, y, dz in ((1.0, .590, .0), (1.0, .66, .004), (.96, .80, -.012), (.86, .92, -.040))], sheet=True)
    K.sweep('shell', [(0, .70, -.46), (0, .76, -.62), (0, .84, -.76)], [(-.05, -.02), (.05, -.02), (.05, .02), (-.05, .02)], up=(1, 0, 0))


def seat_(K):
    K = K.frame((0, 0, 0), part='tub')
    K.loft('shell', [[(x * width(y) - x * .008, y, z - .30 * (1 - x * x) * .28) for x in np.linspace(-1, 1, 9)] for y, z in ((1.0, -.60), (.70, -.66), (.40, -.70), (.10, -.66), (-.15, -.52), (-.36, -.32), (-.50, -.16))], sheet=True); K.loft('cloth_', [[(x, y, z - .30 * (1 - (x / .24) ** 2) * .28) for x in np.linspace(-.22, .22, 9)] for y, z in ((.42, -.665), (.10, -.625), (-.13, -.485), (-.34, -.295))], sheet=True)
    s = K.frame((0, .32, -.66), part='stick'); s.tube('black', [(0, 0, 0), (0, .01, .10), (0, -.005, .20)], .010, 12); s.lathe('black', (0, -.008, .20), [(.014, .0), (.017, .02), (.015, .05), (.018, .09), (.016, .115), (0, .120)], 22, (0, -.12, 1)); s.cyl('grip', (0, -.040, .300), .006, .008, 14, axis=(0, -1, .2))
    for x in (-.105, .105): K.loft('blue_', [[(x - .022, y, z), (x + .022, y, z)] for y, z in ((-.36, -.20), (-.20, -.36), (-.02, -.47), (.10, -.52))], sheet=True)
    K.box('needle', (0, 1.02, -.655), (.16, .02, .05), .006); [K.box('black', (x, 1.00, -.62), (.085, .03, .12), .008, None, 2) for x in (-.09, .09)]


def canopy(K):
    """hinged at its rear upper end; drawn shut"""
    c = K.frame((0, -.62, .02), part='canopy'); k = c.frame((0, 0, 0)); k.M = Matrix(); ring = [(x, y, high(y) + .014) for x, y in outline(.006)]; k.loft('gel', [[(x * q, y * (1 if y < .9 else q), z + dz) for x, y, z in ring] for q, dz in ((1.04, -.012), (1.045, .010), (1.0, .026), (.955, .022), (.95, .0))], close=True, sheet=True)
    dome = lambda y: .30 * math.sqrt(max(0, 1 - ((y - .05) / (1.20 if y > .05 else .72)) ** 2))
    for y0 in (.62,): k.sweep('gel', [(width(y0) * math.cos(a), y0 - .02 * math.sin(a), high(y0) + (dome(y0) - RIM * .55) * math.sin(a)) for a in np.linspace(0, math.pi, 17)], [(-.009, -.006), (.009, -.006), (.009, .006), (-.009, .006)], up=(0, 1, 0), caps=False)
    k.loft('grip', [[(.0 - .0012, .92 - .010 * i, .035 + .0040 * i + .003 * math.sin(i)), (.0012, .92 - .010 * i, .036 + .0040 * i + .003 * math.sin(i))] for i in range(12)], sheet=True)


def build():
    K = Kit(); rim(K); panel(K); seat_(K); canopy(K); K.lamp('cabin', (0, .3, .4), .4, .4, .5); return K


OPEN = {'canopy': dict(gone=1)}
GRAIN = lambda p: .07
