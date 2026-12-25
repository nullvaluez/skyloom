"""WHISPER: a glider. A white shell, a pod of dials between the knees, nothing between the pilot and the sky; blue, black, green, yellow and red handles, a strand of wool on the glass."""
from shell import *
from pilot import crew, shadow_only

S = Shell('whisper', ([.012, .050, .110, .200, .330, .460], [.018, .022, .026, .036, .060, .100])); sill, inset, wall_frame, skin = S.sill, S.inset, S.wall_frame, S.skin
GEL, FLOCK, BLUE = (.600, .605, .590), (.205, .212, .222), (.030, .110, .330)
G = np.array(S.data['glass'])


def tint(K, rgb): K.pieces[-1]['rgb'] = np.tile(rgb, (len(K.pieces[-1]['V']), 1))


def shell(K):
    """gelcoat rim, flocked walls, floor, the shelf ahead of the pod"""
    for q in (-1, 1):
        K.sweep('white', [(q * (sill(f)[0] - .013), float(f), sill(f)[1]) for f in np.linspace(1.08, -.52, 70)], [(-.016, -.030), (-.017, -.006), (-.013, .003), (-.006, .007), (.006, .008), (.013, .005), (.017, -.004), (.017, -.030)], wear=.2); tint(K, GEL)
        K.tube('rubber', [(q * (sill(f)[0] - .001), float(f), sill(f)[1] + .0085) for f in np.linspace(1.08, -.52, 70)], .0042, 8)      # the seal, and above it the canopy's own white frame
        K.sweep('white', [(q * (sill(f)[0] - .009), float(f), sill(f)[1] + .017) for f in np.linspace(1.08, -.52, 70)], [(-.011, -.006), (-.012, .003), (-.006, .010), (.004, .011), (.010, .004), (.011, -.006)], wear=.2); tint(K, GEL)
        K.loft('cloth', [[(q * (sill(f)[0] - i), float(f), sill(f)[1] - d) for f in np.linspace(1.06, -.54, 47)] for d, i in zip(*S.wall)], sheet=True); tint(K, FLOCK)
        K.sweep('white', [(q * (sill(f)[0] - inset(.030) - .001), float(f), sill(f)[1] - .031) for f in np.linspace(1.0, -.5, 40)], [(-q * .001, -.0045), (q * .003, -.004), (q * .003, .004), (-q * .001, .0045)], (0, 0, 1), wear=0); tint(K, GEL)      # where the carpet ends
        for f in (.52, .06, -.34): H = wall_frame(K, q, f, -.018); H.box('steel', (0, .004, .004), (.022, .020, .007), .002, None, 2); H.cyl('steel', (0, .010, .009), .0032, .020, 12, (1, 0, 0))
    y = np.linspace(.735, 1.085, 16); K.loft('cloth', [[(u * (sill(f)[0] - .022), float(f), sill(f)[1] - .012 - .016 * (1 - abs(u) ** 3) * min(1, (1.10 - f) / .2)) for u in np.linspace(-1, 1, 25)] for f in y], sheet='up'); tint(K, (.090, .092, .098))
    for i in range(11): x = (i - 5) * .023; K.box('black', (x, 1.018 - abs(x) * .30, sill(1.0)[1] - .021), (.013, .026, .006), .002, (R(-4), 0, x * 3), wear=0)
    K.box('cloth', (0, .35, -.640), (.50, 1.60, .02), .004); tint(K, FLOCK); K.box('cloth', (0, 1.10, -.470), (.40, .02, .50), .004); tint(K, FLOCK)
    for q in (-1, 1):
        for x in (.075,): K.box('steel', (q * x, .930, -.545), (.080, .012, .110), .004, (R(-24), 0, 0)); [K.box('rubber', (q * x, .922 - .0058 * i, -.580 + i * .018), (.068, .005, .005), .0012, (R(-24), 0, 0)) for i in range(5)]
    K.tube('red', bez([(.045, .72, -.560), (.040, .62, -.540), (.030, .52, -.548)], 10), .0024, 8)


def dialbox(P, x, y, r, page):
    """an 80 or 57 mm instrument in a black flange with its four screws"""
    k = P.frame((x, y, 0)); k.box('black', (0, 0, .0010), (2.12 * r, 2.12 * r, .0030), r * .30, None, 3); k.lathe('panel', (0, 0, .002), [(r * 1.02, 0), (r * 1.02, .0052), (r * .98, .0064), (r * .93, .0060), (r * .91, .0012)], 44); k.screen(page, (0, 0, .0030), 1.84 * r, 1.84 * r); [k.screw(q * r * .86, t * r * .86, .0025, .0022) for q in (-1, 1) for t in (-1, 1)]


