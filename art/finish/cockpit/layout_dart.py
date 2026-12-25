"""DART: a small jet of the fifties. Blue-grey paint, nine dials on a shock-mounted board with a white outline, a gyro sight, a windscreen bow, brass and bare metal where hands go."""
from tub import *
from pilot import crew, shadow_only

S = Shell('dart', ([.016, .050, .100, .200, .350, .600], [.020, .022, .026, .034, .040, .050])); sill, wall_frame, skin = S.sill, S.wall_frame, S.skin
BLUE = (.112, .150, .170); BOW = .385
SIGHT = ((.044, .640, -.0660), (.044, .590, .0480))


def panel(K):
    P = K.frame((0, .672, -.318), (R(76), 0, 0)); P.box('wall', (0, -.030, -.018), (.660, .320, .014), .010, None, 3)
    B = P.frame((0, .004, 0)); B.box('panel', (0, 0, -.004), (.430, .236, .010), .012, None, 4)      # the board, on four rubber mounts, the blind-flying six outlined in white
    for q in (-1, 1):
        for r in (-1, 1): B.lathe('rubber', (q * .196, r * .098, .001), [(.0125, 0), (.0125, .004), (.009, .007), (.005, .007)], 20); B.screw(q * .196, r * .098, .0075, .0034)
    for x, y, r, page in ((-.094, .058, .0430, 'j-speed'), (0, .058, .0430, 'j-adi'), (.094, .058, .0430, 'j-height'), (-.094, -.048, .0430, 'j-climb'), (0, -.048, .0430, 'j-hsi'), (.094, -.048, .0430, 'j-g'), (-.178, .040, .0290, 'j-mach'), (.178, .040, .0290, 'j-rpm'), (-.178, -.030, .0290, 'j-clock'), (.178, -.030, .0290, 'j-nozzle')): B.gauge(x, y, r, page)
    for a, b, w, h in ((0, .1055, .284, .0016), (0, -.0955, .284, .0016), (-.142, .005, .0016, .202), (.142, .005, .0016, .202)): B.box('white', (a, b, .0012), (w, h, .0006), 0, wear=.4)
    # to the sides: gear lever with a red ball, brake pressure, generator lamps
    A = P.plate(-.270, .010, .080, .200, 'LANDING GEAR', .005); A.box('black', (-.014, .012, .001), (.016, .090, .003), .001); G = A.frame((-.014, -.026, 0), part='gear').hold('gear', (0, .040, .034)); G.tube('steel', [(0, 0, 0), (0, .020, .022), (0, .040, .034)], .0042, 10); G.lathe('red', (0, .044, .038), [(0, -.012), (.0085, -.0085), (.012, 0), (.0085, .0085), (0, .012)], 24)
    for i in range(3): A.lathe('lamp', (.018, .042 - i * .020, 0), [(.0052, 0), (.0052, .0022), (.0042, .0036), (0, .0042)], 16, wear=0)
    A.text('UP', (.006, .058, .0002), .0044); A.text('DOWN', (.012, -.042, .0002), .0040); A.gauge(0, -.070, .0200, 'j-cabin')
    C = P.plate(.270, .010, .080, .200, 'ENGINE', .005)
    for i, t in enumerate(('START', 'PUMP', 'IGNITION')): C.toggle(-.014, .056 - i * .040, 0, 1 if i else -1, 'red' if i == 0 else None); C.text(t, (.016, .056 - i * .040, .0002), .0036)
    C.gauge(0, -.070, .0200, 'j-air')
    W = P.plate(0, -.150, .420, .044, None)
    for i, t in enumerate(('BATT', 'GEN', 'PITOT', 'NAV', 'LAND', 'COCKPIT', 'SIGHT', 'RADIO')): W.toggle((i - 3.5) * .0500, .004, 0, (1, 1, -1)[i % 3], 'red' if i == 0 else None); W.text(t, ((i - 3.5) * .0500, -.0150, .0002), .0034)
    decal(P.frame((0, .1335, -.0100)), .110, .0100, ('NO SPINS WITH FLAPS DOWN',), 'yellow', border=False)
    dataplate(P.frame((-.268, -.150, -.0095)), .086, .036, ('DART', 'SERIAL NO 1052', 'BUILT 1953'), 'alloy')


