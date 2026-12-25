"""A flight deck for two: windows and posts, lining, glareshield, displays, pedestal, overhead, side consoles, seats, crew.
One builder; every layout of a two-seater is a dictionary of what is different there. x from the aircraft's middle, y forward, z up from the pilot's eye."""
from types import SimpleNamespace
from deck import *
from pilot import crew, shadow_only
import brow

SKIN, SKIN_B = (.400, .235, .165), (.235, .125, .080)
BASE = dict(
    cx=.53, reveal=.030, tints={}, roof=.600, wide=.95, lip=.605, brow=(-.1765, .062), seams=0,
    # panes a side, front to back: foot in, foot out, head in, head out
    front=((.036, 1.10, -.235), (.93, .60, -.250), (.036, .78, .320), (.80, .36, .300)), sides=(((.985, .53, -.250), (1.16, -.28, -.235), (.855, .31, .300), (1.00, -.30, .270)),), low=(), aft=((1.19, -.72), (1.17, -1.20)),
    panel=(.800, -.402, 78, 1.01, .165), displays=((.705, 0, .322, .2013, 'efis'), (.332, 0, .322, .2013, 'mfd')), bezel=('sand', 'black'), engine='eicas', mcp='mcp', units=True, levers=(-.024, .024), grips=('L', 'R'), radio='cdu',
    column='yoke', overhead=True, crew=dict(knee=False, cloth='shirt', fighter=False, bare=SKIN, bars=4), names=('NEW YORK', 'RIVER DEPARTURE', 'CLIMB AS CLEARED', 'KEEP THE RIVER BELOW', 'TURN NORTH AT THE BRIDGE', 'CONTACT DEPARTURE 125.45'), centre=None, extra=None,
    compass=True, wipers=True, visors=True, left=('aviators', 'release'), fan=False)              # brow.py
soft = lambda t: (lambda x: x * x * (3 - 2 * x))(min(1, max(0, t)))
tuck = lambda c, y: .12 + .88 * soft((c.sides[0][0][1] - y) / .36)      # how far the side wall has come in: at its front it stays out of the way of the displays


