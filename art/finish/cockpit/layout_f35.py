"""F-35A: one panoramic display, nothing on the glareshield, a slim transparency bow, clean moulded walls."""
from shell import *
from controls import *
from pilot import crew, shadow_only

S = Shell('f35', ([.018, .050, .080, .170, .300, .62], [.030, .032, .038, .058, .064, .080])); sill, inset, wall_frame, skin = S.sill, S.inset, S.wall_frame, S.skin
BOW = .550                                                 # AIRCRAFT's bow, metres ahead of the eye


def panel(K):
    P = K.frame((0, .715, -.312), (R(72), 0, 0)); P.box('panel', (0, -.045, -.020), (.92, .33, .02), .006)
    # the display: one pane under a thin frame, a brightness rocker at each corner
    P.box('panel', (0, -.004, -.004), (.556, .246, .016), .010, None, 4); P.ring('black', .546, .230, .520, .208, .002, .0115, .012, .006, .0022, 6); P.screen('pcd', (0, 0, .0070), .523, .211)
    for q in (-1, 1):
        for r in (-1, 1): P.button(q * .2665, r * .0480, .0115, .0068, .026, None, 'key'); P.box('white', (q * .2665, r * .0480 + .008, .0156), (.0028, .0007, .0004), 0, wear=0); P.box('white', (q * .2665, r * .0480 - .008, .0156), (.0028, .0007, .0004), 0, wear=0); P.screw(q * .2665, r * .1080, .0113, .0022)
    P.text('BRT', (-.2665, .0700, .0117), .0026); P.text('CON', (.2665, .0700, .0117), .0026)
    # left wing: gear and hook. Right wing: engine, display and helmet
    A = P.frame((-.352, -.004, .010), (0, R(20), 0)); A.box('wall', (0, 0, -.008), (.150, .236, .016), .008, None, 3); A = A.plate(.004, .010, .118, .196, 'LANDING GEAR', .005); A.box('black', (-.030, .012, .001), (.016, .096, .003), .001)
    G = A.frame((-.030, -.030, 0), part='gear').hold('gear', (0, .040, .036)); G.tube('alloy', [(0, 0, 0), (0, .018, .020), (0, .036, .032)], .0040, 10); G.lathe('paper', (0, .040, .036), [(0, -.0065), (.0135, -.0065), (.0155, -.004), (.0155, .004), (.0135, .0065), (0, .0065)], 24, (1, 0, 0)); K.rub(G.M @ Vector((0, .04, .036)), .05)
    for i, (x, y) in enumerate(((.0, .010), (-.012, -.008), (.012, -.008))): A.lathe('lamp', (.026 + x, .040 + y, 0), [(.0052, 0), (.0052, .0022), (.0042, .0036), (0, .0042)], 16, wear=0)
    for t, x, y in (('UP', -.012, .054), ('DN', -.012, -.034), ('NOSE', .026, .060), ('L', .014, .022), ('R', .038, .022)): A.text(t, (x, y, .0002), .0036)
    for i, t in enumerate(('HOOK', 'PARK', 'SKID')): A.toggle((i - 1) * .034, -.066, 0, 1 if i else -1, 'yellow' if i == 0 else None); A.text(t, ((i - 1) * .034, -.086, .0002), .0032)
    B = P.frame((.352, -.004, .010), (0, R(-20), 0)); B.box('wall', (0, 0, -.008), (.150, .236, .016), .008, None, 3); B = B.plate(-.004, .010, .118, .196, 'ENGINE', .005)
    B.toggle(-.036, .052, 0, 1, 'red'); B.text('START', (-.036, .030, .0002), .0034); B.toggle(0, .052, 0, 1); B.text('IPP', (0, .030, .0002), .0034); B.toggle(.036, .052, 0, -1); B.text('FUEL', (.036, .030, .0002), .0034)
    B.box('white', (0, .019, .0002), (.100, .0006, .0003), 0, wear=0)
    for i, t in enumerate(('HELMET', 'DISPLAY', 'PANEL')): B.knob((i - 1) * .036, -.006, 0, .0098, .013, (-.6, .4, 1.1)[i], n=28); B.text(t, ((i - 1) * .036, -.0260, .0002), .0030)
    for i, t in enumerate(('DAY', 'NIGHT', 'TEST')): B.button((i - 1) * .036, -.056, 0, .028, .016, t, 'key', .0045, .0040)
    B.text('LIGHTING', (0, -.078, .0002), .0036)
    # a shelf of keys under the display, the standby display between the knees
    W = P.plate(0, -.146, .300, .044, None, .006)
    for i, t in enumerate(('MASTER', 'ARM', 'NAV', 'COMM', 'FUEL', 'ICE', 'LIGHTS', 'MENU')): W.button((i - 3.5) * .0350, 0, 0, .0300, .0190, t, 'key', .0048, .0040)
    C = P.frame((0, -.236, .014), (R(-14), 0, 0)); C.box('wall', (0, -.020, -.020), (.150, .190, .060), .014, None, 4); D = C.frame((0, .016, .010)); D.ring('panel', .122, .104, .088, .088, 0, .012, .010, .004, .002); D.screen('stby', (0, 0, .0045), .090, .090)
    for q in (-1, 1): D.knob(q * .0525, -.038, .012, .0050, .010, .5 * q, n=20)
    dataplate(C.frame((0, -.078, .0102)), .084, .030, ('F-35A', 'AIRCRAFT 5107', 'NO PYLONS FITTED'), 'paper')
    # floor, bulkhead, pedals
    K.box('black', (0, .05, -.80), (1.10, 2.2, .02), .002); K.box('panel', (0, -.56, -.44), (1.08, .03, .72), .004); K.box('wall', (0, 1.10, -.57), (1.0, .03, .50), .004); K.box('panel', (0, .62, -.7885), (.52, .62, .004), .001)
    for i in range(-5, 6):
        for j in range(12): K.box('rubber', (i * .046 + (j % 2) * .023, .34 + j * .050, -.786), (.030, .0055, .0026), .0012, (0, 0, .7 if (i + j) % 2 else -.7), 1, wear=.4)
    for x in (-.30, -.10, .10, .30): K.box('frame', (x, 1.075, -.57), (.022, .03, .50), .004)
    for q in (-1, 1): K.box('steel', (q * .125, .84, -.62), (.105, .012, .10), .004, (R(-24), 0, 0)); [K.box('rubber', (q * .125, .8315 - .0032 * i, -.655 + i * .014), (.094, .005, .005), .001, (R(-24), 0, 0)) for i in range(6)]


