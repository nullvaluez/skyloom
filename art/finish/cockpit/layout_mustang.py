"""MUSTANG: interior green over bare metal, bakelite, round dials, a reflector sight, three levers on a quadrant, a stick between the knees."""
from shell import *
from pilot import crew, shadow_only

S = Shell('mustang', ([.012, .050, .100, .200, .350, .600], [.014, -.006, -.030, -.058, -.070, -.050])); sill, inset, wall_frame, skin = S.sill, S.inset, S.wall_frame, S.skin
BOW = .42
SIGHT = ((.040, .598, -.0720), (.040, .552, .0330))        # reflector glass: half width, forward, up at foot and head


def panel(K):
    P = K.frame((0, .640, -.352), (R(80), 0, 0)); P.box('black', (0, -.010, -.006), (.600, .330, .010), .012, None, 3)
    big, small = .0400, .0290
    for x, y, r, page in ((-.128, .062, big, 'w-speed'), (-.034, .062, big, 'w-gyro'), (.060, .062, big, 'w-horizon'), (-.128, -.036, big, 'w-height'), (-.034, -.036, big, 'w-turn'), (.060, -.036, big, 'w-climb'), (.154, .062, big, 'w-boost'), (.154, -.036, big, 'w-rpm'),
                          (-.222, .076, small, 'w-clock'), (-.222, .002, small, 'w-air'), (.240, .076, small, 'w-load'), (.240, .002, small, 'w-terrain')): P.gauge(x, y, r, page)
    # the two corners below them: ignition, and the lamps of the wheels
    I = P.frame((-.222, -.074, -.001)); I.lathe('panel', (0, 0, 0), [(.030, 0), (.030, .003), (.027, .0045), (0, .0045)], 36); I.knob(0, 0, .0045, .0125, .015, .9, 'black', 28); [I.text(t, (.0215 * math.sin(a), .0215 * math.cos(a), .0047), .0038) for t, a in (('OFF', -1.2), ('R', -.35), ('L', .35), ('BOTH', 1.25))]; I.text('IGNITION', (0, -.0350, -.0002), .0036)
    J = P.frame((.240, -.074, -.001)); J.box('panel', (0, 0, .001), (.060, .050, .004), .004, None, 3); [J.lathe('lamp', (x, .008, .003), [(.0062, 0), (.0062, .0026), (.0050, .0044), (0, .0050)], 18, wear=0) for x in (-.014, .014)]; J.text('WHEELS', (0, -.014, .0032), .0040)
    for x, t in ((-.128, 'MPH'), (-.034, 'DIRECTION'), (.060, 'ATTITUDE'), (.154, 'MANIFOLD')): P.text(t, (x, .1130, -.0008), .0034)
    W = P.frame((0, -.128, -.001)); W.box('black', (0, 0, .001), (.440, .054, .004), .004, None, 3)
    for i, t in enumerate(('BATT', 'GEN', 'PITOT', 'GUN SIGHT', 'NAV', 'LAND', 'FUEL P', 'PRIMER')): W.toggle((i - 3.5) * .0540, .004, .003, (1, 1, -1)[i % 3], 'red' if i == 6 else None, .0030); W.text(t, ((i - 3.5) * .0540, -.0165, .0032), .0032)
    decal(P.frame((.0, .1300, -.0008)), .120, .0095, ('DO NOT EXCEED 505 MPH',), 'yellow', border=False)
    # below: fuel selector on its pedestal
    F = K.frame((0, .585, -.600), (R(48), 0, 0)); F.box('primer', (0, -.03, -.05), (.180, .200, .100), .012, None, 4); F.lathe('black', (0, 0, 0), [(.046, 0), (.046, .006), (.042, .009), (0, .009)], 40); F.box('red', (0, .010, .016), (.016, .070, .014), .006, None, 4); [F.text(t, (.030 * math.sin(a), .030 * math.cos(a), .0092), .0050) for t, a in (('L', -1.3), ('R', 1.3), ('AUX', 0), ('OFF', 3.14))]; F.text('FUEL', (0, -.058, .0002), .0070)


