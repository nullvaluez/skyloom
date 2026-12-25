"""TALON: a jet of the eighties. Turquoise paint, a wall of white-on-black dials, one green tube, a big sight on two arms, the stick between the knees."""
from tub import *
from pilot import crew, shadow_only

S = Shell('talon'); sill, wall_frame, skin = S.sill, S.wall_frame, S.skin
TEAL = (.056, .142, .138)
COMBINER = ((.140, .848, -.128), (.158, .772, .126))


def panel(K):
    P = K.frame((0, .715, -.307), (R(72), 0, 0)); P.box('panel', (0, -.045, -.020), (.84, .33, .02), .006); P.box('wall', (0, -.022, -.004), (.796, .290, .014), .012, None, 3)
    for x, y, r, page in ((0, .062, .0500, 'j-adi'), (0, -.052, .0500, 'j-hsi'), (-.108, .072, .0395, 'j-speed'), (.108, .072, .0395, 'j-height'), (-.108, -.022, .0350, 'j-aoa'), (.108, -.022, .0350, 'j-climb'), (-.106, -.106, .0290, 'j-clock'), (.106, -.106, .0290, 'j-radar'),
                          (-.190, .080, .0290, 'j-mach'), (-.190, .010, .0290, 'j-g'), (-.190, -.060, .0290, 'j-cabin'), (-.262, .080, .0290, 'j-rpm'), (-.262, .010, .0290, 'j-rpm2'), (-.262, -.060, .0290, 'j-nozzle')): P.gauge(x, y - .012, r, page)      # clear of the lip
    for x, y, t in ((0, .1175, 'ATTITUDE'), (-.108, .1175, 'AIRSPEED'), (.108, .1175, 'ALTITUDE'), (-.190, .1145, 'MACH'), (-.262, .1145, 'ENGINE L'), (-.262, .0440, 'ENGINE R'), (-.262, -.0260, 'NOZZLE'), (-.190, .0440, 'G'), (-.190, -.0260, 'CABIN')): P.text(t, (x, y - .012, .0032), .0032)
    # the tube: a deep hood, keys down both sides, two knobs below
    D = P.frame((.262, .008, .004)); D.ring('black', .186, .186, .132, .132, 0, .026, .012, .008, .003, 6); D.ring('panel', .150, .150, .128, .128, .004, .034, .012, .010, .002, 6); D.screen('crt', (0, 0, .0070), .138, .138)
    for q in (-1, 1):
        for i in range(5): D.button(q * .0835, .052 - i * .026, .026, .0098, .0165, None, 'key', .004)
        D.knob(q * .052, -.0835, .026, .0072, .010, .8 * q, n=24)
    D.text('RADAR', (0, .0835, .0262), .0042); D.text('BRT', (-.031, -.0835, .0262), .0032); D.text('CON', (.031, -.0835, .0262), .0032)
    # gear and brake chute left, a field of warning lamps right
    A = P.plate(-.364, .012, .066, .190, 'GEAR', .005); A.box('black', (0, .014, .001), (.016, .080, .003), .001)
    G = A.frame((0, -.020, 0), part='gear').hold('gear', (0, .040, .036)); G.tube('alloy', [(0, 0, 0), (0, .018, .020), (0, .036, .032)], .0040, 10); G.lathe('red', (0, .040, .036), [(0, -.0065), (.0135, -.0065), (.0155, -.004), (.0155, .004), (.0135, .0065), (0, .0065)], 24, (1, 0, 0)); K.rub(G.M @ Vector((0, .04, .036)), .05)
    for i in range(3): A.lathe('lamp', ((i - 1) * .0160, -.052, 0), [(.0050, 0), (.0050, .0022), (.0040, .0036), (0, .0042)], 16, wear=0)
    A.text('UP', (.0215, .052, .0002), .0042); A.text('DN', (.0215, -.024, .0002), .0042); A.toggle(0, -.076, 0, 1, 'yellow')
    B = P.plate(.374, .012, .046, .190, 'WARN', .005)
    for i, t in enumerate(('FIRE L', 'FIRE R', 'HYD', 'GEN', 'OIL', 'ICE', 'CABIN')): B.light(t.lower().replace(' ', ''), (0, .058 - i * .0205, 0)).button(0, 0, 0, .036, .0165, t, 'key', .0030, .0036)
    for q, title, names in ((-1, 'ELECTRICAL', 'BATT GENL GENR PUMP HEAT ANTI ICE'), (1, 'EXTERNAL LIGHTS', 'NAV STRB LAND TAXI FORM FLOOD DIM')):
        W = P.plate(q * .222, -.158, .300, .046, title)
        for i, t in enumerate(names.split()): W.toggle((i - 3) * .0400, -.004, 0, 1 if (i * 5 + q) % 3 else -1, 'red' if t == 'BATT' else None); W.text(t, ((i - 3) * .0400, -.0190, .0002), .0032)
    # between the knees: two small dials on a box, the makers' plate
    V = K.frame((0, .610, -.560), (R(58), 0, 0)); V.box('wall', (0, -.010, -.050), (.170, .190, .110), .012, None, 4)
    for q in (-1, 1): V.gauge(q * .040, .030, .0290, ('j-air', 'j-cabin')[q > 0])
    dataplate(V.frame((0, -.055, .0052)), .090, .036, ('TALON', 'SERIAL NO 0418', 'BUILT 1984'), 'alloy')


