"""MERIDIAN: a business jet. Narrow and quiet: three wide displays edge to edge, cream leather, walnut, black glass, two levers."""
import flightdeck
from flightdeck import *


def middle(P, c):
    display(P, 0, 0, .322, .2013, 'mfd', c.bezel)


def cabin(K, M, P, on, c):
    """guidance panel in the lip, gear and standby on the ends, a strip of switches overhead, veneer round the pedestal"""
    G = on(0); G.box('panel', (0, 0, .004), (.420, .052, .012), .004, None, 3); G.box('black', (0, .0130, .0100), (.390, .0190, .004), .003, None, 3); G.screen('mcp', (0, .0130, .0123), .384, .0120)
    for i, t in enumerate(('SPEED', 'HEADING', 'V/S', 'ALTITUDE')): x = -.123 + i * .107; G.knob(min(.158, x), -.0125, .010, .0098, .0130, (-.7, .3, 1.0, -.2)[i], 'black', 36)
    for i, t in enumerate(('AT', 'NAV', 'APR', 'VNAV', 'AP')): G.button(-.172 + i * .084, -.0135, .010, .0270, .0140, t, 'key', .0045, .0044)
    for q in (-1, 1): L = on(q * .345); L.box('panel', (0, 0, .004), (.104, .044, .012), .004, None, 3); L.light('warn', (-.024, 0, 0)).button(0, 0, .010, .040, .024, 'WARN', 'key', .005, .0072); L.light('caut', (.024, 0, 0)).button(0, 0, .010, .040, .024, 'CAUT', 'key', .005, .0072)
    S = P.frame((-.600, .040, .002)); S.ring('black', .104, .104, .086, .086, 0, .012, .008, .004, .002); S.screen('isfd', (0, 0, .0045), .088, .088); E = P.plate(.600, .012, .096, .190, 'LANDING GEAR', .005); gear_lever(E, -.018, -.034); E.text('UP', (.004, .056, .0002), .0042); E.text('DN', (.004, -.036, .0002), .0042)
    for i, (x, y) in enumerate(((.0, .012), (-.012, -.008), (.012, -.008))): E.lathe('lamp', (.026 + x, .036 + y, 0), [(.0052, 0), (.0052, .0022), (.0042, .0036), (0, .0042)], 16, wear=0)
    for q in (-1, 1): vent(P.frame((q * .600, -.100, 0)), .024)
    O = M.frame((0, .235, c.roof - .030), (R(180 - 30), 0, 0)); O.box('panel', (0, 0, -.008), (.440, .150, .020), .012, None, 4)
    for j in range(2):
        for i in range(8): O.button((i - 3.5) * .050, .030 - j * .050, .002, .038, .030, (('BATT', 'GEN L', 'GEN R', 'APU', 'BLEED', 'PACK', 'ICE L', 'ICE R'), ('NAV', 'BEACON', 'STROBE', 'LAND', 'TAXI', 'CABIN', 'SEATS', 'SIGNS'))[j][i], 'key', .005, .0058)
    # walnut along the sides of the pedestal and under the displays
    for q in (-1, 1): M.box('primer', (q * .1665, .210, -.640), (.004, .900, .110), .0015, None, 2, wear=.05)
    P.box('primer', (0, -.128, .0015), (1.10, .020, .006), .002, None, 2, wear=.05)


def build():
    return flightdeck.build(
        cx=.40, wide=.67, lip=.585, tints=dict(trim=(.430, .395, .335), sand=(.300, .262, .205), panel=(.026, .026, .028), vinyl=(.030, .027, .025), leather=(.300, .245, .180), fleece=(.300, .245, .180), primer=(.085, .034, .014)),
        front=((.030, .98, -.205), (.600, .550, -.215), (.030, .70, .235), (.510, .300, .235)), sides=(((.640, .490, -.215), (.820, -.200, -.150), (.545, .250, .235), (.720, -.260, .150)),), aft=((.86, -.60), (.85, -1.20)),
        roof=.480, panel=(.760, -.392, 78, .69, .150), displays=((.396, 0, .322, .2013, 'efis'),), bezel=('panel', 'black'), units=False, centre=middle, overhead=False, seams=1, engine='eicas', extra=cabin, left=('aviators', 'notebook'),
        crew=dict(knee=False, cloth='shirt', fighter=False, bare=SKIN, bars=3), names=('TETERBORO', 'RIDGE DEPARTURE', 'CLIMB AS CLEARED', 'QUIET OVER THE TOWN', 'TURN WEST AT THE RIVER', 'CONTACT DEPARTURE 119.20'))


SEAT = dict(head=(.30, .22, .18))
