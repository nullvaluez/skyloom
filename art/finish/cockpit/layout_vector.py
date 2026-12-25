"""VECTOR: two 200 mm displays, up-front keypad, combiner HUD, throttle left, sidestick right."""
from shell import *
from controls import *
from pilot import crew, shadow_only

S = Shell('vector'); sill, inset, wall_frame, skin = S.sill, S.inset, S.wall_frame, S.skin


def panel(K):
    P = K.frame((0, .715, -.307), (R(72), 0, 0))
    P.box('panel', (0, -.045, -.020), (.80, .33, .02), .006)
    for q in (-1, 1): P.box('wall', (q * .205, -.012, -.005), (.252, .276, .014), .005, None, 3)
    P.box('wall', (0, -.030, -.003), (.158, .310, .016), .005, None, 3)
    P.mfd(-.205, 0, .200, .200, 'pfd'); P.mfd(.205, 0, .200, .200, 'nav')
    # up-front control
    U = P.frame((0, .074, .005)); U.ring('panel', .156, .066, .138, .046, 0, .010, .006, .003, .0015); U.screen('ufc', (0, 0, .004), .140, .048)
    F = P.frame((0, -.004, .005)); F.box('panel', (0, 0, .002), (.156, .084, .006), .003)
    keys = ['1', '2', '3', 'COM', 'NAV', '4', '5', '6', 'ALT', 'HDG', '7', '8', '9', 'CLR', 'ENT']
    for j in range(3):
        for i in range(5): F.button((i - 2) * .0288, .0255 - j * .0255, .005, .0232, .0196, keys[j * 5 + i], 'key', .0050, .0058 if i < 3 else .0046)
    # standby display and its two knobs
    S = P.frame((0, -.112, .006)); S.ring('panel', .124, .104, .088, .088, 0, .012, .008, .004, .002); S.screen('stby', (0, 0, .0045), .090, .090)
    for q in (-1, 1): S.knob(q * .0530, -.040, .012, .0052, .010, .5 * q, n=20)
    # left wing: gear. Right wing: three dials
    A = P.plate(-.364, .012, .066, .172, 'GEAR', .005); A.box('black', (0, .008, .001), (.016, .080, .003), .001)
    G = A.frame((0, -.026, 0), part='gear').hold('gear', (0, .040, .036)); G.tube('alloy', [(0, 0, 0), (0, .018, .020), (0, .036, .032)], .0040, 10)
    G.lathe('paper', (0, .040, .036), [(0, -.0065), (.0135, -.0065), (.0155, -.004), (.0155, .004), (.0135, .0065), (0, .0065)], 24, (1, 0, 0))
    for i in range(3): A.lathe('lamp', ((i - 1) * .0160, -.058, 0), [(.0050, 0), (.0050, .0022), (.0040, .0036), (0, .0042)], 16, wear=0)
    A.text('UP', (.0215, .046, .0002), .0042); A.text('DN', (.0215, -.030, .0002), .0042)
    for i, y in enumerate((.072, .008, -.056)): P.gauge(.362, y, .0285, 'dial%d' % i)
    # switch rows below the displays
    for q, title, names in ((-1, 'LIGHTS', 'NAV STRB LAND TAXI FORM FLOOD'), (1, 'SYSTEMS', 'BATT GENL GENR BLEED PITOT DEICE')):
        W = P.plate(q * .205, -.158, .236, .052, title)
        for i, t in enumerate(names.split()):
            W.toggle((i - 2.5) * .0360, -.004, 0, 1 if (i * 7 + q) % 3 else -1, 'red' if t == 'BATT' else None); W.text(t, ((i - 2.5) * .0360, -.0205, .0002), .0034)
    # pedestal, pedals, floor, the bulkhead ahead of the feet
    P.box('wall', (0, -.255, -.02), (.17, .20, .07), .010, None, 3); Q = P.frame((0, 0, .0148)); V = Q.plate(0, -.214, .150, .074, 'PILOT AIR', .005)
    for i in range(5): V.box('black', (-.022, .012 - i * .0095, .001), (.080, .0045, .003), .001, (.5, 0, 0))
    V.knob(.048, -.006, 0, .0110, .013, .7, n=30); V.text('COOL', (.048, .0150, .0002), .0030); V.text('WARM', (.048, -.0270, .0002), .0030)
    W = Q.plate(0, -.288, .150, .056, None, .005); [W.toggle((i - 1) * .034 - .030, .006, 0, (1, 1, -1)[i], 'yellow' if i == 2 else None) for i in range(3)]; [W.text(t, ((i - 1) * .034 - .030, -.0145, .0002), .0030) for i, t in enumerate(('RADAR', 'ALT', 'EMER'))]
    dataplate(W.frame((.044, 0, .0002)), .046, .034, ('VECTOR', 'SERIAL NO 0107', 'BUILT 2026'), 'paper')
    K.box('black', (0, .05, -.80), (1.02, 2.2, .02), .002); K.box('panel', (0, -.56, -.47), (1.0, .03, .66), .004); K.box('wall', (0, 1.13, -.57), (1.0, .03, .50), .004); K.box('panel', (0, .62, -.7885), (.52, .62, .004), .001)
    for i in range(-5, 6):
        for j in range(12): K.box('rubber', (i * .046 + (j % 2) * .023, .34 + j * .050, -.786), (.030, .0055, .0026), .0012, (0, 0, .7 if (i + j) % 2 else -.7), 1, wear=.4)
    for x in (-.30, -.10, .10, .30): K.box('frame', (x, 1.105, -.57), (.022, .03, .50), .004)
    K.cable(bez([(-.42, 1.09, -.30), (-.2, 1.08, -.36), (.1, 1.085, -.33), (.42, 1.09, -.38)], 30), .007, range(4, 30, 6)); K.cable(bez([(-.42, 1.085, -.42), (0, 1.075, -.47), (.42, 1.085, -.44)], 30), .005, range(4, 30, 6), 'webbing')
    for q in (-1, 1):
        K.box('steel', (q * .125, .84, -.62), (.105, .012, .10), .004, (R(-24), 0, 0))
        for i in range(6): K.box('rubber', (q * .125, .8315 - .0032 * i, -.655 + i * .014), (.094, .005, .005), .001, (R(-24), 0, 0))