def pod(K):
    """the mushroom: a white moulded stalk, a black board, five instruments, a computer in the middle, the hood above"""
    P = K.frame((0, .640, -.352), (R(77), 0, 0)); W, H = .150, .150; out = lambda g, z: [(sx * (W + g - .034) + .034 * math.cos(R(a + 90 * i / 7)), sy * (H + g - .034) + .034 * math.sin(R(a + 90 * i / 7)), z) for sx, sy, a in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)) for i in range(8)]
    P.loft('white', [out(-.004, .0015), out(.0, .0035), out(.004, .0), out(.006, -.012), out(.000, -.070), out(-.030, -.110)], True, caps=False, wear=.2); tint(P, GEL); P.box('panel', (0, 0, -.004), (.288, .288, .010), .024, None, 3)
    dialbox(P, -.0985, .0800, .0400, 's-speed'); dialbox(P, .0985, .0800, .0400, 's-vario'); dialbox(P, -.0985, -.0080, .0400, 's-height'); dialbox(P, .0985, -.0080, .0400, 's-load')
    O = P.frame((0, .0520, .004)); O.box('black', (0, 0, .004), (.098, .132, .014), .009, None, 4); O.screen('oudie', (0, .002, .0116), .084, .108); O.box('key', (0, -.0580, .0112), (.022, .0070, .0030), .0030, None, 2)
    for q in (-1, 1): O.box('steel', (q * .0500, -.020, .004), (.006, .030, .016), .002, None, 2)
    # radio, switches, the vane of the total energy, notices
    A = P.plate(0, -.0640, .104, .058, None, .005); A.box('black', (-.008, .0110, .0012), (.070, .0200, .003), .002, None, 2); A.text('122.500', (-.008, .0110, .0032), .0092); A.knob(.0400, .0110, 0, .0072, .010, .7, n=26); [A.button((i - 1.5) * .0210 - .004, -.0140, 0, .0170, .0110, t, 'key', .0036, .0034) for i, t in enumerate(('MEM', 'SQL', 'VOL', 'DUAL'))]
    B = P.plate(0, -.1200, .250, .034, None, .005)
    for i, t in enumerate(('BATT 1', 'BATT 2', 'VARIO', 'RADIO', 'TRAFFIC')): B.toggle((i - 2) * .0440, .0040, 0, (1, -1, 1, 1, 1)[i], 'red' if i == 0 else None, .0030); B.text(t, ((i - 2) * .0440, -.0115, .0002), .0031)
    # a warner for other aircraft on the hood: a ring of lamps
    T = K.frame((.072, .640, -.1840), (R(80), 0, R(-6))); T.box('black', (0, 0, -.004), (.050, .030, .016), .004, None, 3); T.lathe('panel', (0, 0, .004), [(.0125, 0), (.0125, .0012), (0, .0012)], 24)
    for i in range(10): T.lathe('lamp', (.0098 * math.cos(i * R(36)), .0098 * math.sin(i * R(36)), .0050), [(.0011, 0), (0, .0008)], 8, wear=0)
    # hood: flocked, with a turned lip
    X = np.linspace(-1, 1, 49); lip = lambda u: .602 + .050 * abs(u) ** 4; rows = [[(u * .168, lip(u) + d, z - .020 * abs(u) ** 3.2) for u in X] for d, z in ((.030, -.2050), (.012, -.2055), (.002, -.2020), (.0, -.1960), (.005, -.1905), (.018, -.1880), (.060, -.1875), (.110, -.1900), (.170, -.1960))]; K.loft('vinyl', rows, sheet=True); stitch(K, [(u * .163, lip(u) + .014, -.1884 - .020 * abs(u) ** 3.2) for u in np.linspace(-.96, .96, 60)], pitch=.0062)
    K.loft('black', [rows[0], [(x * .97, y + .06, z - .010) for x, y, z in rows[0]]], sheet=True); K.box('flood', (0, .636, -.2095), (.24, .0036, .0018), .0008, wear=0)
    L = K.loft; L('white', [[(sx * w, y + d, z) for sx, d in ((-1, .10), (-1, .02), (-.8, 0), (.8, 0), (1, .02), (1, .10))] for w, y, z in ((.110, .640, -.480), (.070, .655, -.540), (.080, .640, -.640))], sheet=True); tint(K, GEL)
    # tow release: a yellow ring on its cable, left of the pod
    Y = K.frame((-.095, .560, -.455), (R(20), 0, 0)); Y.tube('steel', [(0, .070, .012), (0, .012, .004)], .0016, 8); Y.tube('yellow', [(.024 * math.sin(a), -.004, .024 * math.cos(a) - .010) for a in np.linspace(0, 2 * math.pi, 30)], .0056, 12, up=(0, 1, 0)); Y.text('TOW', (0, 0, .024), .0001); decal(P.frame((-.098, -.0660, .0012)), .060, .0120, ('TOW RELEASE',), 'yellow', border=False); decal(P.frame((.098, -.0660, .0012)), .060, .0120, ('MAX 270 KM/H',), 'white', border=False)


