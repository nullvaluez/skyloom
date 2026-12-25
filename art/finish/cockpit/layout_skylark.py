"""SKYLARK: a high-wing light aircraft from the left seat. Two displays in a black panel, a wheel on a tube, push-pull knobs, cream lining, doors one can lean on, the strut outside."""
from cabin import *
from pilot import crew, shadow_only

C = Cabin('skylark', 3.05); CX = .26                       # the aircraft's middle, right of the pilot's eye; hub: where the windscreen's azimuth is measured from
CREAM, SAND, RUG = (.430, .395, .335), (.200, .165, .125), (.060, .058, .060)
SIDES = [[(round(C.es - s, 3), round(y - C.ey, 3)) for _, y, s in w] for w in C.d['sides']]
SIDES[0] = [(.728, -.170), (.556, -.170), (.556, .085), (.574, .085)]      # the quarter light: what windscreen and door leave of it
FOOT, HEAD = lambda az: -.260 + .030 * (az - 1.2) / 31.8, lambda az: .240 + .010 * (az - 1.2) / 31.8
SILL = -.30


def shell(K):
    loops = []
    for q in (-1, 1):
        az = np.linspace(1.6, 32., 26); up = np.linspace(0, 1, 12)[1:-1]; at = lambda a, t: C.ahead(a, FOOT(a) + (HEAD(a) - FOOT(a)) * t); L = [at(a, 0) for a in az] + [at(32., t) for t in up] + [at(a, 1) for a in az[::-1]] + [at(1.6, t) for t in up[::-1]]; L = [(q * x, y, z) for x, y, z in L]
        e = frame(K, L, [C.inward(y, z, q) for x, y, z in L], 'trim', CREAM, .026, .032); loops += [e] if q > 0 else []; glass(K, [[(q * p[0], p[1], p[2]) for p in (at(a, t) for a in np.linspace(1.6, 32., 19))] for t in np.linspace(0, 1, 19)])
        for i, w in enumerate(SIDES):
            L = C.side_outline(w, q, .05 if i else .026); e = frame(K, L, [C.inward(y, z, q) for x, y, z in L], 'trim', CREAM, .034 if i else .016, .032); loops += [e] if q > 0 else []; a, b, c, d = [np.array(w[j], float) for j in ((0, 1, 2, 3) if len(w) == 4 else (0, 1, 3, 4))]
            P = [[(a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v for u in np.linspace(0, 1, 17)] for v in np.linspace(0, 1, 15)]; glass(K, [[(q * C.x(y, z), y, z) for y, z in r] for r in P], True)
    C.lining(K, ((SILL - .02, 9., 'cloth', CREAM), (-.99, SILL - .02, 'leather', SAND), (-9., -.99, 'cloth', RUG)), 1.10, -1.86, loops=loops); C.lining(K, ((-9., SILL - .02, 'panel', None),), 1.32, 1.08)
    # a strip of trim over the seam in the ceiling, where its two halves meet
    K.sweep('trim', [(0, y, C.ring(y)[-1, 1] - .0335) for y in np.linspace(.545, -1.850, 50)], [(-.036, .0010), (-.032, -.0040), (.032, -.0040), (.036, .0010)], (0, 0, 1), True, .3); K.pieces[-1].update(rgb=np.tile(CREAM, (len(K.pieces[-1]['V']), 1)), late='seam')
    # the post between the two halves of the windscreen, the compass on it, visors folded up
    P = [C.ahead(1.2, FOOT(1.2) + (HEAD(1.2) - FOOT(1.2)) * t) for t in np.linspace(-.03, 1.06, 14)]; K.sweep('trim', [(0, y - .012, z) for x, y, z in P], [(-.020, -.004), (-.018, .014), (-.008, .022), (.008, .022), (.018, .014), (.020, -.004)], (0, 1, 0), wear=.4); K.pieces[-1]['rgb'] = np.tile(CREAM, (len(K.pieces[-1]['V']), 1))
    D = K.frame((0, .560, .165), (R(78), 0, 0)); D.lathe('black', (0, 0, -.030), [(0, 0), (.024, .002), (.034, .012), (.036, .030), (.034, .034), (.0305, .034), (.0295, .028)], 36); D.screen('dial3', (0, 0, -.0045), .060, .060); D.sweep('black', [(0, .030, -.010), (0, .060, -.012), (0, .082, -.020)], [(-.010, -.004), (.010, -.004), (.010, .004), (-.010, .004)], (0, 0, 1)); dataplate(D.frame((0, -.047, .002)), .052, .016, ('FOR  N  E  S  W', 'STEER 002 091 178 269'), 'paper')
    for q in (-1, 1):
        V = K.frame((q * .270, .400, .310), (R(-10), 0, 0)); V.box('vinyl', (0, 0, 0), (.330, .150, .010), .0045, None, 3); V.box('vinyl', (0, 0, -.0062), (.300, .120, .004), .002, None, 2); stitch(V, [(-.142, -.052, -.0088), (.142, -.052, -.0088)], (0, 0, -1), .0075); V.tube('steel', [(-.170, .075, .004), (.170, .075, .004)], .0045, 12); V.lathe('steel', (q * .172, .075, .004), [(0, -.012), (.011, -.010), (.012, .010), (0, .012)], 18, (1, 0, 0))
    # ceiling: the box of the wing's spar, lamps, loudspeaker, air
    K.box('trim', (0, .055, .382), (.86, .170, .040), .016, None, 5, wear=.2); K.pieces[-1]['rgb'] = np.tile(CREAM, (len(K.pieces[-1]['V']), 1)); O = K.frame((0, .055, .361), (R(180), 0, 0)); grille(O.frame((0, 0, .001)), .040)
    for q in (-1, 1): L = O.frame((q * .120, 0, 0)); L.lathe('black', (0, 0, 0), [(.024, 0), (.024, .004), (.018, .010), (.015, .009), (.0145, .004)], 28); L.lathe('white', (0, 0, .0045), [(.0145, 0), (0, .001)], 20, wear=0); vent(O.frame((q * .300, 0, .004)), .026)


def grille(k, r):
    k.lathe('trim', (0, 0, 0), [(r, 0), (r, .0030), (r * .95, .0042), (r * .88, .0034), (0, .0030)], 40)
    for i in range(1, 6):
        for j in range(i * 6): a = 2 * math.pi * j / (i * 6); k.lathe('black', (math.cos(a) * r * .15 * i, math.sin(a) * r * .15 * i, .0031), [(r * .042, 0), (0, .0002)], 6, wear=0)


def shield(K):
    """the glareshield: vinyl over foam, on to the foot of the glass"""
    foot = lambda x: C.ahead(min(32., math.degrees(math.atan2(abs(x), 1.0)) * 1.12), -.262); wide = lambda y: C.x(y, -.24) - .020; lip = lambda x: .600 - .050 * abs(x / .54) ** 3; X = np.linspace(-1, 1, 97); rows = []
    for d, z in ((.045, -.205), (.018, -.2055), (.004, -.201), (0, -.192), (.003, -.182), (.016, -.175), (.040, -.172)): rows.append([(u * .545, lip(u * .545) + d, z - .012 * u ** 4) for u in X])
    for t in np.linspace(.08, 1, 16): rows.append([(lambda y0, y1: (u * (.545 * (1 - t) + wide(y1) * t) if abs(u) > .75 else u * .545, y0 + (y1 - y0) * t, -.172 - .012 * u ** 4 - .080 * t ** 1.8))(lip(u * .545) + .040, max(lip(u * .545) + .06, foot(u * .50)[1] - .012)) for u in X])
    K.loft('vinyl', rows, sheet=True)
    for d in (.052,): p = [(u * .535, lip(u * .545) + d, -.1722 - .012 * u ** 4) for u in np.linspace(-1, 1, 180)]; K.tube('vinyl', p[::2], .0016, 6); [stitch(K, [(x, y + o, z + .0004) for x, y, z in p], pitch=.0070) for o in (-.0060, .0060)]
    K.loft('black', [rows[0], [(x, y + .10, z - .012) for x, y, z in rows[0]]], sheet=True); K.box('flood', (0, .648, -.2115), (.92, .0040, .0020), .0008, wear=0)
    for q in (-1, 1):                                      # demist slots under the glass
        for i in range(9): x = q * (.10 + i * .034); K.box('black', (x, foot(x)[1] - .070, -.2360 + .002 * abs(x)), (.024, .0055, .004), .0015, (R(-14), 0, 0), wear=0)


def display(P, x, y, page):
    """a glass panel with its row of keys and a column of double knobs either side"""
    D = P.frame((x, y, 0)); D.box('black', (0, -.006, .004), (.318, .206, .012), .008, None, 3); D.ring('panel', .318, .206, .252, .158, .008, .0160, .010, .004, .0020, 5); D.screen(page, (0, .000, .0118), .250, .15625)
    for i in range(12): D.button((i - 5.5) * .0205, -.0915, .0160, .0170, .0095, None, 'key', .0030)
    for q in (-1, 1):
        for i, t in enumerate((('NAV', 'HDG', 'ALT'), ('COM', 'CRS', 'FMS'))[q > 0]): D.knob(q * .1435, .062 - i * .056, .0155, .0092, .011, rng.uniform(-1, 1), n=30); D.knob(q * .1435, .062 - i * .056, .0262, .0055, .0075, rng.uniform(-1, 1), n=22); D.text(t, (q * .1435, .0415 - i * .056, .0163), .0030)
    for q in (-1, 1):
        for r in (-1, 1): D.screw(q * .1510, r * .0940 - .006 * (r < 0), .0160, .0026)


def panel(K):
    P = K.frame((0, .668, -.340), (R(84), 0, 0)); P.box('panel', (0, -.055, -.012), (1.070, .400, .020), .008, None, 3); display(P, -.262, .016, 'g-pfd'); display(P, .148, .016, 'g-mfd')
    # the audio panel between them, the standby display under it
    A = P.plate(-.057, .024, .070, .186, None, .012); A.text('AUDIO', (0, .0830, .0002), .0036)
    for j in range(6):
        for i in range(2): A.button((i - .5) * .0290, .060 - j * .0215, 0, .0250, .0165, (('COM1', 'MIC1'), ('COM2', 'MIC2'), ('NAV1', 'NAV2'), ('SPKR', 'TEL'), ('PILOT', 'COPLT'), ('MARK', 'MUTE'))[j][i], 'key', .0040, .0034)
    A.knob(0, -.0755, 0, .0100, .012, .4, n=30); S = P.frame((-.057, -.128, 0)); S.ring('black', .098, .098, .078, .078, 0, .012, .012, .004, .002); S.screen('isfd', (0, 0, .0045), .080, .080)
    # right: breakers and an hour meter. Left edge: the key, then the row of rockers
    B = P.plate(.426, .024, .150, .186, 'BREAKERS', .005)
    for j in range(5):
        for i in range(5): a, b = (i - 2) * .0260, .050 - j * .0280; B.lathe('black', (a, b, 0), [(.0062, 0), (.0060, .0016), (.0048, .0018), (.0048, .0052), (.0042, .0060), (0, .0061)], 14); B.text(rng.choice(('NAV', 'COM', 'PFD', 'MFD', 'LTS', 'FLAP', 'PITOT', 'STBY')), (a, b - .0108, .0002), .0025)
    M = P.plate(-.476, -.132, .072, .074, None, .005); M.lathe('steel', (0, .006, 0), [(.0165, 0), (.0165, .003), (.0145, .0045), (0, .0045)], 32); M.box('steel', (.002, .006, .014), (.0070, .0260, .0190), .0022, (0, 0, -.5), 3); [M.text(t, (.0245 * math.sin(a), .006 + .0245 * math.cos(a), .0003), .0034) for t, a in (('OFF', -1.45), ('R', -.75), ('L', -.1), ('BOTH', .65), ('START', 1.45))]
    W = P.plate(-.268, -.132, .300, .052, None, .005)
    for i, t in enumerate(('MASTER', 'ALT', 'AVION', 'BEACON', 'LAND', 'TAXI', 'NAV', 'STROBE', 'PITOT', 'CABIN')): W.box('black', ((i - 4.5) * .0288, .003, .0006), (.0215, .0310, .0030), .0012, wear=0); W.box('red' if i < 2 else 'key', ((i - 4.5) * .0288, .003, .0046), (.0170, .0250, .0070), .0022, (R(12 if i in (0, 1, 2, 3, 6, 7) else -12), 0, 0), 3); W.text(t, ((i - 4.5) * .0288, -.0190, .0002), .0028)
    # engine: three knobs on their rods, flap lever, air
    E = P.frame((.030, -.232, .000)); E.box('panel', (.080, 0, -.010), (.520, .100, .024), .008, None, 3); Z = E.frame((0, 0, .0022)); G = Z.frame((-.060, .010, 0), part='throttle')
    Z.lathe('steel', (-.060, .010, 0), [(.0170, 0), (.0170, .0040), (.0120, .0060), (0, .0060)], 28); G.lathe('alloy', (0, 0, -.060), [(.0050, 0), (.0050, .120)], 18); G.lathe('black', (0, 0, .058), [(.0060, 0), (.0170, .004), (.0230, .012), (.0245, .024), (.0225, .036), (.0140, .043), (0, .045)], 36)
    K.tints['key'] = (.030, .055, .210)                    # the propeller's knob is blue
    for x, m, h, t in ((.010, 'key', .070, 'PROP'), (.080, 'red', .040, 'MIXTURE')): Z.lathe('steel', (x, .010, 0), [(.0170, 0), (.0170, .0040), (.0120, .0060), (0, .0060)], 28); Z.lathe('alloy', (x, .010, 0), [(.0045, 0), (.0045, h)], 16); Z.lathe(m, (x, .010, h - .004), [(.0060, 0), (.0190, .003), (.0210, .010), (.0190, .018), (0, .020)], 24 if m == 'red' else 8); Z.text(t, (x, -.0260, .0004), .0044)
    K.tints.pop('key'); Z.text('THROTTLE', (-.060, -.0260, .0004), .0044)
    F = Z.frame((.180, .008, 0)); F.box('black', (0, 0, .001), (.014, .080, .003), .001); L_ = F.frame((0, .026, 0), part='flap'); L_.box('steel', (0, 0, .016), (.0050, .0080, .034), .001); L_.box('white', (0, 0, .036), (.0340, .0125, .0085), .0030, None, 3); [F.text(t, (.022, .030 - i * .022, .0004), .0040, 0, 'left') for i, t in enumerate(('UP', '10', '20', 'FULL'))]; F.text('FLAPS', (0, -.0440, .0004), .0038)
    for i, t in enumerate(('CABIN HEAT', 'CABIN AIR')): Z.lathe('steel', (.262 + i * .046, .010, 0), [(.0110, 0), (.0110, .003), (.0040, .004), (.0040, .018), (0, .018)], 18); Z.lathe('black', (.262 + i * .046, .010, .016), [(0, 0), (.0130, .002), (.0140, .008), (.0120, .013), (0, .014)], 22); Z.text(t, (.262 + i * .046, -.0230, .0004), .0032)
    K.hands.append((G, 1, 'block', ((.004, -.060, .086), (R(58), 0, R(-4))), (.300, .080, -.470), (.195, -.080, -.215))); K.rub(G.M @ Vector((0, 0, .08)), .06)
    return P


def wheels(K):
    """a ram's horn on a tube that comes out of the panel: the tube slides with the nose, the horn turns with the wings"""
    for q, name in ((-1, 'wheel'), (1, 'wheel2')):
        T = K.frame((q * CX, .452, -.440), part='stick'); T.lathe('alloy', (0, .012, 0), [(.0125, 0), (.0125, .240)], 22, (0, 1, 0)); K.lathe('rubber', (q * CX, .662, -.440), [(.030, 0), (.030, -.006), (.018, -.012)], 24, (0, 1, 0))
        H = T.frame((0, 0, 0), (R(8), 0, 0), part=name); H.box('panel', (0, -.004, 0), (.100, .044, .056), .014, None, 5); dataplate(H.on((0, -.0265, .004), (1, 0, 0), (0, 0, 1)), .044, .018, ('SKYLARK',), 'alloy')
        for s in (-1, 1):
            H.tube('black', bez([(s * .040, 0, 0), (s * .085, 0, -.006), (s * .122, 0, .012), (s * .134, 0, .050), (s * .130, .004, .092), (s * .118, .008, .118)], 34), .0140, 18, up=(0, 1, 0)); H.tube('leather', bez([(s * .1335, 0, .044), (s * .131, .003, .080), (s * .120, .0075, .1145)], 16), .0163, 18, up=(0, 1, 0)); H.box('panel', (s * .114, .009, .124), (.028, .030, .020), .008, None, 4)
        H.lathe('red', (-.114, -.007, .124), [(.0060, 0), (.0060, .0028), (.0046, .0042), (0, .0044)], 16, (0, -1, 0)); H.lathe('key', (-.126, .026, .108), [(.0070, 0), (.0070, .004), (0, .005)], 16, (0, 1, 0)); H.box('white', (.118, -.008, .124), (.006, .006, .012), .002, None, 2)
        if q < 0: K.hands.append((H, -1, 'stick', ((-.166, -.086, .052), (0, R(-90), R(-9)), (0, 0, R(10))), (-.270, .060, -.445), (-.200, -.075, -.215)))


def doors(K):
    for q in (-1, 1):
        w = lambda y, z, d=0.: K.on(Vector((q * C.x(y, z), y, z)) + C.inward(y, z, q) * (.031 + d), (0, -q, 0), (0, 0, 1)); seam = [(.545, .135), (.545, -.05), (.545, SILL), (.545, -.80), (.500, -1.00), (.30, -1.06), (-.30, -1.06), (-.52, -.98), (-.555, -.75), (-.555, SILL), (-.560, .20)]
        K.tube('rubber', [tuple(Vector((q * C.x(y, z), y, z)) + C.inward(y, z, q) * .033) for y, z, _ in bez([(a, b, 0) for a, b in seam], 90)], .0042, 8)
        # the belt under the window, the armrest with its pull, the handle, a pocket with charts, a loudspeaker
        belt = [tuple(Vector((q * C.x(y, SILL - .022), y, SILL - .022)) + C.inward(y, SILL, q) * .034) for y in np.linspace(.98, -1.50, 60)]; K.sweep('trim', belt, [(-.006, -.016), (.010, -.013), (.012, 0), (.010, .013), (-.006, .016)] if q > 0 else [(.006, -.016), (-.010, -.013), (-.012, 0), (-.010, .013), (.006, .016)], (0, 0, 1), wear=.3); K.pieces[-1]['rgb'] = np.tile((.115, .092, .068), (len(K.pieces[-1]['V']), 1))
        A = w(-.030, -.520); A.box('leather', (0, 0, .034), (.380, .062, .068), .024, None, 6, wear=.5); K.pieces[-1]['rgb'] = np.tile((.150, .120, .090), (len(K.pieces[-1]['V']), 1)); stitch(A, [(x, .0250, .0615) for x in np.linspace(-.165, .165, 40)], (0, .4, 1), .0070); A.box('black', (q * -.120, .030, .040), (.110, .012, .030), .005, None, 3)
        H = w(.225, -.455); H.box('panel', (0, 0, .002), (.128, .066, .008), .010, None, 4); L_ = H.frame((-q * .040, 0, .006), (0, 0, R(q * 6))); L_.lathe('steel', (0, 0, 0), [(.0145, 0), (.0145, .008), (.0110, .011), (0, .011)], 24); L_.box('steel', (q * .042, 0, .0135), (.086, .0150, .0085), .0036, None, 4); L_.lathe('steel', (q * .086, 0, .0135), [(0, -.010), (.0095, -.008), (.0110, 0), (.0095, .008), (0, .010)], 20); H.text('OPEN    CLOSE    LOCK', (0, .0245, .0064), .0036)
        P = w(.030, -.790); cushion(P, .420, .150, .012, 'leather', .020, (), (.052,), n=20, rgb=(.170, .138, .104)); P.box('leather', (0, .080, .012), (.400, .010, .014), .004, None, 3)
        for i, (t, m, h, dx) in enumerate((('SECTIONAL NEW YORK', 'white', .070, -.080), ('CHECKLIST', 'yellow', .052, .070))): k = P.frame((dx, .085, .003 + i * .004), (0, 0, .05 * (1 - 2 * i))); k.box('paper', (0, h * .3, 0), (.120, h, .002), .0008); k.box(m, (0, h * .62, .0008), (.116, .012, .0012), .0004, wear=.4); k.text(t, (0, h * .62, .0017), .0052, ink='printShade')
        grille(w(.330, -.800, .002), .050); F = w(.030, SILL + .012, .030); F.box('black', (0, 0, 0), (.060, .014, .010), .004, None, 3); F.box('steel', (0, -.004, .010), (.018, .026, .006), .002, None, 2)      # window latch
        decal(w(-.180, -.455, .0004), .120, .0170, ('MANEUVER SPEED 110 KT',), 'white', border=False); vent(K.on(Vector((q * .515, .600, -.238)), (1, 0, -.1 * q), (0, .1, 1)), .024)


def chair(K, x, side=1):
    """a leather seat with bolsters, headrest and its three-point belt"""
    S = K.frame((x, 0, 0)); hide = (.150, .112, .078); B = S.on((0, -.235, -.380), (-1, 0, 0), (0, -.20, .98)); B.box('panel', (0, 0, -.045), (.440, .640, .060), .030, None, 4); cushion(B.frame((0, 0, -.012)), .300, .600, .070, 'leather', .050, (), (-.180, -.060, .060, .180), rgb=hide, n=24, pitch=.0072)
    for q in (-1, 1): cushion(B.frame((q * .182, 0, -.010), (0, R(-q * 24), 0)), .090, .600, .066, 'leather', .040, n=16, rgb=tuple(c * .82 for c in hide)); B.tube('steel', [(q * .070, .300, -.040), (q * .070, .390, -.040)], .0060, 12)
    cushion(B.frame((0, .435, -.050)), .240, .150, .062, 'leather', .040, (), (0,), rgb=hide, n=18); B.box('panel', (0, .435, -.070), (.220, .140, .050), .024, None, 4)
    U = S.on((0, .045, -.690), (1, 0, 0), (0, 1, .10)); U.box('panel', (0, 0, -.060), (.460, .500, .080), .020, None, 3); cushion(U.frame((0, 0, -.018)), .440, .490, .066, 'leather', .060, (-.130, .130), (.080,), rgb=hide, n=24, pitch=.0072); [K.box('steel', (x + q * .170, .02, -.930), (.024, .620, .024), .004) for q in (-1, 1)]
    # The belt comes from the post behind the door: over the pilot's shoulder, beside an empty seat it hangs down.
    a = Vector((side * (C.x(-.585, .150) - .036) - x, -.585, .150)); A = S.on(tuple(a), (0, side, 0), (0, 0, 1)); A.box('panel', (0, 0, -.004), (.050, .080, .012), .006, None, 3); A.lathe('steel', (0, .012, .002), [(.011, 0), (.011, .004), (0, .005)], 18)
    strap(S, [tuple(a), (side * .160, -.420, .100), (side * .130, -.200, .020), (side * .090, -.080, -.140), (-side * .040, -.020, -.360), (-side * .180, .030, -.560)] if side < 0 else [tuple(a), (side * .205, -.580, -.060), (side * .225, -.545, -.330), (side * .235, -.470, -.640)], .046, .0026, up=(0, 1, .3) if side < 0 else (0, 1, 0), cross=(.92,))


def rest(K):
    """tunnel with trim wheel and fuel selector, pedals, floor, the bench and the shelf behind"""
    K.box('cloth', (0, -.10, -1.130), (1.02, 2.30, .02), .003); K.pieces[-1]['rgb'] = np.tile(RUG, (len(K.pieces[-1]['V']), 1)); T = K.frame((0, .330, -.800)); T.box('trim', (0, 0, -.140), (.150, .480, .320), .020, None, 4); K.pieces[-1]['rgb'] = np.tile(SAND, (len(K.pieces[-1]['V']), 1))
    W = T.frame((-.035, .110, .010), part='trim'); W.lathe('black', (0, 0, 0), [(.052, -.010), (.058, -.007), (.058, .007), (.052, .010)], 44, (1, 0, 0)); [W.box('steel', (0, .055 * math.cos(a), .055 * math.sin(a)), (.020, .006, .006), .002) for a in np.linspace(0, 2 * math.pi, 10, endpoint=False)]; T.text('NOSE DN', (.030, .150, .0205), .0070); T.text('NOSE UP', (.030, .070, .0205), .0070)
    F = T.frame((0, -.120, .0205)); F.lathe('black', (0, 0, 0), [(.052, 0), (.052, .004), (.048, .006), (0, .006)], 40); F.box('red', (0, .012, .014), (.018, .078, .016), .007, None, 4); [F.text(t, (.036 * math.sin(a), .036 * math.cos(a), .0064), .0058) for t, a in (('LEFT', -1.4), ('BOTH', 0), ('RIGHT', 1.4))]; F.text('FUEL', (0, -.040, .0064), .0060)
    for q in (-1, 1):
        for x in (.10, -.10): k = K.frame((q * CX + x, .905, -.930), (R(-22), 0, 0)); k.box('steel', (0, 0, 0), (.086, .012, .130), .005); [k.box('rubber', (0, -.0075, -.048 + i * .019), (.074, .006, .006), .0015) for i in range(6)]
        S = K.frame((q * .250, -1.120, 0)); D = S.on((0, 0, -.420), (-1, 0, 0), (0, -.22, .97)); cushion(D, .460, .560, .080, 'leather', .060, (0,), (-.12, .06), rgb=(.150, .112, .078), n=18, pitch=.012); K.box('leather', (q * .250, -.880, -.720), (.460, .480, .120), .050, None, 5); K.pieces[-1]['rgb'] = np.tile((.150, .112, .078), (len(K.pieces[-1]['V']), 1))
    K.box('panel', (0, 1.20, -.76), (1.08, .02, .80), .004); K.box('cloth', (0, -1.62, -.30), (.90, .40, .02), .004); K.pieces[-1]['rgb'] = np.tile(CREAM, (len(K.pieces[-1]['V']), 1))
    H = K.frame((CX + .02, -.12, -.590)); H.tube('black', [(-.080 * math.cos(t), .010, .085 * math.sin(t)) for t in np.linspace(-.1, math.pi + .1, 26)], .0075, 12, up=(0, 1, 0)); [H.lathe('panel', (q * .080, .010, 0), [(0, -.024), (.026, -.022), (.034, -.010), (.034, .010), (.028, .024), (0, .025)], 28, (1, 0, 0)) for q in (-1, 1)]      # the other headset, left on the right-hand seat


def build():
    K = Kit(); K.tints['panel'] = (.058, .059, .062); M = K.frame((CX, 0, 0)); shell(M); shield(M); panel(M); wheels(M); doors(M); chair(M, -CX, -1); chair(M, CX); rest(M); crew(K, knee=False, cloth='denim', fighter=False, bare=(.420, .250, .175)); shadow_only(K, seat=False); out = (R(-96), 0, 0)
    M.lamp('flood', (0, .646, -.214), .92, .010, .55, (R(10), 0, 0))
    for x in (-.262, .148): M.lamp('glow', (x, .655, -.322), .25, .156, .40, out)
    for q in (-1, 1): M.lamp('console', (q * .120, .055, .345), .03, .03, .22, (R(18), 0, 0)); M.lamp('console', (q * .46, .20, -.33), .03, .60, .12, (0, R(q * -20), 0))
    return K


SEAT = dict(head=(.30, .22, .18))
