"""The door of an airliner from inside, and what stands round it: frame, leaf with its slide, two kinds of handle, grab bars, the crew's seat, the first rows of the cabin.
Our own drawing after how such doors are made; no type's exact copy. The wall is drawn upright: the game bends it to the hull it stands in (set-glsl.js)."""
from shapes import *

W, H, X = .86, 1.86, .17                                    # the opening, and how thick the wall is
EYE = (1.25, 0., 1.62)
PORTAL = dict(at=(0., 0., H / 2), out=(-1., 0., 0.), up=(0., 0., 1.), half=(W / 2, H / 2), r=.10)


def leaf(K):
    """the door: x forward, y up, z into the cabin; its own part, hung at its forward edge"""
    L = K.on((0, 0, 0), (0, 1, 0), (0, 0, 1)).frame((0, 0, 0), part='leaf', pivot=(W / 2, H / 2, 0))
    pane = [(x - .20, y) for x, y in rrect(.150, .235, .045, n=5, cy=1.40)]; out = rrect(W - .012, H - .012, .10, n=8)
    sheet(L, 'lining2', out, [pane], z=.150, t=.004, wear=.4); back = L.frame((0, 0, 0)); back.M = L.M @ Matrix.Rotation(math.pi, 4, 'Y')
    sheet(back, 'hull', [(-x, y) for x, y in out][::-1], [[(-x, y) for x, y in pane][::-1]], z=.004, t=.0)
    tunnel(L, 'hull', [(out, -.002), (out, .052)], wear=.2); tunnel(L, 'seal', [(rrect(W + .006, H + .006, .104, n=8, rb=None), .052), (rrect(W + .012, H + .012, .106, n=8), .062), (rrect(W + .006, H + .006, .104, n=8), .072)]); tunnel(L, 'lining2', [(out, .072), (out, .150)], wear=.3)
    grow = lambda a: [(x - .20, y) for x, y in rrect(.150 + 2 * a, .235 + 2 * a, .045 + a, n=5, cy=1.40)]
    tunnel(L, 'lining', [(grow(0), .008), (grow(.002), .150), (grow(.010), .172), (grow(.026), .176), (grow(.034), .170), (grow(.036), .150)], 'in', wear=.3); tunnel(L, 'seal', [(grow(-.012), .010), (grow(-.012), .020), (grow(0), .022)], 'in')
    L.cyl('black', (.305, 1.462, .1690), .017, .008, 24); L.cyl('jumpred', (.305, 1.462, .1745), .0125, .006, 24); letters(L, 'CABIN PRESSURE', .305, 1.494, .1690, .0085, 'printred')      # it burns while there is still air behind the door
    pillow(L, 'lining', -.405, .405, 1.545, 1.835, .148, .030, .045, .020); pillow(L, 'lining', -.405, -.020, .800, 1.225, .148, .018, .030, .012); pillow(L, 'lining', -.405, -.290, 1.232, 1.538, .148, .018, .020, .010); pillow(L, 'lining', -.110, -.020, 1.232, 1.538, .148, .018, .014, .010)
    pillow(L, 'lining', -.012, .405, 1.255, 1.538, .148, .020, .030, .012)
    pillow(L, 'lining', .020, .405, .800, 1.242, .148, .105, .050, .034)                                             # the arm it hangs on, under its cover
    pillow(L, 'pack', -.372, .372, .045, .772, .148, .175, .075, .055); pillow(L, 'pack', -.350, .350, .085, .735, .318, .012, .060, .010)
    pillow(L, 'seal', -.360, .360, .085, .118, .320, .016, .012, .006); L.cyl('steel', (.105, .655, .332), .030, .008, 28); L.cyl('black', (.105, .655, .335), .023, .006, 28); L.cyl('display', (.105, .655, .3385), .019, .002, 24)
    for x in (-.33, .33):
        for y in (.05, .765): L.screw(x, y, .325 if y > .5 else .318, .006)
    # what is written on it
    sheet(L, 'plate', [(x - .066, y) for x, y in rrect(.066, .270, .006, n=2, cy=1.385)], z=.1675, t=.001); letters(L, 'OPEN', -.066, 1.492, .1690, .0155, 'printred')
    sheet(L, 'printred', [(-.0755, 1.270), (-.0565, 1.270), (-.0565, 1.420), (-.0420, 1.420), (-.0660, 1.466), (-.0900, 1.420), (-.0755, 1.420)], z=.1690)
    placard(L, -.240, 1.120, .090, .060, 4, z=.1665, head='CAUTION'); placard(L, -.330, .860, .100, .030, 2, z=.1665); placard(L, .270, 1.420, .120, .034, 2, z=.1685); placard(L, .200, 1.490, .070, .020, 1, z=.1685)
    # armed or not: a small lever behind a clear flap, and its red ribbon
    s = L.frame((.125, 1.300, .168)); s.ring('steel', .066, .100, .046, .078, 0, .010, .010, .006); s.box('black', (0, 0, .002), (.050, .082, .004), .001); s.box('yellow', (0, .018, .016), (.024, .044, .020), .004); s.cyl('steel', (0, .040, .022), .008, .020, 18)
    r = L.frame((.125, 1.255, .190)); r.loft('grip', [[(-.013 + .004 * math.sin(i * .9), -.024 * i, .010 * math.sin(i * .55) + (.075 if i > 2 else .025 * i)), (.013 + .004 * math.sin(i * .9), -.024 * i, .010 * math.sin(i * .55 + .2) + (.075 if i > 2 else .025 * i))] for i in range(12)], sheet=True)
    # the lever of one maker: from its hub to a red grip, up it goes
    a = L.frame((-.030, 1.020, .166), part='lever'); a.cyl('steel', (0, 0, .010), .030, .020, 28); a.cyl('alloy', (0, 0, .026), .017, .018, 24)
    a.sweep('alloy', [(0, 0, .030), (-.030, -.010, .040), (-.075, -.026, .046), (-.110, -.040, .046)], [(-.013, -.006), (.013, -.006), (.013, .006), (-.013, .006)], up=(0, 0, 1)); a.cyl('grip', (-.155, -.040, .046), .0185, .098, 24, axis=(1, 0, 0), bevel=.006); a.cyl('steel', (-.103, -.040, .046), .021, .008, 24, axis=(1, 0, 0))
    # and of the other: a long handle that turns in a dish, half round
    b = L.frame((-.205, 1.010, .164), part='wheel'); b.cyl('steel', (0, 0, .014), .034, .030, 32); b.box('alloy', (.062, 0, .034), (.190, .034, .016), .006, None, 3); b.cyl('grip', (.150, 0, .052), .0165, .046, 24, bevel=.005); b.cyl('lining2', (0, 0, .006), .052, .010, 40)
    return L