def coaming(K):
    at = S.coaming(K, [(.704, -.176), (.690, -.1775), (.676, -.1775), (.666, -.1745), (.6610, -.1690), (.6595, -.1625), (.6620, -.1560), (.6690, -.1515), (.684, -.1490), (.72, -.1480), (.80, -.1512), (.92, -.1650), (1.06, -.1940), (1.22, -.2340), (1.40, -.2840)])
    lo = [((2 * i / 64 - 1) * .47, .88, -.80) for i in range(65)]; lip = [at(u, 0) for u in np.linspace(-1, 1, 65)]
    K.loft('black', [lip, [(x * 1.02, y + .10, z - .012) for x, y, z in lip], lo], sheet=True)
    K.box('black', (0, .7015, -.1840), (.80, .012, .008), .002); K.box('flood', (0, .7040, -.1890), (.78, .0040, .0020), .0008, wear=0)      # the strip light under the lip
    for q in (-1, 1):                                      # defog slots, caution lights
        for i in range(14):
            x = .11 + i * .0125; y = 1.02 - (x - .01) ** 2 * .6; a, b = (at(x / (sill(y)[0] - .012), S.along(y + d)) for d in (-.02, .02)); K.box('black', (q * x, y, (a[2] + b[2]) / 2 + .0006), (.0055, .046, .004), .0015, (math.atan2(b[2] - a[2], b[1] - a[1]), 0, 0), wear=0)
        C = K.frame((q * .205, .692, -.1420), (R(80), 0, 0)); C.box('black', (0, 0, -.008), (.062, .023, .022), .004, None, 3)
        for i, t in enumerate((('MASTER', 'FIRE'), ('CANOPY', 'GEAR'))[q > 0]): C.light(t.lower(), ((i - .5) * .0275, 0, 0)).button(0, 0, .003, .0245, .0145, t, 'key', .003, .0036)
    # standby compass on the right shoulder
    C = K.frame((.300, .715, -.128), (R(82), 0, R(-8))); C.lathe('black', (0, 0, -.02), [(0, 0), (.021, 0), (.0235, .004), (.0235, .020), (.0215, .0225), (.0195, .0215)], 36)
    C.screen('dial3', (0, 0, .0005), .038, .038); C.box('black', (0, -.022, -.012), (.014, .016, .012), .002)


COMBINER = ((.138, .850, -.138), (.160, .768, .122))         # interior.js FIT holds the same corners


