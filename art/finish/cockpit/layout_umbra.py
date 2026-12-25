"""UMBRA: a dark flying wing for two. Four low panes between thick posts, black and slate, square displays, sticks, almost no paint that shines."""
import flightdeck
from flightdeck import *
from layout_c17 import column


def middle(P, c):
    display(P, 0, .004, .216, .1957, 'eicas2', c.bezel); T = P.frame((.178, .054, .002)); T.ring('black', .092, .092, .074, .074, 0, .012, .008, .004, .002); T.screen('stby', (0, 0, .0045), .076, .076); G = P.plate(-.178, .012, .096, .196, 'LANDING GEAR', .005); gear_lever(G, -.018, -.034)
    G.text('UP', (.004, .056, .0002), .0042); G.text('DN', (.004, -.036, .0002), .0042); [G.lathe('lamp', (.024 + x, .036 + y, 0), [(.0052, 0), (.0052, .0022), (.0042, .0036), (0, .0042)], 16, wear=0) for x, y in ((.0, .012), (-.012, -.008), (.012, -.008))]
    B = P.plate(.178, -.052, .092, .082, 'BAY', .005); [B.toggle((i - .5) * .036, .004, 0, (1, -1)[i], 'red' if i else 'yellow') for i in range(2)]; [B.text(t, ((i - .5) * .036, -.022, .0002), .0032) for i, t in enumerate(('DOORS', 'ARM'))]


def dark(K, M, P, on, c):
    """one low line of keys in the lip, and the panels that hide a signature: overhead, small, guarded"""
    back(M, c)
    G = on(0); G.box('sand', (0, 0, .004), (.760, .048, .012), .004, None, 3); G.box('black', (0, .0110, .0100), (.700, .0210, .004), .003, None, 3); G.screen('mcp4', (0, .0110, .0123), .690, .0190); [G.button(x, -.0125, .010, .040, .0145, t, 'key', .0045, .0046) for x, t in zip(np.linspace(-.315, .315, 12), ('AT', 'SPD', 'NAV', 'HDG', 'VNAV', 'VS', 'ALT', 'TERR', 'APR', 'AP', 'EMCON', 'QUIET'))]
    for q in (-1, 1): L = on(q * .500); L.box('sand', (0, 0, .004), (.104, .044, .012), .004, None, 3); L.light('warn', (-.024, 0, 0)).button(0, 0, .010, .040, .024, 'WARN', 'key', .005, .0072); L.light('caut', (.024, 0, 0)).button(0, 0, .010, .040, .024, 'CAUT', 'key', .005, .0072)
    for q in (-1, 1): H = M.frame((q * c.cx, .300, c.roof - .030), (R(180 - 28), 0, 0)); T = H.plate(0, 0, .300, .130, ('SIGNATURE', 'DEFENSE')[q > 0]); [T.toggle((i - 2) * .050, -.004, 0, (1, 1, -1, 1, -1)[i], 'red' if i == 4 else 'yellow' if i == 2 else None) for i in range(5)]; [T.text(t, ((i - 2) * .050, -.034, .0002), .0044) for i, t in enumerate((('RADAR', 'RADIO', 'HEAT', 'LIGHTS', 'TRAIL'), ('FRONT', 'REAR', 'CHAFF', 'JAM', 'ALL'))[q > 0])]


# The model's own back, from the foot of the side windows out to where one sees it from the seat (measured on the hull): without it daylight stands between the sill and the wing.
CREST = ((1.71, -.36, -.265), (1.69, -.04, -.284), (1.645, .12, -.291), (1.635, .24, -.302), (1.607, .43, -.318), (1.567, .54, -.325), (1.54, .69, -.340), (1.487, .85, -.354), (1.435, 1.054, -.375), (1.356, 1.296, -.400), (1.273, 1.635, -.443), (1.24, 2.10, -.530))


def back(M, c):
    A, B = c.sides[0][:2]; t = np.linspace(-.5, 1.45, len(CREST)); foot = [(A[0] + (B[0] - A[0]) * k + .006, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k - .012) for k in t][::-1]
    for q in (-1, 1): M.loft('edge', [[(q * (f[0] + (e[0] - f[0]) * s), f[1] + (e[1] - f[1]) * s, f[2] + (e[2] + .004 - f[2]) * s ** 1.6) for f, e in zip(foot, CREST)] for s in np.linspace(0, 1, 7)], sheet=True, wear=0); M.pieces[-1]['rgb'] = np.tile((.075, .078, .083), (len(M.pieces[-1]['V']), 1))      # the hull's own paint, smooth


def build():
    return flightdeck.build(
        cx=.48, wide=.745, lip=.590, reveal=.040, tints=dict(trim=(.088, .095, .100), sand=(.062, .066, .072), panel=(.031, .033, .036), vinyl=(.022, .022, .023), leather=(.030, .031, .033), fleece=(.040, .043, .046), white=(.300, .305, .300), paper=(.250, .245, .225)),
        front=((.052, 1.02, -.185), (.640, .690, -.195), (.052, .690, .195), (.570, .440, .200)), sides=(((.735, .610, -.170), (.985, .020, -.122), (.655, .370, .200), (.870, -.070, .180)),), aft=((1.04, -.66), (1.02, -1.20)),
        roof=.440, panel=(.770, -.390, 78, .765, .158), displays=((.590, 0, .200, .200, 'pfd'), (.352, 0, .200, .200, 'nav')), units=False, engine=None, radio='ufc', centre=middle, column=column, overhead=False, extra=dark, seams=1, left=('torch',), wipers=False,
        crew=dict(knee=True, cloth='suit', fighter=False), names=('WHITEMAN', 'NIGHT ROUTE SIX', 'LIGHTS OFF AT THE COAST', 'SILENT BELOW 500 FT', 'NO CALLS AFTER POINT 4', 'HOME BEFORE DAWN'))


SEAT = dict(head=(.30, .22, .18))
