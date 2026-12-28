"""The door of a business jet: a stair that hangs from its sill, falls open and trembles in the wind; round it veneer, pale leather, a lit galley, the way to the flight deck.
Our own drawing. X into the cabin, Y forward, Z up; the origin is the middle of the sill. The stair is drawn hanging open; the game shuts it (doors.js)."""
from shapes import *
MATERIALS.update({
    'veneer':  ((.095, .048, .028), .20, 0, 9, 0., (.25, .14, .08), .1, 0),
    'hide':    ((.520, .510, .480), .50, 0, 2, 1.0, (.36, .32, .26), .2, 0),
    'marble':  ((.360, .350, .335), .16, 0, 9, 0., (0, 0, 0), 0, 0),
    'chrome':  ((.780, .785, .790), .14, 1, 9, 0., (0, 0, 0), 0, 0),
    'glow':    ((.900, .860, .760), .60, 0, 9, 0., (0, 0, 0), 0, 1),
}); MAT.update({n: i for i, n in enumerate(MATERIALS)})

W, H, X, FALL = .80, 1.62, .13, 128.                        # opening, wall, how far the stair turns from shut to hanging
EYE = (.82, 0., 1.46); A = R(FALL - 90); D = Vector((-math.cos(A), 0, -math.sin(A))); HINGE = Vector((-.015, 0, -.020))
VIEWS = [('open', EYE, (-90, -24), 60, True), ('in', EYE, (-90, -8), 60, False)]


def stair(K):
    L = K.frame((0, 0, 0), part='leaf', pivot=tuple(HINGE)); out = Vector((-D.z, 0, D.x)); out = out if out.z > 0 else -out     # out: the side one walks on
    f = L.on(tuple(HINGE), tuple(D), (0, 1, 0)); g = f if (f.M.to_3x3() @ Vector((0, 0, 1))).dot(out) > 0 else L.on(tuple(HINGE), tuple(D), (0, -1, 0))
    # g: x down the stair, y across, z toward one's feet
    rim = [(b, a) for a, b in rrect(W - .012, H - .01, .045, n=6)]; sheet(g, 'lining', rim, z=.0, t=.0, wear=.5); tunnel(g, 'steel', [(rim, -.075), (rim, .0)], wear=.7); k = g.frame((0, 0, 0)); k.M = g.M @ Matrix.Rotation(math.pi, 4, 'X'); sheet(k, 'hull', [(x, -y) for x, y in rim][::-1], z=.075)
    tunnel(g, 'seal', [([(b, a) for a, b in rrect(W + .004, H + .002, .05, n=6)], -.030), ([(b, a) for a, b in rrect(W + .012, H + .006, .05, n=6)], -.022), ([(b, a) for a, b in rrect(W + .004, H + .002, .05, n=6)], -.014)])
    for s in (-1, 1): g.box('lining2', (H / 2, s * .345, .045), (H - .10, .030, .110), .008, None, 3); g.box('chrome', (H / 2, s * .345, .104), (H - .16, .012, .010), .003)
    for i in range(5):                                      # treads, level when it hangs
        p = HINGE + D * (.235 + .285 * i) + Vector((0, 0, .150)); t = L.frame(tuple(p)); t.box('lining2', (0, 0, -.014), (.236, .650, .030), .008, None, 3); t.box('carpet', (.004, 0, .0035), (.200, .610, .012), .004, wear=.3); t.box('chrome', (-.112, 0, .001), (.012, .640, .020), .004, None, 3)
        t.box('glow', (-.060, 0, -.0315), (.012, .520, .006), .002); t.box('lining2', (.095, 0, -.090), (.012, .620, .140), .004)
    h = g.frame((1.40, 0, .010)); pillow(h, 'lining2', -.090, .090, -.120, .120, 0, .016, .020, .010); h.cyl('chrome', (0, 0, .026), .026, .026, 28); h.box('chrome', (-.052, 0, .044), (.130, .026, .016), .006, None, 3); letters(h, 'OPEN', .064, 0, .0172, .013, 'printred', rot=R(90))
    placard(g, 1.20, .180, .06, .10, 3, z=.001)
    for s in (-1, 1): g.cyl('chrome', (1.46, s * .372, .02), .012, .030, 16, axis=(0, 1, 0))                              # where the cables end