def hud(K):
    H = K.frame((0, .80, -.150)); H.box('panel', (0, .02, -.002), (.196, .196, .026), .009, None, 4); H.box('frame', (0, .02, .0125), (.172, .172, .004), .0015, None, 2)
    H.lathe('black', (0, .010, .013), [(.074, 0), (.074, .010), (.069, .0125), (.064, .0115), (.062, .003), (0, .003)], 64)
    for q in (-1, 1):
        for y in (-.056, .010, .096): H.screw(q * .079, y, .0146)
        K.sweep('black', bez([(q * .094, .838, -.146), (q * .117, .846, -.146), (q * .1365, .8495, -.138)], 8), [(-.012, -.006), (.012, -.006), (.012, .006), (-.012, .006)], (0, 1, 0), wear=.4)
    combiner(K, *COMBINER, .55); indexer(K, (-.176, .775, -.100), (R(82), 0, R(9))); K.tube('black', [(-.176, .790, -.150), (-.176, .784, -.128)], .0055, 12, up=(0, 1, 0))
    G = K.frame((0, .752, -.130), (R(76), 0, 0)); G.box('panel', (0, 0, -.002), (.128, .024, .020), .004, None, 3)
    for i in range(3): G.knob((i - 1) * .038, -.001, .008, .0064, .009, .8 * (i - 1), n=24); G.text(('SYM', 'CONT', 'DEP')[i], ((i - .5) * .038, .0055, .0083), .0026) if i < 2 else None


