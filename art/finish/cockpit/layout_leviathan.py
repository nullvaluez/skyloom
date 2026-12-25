"""LEVIATHAN: the big freighter, four engines, tan and brown as they were built in the nineties: square displays, tapes for the engines, three panes a side."""
import flightdeck
from flightdeck import *


def middle(P, c):
    D = display(P, -.098, .004, .216, .1957, 'eicas4', c.bezel); T = P.frame((.108, .054, .002)); T.ring('black', .112, .112, .092, .092, 0, .012, .008, .004, .002); T.screen('stby', (0, 0, .0045), .094, .094)
    G = P.plate(.226, .012, .098, .196, 'LANDING GEAR', .005); gear_lever(G, -.018, -.034); G.text('UP', (.004, .056, .0002), .0042); G.text('DN', (.004, -.036, .0002), .0042)
    for i in range(5): G.lathe('lamp', (.020 + (i % 2) * .016, .048 - (i // 2) * .018, 0), [(.0050, 0), (.0050, .0022), (.0040, .0036), (0, .0042)], 16, wear=0)
    G.knob(.022, -.056, 0, .0098, .012, .4, n=30); G.text('BRAKES', (.022, -.040, .0002), .0030)
    B = P.plate(.108, -.056, .112, .074, 'ALTERNATE', .005); [B.toggle((i - 1) * .032, .002, 0, (1, -1, 1)[i], 'yellow' if i == 1 else None) for i in range(3)]; [B.text(t, ((i - 1) * .032, -.022, .0002), .0030) for i, t in enumerate(('FLAPS', 'GEAR', 'SLATS'))]


def build():
    return flightdeck.build(
        cx=.55, wide=.90, tints=dict(trim=(.255, .212, .158), sand=(.150, .112, .076), panel=(.050, .044, .038), vinyl=(.050, .036, .026), leather=(.090, .060, .040), fleece=(.300, .235, .160)),
        front=((.036, 1.04, -.225), (.80, .70, -.235), (.036, .80, .245), (.72, .48, .250)), sides=(((.850, .640, -.235), (1.120, .060, -.225), (.765, .430, .250), (1.000, -.020, .240)), ((1.150, -.010, -.225), (1.200, -.480, -.180), (1.028, -.085, .235), (1.110, -.440, .150))), aft=((1.20, -.76), (1.18, -1.20)),
        roof=.560, panel=(.800, -.402, 78, .95, .165), displays=((.690, 0, .200, .200, 'pfd'), (.424, 0, .200, .200, 'nav')), engine=None, mcp='mcp4', radio='ufc', levers=(-.054, -.018, .018, .054), grips='1234', centre=middle, seams=1,
        crew=dict(knee=False, cloth='shirt', fighter=False, bare=SKIN_B, bars=4), names=('ANCHORAGE', 'POLAR FOUR ARRIVAL', 'DESCEND AS CLEARED', 'KEEP THE INLET LEFT', 'TURN AT THE GLACIER', 'CONTACT TOWER 118.30'), extra=freight, fan=True, left=('torch', 'notebook'))


def freight(K, M, P, on, c):
    """a second row of figures where the engine display would be: the load, and four fire handles overhead"""
    U = M.frame((0, c.panel[0] - .095, c.panel[1] - .175), (R(52), 0, 0)); T = U.plate(0, -.030, .300, .200, 'FUEL AND LOAD')
    for j in range(3):
        for i in range(4): T.button((i - 1.5) * .064, .044 - j * .040, 0, .048, .026, (('PUMP 1', 'PUMP 2', 'PUMP 3', 'PUMP 4'), ('CROSS', 'CROSS', 'CROSS', 'CROSS'), ('MAIN DECK', 'LOWER', 'HEAT', 'SMOKE'))[j][i], 'key', .005, .0052)
    F = M.frame((0, .470, c.roof - .115), (R(180 - 50), 0, 0)); F.box('sand', (0, 0, -.006), (.340, .070, .020), .006, None, 3)
    for i in range(4): F.box('red', ((i - 1.5) * .076, 0, .012), (.058, .026, .024), .006, None, 4); F.text('FIRE %d' % (i + 1), ((i - 1.5) * .076, 0, .0243), .0090, ink='print')


SEAT = flightdeck.SEAT