def round_the_door(K):
    F = K.on((0, 0, 0), (0, 1, 0), (0, 0, 1)); grow = lambda a, r=.10: rrect(W + 2 * a, H + 2 * a, r + a, n=8, cy=H / 2)
    tunnel(F, 'hull', [(grow(.030), -.004), (grow(.004), .000), (grow(.004), .026)], 'in', wear=.2); tunnel(F, 'lining2', [(grow(.004), .026), (grow(.012), .052), (grow(.012), .110)], 'in', wear=.3); tunnel(F, 'lining2', [(grow(.012), .110), (grow(.014), .160), (grow(.024), .178), (grow(.055), .186), (grow(.085), .182), (grow(.095), .170)], 'in', wear=.5)
    tunnel(F, 'seal', [(grow(.012), .022), (grow(-.012), .026), (grow(-.015), .036), (grow(-.012), .046), (grow(.012), .052)], 'in')
    for s in (-1, 1):                                       # the stops the pressure holds it against
        for v in (.28, .55, .82, 1.09, 1.36, 1.60): F.box('steel', (s * (W / 2 + .003), v, .088), (.018, .050, .034), .004); F.cyl('alloy', (s * (W / 2 - .008), v, .088), .008, .018, 14, axis=(1, 0, 0))
    F.box('scuff', (0, -.006, .085), (W + .06, .014, .175), .004)
    for i in range(9): F.box('scuff', (0, .0020, .012 + i * .018), (W - .02, .0030, .0070), .0012, wear=1.6)
    # the lining to both sides, over and under it
    sheet(F, 'lining', rrect(1.80, 2.20, .02, n=2, cy=1.10), [grow(.090)], z=.170, wear=.25)
    for s in (-1, 1):
        q = F.frame((s * .640, 1.300, .170)); q.ring('lining', .105, .460, .070, .425, 0, .006, .045, .032); q.box('lining2', (0, 0, -.012), (.080, .436, .016), .004)
        bar(q, 'lining', [(0, -.190, -.004), (0, -.190, .034), (0, .190, .034), (0, .190, -.004)], .0125, 14)
        q.box('lamp', (0, -.262, .004), (.030, .014, .006), .003)
        F.box('lining2', (s * .640, .120, .176), (.300, .150, .016), .006)                                           # kick plate, a grille over it
        for i in range(7): F.box('black', (s * .640, .300 + i * .014, .1705), (.200, .0055, .004), .0010)
    # aft: the crew's panel and their telephone
    p = F.frame((-.640, 1.780, .172)); pillow(p, 'lining2', -.105, .105, -.105, .105, 0, .020, .012, .008); p.ring('black', .150, .085, .132, .068, .018, .024, .006, .004); p.box('screen', (0, .0, .0205), (.132, .068, .002), .0005)
    for i in range(6): p.button(-.065 + i * .026, -.072, .020, .019, .016)
    t = F.frame((-.640, .920, .172)); pillow(t, 'lining2', -.060, .060, -.120, .110, 0, .014, .012, .006); t.box('black', (0, .010, .032), (.046, .185, .026), .010, None, 4); t.box('black', (0, .082, .040), (.052, .046, .036), .012, None, 4); t.box('black', (0, -.062, .040), (.052, .046, .036), .012, None, 4)
    t.tube('black', [(.012 * math.sin(i * 1.25) - .020 * math.sin(math.pi * i / 90), -.110 - .230 * math.sin(math.pi * i / 90) ** .7 * (1 if i < 45 else 1), .036 + .012 * math.cos(i * 1.25)) for i in range(91)], .0030, 6)
    placard(F, .640, 1.700, .170, .070, 4, z=.1705, head='EMERGENCY EXIT'); placard(F, -.640, 1.560, .150, .050, 3, z=.1705)
    # over it: a cover, and the sign
    c = F.frame((0, 2.062, .170)); pillow(c, 'lining', -.560, .560, -.088, .084, 0, .046, .030, .026); e = c.frame((0, -.004, .049)); pillow(e, 'plate', -.135, .135, -.052, .052, 0, .020, .010, .006); letters(e, 'EXIT', 0, -.002, .0212, .062, 'exit')