def shell(K, c):
    """panes and posts, linings above and below them, ceiling, floor, the wall behind with its door and breakers"""
    P = [c.front, *c.sides]
    for q in (-1, 1):
        sd = lambda p, dx=0., dy=0., dz=0.: ((p[0] + dx) * q, p[1] + dy, p[2] + dz); mid = np.array(sd((.45, .1, 0)))
        for i, (A, B, C, D) in enumerate([*P, *c.low]): cs = [sd(p) for p in (A, B, D, C)]; pane(K, cs, mid - np.mean(cs, 0), c.reveal, aft=i > 0)
        for i, ((A, B, C, D), (E, F, G, H)) in enumerate(zip(P, P[1:])):
            foot, head = lerp(B, E, .5), lerp(D, G, .5); w = max(.022, math.dist(B, E) * .5 + .008); prof = [(-w, .004), (-w * .88, -.024), (-w * .42, -.037), (w * .42, -.037), (w * .88, -.024), (w, .004)]
            over = .058 / math.dist(foot, head); K.sweep('trim', [sd(lerp(foot, head, t)) for t in np.linspace(-over * .6, 1 + over, 14)], prof if q > 0 else [(a, -b) for a, b in prof], (0, 1, 0), wear=.4); up = np.array(sd(head)) - np.array(sd(foot)); inn = mid - np.array(sd(lerp(foot, head, .5)))
            h = K.on(sd(lerp(foot, head, .56)), up, np.cross(inn, up) * -1)
            for t in (.10, .90): n = Vector(inn).normalized(); K.lathe('steel', Vector(sd(lerp(foot, head, t))) + n * .0378, [(.0048, 0), (.0044, .0012), (.0020, .0014), (0, .0008)], 14, n)
            if i == 0: h.tube('black', bez([(-.085, 0, .036), (-.070, 0, .070), (0, 0, .080), (.070, 0, .070), (.085, 0, .036)], 24), .0095, 14, up=(0, 1, 0)); K.rub(h.M @ Vector((0, 0, .07)), .09)
        # above the panes to the ceiling, below them to the floor
        rf = c.roof; T = [lerp(c.front[2], c.front[3], -(c.front[2][0] + .006) / (c.front[3][0] - c.front[2][0])), lerp(c.front[2], c.front[3], .5), c.front[3], *[p for s in c.sides for p in (s[2], lerp(s[2], s[3], .5), s[3])], *[(x + .02, y - .03, .245) for x, y in c.aft]]
        liner(K, [[sd(p, 0, .008, .014) for p in T], [sd((p[0] * .985, p[1] - .040, p[2] + .070)) for p in T], [sd((p[0] * .90, p[1] - .085, p[2] + (rf - p[2]) * .60)) for p in T], [sd((p[0] * .72, p[1] - .12, rf - .040)) for p in T], [sd((p[0] * .34, p[1] - .14, rf)) for p in T]])
        S = [(c.panel[3] + .012, c.panel[0] + .030, c.sides[0][0][2] - (.13 if c.panel[3] > c.sides[0][0][0] + .12 else 0))] + [p for s in c.sides for p in (s[0], lerp(s[0], s[1], .25), lerp(s[0], s[1], .5), lerp(s[0], s[1], .75), s[1])] + [(x, y, c.sides[-1][1][2]) for x, y in c.aft]; into = lambda p, d, dz: ((p[0] - d * tuck(c, p[1])) * q, p[1], p[2] + dz); sill_ = lambda S: [[into(p, -.003, -.001) for p in S], [into(p, .004, -.024) for p in S], [into(p, .040, -.031) for p in S], [into(p, .088, -.034) for p in S], [into(p, .104, -.048) for p in S], [into(p, .100, -.070) for p in S], [(into(p, .078, 0)[0], p[1], -.52) for p in S], [(into(p, .12, 0)[0], p[1], -.90) for p in S]]
        if not c.low: liner(K, sill_(S))
        else:                                              # glass below as well: a rail between the rows, the wall only behind them
            K.sweep('trim', [sd(lerp(c.sides[0][0], c.sides[0][1], t), -.012, 0, -.070) for t in np.linspace(-.1, 1.05, 14)], [(-.030, -.046), (.030, -.046), (.036, -.030), (.036, .030), (.030, .046), (-.030, .046)], (0, 0, 1)); z = c.low[0][0][2]; L_ = [c.low[0][0], lerp(c.low[0][0], c.low[0][1], .5), c.low[0][1]]; liner(K, [[sd(p, -.004, 0, -.024) for p in L_], [sd(p, -.040, 0, -.034) for p in L_], [sd((p[0] - .05, p[1], -.90)) for p in L_]])
            liner(K, sill_(S[5:])); liner(K, sill_(S[:2]))
        e = c.sides[-1]; aft = [(e[1][0], e[1][1]), (lerp(e[1], (*c.aft[0], 0), .5)[0] + .01, lerp(e[1], (*c.aft[0], 0), .5)[1]), *c.aft]; hx = e[3][0] / e[1][0]
        liner(K, [[sd((x - .012, y, e[1][2] - .050)) for x, y in aft], [sd((x * (1 + hx) / 2 - .010, y, (e[1][2] + e[3][2]) / 2)) for x, y in aft], [sd((x * hx - .010, y - .02, max(e[3][2] + .03, .295))) for x, y in aft]])
        K.box('sand', (q * (c.sides[0][1][0] - .125), .10, -.560), (.18, .86, .020), .006, None, 3)      # the shelf beside the seat
    A, C = c.front[0], c.front[2]; K.sweep('trim', [lerp((0, A[1], A[2]), (0, C[1], C[2]), t) for t in np.linspace(-.05, 1 + .058 / math.dist(A, C), 12)], [(-A[0] - .004, -.006), (-A[0], .024), (-A[0] * .45, .036), (A[0] * .45, .036), (A[0], .024), (A[0] + .004, -.006)], (0, 1, 0), wear=.4)
    # the ceiling reaches over the lining's last row, the floor and the wall behind close the room
    w = c.aft[-1][0]; nose = max(.60, c.front[2][1] - .10); K.box('trim', (0, nose / 2 - .65, c.roof + .012), (w * .82, nose + 1.30, .02), .004); K.box('panel', (0, -.05, -.90), (w * 2.15, 2.4, .02), .003); K.box('trim', (0, -1.22, -.15), (w * 2.05, .03, 1.55), .006); K.box('black', (0, A[1] + .06, -.70), (w * 1.75, .03, .80), .004)
    W = K.frame((0, -1.200, -.12), (R(90), 0, R(180))); W.box('sand', (0, -.04, .008), (.62, 1.34, .016), .008, None, 3); W.box('panel', (0, .26, .018), (.10, .10, .006), .010, None, 3); W.box('steel', (.24, -.06, .034), (.090, .020, .016), .005, None, 3); W.text('CREW ONLY', (0, .40, .0165), .018, ink='print')
    for q in (-1, 1):
        for j, t in enumerate(('AC BUS', 'DC BUS', 'AVIONICS')): W.frame((q * w * .62, .34 - j * .30, .016)).breakers(0, 0, 18, 9, t, tuple(rng.randrange(160) for _ in range(3)), far=True)
    # A bead of rubber where the linings meet the wall behind: they stop a finger short of it, and daylight stood in the gap.
    bm = bmesh.new(); back = K.M.inverted()
    for p in [p for p in K.pieces if p['sheet'] and p['mat'] == MAT['trim']]:
        V = [bm.verts.new(back @ Vector(v)) for v in p['V']]
        for f in p['F']:
            try: bm.faces.new([V[i] for i in f])
            except ValueError: pass
    cut = bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], plane_co=(0, -1.198, 0), plane_no=(0, 1, 0))['geom_cut']
    for e in [e for e in cut if isinstance(e, bmesh.types.BMEdge) and e.calc_length() > .002]: A, B = (v.co for v in e.verts); K.tube('rubber', [(A.x, -1.203, A.z), (B.x, -1.203, B.z)], .0085, 8, 0, (0, 1, 0)); K.pieces[-1]['late'] = 'rear'
    bm.free()