def frame_(K):
    F = K.on((0, 0, 0), (0, 1, 0), (0, 0, 1)); grow = lambda a, r=.06: rrect(W + 2 * a, H + 2 * a, r + a, n=7, cy=H / 2)
    tunnel(F, 'hull', [(grow(.024), -.003), (grow(.003), .0), (grow(.003), .040)], 'in', wear=.2); tunnel(F, 'seal', [(grow(.010), .018), (grow(-.022), .022), (grow(-.026), .031), (grow(-.022), .040), (grow(.010), .044)], 'in')
    tunnel(F, 'steel', [(grow(.010), .040), (grow(.010), .080)], 'in'); tunnel(F, 'chrome', [(grow(.010), .080), (grow(.012), .118), (grow(.020), .130), (grow(.032), .132), (grow(.036), .124)], 'in')
    sheet(F, 'hide', rrect(1.56, 1.96, .02, n=2, cy=.98), [grow(.034)], z=.124, wear=.4); F.box('chrome', (0, -.004, .062), (W + .05, .012, .130), .004)
    for i in range(6): F.box('black', (0, .0028, .020 + .018 * i), (W - .06, .0022, .0060), .0008)
    for s in (-1, 1):
        for v in (.30, .80, 1.30): F.cyl('steel', (s * (W / 2 - .006), v, .062), .011, .024, 14, axis=(1, 0, 0))
        q = F.frame((s * .600, 1.020, .126)); bar(q, 'chrome', [(0, -.200, -.002), (0, -.200, .040), (0, .200, .040), (0, .200, -.002)], .0115, 16, feet=[(0, -.200, .003), (0, .200, .003)])
        for v in (.52, 1.46): F.box('chrome', (s * .600, v, .126), (.300, .004, .004), .001)
    p = F.frame((-.600, 1.330, .126)); pillow(p, 'black', -.080, .080, -.050, .050, 0, .010, .010, .005); p.box('screen', (0, .010, .0112), (.130, .050, .002), .0005)
    for i in range(5): p.button(-.052 + .026 * i, -.036, .010, .018, .012)
    F.cyl('black', (0, 1.768, .126), .016, .010, 24); F.cyl('jumpred', (0, 1.768, .132), .0115, .006, 24); letters(F, 'DOOR', .046, 1.768, .1255, .012, 'print')