def handles(K):
    """by colour, as in every glider: blue airbrake, black flap, green trim, red canopy; the wheel's lever on the right"""
    p = lambda q, f, d, out: Vector((q * (sill(f)[0] - inset(d) - out), f, sill(f)[1] - d))
    for d, a, b in ((.128, .46, -.06), (.200, .40, -.02)): K.tube('alloy', [tuple(p(-1, f, d, .018)) for f in np.linspace(a, b, 14)], .0050, 12, wear=.6); [K.box('white', tuple(p(-1, f, d, .008)), (.022, .020, .022), .004, None, 2) for f in (a, b)]
    A = K.frame(p(-1, .300, .128, .018), part='throttle'); A.lathe('steel', (0, 0, 0), [(.0105, -.016), (.0115, -.012), (.0115, .012), (.0105, .016)], 20, (0, 1, 0)); A.tube('steel', [(0, 0, 0), (.012, 0, .003), (.024, 0, .008)], .0055, 12, up=(0, 1, 0)); A.lathe('alloy', (.066, 0, .012), [(0, -.050), (.0120, -.048), (.0150, -.038), (.0138, -.010), (.0150, .018), (.0135, .042), (.0090, .049), (0, .050)], 26, (1, 0, .10)); K.pieces[-1].update(mat=MAT['yellow'], rgb=np.tile(BLUE, (len(K.pieces[-1]['V']), 1)))
    K.hands.append((A, -1, 'block', ((.070, -.070, .044), (R(5), 0, R(-6))), (-.225, -.060, -.430), (-.185, -.100, -.205))); K.rub(A.M @ Vector((.06, 0, .01)), .06)
    F = K.frame(p(-1, .170, .200, .018), part='flap'); F.lathe('steel', (0, 0, 0), [(.0105, -.014), (.0112, -.010), (.0112, .010), (.0105, .014)], 20, (0, 1, 0)); F.tube('steel', [(0, 0, 0), (.030, 0, .002)], .0050, 12, up=(0, 1, 0)); F.lathe('black', (.036, 0, .002), [(0, -.026), (.0105, -.024), (.0130, -.012), (.0130, .012), (.0105, .024), (0, .026)], 22, (0, 1, 0))
    D = wall_frame(K, -1, .200, -.166); D.box('white', (0, 0, .0008), (.170, .0180, .0020), .001); [(D.text(t, ((i - 2.5) * .028, 0, .0020), .0085, ink='printShade'), D.box('black', ((i - 2.5) * .028 + .014, 0, .0018), (.0010, .014, .0006), 0, wear=0)) for i, t in enumerate(('S', '1', '2', '3', '4', 'L'))]
    T = K.frame(p(-1, .020, .150, .016)); T.box('black', (.000, 0, 0), (.012, .110, .018), .004, None, 2); T.lathe('alloy', (.014, .020, 0), [(.0050, -.004), (.0050, .008), (.0130, .012), (.0145, .020), (.0110, .027), (0, .029)], 24, (1, 0, .2)); K.pieces[-1].update(mat=MAT['yellow'], rgb=np.tile((.020, .230, .070), (len(K.pieces[-1]['V']), 1))); decal(wall_frame(K, -1, .020, -.112), .070, .0120, ('TRIM  NOSE UP',), 'white', border=False)
    for q in (-1, 1): J = wall_frame(K, q, .505, -.046); J.box('black', (0, 0, .001), (.090, .034, .006), .004, None, 3); H = J.frame((q * .022, 0, .006), (0, 0, R(-q * 4)), part='canopy' if q < 0 else None); H.lathe('steel', (0, 0, 0), [(.0095, 0), (.0095, .006), (0, .007)], 20); H.box('red', (-q * .034, 0, .010), (.074, .0120, .0100), .0045, None, 4); H.lathe('red', (-q * .072, 0, .010), [(0, -.0085), (.0080, -.0070), (.0095, 0), (.0080, .0070), (0, .0085)], 20); J.text('CANOPY', (0, -.0240, .0001), .0060, ink='printShade')
    W = K.frame(p(1, .330, .150, .018)); W.box('black', (0, 0, 0), (.012, .200, .020), .004, None, 2); L = K.frame(p(1, .330, .150, .018), part='gear'); L.tube('steel', [(0, .010, 0), (-.026, .006, .006)], .0052, 12, up=(0, 1, 0)); L.lathe('black', (-.036, .004, .008), [(0, -.032), (.0120, -.030), (.0145, -.014), (.0140, .014), (.0120, .030), (0, .032)], 24, (0, 1, 0)); decal(wall_frame(K, 1, .330, -.112), .120, .0130, ('WHEEL   UP      DOWN',), 'white', border=False)
    # a pocket with the map, a drinking tube, the air nozzle
    M = wall_frame(K, 1, .045, -.215); cushion(M, .220, .120, .010, 'canvas', .014, (), (.036,), n=18, rgb=(.060, .075, .130)); C = M.frame((-.020, .066, .004), (0, 0, .05)); C.box('paper', (0, .010, 0), (.130, .050, .0012), .0005); C.text('ALPS  1:500 000', (0, .0220, .0010), .0070, ink='printShade'); C.box('red', (0, .0320, .0007), (.126, .0050, .0003), 0, wear=0)
    V = wall_frame(K, 1, .620, -.058); vent(V, .0185); H = K.loose(.5); H.tube('rubber', bez([tuple(p(1, .02, .190, .020)), tuple(p(1, -.02, .120, .030)), tuple(p(1, -.05, .060, .046)), (.205, -.030, -.165)], 24), .0036, 10); H.lathe('white', (.205, -.030, -.165), [(.0046, 0), (.0052, .004), (.0036, .016), (0, .017)], 14, (-.5, .3, .5), wear=0)