def coaming(K):
    at = S.coaming(K, [(.612, -.215), (.598, -.216), (.584, -.2145), (.5765, -.2095), (.5750, -.2020), (.5790, -.1950), (.5880, -.1905), (.602, -.1885), (.640, -.1880), (.70, -.1890), (.78, -.1945), (.86, -.2060), (.93, -.2220)], .602, (), .58)
    lip = [at(u, 0) for u in np.linspace(-1, 1, 49)]; K.loft('black', [lip, [(x, y + .10, z - .010) for x, y, z in lip]], sheet=True); K.box('flood', (0, .625, -.2235), (.40, .0040, .0020), .0008, wear=0)
    # reflector sight: a cast body with its lens, two arms and the tilted glass
    H = K.frame((0, .598, -.128)); H.box('black', (0, .010, -.010), (.104, .100, .082), .014, None, 5); H.lathe('black', (0, -.006, .030), [(.036, 0), (.036, .010), (.033, .0125), (.030, .0115), (.029, .004), (0, .004)], 40); H.lathe('display', (0, -.006, .0345), [(.0285, 0), (.016, .0035), (0, .0048)], 32, wear=0)
    for q in (-1, 1): H.sweep('alloy', bez([(q * .0455, .016, .026), (q * .0465, .004, .060), (q * .0465, -.016, .105), (q * .0460, -.038, .152)], 16), [(-.0016, -.008), (.0016, -.008), (.0016, .008), (-.0016, .008)], (0, 1, 0), wear=.3); H.lathe('black', (q * .058, .005, -.010), [(.013, 0), (.013, .010), (.0115, .013), (0, .013)], 28, (q, 0, 0)); H.screw(q * .040, -.032, .0315, .0030)
    combiner(K, *SIGHT, .06, .006); H.box('leather', (0, -.050, -.006), (.118, .026, .056), .012, None, 5, wear=.4); H.text('MASTER', (0, -.0405, .0200), .0040)


def frames(K):
    """windscreen bow and the two rails of the flat front pane"""
    G = np.array(S.data['glass']); pts = [(float(np.interp(BOW, G[::-1, j, 1], G[::-1, j, 0])), BOW, float(np.interp(BOW, G[::-1, j, 1], G[::-1, j, 2]))) for j in range(33)]; c = Vector((0, BOW, sill(BOW)[1])); a = [tuple(c + (Vector(p) - c) * .955) for p in pts]
    K.sweep('olive', a, [(-.0082, .004), (-.0078, -.005), (-.0042, -.0095), (.0042, -.0095), (.0078, -.005), (.0082, .004)], (0, 1, 0), wear=.8); [K.lathe('steel', Vector(a[i]) + (c - Vector(a[i])).normalized() * .0105, [(.0032, 0), (.0028, .0009), (0, .0011)], 10, (c - Vector(a[i])).normalized()) for i in range(1, 32, 2)]
    for q in (-1, 1): K.sweep('olive', posts(G, q, .098, .112, BOW), [(-.0070, -.003), (-.0050, .008), (.0050, .008), (.0070, -.003)], (0, 0, -1), wear=.8)


def posts(G, q, x0, x1, bow, front=.90, n=22):
    """from the cowl up to the bow: where the flat front pane meets the side panes"""
    out = []
    for t in np.linspace(0, 1, n):
        y = front - (front - bow) * t; x = q * (x0 + (x1 - x0) * t); row = sorted((float(np.interp(y, G[::-1, j, 1], G[::-1, j, 0])), float(np.interp(y, G[::-1, j, 1], G[::-1, j, 2]))) for j in range(G.shape[1])); w = [r[0] for r in row]
        if w[0] < x < w[-1]: out.append((x * .97, y, float(np.interp(x, w, [r[1] for r in row])) - .009))
    return out


