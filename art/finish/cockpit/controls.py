"""Side consoles, throttle and sidestick. Whatever a hand holds puts itself on K.hands for the pilot (pilot.crew)."""
from parts import *

NAMES = dict(k=(('VOL', 'SQL', 'CH'), ('BRT', 'CON', 'GAIN')), t=('AUTO', 'TRIM', 'YAW', 'TEST', 'RST', 'MAN', 'GAIN', 'BIT', 'ON', 'OFF'), m=(('XFER', 'DUMP', 'TEST'), ('HEAT', 'COOL', 'DEFOG')))


def switches(C, y, panels, q, w=.158):
    """a column of panels from y backward: (title, length, kind) with k knobs, t toggles, m a selector with keys"""
    for name, h, kind in panels:
        D = C.plate(0, y - h / 2, w, h - .005, name)
        if kind == 'k':
            for i in range(3): D.knob((i - 1) * .046, -.014, 0, .0115, .014, rng.uniform(-1.6, 1.6)); D.text(NAMES['k'][q > 0][i], ((i - 1) * .046, .0065, .0002), .0036)
            for i in range(5): D.toggle((i - 2) * .027, .026, 0, rng.choice((1, 1, -1)))
        elif kind == 't':
            for j in range(2):
                for i in range(5):
                    D.toggle((i - 2) * .0285, .022 - j * .044, 0, rng.choice((1, 1, -1)), 'red' if (i, j) == (0, 0) else None)
                    D.text(NAMES['t'][j * 5 + i], ((i - 2) * .0285, .0055 - j * .044, .0002), .0031)
        else:
            D.knob(-.045, -.006, 0, .0165, .016, rng.uniform(-1.4, 1.4)); D.text('AUTO', (-.045, .019, .0002), .0036); D.text('OFF', (-.067, -.006, .0002), .0034)
            for i in range(3):
                D.button(.002 + i * .026, .022, 0, .021, .014, NAMES['m'][q > 0][i], 'key', .004, .0034); D.toggle(.002 + i * .026, -.014, 0, rng.choice((1, -1)), 'yellow' if i == 1 else None)
        y -= h


def quadrant(K, at, elbow, shoulder=(-.200, -.075, -.205), stops=('OFF', 'IDLE', 'MIL', 'MAX')):
    """a raised throttle quadrant well forward, its grip in view at the lower left"""
    T = K.frame(at); T.box('wall', (0, 0, -.022), (.150, .260, .040), .004); T.box('wall', (0, 0, .012), (.150, .260, .040), .008, None, 3); T.box('panel', (0, 0, .033), (.138, .246, .006), .003)
    for i in (-1, 1): T.box('black', (i * .014, 0, .0355), (.0085, .205, .004), .001, wear=.6)
    for i, t in enumerate(stops): T.text(t, (.040, -.088 + i * .055, .0363), .0046, 0, 'left'); T.box('white', (.029, -.088 + i * .055, .0363), (.012, .0012, .0004), 0, wear=0)
    H = T.frame((0, 0, .030), part='throttle').hold('throttle', (0, .016, .088))
    for i in (-1, 1): H.sweep('black', [(i * .014, 0, 0), (i * .014, .004, .035), (i * .016, .012, .066)], [(-.0028, -.008), (.0028, -.008), (.0028, .008), (-.0028, .008)], (0, 1, 0))
    grip(H, (.0, .016, .088)); K.hands.append((H, -1, 'block', ((.006, -.056, .122), (R(6), 0, 0)), elbow, shoulder)); K.rub(T.M @ Vector((0, .012, .084)), .09)


def sidestick(K, at, elbow, shoulder=(.200, -.075, -.205), rest=(.350, .16, -.368)):
    """a stick on its own pedestal, with a forearm rest behind it"""
    S = K.frame(at); S.box('wall', (0, 0, -.022), (.150, .260, .040), .004); S.box('wall', (0, 0, .012), (.150, .260, .040), .008, None, 3); S.box('panel', (0, 0, .033), (.138, .246, .006), .003); S.text('STICK LOCK', (0, -.105, .0363), .0040)
    for i in range(6): S.lathe('rubber', (0, .02, .036 + i * .0072), [(.040 - .0045 * i, 0), (.043 - .0045 * i, .0025), (.0365 - .0045 * i, .0072)], 26, wear=.3)
    stick(S.frame((0, .02, .070), part='stick'), elbow, shoulder); x, y, z = rest; K.box('leather', rest, (.105, .230, .034), .014, None, 5); K.rub(S.M @ Vector((0, .022, .126)), .09)
    for d in (-.034, .034): K.tube('webbing', [(x + d, y - .105 + i * .021, z + .0174 - (.004 if i in (0, 10) else 0)) for i in range(11)], .0009, 5, wear=0)