def walls(K):
    # left: canopy lever, breakers, notices, loom
    L = wall_frame(K, -1, .650, -.092); L.box('black', (0, 0, -.006), (.124, .062, .012), .003); L.box('panel', (0, 0, .001), (.120, .058, .006), .002)
    hazard(L.frame((0, .0232, .0040)), .112, .0062)
    J = L.frame((-.032, -.004, .006), (0, 0, R(-12)), part='canopy'); J.lathe('steel', (0, 0, 0), [(.0120, 0), (.0120, .008), (.0095, .010), (0, .010)], 20); J.box('yellow', (.034, 0, .012), (.070, .0125, .008), .003, None, 3)
    for i in range(3): J.box('black', (.022 + i * .017, 0, .0120), (.007, .0131, .0086), .003, None, 2, wear=.3)
    J.lathe('yellow', (.072, 0, .012), [(0, -.010), (.0085, -.009), (.010, 0), (.0085, .009), (0, .010)], 20); L.text('CANOPY', (.030, -.0200, .0043), .0058); L.text('OPEN', (-.050, .0060, .0043), .0034); L.text('LOCK', (.050, .0135, .0043), .0030); K.rub(J.M @ Vector((.05, 0, .012)), .07)
    wall_frame(K, -1, .380, -.105).breakers(0, 0, 9, 4, 'CIRCUIT BREAKERS', (13, 27))
    decal(wall_frame(K, -1, .497, -.0520), .040, .0125, ('MAX SPEED 790 KT', 'CANOPY CLOSED'), 'white')
    decal(wall_frame(K, -1, .497, -.0700), .030, .0075, ('CHECK LATCHES',), 'yellow', border=False)
    for dx, dz, r, m in ((.052, 0, .0052, 'black'), (.050, -.013, .0036, 'webbing'), (.041, -.007, .0030, 'black')):
        K.cable(bez([(-sill(f)[0] + dx, f, sill(f)[1] + z + dz) for f, z in ((.92, -.150), (.72, -.158), (.50, -.172), (.30, -.190), (.10, -.182), (-.15, -.175), (-.45, -.17))], 60), r, range(5, 58, 6), m)
    # right: oxygen regulator with hose, lamp on a coiled cord, map pocket
    O = wall_frame(K, 1, .640, -.098); O.box('black', (0, 0, -.006), (.124, .080, .014), .003); O = O.plate(0, 0, .118, .074, 'OXYGEN')
    O.lathe('black', (-.034, -.004, 0), [(.0170, 0), (.0170, .006), (.0155, .008), (.0145, .006), (.014, .0015)], 32); O.screen('dial4', (-.034, -.004, .0016), .028, .028)
    O.box('black', (.004, .004, .0015), (.014, .026, .003), .001); O.box('white', (.004, .004, .0032), (.0090, .0200, .0008), 0, wear=0); O.text('FLOW', (.004, -.0150, .0002), .0030)
    for i in range(3): O.toggle(.026 + i * .0135, -.004, 0, (1, -1, 1)[i]); O.text(('EMER', '100%', 'ON')[i], (.026 + i * .0135, -.0225, .0002), .0027)
    hose = bez([(sill(.60)[0] - .062, .60, sill(.60)[1] - .14), (.385, .52, -.33), (.34, .36, -.40), (.25, .20, -.42), (.14, .06, -.36)], 60); corrugated(K, hose)
    x, z = sill(.455); N = K.frame((x - .046, .455, z - .030), (R(20), R(-24), 0))
    N.lathe('black', (0, 0, 0), [(0, -.034), (.0070, -.034), (.0085, -.031), (.0085, -.012), (.0095, -.011), (.0095, .008), (.0085, .009), (.0088, .012), (.0112, .016), (.0112, .030), (.0100, .032), (.0092, .029)], 28, (0, 1, 0)); N.lathe('white', (0, .0285, 0), [(.0092, 0), (0, .001)], 24, (0, 1, 0), wear=0)
    for i in range(6): N.lathe('rubber', (0, -.008 + i * .0030, 0), [(.0095, 0), (.0101, .0008), (.0101, .0018), (.0095, .0026)], 28, (0, 1, 0), wear=.1)
    N.box('steel', (.012, -.004, 0), (.012, .020, .012), .002); N.lathe('red', (0, .0205, .0112), [(.0028, 0), (.0024, .0012), (0, .0014)], 12)
    cord = [(x - .050 + .0070 * math.cos(i * .33), .452 - .00060 * i, z - .072 - .00040 * i + .0070 * math.sin(i * .33)) for i in range(228)]; K.tube('black', cord, .0016, 8, slack=swing); K.tube('black', bez([cord[0], (x - .052, .446, z - .058), (x - .048, .436, z - .040)], 10), .0016, 8)
    M = wall_frame(K, 1, .300, -.132); M.box('canvas', (0, -.012, .006), (.180, .092, .018), .008, None, 4, wear=.3); M.box('canvas', (0, .0245, .0150), (.183, .034, .0036), .0016, (R(-3), 0, 0)); M.box('steel', (0, .012, .0178), (.018, .010, .0024), .001)
    for y in (.0105, .0385):
        for i in range(27): M.box('webbing', ((i - 13) * .0066, y, .0171), (.0040, .0007, .0005), 0, (0, 0, .06), wear=0)
    # what the pocket holds: two cards with their own print, dog-eared and at an angle
    for dx, dy, a, w_, lines in ((-.030, .047, .05, .100, ('NORMAL PROCEDURES', 'BEFORE TAKEOFF')), (.044, .043, -.07, .072, ('APPROACH CHARTS', 'SHEET 4 OF 9'))):
        C = M.frame((dx, dy - .011, .004 + (dx > 0) * .0022), (0, 0, a)); C.box('paper', (0, 0, 0), (w_, .050, .0011), .0005); C.box('red' if dx < 0 else 'frame', (0, .0215, .0006), (w_ - .004, .0044, .0002), 0, wear=.3)
        for i, t in enumerate(lines): C.text(t, (0, .0145 - i * .0058, .0007), .0036 - i * .0008, ink='printShade')
    # further back on the left: the canopy's emergency handle
    E = wall_frame(K, -1, .245, -.100); E.box('black', (0, 0, -.006), (.070, .078, .014), .003); E.box('panel', (0, 0, .001), (.066, .074, .005), .002); E.lathe('steel', (0, .004, .003), [(.012, 0), (.012, .004), (.0065, .006), (.0065, .016), (0, .016)], 20)
    E.box('yellow', (0, .004, .0225), (.050, .0135, .0125), .0045, None, 3); [E.box('black', (x, .004, .0225), (.0055, .0139, .0129), .0045, None, 2) for x in (-.013, .013)]; E.text('CANOPY JETTISON', (0, .0290, .0037), .0036, ink='print'); E.text('PULL', (0, -.0250, .0037), .0042, ink='print')
    # sewn blankets between the frames, equipment boxes further back
    for q, bays in ((-1, ((.222, .535, .168, .330), (.050, .185, .052, .150), (-.150, .010, .052, .150), (-.350, -.190, .052, .150), (.050, .185, .200, .330), (-.150, .010, .200, .330))),
                    (1, ((.575, .725, .160, .330), (.425, .535, .052, .330), (.222, .405, .182, .330), (.050, .185, .052, .150), (-.350, -.190, .052, .150), (.050, .185, .168, .330), (-.350, -.190, .168, .330)))):
        for f0, f1, d0, d1 in bays: quilt(K, skin(q), (f0, f1), (d0, d1))
    X = wall_frame(K, 1, -.070, -.150); blackbox(X, .122, .150, .040, ('AUDIO CONTROL', 'P/N 7-1140-3', 'SER 00218'), 3)
    for i in range(3): p = X.M @ Vector(((i - 1) * .0415, -.100, .0078)); K.cable(bez([tuple(p), (p.x - .004, p.y, p.z - .05), (p.x - .004, p.y - .10 - i * .03, p.z - .10), (p.x + .010, p.y - .35, p.z - .10)], 24), .0036 + .0008 * (i == 1), range(6, 24, 7))
    for q in (-1, 1):                                      # what is printed on rail and wall
        f = .4025; tan = Vector((q * (sill(f + .03)[0] - sill(f - .03)[0]), .06, sill(f + .03)[1] - sill(f - .03)[1])); D = K.on((q * (sill(f)[0] - .0140), f, sill(f)[1] + .0078), -q * tan, (q, 0, .06))
        if q < 0: decal(D, .056, .0090, ('KEEP HANDS CLEAR OF RAIL',), 'yellow', border=False)
        else: decal(D, .034, .0090, ('NO STEP',), 'red', 'print', border=False)
        V = wall_frame(K, q, .845, -.070); vent(V, .0225)