def seat(K, x, y, tall=1., light=False):
    """one of three in a row, looking forward, its middle at x, its back at y"""
    s = K.frame((x, y, 0)); w = .432; n = 2 if light else 3
    s.box('seat', (0, .235, .445), (w, .455, .110), .042, None, n); s.box('seat', (0, .000, .800), (w, .092, .600), .036, (R(-9), 0, 0), n); s.box('seat', (0, -.058, 1.145 * tall), (w * .74, .080, .190), .034, (R(-7), 0, 0), n)
    s.box('cover', (0, -.060, 1.176 * tall), (w * .70, .090, .150), .030, (R(-7), 0, 0), n); s.box('lining2', (0, -.058, .760), (w * .90, .018, .420), .008, (R(-9), 0, 0), 1); s.box('lining', (0, -.074, .840), (w * .84, .016, .250), .006, (R(-9), 0, 0), 1)


def cabin(K, rows=5):
    for i in range(rows):
        y = -1.62 - .79 * i
        for side, xs in ((0, (.41, .87, 1.33)), (1, (2.13, 2.59, 3.05))):
            for x in xs: seat(K, x, y, light=i > 1 or side)
            for x in (xs[0] - .238, xs[0] + .222, xs[1] + .222, xs[2] + .238): K.box('lining2', (x, y + .185, .610), (.046, .330, .038), .012, None, 1)
            K.box('steel', ((xs[0] + xs[2]) / 2, y + .16, .300), (1.30, .040, .040), .008, None, 1)
            for x in (xs[0], xs[2]): K.box('steel', (x, y + .16, .150), (.040, .320, .300), .010, None, 1)
    long, mid = .79 * rows + .55, -1.10 - (.79 * rows + .55) / 2
    # side wall with its windows, bins, lights
    wall = K.on((.115, 0, 0), (0, -1, 0), (0, 0, 1)); wall.M = wall.M.copy(); n = int(long / .53); holes = [[(1.45 + .53 * i + a, b) for a, b in rrect(.235, .335, .085, n=5, cy=1.105)] for i in range(n)]
    side = K.on((.115, 0, 0), (0, 1, 0), (0, 0, 1)); flip = lambda loop: [(-a, b) for a, b in loop][::-1]
    sheet(side, 'lining', [(-1.10 - long, 0), (-.84, 0), (-.84, 2.12), (-1.10 - long, 2.12)], [flip(h) for h in holes], z=0, wear=.2)
    for i in range(n):
        c = side.frame((-1.45 - .53 * i, 1.105, 0)); g = lambda a: rrect(.235 + 2 * a, .335 + 2 * a, .085 + a, n=5, cy=0)
        tunnel(c, 'lining', [(g(.050), .000), (g(.044), .010), (g(.026), .012), (g(.006), .000), (g(0), -.030), (g(-.004), -.085)], 'in', wear=.2); tunnel(c, 'seal', [(g(-.004), -.085), (g(-.012), -.086), (g(-.012), -.092)], 'in')
        if i % 3 == 1: c.box('lining2', (0, .110, -.020), (.245, .130, .006), .002, None, 1)
    K.box('lining2', (.150, mid, .240), (.050, long, .480), .010, None, 1); far = K.on((3.42, 0, 0), (0, -1, 0), (0, 0, 1)); sheet(far, 'lining', [(1.10, 0), (1.10 + long, 0), (1.10 + long, 2.10), (1.10, 2.10)], holes, z=0, wear=.2, grain=.2)
    for i in range(n): c = far.frame((1.45 + .53 * i, 1.105, 0)); g = lambda a: rrect(.235 + 2 * a, .335 + 2 * a, .085 + a, n=4, cy=0); tunnel(c, 'lining', [(g(.050), .000), (g(.040), .011), (g(.006), .000), (g(-.004), -.085)], 'in', wear=.2)
    for x, sgn in ((.52, 1), (2.98, -1)):
        prof = [(-.42, .010), (-.30, -.045), (.04, -.060), (.22, -.020), (.30, .060), (.335, .190), (.30, .320), (.16, .380), (-.42, .400)]; m = max(2, rows)
        for i in range(m):
            y0, y1 = -1.12 - long * i / m, -1.12 - long * (i + 1) / m + .008; bin_(K, 'lining', [(x + sgn * a, 1.660 + b) for a, b in prof], y0, y1); K.box('steel', (x + sgn * .328, (y0 + y1) / 2, 1.790), (.010, .090, .022), .003)
        K.box('lampface', (x + sgn * .10, mid, 1.592), (.030, long - .1, .010), .003, None, 1); K.box('lampface', (x + sgn * .150, mid, 2.066), (.040, long, .012), .003, None, 1)
    K.loft('lining', [[(.80, y, 2.060), (1.10, y, 2.150), (1.73, y, 2.175), (2.36, y, 2.150), (2.70, y, 2.060)] for y in (-1.10, -1.12 - long)], sheet=True, wear=.1); K.box('carpet', (1.75, mid, -.010), (3.40, long + .4, .020), .001)
    K.box('lining2', (1.75, -1.12 - long, 1.10), (3.5, .04, 2.3), .004); K.box('curtain', (1.75, -1.09 - long, 1.00), (.55, .05, 2.0), .02)