def grip(H, c):
    """Throttle handle: a rounded, hand-sized block."""
    G = H.frame(c, (R(-10), 0, R(6)))
    sq = lambda v: math.copysign(abs(v) ** .72, v); ring = [2 * math.pi * i / 28 for i in range(28)]
    G.loft('black', [[(x, w * sq(math.cos(a)) + .004 * math.sin(a), h * sq(math.sin(a))) for a in ring] for x, w, h in
                     ((-.047, .020, .016), (-.044, .026, .021), (-.034, .0295, .0245), (-.012, .031, .0255), (.012, .031, .0255), (.034, .0295, .0240), (.045, .025, .020), (.048, .018, .015))], True, caps=True)
    for i in range(4): G.box('black', (-.026 + i * .0165, .0305, -.004), (.0125, .006, .028), .0028, None, 2)
    G.lathe('panel', (.030, -.010, .0240), [(.0085, 0), (.0085, .003), (.0068, .0062), (.0030, .0070), (0, .0066)], 20); G.lathe('red', (.008, -.016, .0240), [(.0052, 0), (.0052, .0030), (.0040, .0042), (0, .0044)], 16); G.toggle(-.016, -.010, .0235, 1)
    G.lathe('key', (.0475, -.004, .004), [(.0100, 0), (.0100, .003), (.0070, .0055), (0, .0058)], 20, (1, 0, 0))


def stick(S, elbow, shoulder):
    G = S.frame((0, 0, 0), (R(-13), 0, 0)); S.hands.append((G, 1, 'stick', ((.032, -.076, .049), (0, R(90), R(9)), (0, 0, R(-10))), elbow, shoulder)); ring = [2 * math.pi * i / 32 for i in range(32)]
    G.loft('black', [[(rx * math.cos(a) * (1 + .09 * math.cos(3 * a)), ry * math.sin(a) + oy, z) for a in ring] for z, rx, ry, oy in
                     ((-.004, .0170, .0205, 0), (.010, .0180, .0230, 0), (.030, .0170, .0212, .0015), (.046, .0178, .0222, .0005), (.062, .0168, .0212, .0010), (.078, .0182, .0230, -.0010), (.092, .0215, .0270, -.0050), (.104, .0240, .0292, -.0080), (.112, .0228, .0275, -.0092), (.116, .0180, .0220, -.0095))], True, caps=True)
    G.lathe('panel', (-.0095, -.020, .1155), [(.0075, 0), (.0075, .002), (.0060, .0060), (.0032, .0068), (0, .0062)], 20); G.lathe('red', (.0105, -.018, .1155), [(.0050, 0), (.0050, .0032), (.0040, .0042), (0, .0044)], 16)
    G.lathe('panel', (0, .0060, .1155), [(.0062, 0), (.0058, .0052), (0, .0056)], 18); G.box('red', (0, .0215, .088), (.0095, .010, .022), .0035, (.2, 0, 0), 3)


def hand_lamps(K, sill, q):
    """night: strips under the rail over console and lever, and a dim one at the shoulder for the back of the hand"""
    for y, n, power in ((.12, .44, .24), (.56, .34, .26)): x, z = sill(y); K.lamp('console', (q * (x - .055), y, z - .040), .02, n, power, (0, R(q * 28), 0))
    K.lamp('console', (q * .20, -.12, .10), .05, .05, .30, (R(60), 0, R(-12 * q)))
    # what the displays throw on the rail beside them, less and less aft, and on the seat's pad
    x, z = sill(.50); K.lamp('glow', (q * (x - .055), .50, z + .075), .03, .42, .13, (0, R(q * -35), 0)); x, z = sill(-.10); K.lamp('console', (q * (x - .050), -.10, z + .085), .02, .70, .07, (0, R(q * -30), 0)); K.lamp('glow', (q * .10, .14, -.02), .16, .14, .11, (R(-88), 0, 0))