def roll(K, line, wd, r=.0120):
    """the hide sewn round the shield's edge: it bunches in a few places, and the seam runs along the side one sees"""
    rand = random.Random(int(wd * 1e4)); fold = [(rand.uniform(-wd * .96, wd * .96), rand.uniform(.0009, .0024), rand.uniform(.0022, .0042), rand.uniform(-.012, .012)) for _ in range(int(wd * 30))]
    X = np.unique(np.round(np.concatenate([np.linspace(-wd, wd, 90), *[f + np.array((-.009, -.005, -.0025, 0, .0025, .005, .009)) for f, *_ in fold]]), 4)); X = X[np.abs(X) <= wd]; ring = np.linspace(0, 2 * math.pi, 16, endpoint=False); rows = []
    for x in X:
        a, b, z = line(float(x)); rows.append([(a, b + rr * math.cos(t), z + rr * .92 * math.sin(t)) for t in ring for rr in (r * (1 + .030 * math.sin(x * 23 + 2 * t)) - sum(d * math.exp(-((x - f - k * math.sin(t)) / w_) ** 2) * (.45 + .55 * math.sin(t) ** 2) for f, d, w_, k in fold if abs(x - f) < .03),)])
    K.loft('vinyl', rows, True, caps=True, wear=.5); stitch(K, [(x, line(x)[1] + r * math.cos(2.85), line(x)[2] + r * .92 * math.sin(2.85)) for x in np.linspace(-wd * .98, wd * .98, 160)], (0, -1, .2), .0068)


def glare(K, c):
    """the sewn shield on to the foot of the glass, and one fairing along its lip that carries the controls"""
    A, B = c.front[0], c.front[1]; wd, z0 = c.wide, c.brow[0]; far = lambda x: float(np.interp(abs(x), [A[0], B[0]], [A[1], B[1]])) - .022; foot = lambda x: float(np.interp(abs(x), [A[0], B[0]], [A[2], B[2]])) - .004; lip = lambda x: c.lip - .115 * abs(x / .95) ** 2.6; nu, rows = 121, []; X = np.linspace(-wd, wd, nu)
    for dy, dz in [(.050, -.0485), (.022, -.0490), (.006, -.0445), (.0, -.0355), (.0, -.0195), (.006, -.0095), (.020, -.0035), (.045, 0)]: rows.append([(x, lip(x) + dy, z0 + dz - .012 * (x / wd) ** 2) for x in X])
    for t in np.linspace(.08, 1, 16): rows.append([(x, lip(x) + .045 + (far(x) - lip(x) - .045) * t, (z0 - .012 * (x / wd) ** 2) * (1 - t ** 1.6) + foot(x) * t ** 1.6 + .0008 * math.sin(x * 31 + t * 9)) for x in X])
    K.loft('vinyl', rows, sheet=True)
    top = lambda x, t: (x, lip(x) + .045 + (far(x) - lip(x) - .045) * t, (z0 - .012 * (x / wd) ** 2) * (1 - t ** 1.6) + foot(x) * t ** 1.6 + .0008)
    for i, t in enumerate((.12, *np.linspace(.42, .80, c.seams))):
        p = [top(x, t) for x in np.linspace(-wd * .97, wd * .97, 200)]; K.tube('vinyl', p[::2], .0018, 6)
        if i == 0: [stitch(K, [(x, y + o, z) for x, y, z in p], pitch=.0075) for o in (-.0068, .0068)]
    K.loft('black', [rows[0], [(x, y + .12, z - .02) for x, y, z in rows[0]]], sheet=True); K.box('flood', (0, c.lip + .059, z0 - .0535), (wd * 1.78, .0045, .0024), .0008, wear=0); h = c.brow[1]
    # the fairing: a shell bent round the crew, padded along its top edge
    fx = np.linspace(-wd * .985, wd * .985, 97); zb = z0 - .022; K.loft('sand', [[(x, lip(x) + a, zb + b - .012 * (x / wd) ** 2) for x in fx] for a, b in ((.030, -.004), (.004, -.004), (.0, .0), (.010, h), (.013, h + .004), (.020, h + .005), (.050, h * .5), (.075, .010))], sheet=True); roll(K, lambda x: (x, lip(x) + .0235, zb + h + .0070 - .012 * (x / wd) ** 2), wd * .985)
    on = lambda x: K.on((x, lip(x) + .005, zb + h * .5 - .012 * (x / wd) ** 2), (1, (lip(x + .01) - lip(x - .01)) / .02, 0), (0, .16, 1))
    if c.units: units(on, c)
    return on