def middle(K):
    """stick between the knees, seat, belts, headrest, what lies behind"""
    T = K.frame((0, .235, -.330), part='stick', pivot=(0, 0, -.250)); T.tube('alloy', [(0, .004, -.240), (0, .002, -.120), (0, 0, -.040)], .0110, 16); K.lathe('leather', (0, .239, -.600), [(.060, 0), (.056, .030), (.040, .070), (.022, .110), (.0135, .130)], 28, wear=.2); G_ = T.frame((0, 0, -.052), (R(-8), 0, 0)); ring = [2 * math.pi * i / 28 for i in range(28)]
    G_.loft('leather', [[(rx * math.cos(a), ry * math.sin(a) + oy, z) for a in ring] for z, rx, ry, oy in ((-.004, .0140, .0150, 0), (.010, .0152, .0172, 0), (.040, .0150, .0170, .0008), (.070, .0158, .0182, 0), (.100, .0166, .0196, -.0010), (.112, .0150, .0180, -.0010), (.118, .0100, .0125, -.0010))], True, caps=True, wear=.6); G_.lathe('red', (0, -.004, .1165), [(.0062, 0), (.0062, .0030), (.0046, .0045), (0, .0048)], 18)
    K.hands.append((G_, 1, 'stick', ((.032, -.076, .049), (0, R(90), R(9)), (0, 0, R(-10))), (.215, -.040, -.460), (.180, -.100, -.205)))
    B = K.on((0, -.245, -.330), (-1, 0, 0), (0, -.42, .90)); cushion(B, .400, .560, .034, 'cloth', .060, (-.110, .110), (-.12, .06), rgb=(.075, .085, .110), n=26, pitch=.0074); K.box('cloth', (0, .040, -.600), (.42, .46, .05), .024, (R(6), 0, 0), 5); tint(K, (.075, .085, .110))
    N = K.on((0, -.235, .000), (-1, 0, 0), (0, -.16, .98)); N.box('white', (0, 0, -.022), (.200, .150, .030), .014, None, 4); tint(N, GEL); cushion(N, .180, .130, .036, 'leather', .034, (), (0,), rgb=(.075, .085, .110), n=22)
    for q in (-1, 1): strap(K, [(q * .070, -.240, -.095), (q * .082, -.190, -.115), (q * .096, -.120, -.150), (q * .088, -.060, -.215), (q * .060, -.015, -.300), (q * .030, .020, -.380)], .046, .0026, cross=(.30, .86))
    U = K.on((0, .035, -.402), (1, 0, 0), (0, .5, .86)); U.lathe('steel', (0, 0, 0), [(.030, 0), (.030, .008), (.026, .012), (.012, .013), (0, .013)], 36); U.lathe('red', (0, 0, .0125), [(.0120, 0), (.0110, .0030), (0, .0040)], 24)
    a = [tuple(p) for p in S.data['arch']]; K.sweep('white', [(x * .985, y + .010, z - .010) for x, y, z in a], [(-.016, -.008), (-.014, .006), (-.004, .010), (.004, .010), (.014, .006), (.016, -.008)], (0, 1, 0), wear=.2); tint(K, GEL); K.loft('cloth', [[(x, y - .012, z) for x, y, z in a], [(x * .9, y - .012, -.12) for x, y, z in a]], sheet=True); tint(K, FLOCK)
    K.box('cloth', (0, -.46, -.150), (.50, .24, .02), .006); tint(K, FLOCK); K.lathe('white', (.110, -.44, -.080), [(0, -.150), (.030, -.140), (.044, -.110), (.044, .080), (.034, .105), (.014, .118), (.014, .136), (0, .137)], 28, (1, 0, 0)); K.box('cloth', (-.115, -.44, -.092), (.200, .130, .090), .036, (0, 0, .1), 6); tint(K, (.180, .060, .035))