def coaming(K):
    at = S.coaming(K, [(.704, -.176), (.690, -.1775), (.676, -.1775), (.666, -.1745), (.6610, -.1690), (.6595, -.1625), (.6620, -.1560), (.6690, -.1515), (.684, -.1490), (.72, -.1485), (.80, -.1535), (.92, -.1720), (1.06, -.2060), (1.20, -.2480), (1.34, -.3000)], .700, (-.52, .52))
    lo = [((2 * i / 64 - 1) * .50, .88, -.80) for i in range(65)]; lip = [at(u, 0) for u in np.linspace(-1, 1, 65)]; K.loft('black', [lip, [(x * 1.02, y + .10, z - .012) for x, y, z in lip], lo], sheet=True)
    K.box('black', (0, .7015, -.1840), (.90, .012, .008), .002); K.box('flood', (0, .7040, -.1890), (.88, .0040, .0020), .0008, wear=0)
    for q in (-1, 1):                                      # demist slots along the glass, one warning light a side, two eyes that watch the helmet
        for i in range(16):
            x = .05 + i * .0150; y = 1.08 - x * x * .9; a, b = (at(x / (sill(y)[0] - .012), S.along(y + d)) for d in (-.02, .02)); K.box('black', (q * x, y, (a[2] + b[2]) / 2 + .0004), (.0070, .040, .004), .0015, (math.atan2(b[2] - a[2], b[1] - a[1]), 0, 0), wear=0)
        C = K.frame((q * .300, .700, -.1425), (R(78), 0, 0)); C.box('black', (0, 0, -.006), (.034, .021, .018), .004, None, 3); C.light(('warn', 'caut')[q > 0], (0, 0, 0)).button(0, 0, .003, .0260, .0135, ('WARN', 'CAUT')[q > 0], 'key', .003, .0040)
        E = K.frame((q * .115, .775, -.1475)); E.lathe('black', (0, 0, -.006), [(.021, 0), (.021, .006), (.0175, .013), (.0095, .019), (.0088, .0185), (.0070, .0165), (0, .0165)], 32); E.lathe('display', (0, 0, .0105), [(.0066, 0), (.0040, .0022), (0, .0028)], 20, wear=0)