def coaming(K):
    at = S.coaming(K, [(.706, -.172), (.690, -.1745), (.674, -.1745), (.662, -.1710), (.6560, -.1640), (.6550, -.1560), (.6590, -.1490), (.6680, -.1445), (.684, -.1430), (.72, -.1425), (.80, -.1460), (.92, -.1620), (1.06, -.1920), (1.22, -.2320), (1.36, -.2700)], .690, (-.46, .46))
    lo = [((2 * i / 64 - 1) * .47, .88, -.80) for i in range(65)]; lip = [at(u, 0) for u in np.linspace(-1, 1, 65)]; K.loft('black', [lip, [(x * 1.02, y + .10, z - .012) for x, y, z in lip], lo], sheet=True)
    K.box('black', (0, .7015, -.1810), (.80, .012, .008), .002); K.box('flood', (0, .7040, -.1860), (.78, .0040, .0020), .0008, wear=0)
    for q in (-1, 1):                                      # two grab bars either side of the sight, a pair of lamps outboard
        K.tube('leather', bez([(q * .215, .705, -.146), (q * .218, .700, -.112), (q * .240, .700, -.098), (q * .300, .702, -.100), (q * .322, .704, -.114), (q * .325, .710, -.150)], 40), .0115, 16, up=(0, 1, 0)); K.rub((q * .27, .70, -.10), .08)
        for x in (.216, .324): K.lathe('steel', (q * x, .706, -.1455), [(.019, 0), (.019, .004), (.014, .007), (.012, .012)], 24)
        C = K.frame((q * .366, .690, -.1390), (R(80), 0, R(-6 * q))); C.box('black', (0, 0, -.008), (.034, .024, .022), .004, None, 3); C.light(('master', 'warn')[q > 0], (0, 0, 0)).button(0, 0, .003, .0245, .0150, ('MASTER', 'WARN')[q > 0], 'key', .003, .0036)


