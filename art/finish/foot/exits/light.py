"""The jump door of a small high-wing aeroplane: a frame of bent sheet metal, a door with one large pane that flies up under the wing, a plate over the wheel to stand on. The cockpit it
opens into is the game's own (public/finish/cockpit/skylark.bin); its door is taken out where this one is. Our own drawing. X into the cabin, Y forward, Z up; the origin is the middle of the sill."""
from shapes import *
MATERIALS.update({
    'white_':  ((.560, .565, .565), .34, 0, 0, .4, (.32, .32, .32), .5, 0),
    'trim_':   ((.235, .238, .240), .62, 0, 2, .8, (.18, .18, .18), .3, 0),
    'grit':    ((.036, .037, .038), .90, 0, 6, 1.8, (.10, .10, .10), .8, 0),
    'pane_':   ((.300, .330, .340), .08, 0, 9, 0., (0, 0, 0), 0, 0),
    'cream_':  ((.420, .395, .350), .80, 0, 3, .8, (.30, .28, .25), .2, 0),
    'hide_':   ((.182, .158, .130), .54, 0, 2, 1.0, (.12, .10, .08), .4, 0),
    'rug_':    ((.062, .066, .078), .96, 0, 3, 1.2, (.09, .09, .10), .2, 0),
}); MAT.update({n: i for i, n in enumerate(MATERIALS)})
W, H = 1.02, 1.47
EYE = (.36, .05, 1.16)
VIEWS = [('open', EYE, (-90, -20), 66, True), ('in', EYE, (-90, -10), 66, False)]


def frame_(K):
    F = K.on((0, 0, 0), (0, 1, 0), (0, 0, 1)); grow = lambda a, r=.09: rrect(W + 2 * a, H + 2 * a, r + a, n=7, cy=H / 2)
    tunnel(F, 'white_', [(grow(.030), -.004), (grow(.002), -.001), (grow(.002), .014)], 'in'); tunnel(F, 'seal', [(grow(.004), .010), (grow(-.012), .013), (grow(-.014), .022), (grow(-.012), .030), (grow(.004), .033)], 'in')
    tunnel(F, 'white_', [(grow(.002), .030), (grow(.002), .052), (grow(.010), .060)], 'in', wear=1.2); tunnel(F, 'trim_', [(grow(.010), .060), (grow(.014), .074), (grow(.040), .080), (grow(.066), .074), (grow(.070), .040)], 'in')
    F.box('scuff', (0, -.004, .040), (W + .02, .010, .090), .003, wear=1.6); F.box('grit', (0, .0025, .040), (W - .12, .004, .062), .001)
    for i in range(14): F.cyl('steel', (-.49 + .0754 * i, .003, .076), .0042, .004, 10, axis=(0, 1, 0), bevel=.001)
    for s in (-1, 1):
        for i in range(17): F.cyl('white_', (s * (W / 2 + .016), .10 + .080 * i, -.0035), .0036, .0024, 8, bevel=.0008)
    F.cyl('steel', (0, H - .010, .046), .010, .10, 14, axis=(1, 0, 0))


def leaf(K):
    """hinged along its upper edge; drawn shut"""
    L = K.on((0, 0, H), (0, 1, 0), (0, 0, 1)).frame((0, 0, 0), part='leaf'); out = [(x, y - H) for x, y in rrect(W - .012, H - .008, .085, n=7)]; pane = [(x, y - .585) for x, y in rrect(.86, .74, .11, n=8, cy=0)]
    sheet(L, 'trim_', out, [pane], z=.020, wear=.6); back = L.frame((0, 0, 0)); back.M = L.M @ Matrix.Rotation(math.pi, 4, 'Y'); sheet(back, 'white_', [(-x, y) for x, y in out][::-1], [[(-x, y) for x, y in pane][::-1]], z=.010, wear=.3); tunnel(L, 'white_', [(out, -.010), (out, .020)])
    g = lambda a: [(x, y - .585) for x, y in rrect(.86 + 2 * a, .74 + 2 * a, .11 + a, n=8, cy=0)]; tunnel(L, 'white_', [(g(.0), -.010), (g(-.004), .010), (g(.0), .026), (g(.018), .031), (g(.030), .026), (g(.032), .020)], 'in'); tunnel(L, 'seal', [(g(.0), .000), (g(-.010), .002), (g(-.010), .008), (g(.0), .010)], 'in')
    for y in (-.975, -1.10, -1.22, -1.345): L.box('trim_', (0, y, .025), (W - .16, .018, .012), .004)
    for x in (-.16, .16): L.box('trim_', (x, -.585, .016), (.020, .74, .012), .004)                                          # bars across the pane
    h = L.frame((-.30, -1.16, .022)); pillow(h, 'trim_', -.075, .075, -.040, .040, 0, .014, .016, .008); h.box('grip', (.030, 0, .034), (.100, .022, .018), .006, None, 3); h.cyl('steel', (-.026, 0, .022), .014, .020, 18)
    for x in (-1, 1): L.box('steel', (x * .47, -1.40, .030), (.022, .070, .018), .005)
    placard(L, .26, -1.030, .150, .050, 3, z=.021, head='DOOR OPENS UP'); K_ = L.frame((0, -1.448, .010)); K_.box('seal', (0, 0, 0), (W - .10, .016, .030), .006, None, 3)