def bow(K):
    """the transparency's own frame ahead of the pilot, no wider than it must be"""
    w, h = sill(BOW); top = max(p[2] for r in S.data['glass'] for p in r if abs(p[1] - BOW) < .06); pts = []
    G = np.array(S.data['glass'])
    for j in range(33):                                    # the glass where it crosses the bow's station
        col = G[::-1, j]; pts.append((float(np.interp(BOW, col[:, 1], col[:, 0])), BOW, float(np.interp(BOW, col[:, 1], col[:, 2]))))
    # an arc without corners: the crossing points smoothed, then sixty-five even steps
    q = np.array(pts); q[1:-1] = (q[:-2] + 2 * q[1:-1] + q[2:]) / 4; c = Vector((0, BOW, h)); a = [tuple(c + (Vector(p) - c) * .972) for p in bez(q[::2], 64)]; prof = [(-.0056, -.002), (-.0066, .002), (-.0056, .0085), (-.0026, .0110), (.0026, .0110), (.0056, .0085), (.0066, .002), (.0056, -.002)]
    K.sweep('black', a, [(x, -y) for x, y in prof], (0, 1, 0), wear=.3)
    for q in (-1, 1):                                      # grab handles where bow and sill meet
        w, h = sill(BOW - .10); k = K.frame((q * (w - .040), BOW - .10, h - .010)); k.tube('black', bez([(0, .055, -.012), (-q * .012, .050, .014), (-q * .014, 0, .026), (-q * .012, -.050, .014), (0, -.055, -.012)], 24), .0075, 12, up=(1, 0, 0)); K.rub((q * (w - .05), BOW - .10, h + .01), .06)


def walls(K):
    # moulded liners between few ribs; one recessed panel a side carries everything a hand may need
    L = wall_frame(K, -1, .610, -.100); L.box('black', (0, 0, -.006), (.128, .078, .012), .004); L.box('panel', (0, 0, .001), (.122, .072, .006), .003); hazard(L.frame((0, .0295, .0040)), .114, .0062)
    J = L.frame((-.036, -.004, .006), (0, 0, R(-10)), part='canopy'); J.lathe('steel', (0, 0, 0), [(.0120, 0), (.0120, .008), (.0095, .010), (0, .010)], 20); J.box('yellow', (.034, 0, .012), (.070, .0125, .008), .003, None, 3); J.lathe('yellow', (.072, 0, .012), [(0, -.010), (.0085, -.009), (.010, 0), (.0085, .009), (0, .010)], 20)
    L.text('CANOPY', (.028, -.0240, .0043), .0056); L.text('OPEN', (-.050, .0120, .0043), .0034); L.text('LOCK', (.050, .0160, .0043), .0030); K.rub(L.M @ Vector((.02, 0, .02)), .07)
    O = wall_frame(K, 1, .610, -.100); O.box('black', (0, 0, -.006), (.128, .078, .012), .004); O = O.plate(0, 0, .120, .070, 'OXYGEN'); O.box('black', (-.036, .002, .0015), (.014, .026, .003), .001); O.box('white', (-.036, .002, .0032), (.0090, .0200, .0008), 0, wear=0); O.text('FLOW', (-.036, -.0180, .0002), .0030)
    for i, t in enumerate(('BOS', 'PRESS', '100%')): O.toggle(-.004 + i * .022, -.002, 0, (1, 1, -1)[i], 'red' if i == 0 else None); O.text(t, (-.004 + i * .022, -.0220, .0002), .0028)
    decal(wall_frame(K, -1, .470, -.0600), .044, .0125, ('MAX SPEED 700 KT', 'HELMET REQUIRED'), 'white'); decal(wall_frame(K, 1, .470, -.0600), .044, .0125, ('CANOPY JETTISON', 'SEE CHECKLIST'), 'white')
    for q in (-1, 1):
        for f0, f1, d0, d1 in ((.205, .515, .060, .150), (.205, .515, .185, .330), (-.120, .150, .060, .150), (-.120, .150, .185, .330), (-.420, -.170, .060, .330)):     # liners: a soft pressed field with a stiffening bead round it
            surf = skin(q); n1, n2 = 34, 16; rows = []
            for u in np.linspace(f0, f1, n1):
                r = []
                for v in np.linspace(d0, d1, n2): p, n = surf(u, v); e = min(u - f0, f1 - u, v - d0, d1 - v); h = .0085 * step01(e / .009) - .0050 * step01((e - .016) / .012); r.append(tuple(Vector(p) + Vector(n) * (h - .001)))
                rows.append(r)
            K.loft('panel', rows, sheet=True, wear=.4)
            for u in (f0 + .010, f1 - .010):
                for v in (d0 + .010, d1 - .010): p, n = surf(u, v); K.lathe('steel', Vector(p) + Vector(n) * .0070, [(.0052, 0), (.0050, .0008), (.0038, .0011), (.0030, .0006), (0, .0006)], 14, n)
        V = wall_frame(K, q, .800, -.070); vent(V, .0225)
        for dx, dz, r, m in ((.054, -.010, .0050, 'black'), (.052, -.022, .0034, 'webbing')): K.cable(bez([(q * (sill(f)[0] - dx), f, sill(f)[1] + z + dz) for f, z in ((.90, -.160), (.72, -.160), (.50, -.162), (.30, -.162), (.10, -.162), (-.15, -.162), (-.45, -.165))], 60), r, range(5, 58, 6), m)
        f = .36; tan = Vector((q * (sill(f + .03)[0] - sill(f - .03)[0]), .06, sill(f + .03)[1] - sill(f - .03)[1])); D = K.on((q * (sill(f)[0] - .0140), f, sill(f)[1] + .0078), -q * tan, (q, 0, .06)); decal(D, .034, .0090, ('NO STEP',), 'red', 'print', border=False)
    hose = bez([(sill(.58)[0] - .070, .58, sill(.58)[1] - .16), (.400, .50, -.33), (.35, .34, -.40), (.25, .20, -.42), (.14, .06, -.36)], 60); corrugated(K, hose)