def crew_seat(K, x):
    """folded away on the wall forward of the door: x where its middle is"""
    s = K.on((x, .842, 0), (1, 0, 0), (0, 0, 1)); s.M = s.M @ Matrix.Rotation(0, 4, 'X')             # z comes out of the wall, aft
    pillow(s, 'lining2', -.235, .235, .330, 1.560, 0, .030, .030, .014); pillow(s, 'seat', -.205, .205, .800, 1.200, .028, .055, .040, .030); pillow(s, 'seat', -.165, .165, 1.260, 1.500, .028, .060, .045, .032); pillow(s, 'lining', -.225, .225, .380, .770, .028, .070, .035, .025); pillow(s, 'seat', -.205, .205, .400, .750, .096, .030, .035, .020)
    for q in (-1, 1):
        s.loft('grip', [[(q * .085 - .021, 1.215 - .030 * i, .092 + .006 * math.sin(i)), (q * .085 + .021, 1.215 - .030 * i, .092 + .006 * math.sin(i + .5))] for i in range(12)], sheet=True); s.box('steel', (q * .085, .860, .098), (.052, .034, .010), .003)


def around(K):
    """the walls beside, over and behind whoever stands at the door"""
    K.box('floor', (.98, .15, -.008), (1.62, 2.45, .016), .001); K.box('yellow', (.215, 0, .0010), (.050, 1.10, .0030), .001)
    for i in range(12): K.box('black', (.215, -.52 + i * .092, .0024), (.052, .030, .0024), .0005)
    # forward: the wall of the washroom, its door, the crew's seat on it
    f = K.on((0, .860, 0), (1, 0, 0), (0, 0, 1)); sheet(f, 'lining', [(.170, 0), (1.32, 0), (1.32, 2.16), (.170, 2.16)], z=0, wear=.25); crew_seat(K, .560)
    f.box('lining2', (1.325, 1.08, -.05), (.030, 2.16, .16), .010, None, 3); placard(f, .985, 1.560, .150, .100, 5, z=.001); placard(f, .985, 1.400, .110, .044, 2, z=.001); f.box('lining2', (1.02, .52, .004), (.30, .78, .012), .008); f.box('steel', (1.02, .84, .018), (.090, .026, .016), .006)
    # past it: the way to the flight deck, its door shut
    K.box('lining2', (1.98, 1.36, 1.08), (1.30, .05, 2.16), .006); d = K.on((1.72, 1.332, 0), (1, 0, 0), (0, 0, 1)); pillow(d, 'lining', -.30, .30, .02, 1.96, 0, .024, .030, .012); d.cyl('steel', (.245, .98, .045), .014, .050, 20, axis=(0, 0, 1)); d.cyl('black', (0, 1.52, .026), .012, .010, 20); placard(d, 0, 1.70, .160, .050, 2, z=.0245, head='CREW ONLY')
    # aft: half a wall and a curtain drawn aside
    K.box('lining', (.560, -.880, .560), (.800, .045, 1.120), .012, None, 3); K.box('lining2', (.560, -.880, 1.128), (.820, .058, .030), .010, None, 3); K.box('lining2', (.560, -.8555, .420), (.740, .008, .760), .006)
    K.box('steel', (1.05, -.880, 2.050), (1.90, .022, .016), .004); K.loft('curtain', [[(.205 + .19 * i / 26, -.880 + .030 * math.sin(i * 1.45), z) for i in range(27)] for z in (2.045, 1.70, 1.36, 1.16)], sheet=True)
    # behind: the galley across the aisle
    g = K.on((2.42, 0, 0), (0, -1, 0), (0, 0, 1)); g.box('lining2', (-.10, 1.10, -.30), (2.10, 2.20, .60), .010)
    for i in range(4): c = g.frame((-.78 + i * .315, .520, 0)); pillow(c, 'lining', -.148, .148, -.480, .480, 0, .020, .012, .006); c.box('grip', (0, .440, .030), (.030, .052, .018), .005); c.box('steel', (0, .300, .030), (.110, .018, .022), .006); placard(c, 0, .12, .100, .050, 2, z=.0205)
    g.box('steel', (-.10, 1.055, .025), (2.02, .040, .080), .008); g.box('lampface', (-.10, 1.640, -.010), (1.90, .020, .030), .004)
    for i in range(3): o = g.frame((-.66 + i * .42, 1.330, 0)); pillow(o, 'steel', -.190, .190, -.200, .200, 0, .020, .010, .006); o.ring('black', .300, .200, .270, .170, .018, .026, .008, .006); o.box('grip', (.0, .165, .036), (.060, .022, .020), .006)
    for i in range(5): o = g.frame((-.80 + i * .30, 1.880, 0)); pillow(o, 'lining', -.140, .140, -.190, .190, 0, .018, .010, .006); o.box('grip', (.105, -.13, .026), (.022, .040, .016), .004)
    # over one
    K.loft('lining', [[(.17, y, 2.150), (.75, y, 2.185), (2.42, y, 2.185)] for y in (1.38, -1.10)], sheet=True, wear=.1); K.box('lampface', (.52, 0, 2.170), (.055, 1.40, .012), .004); K.box('lampface', (1.42, .1, 2.182), (.16, 1.60, .010), .004); K.box('steel', (1.42, .1, 2.186), (.20, 1.66, .010), .004)
    for x, y in ((.85, -.45), (.85, .45)): K.cyl('steel', (x, y, 2.182), .055, .010, 28); K.cyl('lampface', (x, y, 2.176), .040, .008, 28)