def hud(K):
    """a heavy sight: a cast box with a wide lens, two arms, one large glass"""
    H = K.frame((0, .795, -.128)); H.box('wall', (0, .010, -.012), (.230, .200, .060), .014, None, 5); H.box('black', (0, .010, .0195), (.196, .172, .006), .004, None, 3); H.lathe('black', (0, .012, .022), [(.080, 0), (.080, .012), (.075, .0150), (.070, .0140), (.068, .004), (0, .004)], 72)
    for q in (-1, 1):
        for y in (-.070, .012, .094): H.screw(q * .103, y, .0186, .0034)
        K.sweep('wall', bez([(q * .112, .800, -.120), (q * .132, .822, -.112), (q * .1455, .836, -.080), (q * .1500, .818, -.018)], 20), [(-.0045, -.016), (.0045, -.016), (.0060, -.010), (.0060, .010), (.0045, .016), (-.0045, .016)], (0, 1, 0), wear=.9)
        for y, z in ((.828, -.096), (.822, -.032)): K.lathe('steel', (q * .1450, y, z), [(.0042, 0), (.0040, .0014), (0, .0018)], 12, (-q, 0, 0))
    combiner(K, *COMBINER, .10); indexer(K, (-.196, .762, -.086), (R(82), 0, R(9))); K.tube('black', [(-.196, .778, -.150), (-.196, .770, -.112)], .0055, 12, up=(0, 1, 0))
    G = K.frame((0, .690, -.1230), (R(78), 0, 0)); G.box('panel', (0, 0, -.004), (.176, .034, .024), .005, None, 3)
    for i, t in enumerate(('BRT', 'TEST', 'MODE', 'DEP')): G.knob((i - 1.5) * .040, -.003, .008, .0072, .010, .7 * (i - 1.5), n=26); G.text(t, ((i - 1.5) * .040, .0110, .0083), .0030)


def walls(K):
    L = wall_frame(K, -1, .640, -.085); big_lever(L, 'CANOPY', 'red', 'canopy'); L.text('OPEN', (-.050, .0060, .0043), .0034); L.text('LOCK', (.050, .0135, .0043), .0030); K.rub(L.M @ Vector((.03, 0, .012)), .07)
    wall_frame(K, -1, .390, -.112).breakers(0, 0, 9, 5, 'CIRCUIT BREAKERS', (6, 31)); decal(wall_frame(K, -1, .505, -.0480), .044, .0135, ('MAX SPEED 790 KT', 'CANOPY LOCKED'), 'white')
    for dx, dz, r, m in ((.052, 0, .0056, 'black'), (.050, -.014, .0040, 'webbing'), (.041, -.007, .0034, 'alloy')): K.cable(bez([(-sill(f)[0] + dx, f, sill(f)[1] + z + dz) for f, z in ((.92, -.150), (.72, -.158), (.50, -.186), (.30, -.196), (.10, -.186), (-.15, -.178), (-.45, -.17))], 60), r, range(5, 58, 6), m)
    # right: a radio with one large dial, the oxygen panel, a pocket
    O = wall_frame(K, 1, .640, -.092); O.box('black', (0, 0, -.006), (.124, .074, .012), .003); O = O.plate(0, 0, .118, .068, 'OXYGEN'); O.gauge(-.034, -.006, .0175, 'j-cabin'); O.box('black', (.004, .002, .0015), (.014, .026, .003), .001); O.box('white', (.004, .002, .0032), (.0090, .0200, .0008), 0, wear=0); [O.toggle(.026 + i * .0150, -.004, 0, (1, -1)[i]) for i in range(2)]; [O.text(t, (.026 + i * .0150, -.0225, .0002), .0030) for i, t in enumerate(('100%', 'MIX'))]
    X = wall_frame(K, 1, .395, -.150); X.box('black', (0, 0, .012), (.150, .104, .036), .006, None, 3); X.knob(-.040, .004, .030, .0200, .018, -.6, 'panel', 40); X.text('CHANNEL', (-.040, .036, .0303), .0042)
    for i, t in enumerate(('GUARD', 'VOL', 'SQL')): X.toggle(.006 + i * .024, .020, .030, (1, -1, 1)[i]); X.text(t, (.006 + i * .024, .0000, .0303), .0032)
    X.box('black', (.030, -.026, .0305), (.060, .016, .003), .001); X.box('white', (.030, -.026, .0322), (.054, .0115, .0006), 0, wear=0); X.text('TOWER 121.9', (.030, -.026, .0327), .0052, ink='printShade')
    for i in range(3): p = X.M @ Vector(((i - 1) * .040, -.054, .012)); K.cable(bez([tuple(p), (p.x - .004, p.y, p.z - .05), (p.x - .010, p.y - .10 - i * .03, p.z - .10), (p.x + .006, p.y - .35, p.z - .10)], 24), .0040, range(6, 24, 7))
    pocket(K, S, .120, -.140, (('TALON', 'FLIGHT MANUAL'), ('RANGE MAP', 'SHEET 2 OF 6'))); lamp_on_cord(K, S); hose(K, S)
    E = wall_frame(K, -1, .230, -.100); E.box('black', (0, 0, -.006), (.070, .078, .014), .003); E.box('panel', (0, 0, .001), (.066, .074, .005), .002); E.lathe('steel', (0, .004, .003), [(.012, 0), (.012, .004), (.0065, .006), (.0065, .016), (0, .016)], 20)
    E.box('yellow', (0, .004, .0225), (.050, .0135, .0125), .0045, None, 3); [E.box('black', (x, .004, .0225), (.0055, .0139, .0129), .0045, None, 2) for x in (-.013, .013)]; E.text('CANOPY JETTISON', (0, .0290, .0037), .0036, ink='print'); E.text('PULL', (0, -.0250, .0037), .0042, ink='print')
    for q, bays in ((-1, ((.050, .185, .052, .150), (-.150, .010, .052, .150), (-.350, -.190, .052, .150), (.050, .185, .200, .330), (-.150, .010, .200, .330), (.235, .520, .190, .330))), (1, ((.220, .300, .060, .330), (-.150, -.010, .052, .330), (-.350, -.190, .052, .150), (.050, .185, .168, .330)))):
        for f0, f1, d0, d1 in bays: quilt(K, skin(q), (f0, f1), (d0, d1), mat='canvas')
    for q in (-1, 1): vent(wall_frame(K, q, .845, -.070), .0225)