def units(on, c):
    """mode control in the middle, display control either side, warning lights outside"""
    M = on(0); M.box('sand', (0, 0, .004), (.860, .058, .012), .004, None, 3); M.box('black', (0, .0150, .0100), (.800, .0250, .004), .003, None, 3); M.screen(c.mcp, (0, .0150, .0123), .790, .0227)
    for i, t in enumerate(('AT', 'SPEED', 'LNAV', 'HEADING', 'VNAV', 'V/S', 'ALTITUDE', 'AP')):
        x = -.385 + i * .110
        if i % 2: M.knob(x, -.0150, .010, .0115, .0155, (-.7, .3, 1.0, -.2)[i // 2], 'black', 40)
        else: M.button(x, -.0145, .010, .034, .0170, t, 'key', .0050, .0052)
        if i < 7: M.button(x + .055, -.0145, .010, .024, .0150, ('ARM', 'THR', 'SEL', 'HOLD', 'FPA', 'HOLD', 'APP')[i], 'key', .0045, .0042)
    for q in (-1, 1):
        N = on(q * .585); N.box('sand', (0, 0, .004), (.206, .058, .012), .004, None, 3)
        for i, t in enumerate(('MINS', 'RANGE', 'BARO')): N.knob((i - 1) * .066, .0100, .010, .0100, .0130, (.5, -.8, .2)[i], 'black', 36); N.text(t, ((i - 1) * .066 + .0165, .0200, .0103), .0030, 0, 'left')
        for i, t in enumerate(('WXR', 'STA', 'WPT', 'ARPT', 'DATA', 'TERR')): N.button((i - 2.5) * .0320, -.0185, .010, .0270, .0120, t, 'key', .0045, .0038)
        L_ = on(q * .790); L_.box('sand', (0, 0, .004), (.112, .048, .012), .004, None, 3); L_.light('warn', (-.026, 0, 0)).button(0, 0, .010, .044, .026, 'WARN', 'key', .005, .0080); L_.light('caut', (.026, 0, 0)).button(0, 0, .010, .044, .026, 'CAUT', 'key', .005, .0080)


def display(P, x, y, w, h, page, mats=('sand', 'black')):
    P = P.frame((x, y, 0)); P.ring(mats[1], w + .036, h + .036, w - .004, h - .004, 0, .0160, .013, .005, .0028, 6); P.ring(mats[0], w + .058, h + .058, w + .030, h + .030, 0, .0070, .020, .014, .0020, 6); P.screen(page, (0, 0, .0075), w, h); return P


def gear_lever(G, x=0., y=0., part='gear'):
    G.box('black', (x, y + .040, .001), (.016, .106, .003), .001); L_ = G.frame((x, y, 0), part=part).hold('gear', (0, .044, .041)); L_.tube('alloy', [(0, 0, 0), (0, .020, .024), (0, .040, .036)], .0045, 12); L_.lathe('paper', (0, .044, .041), [(0, -.008), (.0150, -.008), (.0175, -.005), (.0175, .005), (.0150, .008), (0, .008)], 28, (1, 0, 0))


def middle(P, c):
    """standby display, landing gear, the alternate switches, between the two pilots' displays"""
    T = P.frame((-.078, .052, .002)); T.ring('black', .112, .112, .092, .092, 0, .012, .008, .004, .002); T.screen('isfd', (0, 0, .0045), .094, .094); G = P.plate(.088, .012, .110, .196, 'LANDING GEAR', .005); gear_lever(G, -.022, -.034)
    for i, (x, y) in enumerate(((.0, .012), (-.013, -.008), (.013, -.008))): G.lathe('lamp', (.026 + x, .036 + y, 0), [(.0056, 0), (.0056, .0022), (.0044, .0038), (0, .0044)], 16, wear=0)
    G.text('UP', (.0, .056, .0002), .0042); G.text('DN', (.0, -.036, .0002), .0042); G.knob(.026, -.056, 0, .0098, .012, .4, n=30); G.text('AUTOBRAKE', (.026, -.040, .0002), .0028)
    B = P.plate(-.078, -.052, .124, .062, 'ALTERNATE', .005); [B.toggle((i - 1) * .036, .000, 0, (1, -1, 1)[i], 'yellow' if i == 1 else None) for i in range(3)]; [B.text(t, ((i - 1) * .036, -.021, .0002), .0030) for i, t in enumerate(('GEAR', 'FLAPS', 'SLATS'))]


def panel(K, c):
    y, z, lean, w, hh = c.panel; P = K.frame((0, y, z), (R(lean), 0, 0)); P.box(c.bezel[0], (0, -.012, -.012), (2 * w, 2 * hh, .020), .006)
    for q in (-1, 1):
        for x, dy, dw, dh, page in c.displays: display(P, q * x, dy, dw, dh, page, c.bezel)
        for i, t in enumerate(('PANEL', 'DISPLAY', 'FLOOD')) if c.units else (): P.knob(q * (w - .110 + (i % 2) * .040), .070 - i * .046, -.002, .0095, .012, .3 * i, n=28); P.text(t, (q * (w - .110 + (i % 2) * .040), .052 - i * .046, -.0015), .0028)
        if c.units: vent(P.frame((q * (w - .065), -.105, 0)), .030)
        for x in (.12, -.12): K.box('steel', (q * c.cx + x, y + .22, -.70), (.10, .012, .14), .004, (R(-22), 0, 0)); [K.box('rubber', (q * c.cx + x, y + .212 - .0056 * i, -.745 + i * .022), (.086, .006, .006), .0015, (R(-22), 0, 0)) for i in range(5)]
    (c.centre or middle)(P, c); K.box(c.bezel[0], (0, y - .078, z - .173), (2 * w, .114, .024), .008, None, 3)
    for q in (-1, 1): K.box('panel', (q * (w * .5 + .10), y + .02, z - .300), (w * .62, .012, .24), .004); [K.screw(q * (w * .5 + .10) + s * w * .27, y + .0135, z - .21, .003) for s in (-1, 1)]
    return P


def pedestal(K, c):
    """engine display, levers in their slots, fuel, radios, trim"""
    y, z = c.panel[0] - .095, c.panel[1] - .175; U = K.frame((0, y, z), (R(52), 0, 0)); U.box('sand', (0, -.030, -.020), (.330, .280, .030), .008, None, 3)
    if c.engine: display(U, 0, .010, .224, .168, c.engine, c.bezel)
    T = K.frame((0, .300, -.560)); T.box('sand', (0, -.090, -.180), (.330, .940, .360), .012, None, 4); T.box('panel', (0, -.090, .001), (.312, .910, .006), .003); Q = T.frame((0, .185, .004)); Q.box('sand', (0, 0, .010), (.300, .250, .028), .010, None, 4)
    for x in c.levers: Q.box('black', (x, 0, .0235), (.0090, .200, .004), .001)
    V = Q.frame((0, 0, -.090), part='throttle').hold('throttle', (0, .012, .236)); n = len(c.levers); pitch = c.levers[1] - c.levers[0]; sq = lambda v: math.copysign(abs(v) ** .75, v); ring = [2 * math.pi * i / 26 for i in range(26)]; half = pitch * .5 - .0012
    for i, x in enumerate(c.levers):
        V.sweep('alloy', [(x, 0, .02), (x, .004, .140), (x, .010, .205)], [(-.0036, -.013), (.0036, -.013), (.0036, .013), (-.0036, .013)], (0, 1, 0)); out = .052 if n == 2 else half
        lo, hi = (x - half, x + half) if n > 2 else ((.0025, .055) if x > 0 else (-.055, -.0025))
        V.loft('panel', [[(lo + (hi - lo) * s, .012 + w * sq(math.cos(a)), .222 + h * sq(math.sin(a))) for a in ring] for s, w, h in ((0, .016, .015), (.06, .021, .020), (.22, .0245, .023), (.78, .0245, .023), (.94, .021, .020), (1, .016, .015))], True, caps=True); V.text(c.grips[i], ((lo + hi) / 2, .012, .2455), .010)
    for q in (-1, 1): e = max(c.levers) + half if n > 2 else .055; V.lathe('red', (q * e, .012, .222), [(.0080, 0), (.0080, .003), (.0060, .0052), (0, .0056)], 18, (q, 0, 0))
    K.hands.append((V, 1, 'block', ((-.004, -.062, .258), (R(4), 0, R(-3))), (c.cx - .200, .015, -.435), (.205, -.075, -.215))); K.rub(V.M @ Vector((0, .01, .22)), .08)
    lever(Q, -.110, .010, .012, .120, lambda k: k.box('panel', (0, 0, .006), (.040, .022, .026), .008, None, 4), part='boards', lean=R(-22)); lever(Q, .110, .040, .012, .105, lambda k: k.box('panel', (0, 0, .004), (.044, .026, .018), .007, None, 4), part='flap', lean=R(-10))
    for i, t in enumerate(('DOWN', 'ARM', 'UP')): Q.text(t, (-.088, .070 - i * .060, .0242), .0042)
    for i, t in enumerate(('UP', '1', '5', '15', '20', '30')): Q.text(t, (.084, .092 - i * .036, .0242), .0044); Q.box('white', (.093, .092 - i * .036, .0242), (.006, .0011, .0004), 0, wear=0)
    R1 = T.frame((0, .005, .004)); X = R1.plate(0, 0, .300, .084, 'FUEL CONTROL'); eng = [(i - (n - 1) / 2) * (.100 if n == 2 else .066) for i in range(n)]; [X.toggle(x, -.006, 0, 1, 'red', .0042) for x in eng]; [X.text('%s ENG' % (c.grips[i]), (x, -.031, .0002), .0040) for i, x in enumerate(eng)]
    for j in range(2):
        for q in (-1, 1):
            Y = R1.plate(q * .076, -.105 - j * .118, .148, .112, None); Y.box('black', (0, .034, .001), (.128, .034, .004), .003, None, 3); Y.screen(c.radio, (0, .034, .0032), .120, .030)
            for i in range(4): Y.button((i - 1.5) * .032, .004, 0, .026, .014, (('VHF L', 'VHF C', 'VHF R', 'HF'), ('1', '2', '3', 'CLR'))[j][i], 'key', .0045, .0042)
            Y.knob(-.040, -.030, 0, .0120, .014, .6, n=36); Y.knob(.040, -.030, 0, .0120, .014, -.4, n=36); Y.text('TUNE', (0, -.030, .0002), .0040)
    Z = R1.plate(0, -.365, .300, .150, 'TRIM'); Z.knob(-.080, -.010, 0, .0240, .020, .0, n=48); Z.text('RUDDER', (-.080, -.052, .0002), .0044); Z.knob(.070, .005, 0, .0145, .016, .5, n=40); Z.text('AILERON', (.070, -.030, .0002), .0040)


def overhead(K, c):
    O = K.frame((0, .165, c.roof - .040), (R(180 - 24), 0, 0)); O.box('sand', (0, 0, -.012), (.660, .700, .024), .010, None, 4); names = 'ELECTRICAL HYDRAULIC FUEL ANTI-ICE AIR LIGHTS PASSENGER ENGINES IRS CARGO WINDOWS CABIN'.split()
    for j in range(4):
        for i in range(3):
            D = O.plate((i - 1) * .212, .255 - j * .170, .204, .162, names[j * 3 + i])
            if (i + j) % 3 == 0:
                for u in range(3): D.knob((u - 1) * .060, .022, 0, .0125, .015, rng.uniform(-1.4, 1.4), n=32); D.toggle((u - 1) * .060, -.040, 0, rng.choice((1, -1)), 'red' if u == 0 else None)
            else:
                for v in range(3):
                    for u in range(4): D.button((u - 1.5) * .045, .036 - v * .036, 0, .034, .024, rng.choice(('ON', 'AUTO', 'OFF', 'ARM', 'NORM')), 'key', .005, .0056)


def grille(k, r):
    """a loudspeaker behind drilled metal"""
    k.lathe('panel', (0, 0, 0), [(r, 0), (r, .0030), (r * .95, .0042), (r * .88, .0034), (0, .0030)], 40)
    for i in range(1, 6):
        for j in range(i * 6): a = 2 * math.pi * j / (i * 6); k.lathe('black', (math.cos(a) * r * .15 * i, math.sin(a) * r * .15 * i, .0031), [(r * .042, 0), (0, .0002)], 6, wear=0)


def side_wall(K, c):
    """a frame on the side wall at y and z: x to the reader's right, y up, z into the deck"""
    line = np.array([p for s in c.sides[::-1] for p in (s[1], s[0])]); at = lambda y: float(np.interp(y, line[:, 1], line[:, 0])) - .104 * tuck(c, y)
    return lambda q, y, z, out=0.: K.on((q * (at(y) - out), y, z), (at(y - .1) - at(y + .1), -q * .2, 0), (0, 0, 1))


def sides(K, c):
    """what a hand finds beside the seat: armrest, tiller, mask, cup and chart below; air, light, loudspeaker and jacks on the wall"""
    line = np.array([p for s in c.sides[::-1] for p in (s[1], s[0])]); xs = c.sides[0][1][0]; sill = lambda y: float(np.interp(y, line[:, 1], line[:, 0])); wall = side_wall(K, c)
    tight = c.low or c.wide < .9; back = -.36 if tight else 0      # low panes beside the knees, or a wall close to the arm: what hangs there stands behind them
    for q in (-1, 1):
        # a sewn armrest on the sill, a sunshade in its case under the glass
        a = K.on((q * (sill(.02) - .064 * tuck(c, .02)), .02, c.sides[0][1][2] - .031), (q * (sill(.16) - sill(-.12)) / .28, 1, 0), (-1, 0, 0)); cushion(a, .360, .066, .017, 'leather', .020, (-.090, .090), n=18, rgb=c.tints.get('leather', (.060, .054, .046)))
        W = wall(q, .215 + back, -.400); W.box('panel', (0, 0, .002), (.300, .132, .008), .008, None, 3); V = W.frame((0, 0, .006)); ex = -q
        vent(V.frame((ex * .112, .022, 0)), .024); grille(V.frame((ex * .035, .012, 0)), .044)
        for i, t in enumerate(('AIR', 'HEAT', 'MAP')): V.knob(ex * (-.052 - i * .034), .030, 0, .0092, .012, (-.8, .2, .9)[i], n=28); V.text(t, (ex * (-.052 - i * .034), .0130, .0004), .0030)
        for i, t in enumerate(('BOOM', 'MASK', 'HAND')): V.toggle(ex * (-.052 - i * .034), -.026, 0, (1, -1, 1)[i]); V.text(t, (ex * (-.052 - i * .034), -.0440, .0004), .0030)
        vent(V.frame((ex * .112, -.036, 0)), .014); [V.screw(x, y, 0, .0028) for x in (-.142, .142) for y in (-.058, .058)]
        # a reading light on its neck, jacks with a plugged headset cord, notices
        g = wall(q, .400, -.330); g.lathe('panel', (0, 0, 0), [(.016, 0), (.016, .006), (.010, .010)], 20); neck = bez([(0, 0, .008), (0, .030, .034), (-ex * .010, .052, .060), (-ex * .020, .036, .092)], 22); g.tube('black', neck, .0048, 10, up=(0, 1, 0)); H = g.frame(neck[-1], (R(62), 0, 0)); H.lathe('black', (0, 0, 0), [(0, -.022), (.0100, -.020), (.0135, .010), (.0145, .016), (.0125, .016)], 24, wear=.3); H.lathe('white', (0, 0, .0120), [(.0122, 0), (0, .001)], 20, wear=0)
        J = wall(q, -.060, -.530 if tight else -.400); J.box('panel', (0, 0, .002), (.120, .080, .008), .005, None, 3); J.text('HEADSET', (0, .0290, .0063), .0044)
        for i in (-1, 1): J.lathe('steel', (i * .026, .002, .006), [(.0095, 0), (.0095, .003), (.0055, .0034), (.0055, .001), (0, .001)], 18); J.text(('MIC', 'TEL')[i > 0], (i * .026, -.0190, .0063), .0034)
        J.lathe('black', (-.026, .002, .006), [(.0062, .002), (.0062, .022), (.0048, .030), (.0030, .040), (0, .041)], 16); cord = [(-.026 + .0002 * i, .002 - .0011 * i + .0060 * math.sin(i * .55), .046 + .0060 * math.cos(i * .55) + .006 * math.sin(i * .02)) for i in range(150)]; J.tube('black', cord, .0017, 7)
        decal(wall(q, .020, -.322, .001), .110, .0150, ('KEEP WINDOW CLOSED BELOW 10 000 FT',), 'white', border=False)
        # behind: a rack with the books
        B = wall(q, -.330 + back * .55, -.420); B.box('panel', (0, -.040, .050), (.300, .110, .100), .008, None, 3)
        for i, (t, m, h) in enumerate((('QRH', 'red', .165), ('MEL', 'white', .150), ('PERF', 'white', .158), ('ROUTES', 'frame', .140), ('LOG', 'yellow', .150), ('CABIN', 'white', .138))): B.box(m, ((i - 2.5) * .046, h * .5 - .060, .052), (.040, h, .076), .004, None, 2, wear=.5); k = B.frame(((i - 2.5) * .046, h - .075, .0905)); k.box('paper', (0, 0, 0), (.034, .022, .0008), .0002, wear=0); k.text(t, (0, 0, .0006), .0066 if len(t) < 5 else .0050, ink='printShade')
        x = q * (xs - .105); O = K.on((x, .20, -.548), (0, 1, 0), (-1, 0, 0)) if q > 0 else K.on((x, .20, -.548), (0, -1, 0), (1, 0, 0)); O.box('trim', (0, 0, .040), (.220, .130, .100), .016, None, 5); O.text('OXYGEN MASK', (0, .012, .0905), .0090, ink='printShade'); O.box('red', (0, -.030, .092), (.060, .022, .006), .003, None, 3); O.text('PRESS TO TEST', (0, -.050, .0905), .0042, ink='printShade')
    # beside the captain: steering tiller, a paper cup, the departure chart in its clip
    x = -(xs - .130); W = K.frame((x, .430, -.535)); W.lathe('black', (0, 0, 0), [(.050, 0), (.050, .010), (.020, .016), (.016, .050), (0, .052)], 32); W.sweep('black', [(math.cos(t) * .044, math.sin(t) * .044, .050) for t in np.linspace(-.9, 2.2, 22)], [(-.007, -.006), (.007, -.006), (.007, .006), (-.007, .006)], (0, 0, 1))
    P = K.frame((x + .010, .025, -.548)); P.lathe('black', (0, 0, 0), [(.046, 0), (.046, .040), (.041, .040), (.041, .004), (0, .004)], 36); P.lathe('paper', (0, 0, .004), [(.0290, 0), (.0375, .092), (.0385, .092), (.0385, .096), (.0355, .100), (0, .098)], 36); P.lathe('sand', (0, 0, .030), [(.0325, 0), (.0350, .034)], 36, wear=0)
    if c.wide < .9: return                                 # a narrow deck has no room for a chart board: it lies on the knee
    C = K.on((-(c.cx + .390), c.lip - .010, -.455), (.55, .80, 0), (-.10, .10, .9)); C.box('panel', (0, 0, 0), (.150, .215, .006), .004, None, 3); C.box('paper', (0, -.006, .0036), (.138, .195, .0010), .0004); C.box('alloy', (0, .098, .007), (.060, .016, .010), .004, None, 3)
    for i, t in enumerate(c.names): C.text(t, (0, .070 - i * .0165, .0043), (.0090, .0070, .0050, .0050, .0050, .0050)[i], ink='printShade')
    for x, y, a in ((-.030, -.048, .3), (.010, -.056, -.2), (.038, -.070, .5)): C.box('black', (x, y, .0044), (.042, .0010, .0002), 0, (0, 0, a), wear=0)


def build(**kw):
    c = SimpleNamespace(**{**BASE, **kw}); K = Kit(); K.tints.update(c.tints); M = K.frame((c.cx, 0, 0)); shell(M, c); on = glare(M, c); P = panel(M, c); pedestal(M, c); sides(M, c)
    if c.overhead: overhead(M, c)
    if c.column == 'yoke': W = yoke(M, (-c.cx, .440, -.392)); yoke(M, (c.cx, .440, -.392), wheel='wheel2'); K.hands.append((W, -1, 'stick', ((-.182, -.088, .070), (0, R(-90), R(-9)), (0, 0, R(10))), (-.285, .060, -.445), (-.205, -.075, -.215)))
    else: c.column(K, M, c)
    if c.extra: c.extra(K, M, P, on, c)
    brow.dress(M, c)
    crew(K, **c.crew); shadow_only(K, seat=False); seat(M, (-c.cx, -.110, -.700)); seat(M, (c.cx, -.110, -.700)); out = (R(-102), 0, 0); y, z = c.panel[:2]
    for q in (-1, 1):
        M.lamp('flood', (q * c.wide * .47, c.lip + .055, c.brow[0] - .0555), c.wide * .84, .010, .9, (R(14), 0, 0)); M.lamp('console', (q * .80, .10, c.roof - .10), .10, .30, .8, (0, 0, 0)); M.lamp('console', (q * (c.sides[0][1][0] - .20), .25, -.20), .04, .40, .22, (0, R(q * -40), 0))
        for x, dy, dw, dh, _ in c.displays: M.lamp('glow', (q * x, y - .008, z + dy), dw, dh, .55 * dw * dh / .065, out)
    M.lamp('glow', (0, y - .12, z - .13), .20, .15, .22, (R(-128), 0, 0)); return K


SEAT = dict(head=(.34, .24, .20))