STEP = (-.285, -.550, -.300)
def step(K):
    """a plate over the wheel on two tubes from the sill, as jump aeroplanes have it: grit, worn to the metal where boots stand, a yellow edge"""
    s = K.frame(STEP, part='step'); s.box('grit', (0, 0, 0), (.250, .440, .016), .006, None, 3); s.box('yellow', (-.118, 0, .0095), (.016, .425, .004), .001, wear=1.6)
    for i in range(6): s.box('scuff', (-.085 + .037 * i, 0, .009), (.010, .410, .005), .002, wear=1.8)
    for y in (-.215, .215): s.box('steel', (0, y, -.006), (.250, .012, .030), .003, None, 2)
    for y in (-.13, .13): s.tube('steel', [(.10, y, -.012), (.16, y * 1.05, -.018), (.27, y * 1.2, .060)], .0125, 12); s.cyl('steel', (.268, y * 1.2, .060), .026, .014, 16, axis=(1, 0, 0))
    s.box('steel', (.0, 0, -.022), (.060, .300, .028), .006, None, 2)


def around(K):
    """the cabin as whoever hangs on the strut looks back into it: one seat, the wheel and the panel before it, the far door, rug, a belt that lies where he sat"""
    K.box('rug_', (.60, -.10, -.030), (1.10, 2.10, .020), .004); K.box('cream_', (.60, -.10, H + .06), (1.10, 2.0, .02), .004); K.box('cream_', (.60, -1.12, .72), (1.10, .02, 1.50), .004)
    w = K.on((1.14, 0, 0), (0, -1, 0), (0, 0, 1)); sheet(w, 'cream_', [(-1.0, -.02), (1.1, -.02), (1.1, H + .06), (-1.0, H + .06)], [[(x, y + .93) for x, y in rrect(.84, .62, .10, n=6, cy=0)]], wear=.3); w.box('hide_', (0, .36, .020), (.80, .34, .030), .012, None, 3); w.box('trim_', (0, .56, .035), (.52, .050, .060), .014, None, 3)
    for x, on in ((.315, True), (.835, False)):
        s = K.frame((x, -.12, .0)); s.box('hide_', (0, .06, .30), (.45, .48, .13), .045, (R(6), 0, 0), 4); s.box('cream_', (0, .07, .368), (.27, .38, .020), .010, (R(6), 0, 0), 3); s.box('hide_', (0, -.235, .68), (.44, .13, .72), .050, (R(-11), 0, 0), 4); s.box('cream_', (0, -.158, .67), (.27, .020, .56), .010, (R(-11), 0, 0), 3); s.box('hide_', (0, -.330, 1.14), (.25, .10, .18), .040, (R(-11), 0, 0), 4)
        for q in (-1, 1): s.box('steel', (q * .17, .02, .10), (.020, .42, .20), .004)
        if on: s.sweep('webbing', [(-.21, -.02, .30), (-.15, .12, .40), (.02, .20, .395), (.12, .10, .40), (.22, -.04, .33)], [(-.024, -.0015), (.024, -.0015), (.024, .0015), (-.024, .0015)], up=(0, 0, 1)); s.box('steel', (.03, .20, .405), (.050, .036, .010), .003)
    p = K.on((.60, .66, .84), (1, 0, 0), (0, .16, 1)); p.box('black', (0, 0, -.03), (1.08, .46, .05), .020, None, 3); p.box('black', (0, .245, .06), (1.10, .05, .20), .020, None, 3)
    for i in range(6): p.lathe('steel', (-.44 + .125 * (i % 3), .09 - .13 * (i // 3), -.004), [(.052, .0), (.052, .010), (.047, .013), (.044, .006)], 22); p.cyl('print', (-.44 + .125 * (i % 3), .09 - .13 * (i // 3), -.002), .044, .006, 22)
    p.box('screen', (.13, .03, -.003), (.23, .17, .004), .002); p.box('screen', (.40, .03, -.003), (.19, .15, .004), .002)
    for x in (-.285, .235): t = p.frame((x, -.12, .0)); t.cyl('steel', (0, 0, .10), .013, .22, 14); t.tube('black', [(-.17, .10, .215), (-.165, .01, .215), (-.10, -.035, .215), (0, -.020, .215), (.10, -.035, .215), (.165, .01, .215), (.17, .10, .215)], .0155, 12); t.box('black', (0, -.010, .215), (.090, .075, .030), .012, None, 3)


def build():
    K = Kit(); frame_(K); leaf(K); step(K); K.parts.setdefault('room', [0., 0., 0., 1., 0., 0., 0., 1., 0., 0., 0., 1.]); r = K.frame((0, 0, 0), part='room'); around(r); K.lamp('cabin', (.40, 0, H - .06), .3, .3, 1.); return K


OPEN = {'leaf': dict(turn=(93, (0, 1, 0)))}; LIFT = .70
GRAIN = lambda p: .09