def walls(K):
    for q in (-1, 1):                                      # stringers along the skin, bare rivets
        for d in (.105, .215, .330):
            K.sweep('primer', [(q * (sill(f)[0] - inset(d) - .002), float(f), sill(f)[1] - d) for f in np.linspace(.84, -.95, 44)], [(-q * .001, -.010), (q * .004, -.010), (q * .005, -.004), (q * .005, .004), (q * .004, .010), (-q * .001, .010)], (0, 0, 1), wear=.7)
        for dx, d, r, m in ((.016, .140, .0045, 'alloy'), (.014, .155, .0032, 'alloy'), (.018, .250, .0060, 'black')): K.cable([(q * (sill(f)[0] - inset(d) - dx), float(f), sill(f)[1] - d - .006 * math.sin(f * 5)) for f in np.linspace(.60, -.80, 40)], r, range(3, 40, 7), m)
    # right: radio box, map case, canopy crank, oxygen
    X = wall_frame(K, 1, .300, -.150); X.box('black', (0, 0, .016), (.150, .110, .044), .006, None, 3); [X.lathe('red' if i == 0 else 'key', ((i - 2) * .026, .022, .038), [(.0085, 0), (.0085, .006), (.0070, .0085), (0, .0090)], 24) for i in range(5)]; [X.text(t, ((i - 2) * .026, .0380, .0384), .0046) for i, t in enumerate(('OFF', 'A', 'B', 'C', 'D'))]; [X.lathe('lamp', ((i - 2) * .026, .001, .038), [(.0038, 0), (.0034, .002), (0, .0026)], 14, wear=0) for i in range(1, 5)]; X.knob(-.040, -.030, .038, .0120, .014, .5, n=30); X.knob(.040, -.030, .038, .0120, .014, -.4, n=30); X.text('RADIO', (0, -.030, .0384), .0060)
    C = wall_frame(K, 1, .070, -.110).frame((0, 0, .022)); C.lathe('primer', (0, 0, -.024), [(.044, 0), (.042, .020), (.034, .025), (0, .025)], 30); C.lathe('steel', (0, 0, 0), [(.030, 0), (.030, .008), (.016, .012), (.012, .030), (0, .030)], 30); C.box('steel', (.030, 0, .027), (.082, .016, .008), .003, None, 3); C.lathe('red', (.066, 0, .030), [(.0125, 0), (.0140, .006), (.0140, .030), (.0110, .036), (0, .037)], 24); C.text('OPEN', (-.040, .024, .0010), .0060, ink='print'); K.rub(C.M @ Vector((.06, 0, .04)), .06)
    O = wall_frame(K, 1, .505, -.150); O.lathe('black', (0, 0, 0), [(.040, 0), (.040, .020), (.036, .026), (.028, .028), (0, .028)], 40); O.screen('w-cabin', (0, 0, .0285), .044, .044); corrugated(O, bez([(.0, -.040, .012), (-.02, -.09, .03), (-.05, -.16, .06), (-.16, -.24, .10)], 40), .0110)
    M = wall_frame(K, 1, -.190, -.170); M.box('canvas', (0, 0, .010), (.200, .150, .020), .008, None, 4, wear=.4); M.box('paper', (-.012, .075, .008), (.150, .040, .0012), .0005, (0, 0, .05)); M.text('SECTIONAL CHART', (-.012, .082, .0090), .0070, .05, ink='printShade'); M.box('webbing', (0, .020, .021), (.202, .022, .002), .0008)
    # left: quadrant with throttle, mixture and propeller
    Q = K.frame((-.292, .345, -.330)); Q.box('primer', (-.012, 0, -.010), (.070, .230, .090), .010, None, 4); Q.box('black', (.024, 0, -.010), (.006, .220, .082), .003)
    V = K.frame((-.262, .345, -.395), part='throttle'); V.box('steel', (0, .004, .070), (.006, .014, .150), .002); V.lathe('black', (-.014, .010, .150), [(0, 0), (.0190, 0), (.0215, .004), (.0205, .030), (.0215, .058), (.0215, .078), (.0180, .084), (0, .085)], 30, (1, 0, 0)); V.lathe('red', (.0715, .010, .150), [(.0070, 0), (.0070, .0025), (.0052, .0045), (0, .0048)], 18, (1, 0, 0)); K.rub(V.M @ Vector((.02, .01, .15)), .07)
    K.hands.append((V, -1, 'block', ((.018, -.058, .182), (R(8), 0, R(-2))), (-.305, .020, -.470), (-.195, -.090, -.215)))
    for i, (m, t) in enumerate((('red', 'MIXTURE'), ('key', 'PROP'))): lv = K.frame((-.286 - i * .018, .330 + i * .012, -.395), (R(-14 + i * 10), 0, 0)); lv.box('steel', (0, 0, .055), (.004, .011, .116), .001); lv.lathe(m, (0, 0, .118), [(0, -.013), (.009, -.011), (.012, 0), (.009, .011), (0, .013)], 22)
    Q.text('OPEN', (.0275, .080, .012), .0070) ; T = K.frame((-.318, .060, -.400)); T.box('primer', (0, 0, -.020), (.090, .330, .040), .008, None, 3)
    for i, t in enumerate(('RUDDER', 'ELEVATOR', 'AILERON')):
        w = T.frame((.010, .105 - i * .100, .010)); w.lathe('black', (0, 0, 0), [(.036, -.006), (.040, -.004), (.040, .004), (.036, .006)], 48, (1, 0, 0)); [w.box('black', (0, 0, 0), (.006, .070, .010), .002, (R(a), 0, 0)) for a in (0, 60, 120)]; T.text(t, (-.030, .105 - i * .100, .0004), .0056, R(90))
    L_ = K.frame((-.330, -.170, -.430), (R(-16), 0, 0), part='gear'); L_.box('steel', (0, 0, .070), (.007, .016, .150), .002); L_.lathe('red', (0, 0, .150), [(0, -.015), (.011, -.012), (.0145, 0), (.011, .012), (0, .015)], 24)
    decal(wall_frame(K, -1, .180, -.060), .052, .0165, ('GEAR DOWN 170 MPH', 'FLAPS FULL 165 MPH'), 'black', 'print', border=False); decal(wall_frame(K, 1, .180, -.052), .046, .0130, ('EMERGENCY RELEASE', 'PULL RED HANDLE'), 'red', 'print', border=False)
    lamp = wall_frame(K, -1, .500, -.060); lamp.lathe('black', (0, 0, .010), [(.012, 0), (.012, .030), (.015, .036), (.015, .044), (.012, .046)], 24, (0, -.5, .8))


