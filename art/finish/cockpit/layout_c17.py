"""GLOBEMASTER: a military transport's deck. Grey-green, square displays, sticks instead of wheels, a head-up plate for each pilot, glass beside the knees."""
import flightdeck
from flightdeck import *
from controls import stick

CX = .72
PLATE = ((.148, .600, -.118), (.160, .560, .120))            # half width, forward, up at foot and head of the pilot's plate; interior.js FIT holds the same corners


def middle(P, c):
    display(P, -.105, .004, .216, .1957, 'eicas4', c.bezel); T = P.frame((.105, .054, .002)); T.ring('black', .112, .112, .092, .092, 0, .012, .008, .004, .002); T.screen('stby', (0, 0, .0045), .094, .094)
    G = P.plate(.232, .012, .104, .196, 'LANDING GEAR', .005); gear_lever(G, -.020, -.034); G.text('UP', (.002, .056, .0002), .0042); G.text('DN', (.002, -.036, .0002), .0042)
    for i in range(5): G.lathe('lamp', (.022 + (i % 2) * .016, .048 - (i // 2) * .018, 0), [(.0050, 0), (.0050, .0022), (.0040, .0036), (0, .0042)], 16, wear=0)
    G.toggle(.026, -.058, 0, 1, 'red'); G.text('EMER', (.026, -.082, .0002), .0032); B = P.plate(.105, -.056, .112, .074, 'CARGO', .005); [B.toggle((i - 1) * .032, .002, 0, (1, -1, 1)[i], 'red' if i == 2 else None) for i in range(3)]; [B.text(t, ((i - 1) * .032, -.022, .0002), .0030) for i, t in enumerate(('RAMP', 'DOOR', 'DROP'))]


def column(K, M, c):
    """a fighter's stick between the knees of either pilot; the captain's left hand holds his"""
    for q in (-1, 1):
        T = M.frame((q * c.cx, .330, -.380), part='stick', pivot=(0, 0, -.40)); T.tube('panel', [(0, .012, -.460), (0, .012, -.220), (0, .004, -.070), (0, 0, 0)], .0165, 18); grip_ = T.frame((0, 0, -.004)); [M.lathe('rubber', (q * c.cx, .342, -.840 + i * .012), [(.064 - .0065 * i, 0), (.068 - .0065 * i, .004), (.058 - .0065 * i, .012)], 28, wear=.3) for i in range(7)]
        stick(grip_, None, None); g, _, grasp, (at, *_), *_ = K.hands.pop()
        if q < 0: K.hands.append((g, -1, grasp, ((-at[0], at[1], at[2]), (0, R(-90), R(-9)), (0, 0, R(10))), (-.285, .010, -.480), (-.205, -.090, -.215)))


def heads(K, M, P, on, c):
    """the plates and their projectors, hung from the ceiling; between the displays what drops the load and what keeps the aircraft from harm"""
    for q in (-1, 1):
        D = P.plate(q * .349, .010, .178, .236, ('DELIVERY', 'DEFENSE')[q > 0], .005); D.box('black', (0, .066, .001), (.146, .038, .004), .003, None, 3); D.screen('ufc', (0, .066, .0032), .138, .0345)
        for j in range(3):
            for i in range(3): D.button((i - 1) * .050, .024 - j * .026, 0, .042, .020, ((('LEADER', 'TRAIL', 'DROP Z'), ('WIND', 'CHUTE', 'LOCKS'), ('RED', 'GREEN', 'BELL')), (('WARN', 'FLARE', 'CHAFF'), ('AUTO', 'SEMI', 'BY HAND'), ('TEST', 'MUTE', 'LOG')))[q > 0][j][i], 'key', .0050, .0046)
        D.toggle(-.050, -.076, 0, 1, 'red'); D.knob(.006, -.076, 0, .0125, .014, .6, n=32); D.knob(.054, -.076, 0, .0100, .013, -.5, n=28); [D.text(t, (x, -.100, .0002), .0036) for t, x in (('ARM', -.050), ('ZONE', .006), ('DIM', .054))]
    for q in (-1, 1):
        H = M.frame((q * c.cx, 0, 0)); (w0, y0, z0), (w1, y1, z1) = PLATE; combiner(H, PLATE[0], PLATE[1], .10)
        for s in (-1, 1): H.tube('black', bez([(s * (w1 - .012), y1 + .004, z1 - .012), (s * (w1 - .004), y1 - .020, z1 + .040), (s * .110, .470, z1 + .110), (s * .080, .400, z1 + .170)], 18), .0085, 12, up=(1, 0, 0)); H.box('steel', (s * (w1 - .014), y1 + .002, z1 - .010), (.022, .016, .020), .003, None, 2)
        H.box('panel', (0, .330, z1 + .190), (.230, .300, .110), .020, None, 4); H.lathe('black', (0, .445, z1 + .140), [(.052, 0), (.052, .010), (.046, .016), (.042, .004), (0, .004)], 40, (0, .55, -.83)); H.box('sand', (0, .200, z1 + .150), (.150, .050, .050), .010, None, 3)
    F = M.frame((0, .520, c.roof - .100), (R(180 - 55), 0, 0)); F.box('sand', (0, 0, -.006), (.380, .076, .020), .006, None, 3)
    for i in range(4): F.box('red', ((i - 1.5) * .084, .006, .012), (.062, .028, .024), .006, None, 4); F.text('FIRE %d' % (i + 1), ((i - 1.5) * .084, .006, .0243), .0092, ink='print')


def build():
    return flightdeck.build(
        cx=CX, wide=1.10, tints=dict(trim=(.150, .162, .148), sand=(.088, .096, .088), panel=(.040, .042, .040), vinyl=(.034, .036, .032), leather=(.052, .056, .046), fleece=(.105, .112, .088)),
        front=((.045, 1.14, -.255), (1.00, .800, -.265), (.045, .850, .330), (.900, .500, .340)), sides=(((1.060, .740, -.265), (1.340, .110, -.250), (.950, .440, .340), (1.180, .010, .330)), ((1.372, .040, -.250), (1.430, -.480, -.190), (1.212, -.055, .325), (1.320, -.460, .220))),
        low=(((1.090, .690, -.640), (1.360, .170, -.640), (1.090, .690, -.400), (1.375, .130, -.385)),), aft=((1.43, -.76), (1.40, -1.20)),
        roof=.640, lip=.615, panel=(.810, -.408, 78, 1.18, .168), displays=((.850, 0, .200, .200, 'pfd'), (.584, 0, .200, .200, 'nav')), engine=None, mcp='mcp4', radio='ufc', levers=(-.054, -.018, .018, .054), grips='1234', centre=middle, column=column, extra=heads, seams=2, left=('torch', 'release'), visors=False,
        crew=dict(knee=True, cloth='tan', fighter=False), names=('CHARLESTON', 'LOW LEVEL TWO', 'CROSS THE RIVER 300 FT', 'FOLLOW THE VALLEY', 'RAMP AT TEN MINUTES', 'CONTACT RANGE 251.90'))


SEAT = flightdeck.SEAT