def coaming(K):
    S.coaming(K, [(.644, -.190), (.630, -.1915), (.616, -.1905), (.606, -.1860), (.6015, -.1790), (.6030, -.1715), (.6100, -.1660), (.622, -.1635), (.650, -.1625), (.71, -.1645), (.79, -.1730), (.88, -.1900), (.98, -.2150)], .630, (), .60)
    lip = [(x, .644 - .040 * abs(x / .258) ** 3, -.190) for x in np.linspace(-.258, .258, 49)]; K.loft('black', [lip, [(x, y + .10, z - .012) for x, y, z in lip]], sheet=True); K.box('flood', (0, .655, -.1975), (.46, .0040, .0020), .0008, wear=0)
    # gyro sight: a turtle-backed cast housing, a round lens, two brass arms, tilted glass, a leather crash pad
    H = K.frame((0, .640, -.112)); H.box('black', (0, .014, -.014), (.120, .120, .080), .022, None, 6); H.lathe('black', (0, -.004, .026), [(.040, 0), (.040, .012), (.037, .0150), (.034, .0140), (.032, .004), (0, .004)], 44); H.lathe('display', (0, -.004, .0310), [(.0310, 0), (.018, .0040), (0, .0054)], 32, wear=0)
    for q in (-1, 1): H.sweep('alloy', bez([(q * .0500, .016, .022), (q * .0510, .004, .060), (q * .0510, -.018, .110), (q * .0500, -.042, .158)], 16), [(-.0018, -.009), (.0018, -.009), (.0018, .009), (-.0018, .009)], (0, 1, 0), wear=.3); H.lathe('black', (q * .068, .010, -.012), [(.016, 0), (.016, .012), (.0140, .015), (0, .015)], 32, (q, 0, 0))
    combiner(K, *SIGHT, .06, .007); H.box('leather', (0, -.056, -.010), (.140, .030, .062), .014, None, 5, wear=.5); H.text('GYRO  FIXED', (0, -.0455, .0200), .0042)
    # the compass that needs nothing: a ball in spirit, on the bow's foot
    C = K.frame((.205, .640, -.130), (R(80), 0, R(-8))); C.lathe('black', (0, 0, -.026), [(0, 0), (.026, 0), (.0290, .005), (.0290, .026), (.0260, .0295), (.0238, .0285)], 40); C.screen('j-hsi', (0, 0, .0010), .046, .046); C.box('alloy', (0, -.030, -.012), (.018, .020, .014), .003)


def frames(K):
    """windscreen bow and the two rails of the front pane, riveted"""
    G = np.array(S.data['glass']); pts = [(float(np.interp(BOW, G[::-1, j, 1], G[::-1, j, 0])), BOW, float(np.interp(BOW, G[::-1, j, 1], G[::-1, j, 2]))) for j in range(33)]; c = Vector((0, BOW, sill(BOW)[1])); a = [tuple(c + (Vector(p) - c) * .955) for p in pts]
    K.sweep('wall', a, [(-.0135, .004), (-.0125, -.007), (-.007, -.013), (.007, -.013), (.0125, -.007), (.0135, .004)], (0, 1, 0), wear=.9); [K.lathe('steel', Vector(a[i]) + (c - Vector(a[i])).normalized() * .0125, [(.0034, 0), (.0030, .0009), (0, .0012)], 10, (c - Vector(a[i])).normalized()) for i in range(1, 32, 2)]
    for q in (-1, 1):
        rail = []
        for t in np.linspace(0, 1, 14): j = int(round(16 + q * (3 + 9 * t))); y = .98 - (.98 - BOW) * t; rail.append((float(np.interp(y, G[::-1, j, 1], G[::-1, j, 0])) * .965, y, float(np.interp(y, G[::-1, j, 1], G[::-1, j, 2])) - .010))
        K.sweep('wall', bez(rail[::3] + [rail[-1]], 24), [(-.0095, -.004), (-.007, .008), (.007, .008), (.0095, -.004)], (0, 0, -1), wear=.9)
    M = K.frame((0, BOW - .012, a[16][2] - .034), (R(78), 0, 0)); M.box('black', (0, 0, -.004), (.130, .036, .010), .010, None, 4); M.box('mirror', (0, 0, .0016), (.120, .028, .0012), .006, None, 3, wear=0); M.pieces[-1]['rgb'] = np.tile((.36, .37, .38), (len(M.pieces[-1]['V']), 1))      # a mirror under the bow's crown