def masks(K):
    """yellow cups that fall when the air goes: each hangs by its hose under its flap, its own part so that it can swing"""
    spots = [(.46, -.66), (.44, .60), (.95, .74), (.52, -1.70), (.88, -1.78), (1.20, -1.66), (.52, -2.50), (.98, -2.44), (2.60, -1.72), (2.95, -1.64)]
    for i, (x, y) in enumerate(spots):
        top = 2.16 if y > -1. else 1.60; m = K.frame((x, y, top), part='mask%d' % (i % 5)); long = .62 if y > -1. else .42; m.tube('clearbag', [(.02 * math.sin(3 * t), .015 * math.sin(4 * t + 1), -long * t) for t in (0, .2, .4, .6, .8, 1)], .0032, 6)
        c = m.frame((.02 * math.sin(3), .015 * math.sin(5), -long - .055)); c.lathe('mask', (0, 0, 0), [(.010, .050), (.028, .028), (.038, -.002), (.041, -.005), (.039, .001), (.031, .030), (.018, .056), (.011, .060)], 28); c.lathe('clearbag', (0, .008, .112), [(.005, -.052), (.020, -.040), (.027, 0), (.023, .040), (.005, .056)], 16)


def loose(K):
    """what lies about in a cabin and leaves it first: sheets, a napkin, a boarding card; all drawn at one spot, the game throws each on its own way (set-glsl.js). wear tells which it is"""
    k = K.frame((0, 0, 0), part='papers'); n = 34
    for i in range(n):
        w, h = ((.210, .297), (.105, .148), (.082, .203), (.165, .165))[i % 4]; curl = .012 + .030 * rng.random()
        bend = lambda x: curl * math.sin(math.pi * (x / w + .5)) * (1 if i % 2 else -1)      # printed on both sides: a picture and lines, a card with a stripe
        for up in (1, -1):
            rows = [(.0, .30, .80, .26, 'printblue' if i % 3 else 'printwarm')] + [(-.06 + .10 * (q % 2), .10 - .075 * q, .66 + .12 * ((q * 7 + i) % 2), .022, 'print') for q in range(5)] if h > .15 else [(.0, .22, .86, .16, 'printwarm' if i % 2 else 'printblue')] + [(-.1, -.02 - .13 * q, .58, .035, 'print') for q in range(3)]
            for cx, cy, ww, hh, ink in rows:
                k.loft(ink, [[(w * (cx + ww * (u - .5)) * up, h * (cy + hh * (v - .5)), bend(w * (cx + ww * (u - .5)) * up) + .0012 * up) for u in (0, .33, .67, 1)] for v in (0, 1)], wear=0); K.pieces[-1].update(wear=(i + 1) / 63., exact=True)
        for up in (0, 1): k.loft('paper', [[(w * (u - .5), h * (v - .5) * (1 if up else -1), curl * math.sin(math.pi * u) * (1 if i % 2 else -1) + .008 * math.sin(5 * v)) for u in (0, .33, .67, 1)] for v in (0, .5, 1)], wear=0); K.pieces[-1].update(wear=(i + 1) / 63., exact=True)