def cabin(K):
    K.box('carpet', (.92, -1.4, -.010), (1.60, 5.2, .020), .001); K.loft('hide', [[(.12, y, 1.80), (.36, y, 1.90), (.92, y, 1.93), (1.48, y, 1.90), (1.74, y, 1.80)] for y in (1.2, -4.0)], sheet=True, wear=.1)
    for x in (.40, 1.44): K.box('glow', (x, -1.4, 1.893), (.030, 5.0, .010), .003); K.lamp('cabin', (x, -1.4, 1.87), .03, 5.0, 7.)
    # aft of the door: a cabinet of veneer with a lit niche, a marble top, glasses
    g = K.on((.75, -.80, 0), (-1, 0, 0), (0, 0, 1)); g.box('veneer', (.30, .44, -.26), (.62, .88, .52), .012, None, 3); g.box('marble', (.30, .895, -.26), (.65, .028, .55), .008, None, 3); g.box('veneer', (.30, 1.56, -.30), (.62, .56, .44), .012, None, 3); g.box('veneer', (.30, 1.09, -.51), (.62, .38, .02), .002); g.box('glow', (.30, 1.272, -.10), (.54, .008, .020), .002); K.lamp('cabin', (.43, -.94, 1.26), .5, .04, 1.4)
    for i in range(3): c = g.frame((.105 + .195 * i, .46, .001)); pillow(c, 'veneer', -.090, .090, -.36, .36, 0, .012, .008, .006); c.cyl('chrome', (.062, .25, .018), .009, .014, 18)
    for i in range(2): c = g.frame((.155 + .29 * i, 1.56, -.079)); pillow(c, 'veneer', -.138, .138, -.24, .24, 0, .012, .008, .006); c.cyl('chrome', (.10, -.18, .018), .009, .014, 18)
    for i in range(4): K.lathe('chrome', (.30 + .075 * i, -1.10, .910), [(.0, .0), (.026, .0), (.004, .006), (.004, .070), (.022, .092), (.030, .130), (.026, .160)], 20)
    # the wall behind it, windows, armchairs
    w = K.on((.10, 0, 0), (0, 1, 0), (0, 0, 1)); hs = [[(-1.80 - .78 * i + a, b) for a, b in rrect(.42, .30, .145, n=7, cy=1.02)] for i in range(3)]; sheet(w, 'hide', [(-4.0, .0), (-.74, .0), (-.74, 1.86), (-4.0, 1.86)], hs, z=0, wear=.2); K.box('veneer', (.17, -2.70, .60), (.14, 2.64, .05), .012, None, 3); K.box('hide', (.13, -2.70, .30), (.06, 2.64, .60), .01)
    e = K.on((1.76, 0, 0), (0, -1, 0), (0, 0, 1)); sheet(e, 'hide', [(-1.2, 0), (4.0, 0), (4.0, 1.82), (-1.2, 1.82)], [[(1.80 + .78 * i + a, b) for a, b in rrect(.42, .30, .145, n=7, cy=1.02)] for i in range(3)], z=0, wear=.2, grain=.2)
    for i in range(3):
        c = w.frame((-1.80 - .78 * i, 1.02, 0)); r = lambda a: rrect(.42 + 2 * a, .30 + 2 * a, .145 + a, n=7, cy=0); tunnel(c, 'chrome', [(r(.022), .0), (r(.018), .007), (r(.004), .006), (r(.0), -.004)], 'in'); tunnel(c, 'hide', [(r(0), -.004), (r(-.006), -.09)], 'in')
    for x, y, a in ((.52, -1.75, 180), (.52, -2.85, 0), (1.34, -1.75, 180), (1.34, -2.85, 0), (.52, -3.75, 180), (1.34, -3.75, 180)):
        s = K.frame((x, y, 0), (0, 0, R(a))); s.box('hide', (0, .10, .36), (.52, .56, .20), .070, None, 4); s.box('hide', (0, -.20, .78), (.50, .17, .72), .070, (R(-14), 0, 0), 4); s.box('hide', (0, -.30, 1.16), (.36, .13, .22), .055, (R(-14), 0, 0), 4); s.box('veneer', (0, .08, .14), (.42, .46, .24), .03, None, 3)
        for q in (-1, 1): s.box('hide', (q * .30, .06, .46), (.10, .54, .17), .040, None, 4)
    K.box('veneer', (.92, -4.02, .95), (1.7, .05, 1.9), .01)
    # forward: the wall to the flight deck, its opening, the glow of what the pilots left on
    f = K.on((0, .78, 0), (1, 0, 0), (0, 0, 1)); sheet(f, 'veneer', [(.12, 0), (1.76, 0), (1.76, 1.92), (.12, 1.92)], [[(1.02 + a, b) for a, b in rrect(.58, 1.70, .08, n=5, cy=.86)]], z=0, wear=.1); tunnel(f.frame((1.02, .86, 0)), 'chrome', [(rrect(.62, 1.74, .10, n=6, cy=0), -.01), (rrect(.60, 1.72, .09, n=6, cy=0), .008), (rrect(.58, 1.70, .08, n=6, cy=0), .004), (rrect(.58, 1.70, .08, n=6, cy=0), -.06)], 'in')
    K.box('black', (1.02, 2.30, .95), (1.5, .05, 1.9), .01); K.box('lining2', (1.02, 1.55, .30), (.34, .90, .60), .03, None, 3); K.box('black', (1.02, 2.10, .78), (1.3, .22, .42), .03, None, 3)
    for i in range(4): K.box('screen', (.56 + .30 * i, 1.985, .84), (.24, .010, .18), .003)
    for x in (.62, 1.42): K.box('hide', (x, 1.42, .92), (.44, .14, .80), .06, None, 4); K.box('hide', (x, 1.42, 1.38), (.26, .10, .18), .045, None, 4)


def cables(K):
    for n in ('cable0', 'cable1'): c = K.frame((0, 0, 0), part=n); c.box('chrome', (0, .5, 0), (.009, 1., .009), .003, None, 2)


def build():
    K = Kit(); stair(K); frame_(K); cabin(K); cables(K); return K


REST = 'shut'; OPEN = {n: dict(gone=1) for n in ('cable0', 'cable1')}; SHUT = {'leaf': dict(turn=(FALL, (0, 1, 0))), **OPEN}
GRAIN = lambda p: .12 + .10 * max(0, (p - Vector(EYE)).length - 1.5)
