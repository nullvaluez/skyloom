"""CONCORDE: a needle for two pilots. Low panes behind a visor, a wall of small round dials, blue-grey paint, white levers, a wheel with horns."""
import flightdeck
from flightdeck import *

DIALS = [(x, y, page) for y, row in ((.058, 'j-speed j-adi j-height'), (-.056, 'j-mach j-hsi j-climb')) for x, page in zip((.550, .435, .320), row.split())]      # the hull is .60 wide at the front window: nothing stands further out


def middle(P, c):
    """four engines, four rows: speed, exhaust, nozzle, air; the wheels beside them"""
    P.box('panel', (-.020, .004, -.001), (.420, .270, .006), .008, None, 3)
    for r, (page, t) in enumerate((('j-rpm', 'N1'), ('j-rpm2', 'N2'), ('j-nozzle', 'NOZZLE'), ('j-air', 'INTAKE'))):
        for i in range(4): P.frame((0, 0, .002)).gauge(-.150 + i * .066, .102 - r * .0640, .0245, page)
        P.text(t, (-.206, .102 - r * .0640, .0022), .0044, R(90))
    for i in range(4): P.text(str(i + 1), (-.150 + i * .066, .1330, .0022), .0062)
    G = P.plate(.152, .030, .086, .176, 'LANDING GEAR', .009); gear_lever(G, -.016, -.034); G.text('UP', (.006, .056, .0002), .0042); G.text('DN', (.006, -.036, .0002), .0042); [G.lathe('lamp', (.022, .046 - i * .020, 0), [(.0050, 0), (.0050, .0022), (.0040, .0036), (0, .0042)], 16, wear=0) for i in range(4)]
    V = P.plate(.152, -.088, .086, .052, 'VISOR  NOSE', .009); V.lathe('steel', (0, -.004, 0), [(.012, 0), (.012, .005), (0, .006)], 20); V.box('white', (0, .000, .016), (.010, .034, .010), .004, None, 3); V.text('UP   5   12', (0, -.0205, .0002), .0040)


def wall_of_dials(K, M, P, on, c):
    for q in (-1, 1):
        P.box('panel', (q * .437, .002, -.001), (.350, .262, .006), .008, None, 3)
        for x, y, page in DIALS: P.frame((0, 0, .002)).gauge(q * x if q < 0 else .870 - x, y, .0430, page)
    # what flies by itself: a strip of thumbwheels and square lamps in the lip
    G = on(0); G.box('sand', (0, 0, .004), (.640, .054, .012), .004, None, 3); G.box('black', (0, .0130, .0100), (.590, .0230, .004), .003, None, 3); G.screen('mcp4', (0, .0130, .0123), .580, .0181)
    for i, t in enumerate(('AT 1', 'AT 2', 'MACH', 'IAS', 'MAX CL', 'MAX CR', 'ALT', 'V/S', 'HDG', 'INS', 'AP 1', 'AP 2')): G.button((i - 5.5) * .050, -.0140, .010, .036, .0150, None if i in (0, 1, 10, 11) else t, 'white' if i in (0, 1, 10, 11) else 'key', .0045, .0044); i in (0, 1, 10, 11) and G.text(t, ((i - 5.5) * .050, -.0140, .0148), .0052, ink='printShade')
    for x in (-.140, .025, .186): G.lathe('key', (x, .0130, .0125), [(0, -.012), (.0110, -.011), (.0110, .011), (0, .012)], 26, (1, 0, 0))
    # under the glass on either side: a strip of what one finds without looking
    wall = side_wall(M, c)
    for q in (-1, 1):
        U = wall(q, .395, -.244).plate(0, 0, .250, .052, ('LIGHTS AND HEAT', 'AIR AND OXYGEN')[q > 0], .006)
        for i, t in enumerate((('MAP', 'PANEL', 'GLASS', 'VISOR', 'TAXI'), ('MASK', 'FLOW', 'FOOT', 'GLASS', 'COOL'))[q > 0]): x = (i - 2) * .046; U.toggle(x, -.0005, 0, (1, 1, -1, 1, -1)[i], 'red' if i == 3 else None) if i % 2 else U.knob(x, 0, 0, .0105, .013, (-.8, .3, 1.1)[i // 2], n=30); U.text(t, (x, -.0200, .0002), .0040)
    for q in (-1, 1): L = on(q * .450); L.box('sand', (0, 0, .004), (.104, .044, .012), .004, None, 3); L.light('warn', (-.024, 0, 0)).button(0, 0, .010, .040, .024, 'WARN', 'key', .005, .0072); L.light('caut', (.024, 0, 0)).button(0, 0, .010, .040, .024, 'CAUT', 'key', .005, .0072)
    D = M.frame((0, c.panel[0] - .095, c.panel[1] - .175), (R(52), 0, 0)); D.box('panel', (0, -.010, -.004), (.300, .190, .006), .006, None, 2); [D.gauge(-.105 + i * .070, .040, .0270, p) for i, p in enumerate(('j-cabin', 'j-clock', 'j-g', 'j-air'))]
    for i, t in enumerate(('TANK 9', 'TANK 11', 'TRIM', 'ELEVON')): D.toggle(-.105 + i * .070, -.034, 0, (1, 1, -1, 1)[i], None, .0040); D.text(t, (-.105 + i * .070, -.058, .0002), .0046)


def build():
    return flightdeck.build(
        cx=.42, wide=.615, lip=.590, reveal=.034, tints=dict(trim=(.205, .238, .245), sand=(.128, .160, .172), panel=(.036, .038, .040), vinyl=(.028, .030, .034), leather=(.034, .046, .070), fleece=(.034, .046, .070)),
        front=((.030, .98, -.165), (.540, .660, -.175), (.030, .770, .115), (.490, .500, .120)), sides=(((.590, .600, -.175), (.800, .080, -.170), (.535, .440, .120), (.735, .030, .115)), ((.822, .010, -.170), (.880, -.420, -.150), (.757, -.035, .115), (.825, -.410, .085))), aft=((.92, -.70), (.91, -1.20)),
        roof=.400, panel=(.770, -.375, 78, .620, .155), displays=(), units=False, engine=None, mcp='mcp4', radio='j-clock', levers=(-.054, -.018, .018, .054), grips='1234', centre=middle, overhead=False, seams=1, extra=wall_of_dials, left=('rule', 'aviators'), visors=False,
        crew=dict(knee=False, cloth='shirt', fighter=False, bare=SKIN, bars=4), names=('HEATHROW', 'COMPTON WEST', 'NOSE UP BEFORE 250 KT', 'REHEAT OFF AT 1 MINUTE', 'SUPERSONIC AT THE COAST', 'CONTACT SHANWICK 127.90'))


SEAT = dict(head=(.30, .22, .18))