def middle(K):
    """stick, pedals, floor, seat, the plate behind the head"""
    T = K.frame((0, .300, -.400), part='stick', pivot=(0, 0, -.380)); T.tube('alloy', [(0, .010, -.400), (0, .010, -.200), (0, .004, -.060), (0, 0, 0)], .0135, 16); T.tube('rubber', [(0, .010, -.400), (0, .010, -.330)], .034, 18)
    G = T.frame((0, 0, -.010), (R(-10), 0, 0)); ring = [2 * math.pi * i / 30 for i in range(30)]
    G.loft('black', [[(rx * math.cos(a), ry * math.sin(a) + oy, z) for a in ring] for z, rx, ry, oy in ((-.004, .0150, .0170, 0), (.012, .0165, .0205, 0), (.034, .0160, .0195, .0010), (.060, .0165, .0205, 0), (.084, .0175, .0220, -.0010), (.104, .0190, .0245, -.0030), (.116, .0170, .0215, -.0035), (.121, .0110, .0140, -.0035))], True, caps=True); G.lathe('red', (0, -.006, .1200), [(.0068, 0), (.0068, .003), (.0050, .0048), (0, .0052)], 18); G.box('steel', (0, .0230, .078), (.009, .009, .028), .003, None, 3)
    K.hands.append((G, 1, 'stick', ((.032, -.076, .049), (0, R(90), R(9)), (0, 0, R(-10))), (.285, .010, -.480), (.195, -.090, -.215)))
    K.box('primer', (0, .10, -.830), (.80, 2.0, .02), .002); K.box('primer', (0, 1.02, -.59), (.80, .03, .48), .004); K.box('primer', (0, -.62, -.44), (.78, .03, .80), .004)
    for q in (-1, 1): K.box('steel', (q * .150, .870, -.660), (.110, .014, .130), .004, (R(-20), 0, 0)); [K.box('steel', (q * .150, .860 - .005 * i, -.700 + i * .020), (.100, .005, .005), .001, (R(-20), 0, 0)) for i in range(5)]; K.box('alloy', (q * .150, .56, -.8185), (.120, .52, .006), .003)
    B = K.frame((0, -.055, -.640)); B.box('primer', (0, 0, -.030), (.420, .440, .050), .020, None, 4); B.box('primer', (0, -.215, .230), (.420, .040, .520), .020, (R(-8), 0, 0), 4); [B.box('primer', (q * .205, -.030, .070), (.022, .420, .200), .010, None, 4) for q in (-1, 1)]; B.box('leather', (0, .015, .010), (.360, .380, .055), .024, None, 5); B.box('canvas', (0, -.178, .250), (.360, .050, .420), .024, (R(-8), 0, 0), 5)
    for q in (-1, 1): strap(K, [(q * .062, -.322, -.300), (q * .066, -.316, -.165), (q * .070, -.280, -.114), (q * .073, -.235, -.112), (q * .076, -.190, -.128), (q * .078, -.140, -.150), (q * .080, -.100, -.190), (q * .082, -.080, -.260)], .046, .0026, cross=(.30,))      # over the back of the seat, down to its anchor
    A = K.frame((0, -.330, -.020), (R(-6), 0, 0)); A.box('primer', (0, 0, -.060), (.330, .012, .400), .060, None, 5); [A.lathe('steel', (x, .0065, z), [(.0056, 0), (.0050, .0014), (0, .0018)], 12, (0, 1, 0)) for x in (-.140, .140) for z in (-.20, -.12, -.04, .04, .10)]; A.box('leather', (0, .034, .040), (.200, .062, .110), .026, None, 6)
    K.box('black', (0, -.80, -.250), (.52, .34, .150), .008, None, 3); dataplate(K.frame((0, -.625, -.260), (R(90), 0, R(180))), .100, .050, ('RADIO RECEIVER', 'BC-624-A', 'SIGNAL CORPS'), 'alloy')


def build():
    K = Kit(); K.tints.update(primer=(.074, .084, .046)); panel(K); coaming(K); frames(K); S.rails(K, ribs=(.70, .54, .38, .22, .06, -.10, -.26, -.42, -.60), hooks=(), a=.86, b=-1.02, blind=False, mat='primer', rail='olive'); walls(K); middle(K); crew(K, cloth='jacket', fighter=False, knee=True); shadow_only(K, seat=False); K.box('caster', (0, -.34, -.03), (.33, .02, .40), .05); S.canopy(K)
    out = (R(-100), 0, 0)
    K.lamp('flood', (0, .620, -.225), .40, .010, .40, (R(12), 0, 0)); K.lamp('glow', (0, .630, -.350), .46, .22, .35, out)
    for q in (-1, 1): K.lamp('console', (q * .27, .40, -.215), .05, .16, .25, (0, R(q * 20), 0)); K.lamp('console', (q * .15, -.10, .08), .05, .05, .25, (R(60), 0, R(-10 * q)))
    return K


SEAT = dict(head=(.28, .22, .16))