def consoles(K):
    LEFT = (('RADIO', .100, 'k'), ('FUEL', .118, 'm'), ('TRIM', .118, 't'), ('ANTI G', .090, 'k')); RIGHT = (('NAVIGATION', .100, 'k'), ('AIR COND', .118, 'm'), ('INSTRUMENTS', .118, 't'), ('LIGHTS', .090, 'k'))
    for q in (-1, 1):
        C = K.frame((q * .342, 0, -.392)); C.box('wall', (0, .10, -.18), (.178, 1.02, .35), .006); C.box('black', (0, .10, -.0030), (.166, 1.00, .008), .002); switches(C, .335 if q < 0 else .585, RIGHT + (('OXYGEN', .110, 'k'),) if q > 0 else LEFT, q)
        K.rub((q * .47, .25, -.11), .35, .8); K.rub((q * .35, .2, -.39), .20, .5)
    quadrant(K, (-.350, .478, -.374), (-.372, .085, -.400)); centre_stick(K); K.rub((0, .66, -.17), .30, .5)


def build():
    K = Kit(); K.tints.update(wall=TEAL, frame=(.044, .108, .106), panel=(.030, .034, .036)); panel(K); coaming(K); hud(K); S.rails(K, ribs=(.90, .74, .56, .20, .03, -.17, -.37)); walls(K); consoles(K); footwell(K); crew(K, cloth='suit'); shadow_only(K); behind(K, S, ('RADIO RECEIVER', 'INVERTER')); S.canopy(K); out = (R(-108), 0, 0)
    for q in (-1, 1): K.lamp('flood', (q * .19, .694, -.187), .36, .010, .45, (R(14), 0, 0)); hand_lamps(K, sill, q)
    K.lamp('glow', (.262, .7125, -.290), .13, .13, .30, out); K.lamp('flood', (0, .668, -.200), .30, .010, .12, (R(-30), 0, 0))
    return K


SEAT = dict(head=(.32, .22, .16), eye=(0, 0, .045))