def walls(K):
    L = wall_frame(K, -1, .520, -.085); big_lever(L, 'CANOPY', 'red', 'canopy', .060)
    for q in (-1, 1):
        for d in (.120, .235): K.sweep('wall', [(q * (sill(f)[0] - S.inset(d) - .002), float(f), sill(f)[1] - d) for f in np.linspace(.80, -.80, 40)], [(-q * .001, -.010), (q * .004, -.010), (q * .005, -.004), (q * .005, .004), (q * .004, .010), (-q * .001, .010)], (0, 0, 1), wear=.8)
        for dx, d, r, m in ((.016, .150, .0045, 'alloy'), (.014, .164, .0034, 'alloy'), (.018, .270, .0060, 'black')): K.cable([(q * (sill(f)[0] - S.inset(d) - dx), float(f), sill(f)[1] - d - .006 * math.sin(f * 5)) for f in np.linspace(.60, -.70, 40)], r, range(3, 40, 7), m)
    O = wall_frame(K, 1, .480, -.130); O.lathe('black', (0, 0, 0), [(.040, 0), (.040, .020), (.036, .026), (.028, .028), (0, .028)], 40); O.screen('j-cabin', (0, 0, .0285), .046, .046); O.text('OXYGEN', (0, -.034, .0282), .0044); hose(K, S, .47)
    X = wall_frame(K, 1, .200, -.150); X.box('black', (0, 0, .016), (.140, .110, .044), .006, None, 3); X.knob(-.032, .012, .038, .0190, .017, .7, 'panel', 40); X.text('CHANNEL', (-.032, .044, .0384), .0042); [X.toggle(.016 + i * .026, .016, .038, (1, -1)[i]) for i in range(2)]; [X.text(t, (.016 + i * .026, -.006, .0384), .0034) for i, t in enumerate(('TONE', 'GUARD'))]
    pocket(K, S, -.040, -.150, (('PILOTS NOTES', 'DART F.4'), ('ROUTE MAP', 'SHEET 1 OF 3')))
    M = wall_frame(K, -1, .150, -.110); M.box('red', (0, 0, .004), (.060, .030, .012), .004, None, 3); M.box('steel', (0, 0, .013), (.050, .010, .008), .003); M.text('CANOPY RELEASE', (0, .024, .0002), .0044, ink='print')
    decal(wall_frame(K, -1, .330, -.055), .056, .0150, ('GEAR DOWN 185 KT', 'FLAPS FULL 165 KT'), 'black', 'print', border=False)


def consoles(K):
    for q in (-1, 1):
        w = sill(.1)[0]; C = K.frame((q * (w - .096), 0, -.420)); C.box("wall", (0, .08, -.16), (.122, .96, .32), .006); C.box("black", (0, .08, -.0030), (.116, .94, .008), .002)
        switches(C, .300 if q < 0 else .540, (('TRIM', .100, 't'), ('FUEL', .118, 'm'), ('BRAKES', .090, 'k')) if q < 0 else (('LIGHTS', .100, 'k'), ('AIR', .118, 'm'), ('NAVIGATION', .118, 't'), ('HEAT', .090, 'k')), q, .112)
    # one long throttle in a slotted quadrant, a twist grip on top
    Q = K.frame((-.262, .345, -.345)); Q.box('wall', (-.010, 0, -.010), (.070, .240, .090), .010, None, 4); Q.box('black', (.026, 0, -.010), (.006, .230, .082), .003); Q.text('OPEN', (.0296, .085, .012), .0070, R(90))
    V = K.frame((-.232, .345, -.400), part='throttle').hold('throttle', (.012, .010, .146)); V.box('steel', (0, .004, .066), (.006, .014, .150), .002); V.lathe('black', (-.012, .010, .146), [(0, 0), (.0195, 0), (.0220, .004), (.0205, .024), (.0212, .050), (.0220, .078), (.0190, .084), (0, .085)], 32, (1, 0, 0)); V.lathe('red', (.0735, .010, .146), [(.0070, 0), (.0070, .0025), (.0052, .0045), (0, .0048)], 18, (1, 0, 0)); K.rub(V.M @ Vector((.02, .01, .146)), .07)
    K.hands.append((V, -1, 'block', ((.018, -.058, .178), (R(8), 0, R(-2))), (-.285, .010, -.450), (-.195, -.090, -.215))); centre_stick(K, (0, .320, -.390)); K.rub((0, .6, -.17), .28, .5)


def build():
    K = Kit(); K.tints.update(wall=BLUE, frame=(.085, .112, .126), primer=BLUE); panel(K); coaming(K); frames(K); S.rails(K, ribs=(.70, .54, .30, .06, -.12, -.30, -.48), hooks=(), a=.94, b=-.98, blind=False); walls(K); consoles(K); footwell(K, .84, 1.02); crew(K, cloth='tan'); shadow_only(K); behind(K, S, ('RADIO SET', 'GYRO UNIT'), 'wall', -.20); S.canopy(K); out = (R(-104), 0, 0)
    K.lamp('flood', (0, .650, -.200), .46, .010, .42, (R(12), 0, 0)); K.lamp('glow', (0, .660, -.315), .40, .20, .30, out); [hand_lamps(K, sill, q) for q in (-1, 1)]
    return K


SEAT = dict(head=(.28, .22, .16), eye=(0, 0, .02))