def consoles(K):
    LEFT = (('COMM', .100, 'k'), ('FLT CTRL', .118, 't'), ('FUEL', .118, 'm'), ('ANTI G', .090, 'k')); RIGHT = (('SENSOR', .100, 'k'), ('AIR COND', .118, 'm'), ('NAV AIDS', .118, 't'), ('INT LIGHTS', .090, 'k'))
    for q in (-1, 1):
        C = K.frame((q * .342, 0, -.392)); C.box('wall', (0, .10, -.18), (.178, 1.02, .35), .006); C.box('black', (0, .10, -.0030), (.166, 1.00, .008), .002); switches(C, .335, RIGHT if q > 0 else LEFT, q)
        K.rub((q * .47, .25, -.11), .35, .8); K.rub((q * .35, .2, -.39), .20, .5)
    quadrant(K, (-.350, .478, -.374), (-.372, .085, -.400)); sidestick(K, (.350, .478, -.386), (.385, .110, -.395)); K.rub((0, .66, -.17), .30, .5)


def behind(K):
    """Arch, seat, aft deck and shelf: what a look over the shoulder finds."""
    a = [tuple(p) for p in S.data['arch']]; a = [(x * .985, y + .016, z - .016) for x, y, z in a]
    K.sweep('frame', a, [(-.024, -.010), (-.022, .010), (-.010, .014), (.010, .014), (.022, .010), (.024, -.010)], (0, 1, 0)); K.tube('rubber', [(x, y + .028, z - .004) for x, y, z in a], .0055, 8, up=(0, 1, 0))
    for i in range(3, 39, 5): x, y, z = a[i]; n = Vector((-x, 0, .08 - z)).normalized(); K.lathe('steel', Vector(a[i]) + n * .0135, [(.0046, 0), (.0042, .0012), (0, .0015)], 10, n)
    K.loft('panel', [[(x, y - .02, z) for x, y, z in a], [(x * .8, y - .02, -.10) for x, y, z in a]], sheet=True)
    K.box('black', (0, -.95, -.145), (.90, .95, .02), .004)
    for q in (-1, 1):
        blackbox(K.frame((q * .235, -.66, -.135)), .200, .280, .085, ('MISSION COMPUTER', 'UNIT %d' % (1 + (q > 0)), 'HANDLE WITH CARE'), 0)
        K.cable(bez([(q * .10, -.52, -.10), (q * .02, -.60, -.07), (q * .02, -.80, -.09), (q * .14, -.95, -.11)], 24), .0060, range(4, 24, 6))
    ejection_seat(K)


def build():
    K = Kit(); panel(K); coaming(K); hud(K); S.rails(K); walls(K); consoles(K); crew(K); shadow_only(K); behind(K); S.canopy(K)
    # lamps shine along their own -Z; the displays shine at the pilot
    out = (R(-108), 0, 0)
    for q in (-1, 1):
        K.lamp('flood', (q * .19, .694, -.191), .36, .010, .45, (R(14), 0, 0)); K.lamp('glow', (q * .205, .7075, -.3045), .19, .19, .45, out)
        hand_lamps(K, sill, q)
    K.lamp('glow', (0, .7265, -.2335), .13, .045, .08, out); K.lamp('glow', (0, .667, -.4095), .085, .085, .07, out)
    return K


SEAT = dict(head=(.32, .22, .16), eye=(0, 0, .035))         # the head box and where its middle is: the layout was drawn from 35 mm lower