step01 = lambda t: (lambda x: x * x * (3 - 2 * x))(min(1, max(0, t)))


def consoles(K):
    LEFT = (('COMM', .100, 'k'), ('FUEL', .118, 'm')); RIGHT = (('LIGHTS', .100, 'k'), ('ANTI ICE', .118, 'm'))
    for q in (-1, 1):
        C = K.frame((q * .365, 0, -.376)); C.box('wall', (0, .10, -.18), (.186, 1.02, .37), .010, None, 3); C.box('panel', (0, .10, -.0030), (.170, 1.00, .008), .003); switches(C, .335, RIGHT if q > 0 else LEFT, q)
        B = C.plate(0, .030, .158, .110, ('MAINTENANCE', 'STOWAGE')[q > 0]); B.box('panel', (0, -.010, .004), (.136, .066, .010), .004, None, 3); B.box('black', (0, .012, .0092), (.040, .010, .003), .002)
        K.rub((q * .50, .25, -.08), .35, .8); K.rub((q * .37, .2, -.37), .20, .5)
    quadrant(K, (-.368, .470, -.360), (-.392, .080, -.385), stops=('OFF', 'IDLE', 'MIL', 'AB')); sidestick(K, (.368, .470, -.372), (.402, .105, -.380), rest=(.368, .155, -.352)); K.rub((0, .66, -.17), .30, .5)


def behind(K):
    a = [tuple(p) for p in S.data['arch']]; a = [(x * .985, y + .016, z - .016) for x, y, z in a]
    K.sweep('frame', a, [(-.024, -.010), (-.022, .010), (-.010, .014), (.010, .014), (.022, .010), (.024, -.010)], (0, 1, 0)); K.tube('rubber', [(x, y + .028, z - .004) for x, y, z in a], .0055, 8, up=(0, 1, 0))
    K.loft('panel', [[(x, y - .02, z) for x, y, z in a], [(x * .8, y - .02, -.10) for x, y, z in a]], sheet=True); K.box('black', (0, -.86, -.085), (1.0, .60, .02), .004)
    for q in (-1, 1): blackbox(K.frame((q * .27, -.80, -.075)), .200, .240, .085, ('POWER UNIT', 'UNIT %d' % (1 + (q > 0)), 'HANDLE WITH CARE'), 0)
    ejection_seat(K)


def build():
    K = Kit(); panel(K); coaming(K); bow(K); S.rails(K, ribs=(.745, .555, .180, -.145, -.45), blind=False); walls(K); consoles(K); crew(K, cloth='tan'); shadow_only(K); behind(K); S.canopy(K); out = (R(-108), 0, 0)
    for q in (-1, 1): K.lamp('flood', (q * .22, .694, -.191), .42, .010, .52, (R(14), 0, 0)); hand_lamps(K, sill, q)
    K.lamp('glow', (0, .7075, -.3095), .49, .19, 1.0, out); K.lamp('glow', (0, .640, -.545), .085, .085, .07, out)
    return K


SEAT = dict(head=(.32, .22, .16), eye=(0, 0, .035))