def canopy(K):
    """the clear-view window in the left side, the wool on the middle"""
    j0, j1 = 3, 9; f = lambda i, j: tuple(np.array([np.interp(i, np.arange(G.shape[0]), G[:, j, k]) for k in range(3)]) * [.994, 1, .994] + [0, 0, -.001]); path = [f(i, j0) for i in np.linspace(33, 43, 9)] + [f(43, j) for j in range(j0, j1 + 1)] + [f(i, j1) for i in np.linspace(43, 33, 9)] + [f(33, j) for j in range(j1, j0 - 1, -1)]; K.tube('rubber', path, .0014, 6, up=(1, 0, 0)); K.tube('rubber', [f(i, j0) for i in np.linspace(33, 50, 14)], .0022, 6, up=(1, 0, 0)); e = f(43.6, 6); K.lathe('black', e, [(.0110, 0), (.0110, .003), (.0050, .005), (.0050, .010), (.0090, .013), (0, .015)], 20, (.9, 0, -.4))
    a, b = f(12, 16), f(20, 16); d = (Vector(b) - Vector(a)).normalized(); n = Vector((1, 0, 0)).cross(d) * -1; n = n if n.z > 0 else -n; Y = K.on(Vector(a) + n * .008, (1, 0, 0), tuple(n)); Q = Y.frame((0, 0, 0), part='string'); along = Vector((Q.M.inverted().to_3x3() @ d)); Q.tube('red', bez([tuple(along * t + Vector((0, .0004, 0)) + Vector((.0012 * math.sin(t * 90), 0, 0))) for t in (0, .03, .06, .09, .125)], 18), .0012, 6, up=(0, 1, 0), wear=0); Y.box('white', tuple(along * -.002), (.012, .0010, .018), .0004, wear=0)
    S.canopy(K)


def build():
    K = Kit(); shell(K); pod(K); handles(K); middle(K); canopy(K); crew(K, knee=False, cloth='linen', fighter=False, bare=(.440, .270, .190)); shadow_only(K, seat=False); out = (R(-104), 0, 0)
    K.lamp('flood', (0, .634, -.2115), .24, .010, .22, (R(12), 0, 0)); K.lamp('glow', (0, .628, -.335), .20, .20, .25, out)
    for q in (-1, 1): x, z = sill(.25); K.lamp('console', (q * (x - .040), .25, z - .010), .02, .50, .08, (0, R(q * 24), 0))
    return K


SEAT = dict(head=(.24, .20, .14))