def arm(K):
    """the arm the leaf swings on, one metre along y from its hinge; the game stretches it"""
    a = K.frame((0, 0, 0), part='arm'); a.box('lining2', (0, .5, 0), (.070, 1., .150), .024, None, 3); a.box('steel', (0, .5, .078), (.030, .96, .012), .004); a.box('steel', (0, .5, -.078), (.030, .96, .012), .004); a.cyl('steel', (0, .0, 0), .040, .230, 24)


def build(masked=True):
    K = Kit(); leaf(K); arm(K); loose(K); round_the_door(K); around(K); cabin(K)
    if masked: masks(K)
    # what shines: strips over the door, down the cabin, the galley
    K.lamp('cabin', (1.42, .1, 2.17), .16, 1.60, 9.); K.lamp('cabin', (.52, 0, 2.16), .055, 1.40, 3.); K.lamp('cabin', (.67, -3.3, 2.05), .05, 4.2, 9., (0, R(0), 0)); K.lamp('cabin', (2.83, -3.3, 2.05), .05, 4.2, 9.); K.lamp('cabin', (.62, -3.3, 1.58), .03, 4.0, 2.); K.lamp('cabin', (.92, -3.3, 2.00), .05, 4.2, 7., (0, R(168), 0)); K.lamp('cabin', (2.58, -3.3, 2.00), .05, 4.2, 7., (0, R(-168), 0)); K.lamp('cabin', (1.75, .1, 2.02), .10, 2.0, 2.5, (0, R(180), 0)); K.lamp('cabin', (2.40, .10, 1.62), .03, 1.9, 1.5, (0, R(60), 0))
    return K


# where the leaf stands while the light is baked with the door open: out of the hull and forward of it
OPEN = {'leaf': dict(move=(-.32, 1.02, 0.))}
