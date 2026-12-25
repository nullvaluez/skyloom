"""Concorde: 61.66 m long, 25.56 m span, 12.2 m tall, body 2.88 x 3.32 m. s = station in metres aft of the nose; z = s - 30.83.

An ogival wing in one sweep of its leading edge, two engine boxes under it, long legs, and a nose that droops with the wheels while its glass visor sinks into it."""
from deck import trunk
from liner import *
from fighter import door, well

L = 61.66
ZC = L / 2
Z = lambda s: s - ZC
P_ = lambda xs, ys, k=.6, tip=1.: Prof(xs, ys, sigma=k, tip=tip)
half = P_([0, .6, 2, 4, 6, 7.6, 9, 11, 13.5, 16, 46, 50, 54, 58, 61, 61.66], [.02, .13, .33, .58, .80, .97, 1.13, 1.31, 1.42, 1.44, 1.44, 1.31, .92, .48, .15, .05])
top = P_([0, .6, 2, 4, 6, 7.25, 7.7, 8.2, 8.7, 9.3, 10.5, 12.5, 15, 46, 50, 54, 58, 61, 61.66], [-.95, -.86, -.70, -.49, -.28, -.14, .16, .62, .98, 1.20, 1.40, 1.58, 1.66, 1.66, 1.62, 1.48, 1.24, 1.02, .95], .12)
fair = P_([0, .6, 2, 4, 4.4, 4.9, 5.6, 7.2, 8.2, 9.0, 10.5, 12.5, 15, 46], [-.95, -.86, -.70, -.49, -.445, -.32, -.08, .44, .78, 1.10, 1.40, 1.58, 1.66, 1.66], .14)      # with the visor up
bot = P_([0, .6, 2, 4, 7, 10, 14, 18, 44, 48, 52, 56, 60, 61.66], [-.99, -1.05, -1.16, -1.28, -1.42, -1.54, -1.64, -1.66, -1.66, -1.42, -.78, .0, .66, .87])
mid = P_([0, 4, 8, 12, 16, 46, 54, 60, 61.66], [-.97, -.87, -.52, -.12, 0, 0, .35, .84, .91], .8)
two = lambda s: np.full_like(np.asarray(s, float), 2.0)
BODY, FAIR = Body(ZC, half, top, bot, mid, two, two), Body(ZC, half, fair, bot, mid, two, two)
HALF, TE = 12.78, 50.25
_x = np.array([0, 1.35, 1.52, 1.78, 2.25, 2.95, 3.90, 4.72, 5.68, 6.82, 8.10, 9.42, 10.65, 11.62, 12.22, 12.60, 12.78]); _s = np.array([17.2, 18.0, 20, 23, 26, 29, 32, 34, 36, 38, 40, 42, 44, 46, 47.5, 48.9, 49.95])
_le = Prof(_x, _s, sigma=.22, tip=.0, n=3000)


class Ogee(Foil):
    """a wing whose leading edge is a curve and whose trailing edge stands still; w = x / half span"""
    def __init__(s): super().__init__((0, 0, 0), (HALF, 0, 0), 1, 1, .030, .022, (0, 1, 0), te=.006)
    def chord(s, w): return TE - _le(np.abs(np.asarray(w, float)) * HALF)
    def le(s, w): w = np.asarray(w, float); a = np.abs(w); return np.stack([w * HALF, -1.02 - .50 * a ** 2.4, Z(_le(a * HALF))], -1)
    def point(s, w, c, side):
        w, c, side = np.broadcast_arrays(np.asarray(w, float), np.asarray(c, float), np.asarray(side, float)); ch = s.chord(w); a = np.abs(w); h = np.maximum(s.half(c, .06) / .06 * (.030 - .008 * a) * ch, .003 * np.clip(c * 60, 0, 1)); droop = (.22 + .55 * a * (1 - a ** 3)) * np.clip(1 - c / .34, 0, 1) ** 2
        return s.le(w) + (c * ch)[..., None] * s.cd + (side * h - droop)[..., None] * s.up


WING = Ogee()
FIN = Foil((0, 1.40, Z(43.90)), (0, 6.82, Z(54.90)), 12.90, 3.10, .032, .030, (1, 0, 0), crop=(.945, .55))
GND = -5.40
ENG = (4.68, 6.02)                                                    # x of the two engines of a box
HINGE = 7.2                                                           # where the nose bends


def build(M):
    M.info['zc'] = ZC; fuselage(M); wings(M); engines(M); gear(M)
    M.info.update(flex=[1.5, .22, 11.3], duct=1.1, span=25.56, height=12.22, clearance=-GND, eye=[-.42, .74, Z(9.55)], engines=[dict(pos=[sg * x, -2.18, Z(52.55)], radius=.56) for x in ENG for sg in (-1, 1)], nozzle=None, tips=[[sg * 12.74, -1.52, Z(50.2)] for sg in (-1, 1)],
                  lights=dict(tail=[0, .92, Z(61.6)], beacon=[0, -1.72, Z(30)], landing=[[-1.9, -1.45, Z(20.5)], [1.9, -1.45, Z(20.5)]]),
                  gear=dict(points=[[-3.86, GND + .60, Z(37.2)], [3.86, GND + .60, Z(37.2)], [0, GND + .395, Z(19.0)]], radius=.60, noseRadius=.395), house=[[.56, .565, .56], [.020, .080, .242], [.62, .28, .035]], metal=[.52, .52, .53])


def fuselage(M):
    st = np.concatenate([.004 + 7.196 * np.linspace(0, 1, 60) ** 1.25, np.linspace(HINGE, 15, 90)[1:], np.linspace(15, 46, 40)[1:], np.linspace(46, 61.66, 60)[1:]]); t = tri(BODY.patch('body', st, 131, crowd=.4, tip=True)); w, b0, b1 = .36, 15.4, 19.45
    M.part('nose', 'droop', (0, -.62, Z(HINGE)), (1, 0, 0), -12.5 * D2R); M.part('visor', 'droop', (0, 0, Z(6.6)), (1, 0, 0), 9 * D2R, (0, -.62, -.10), 'nose'); M.part('canopy', 'canopy', (0, 0, 0)); M.part('cabin', 'cabin', (0, 0, 0))
    nose, t = cut_convex(t, [lambda l, V: HINGE - l[:, 0]]); M.add('nose', 'skin', 'nose', nose, 'nose'); M.add('airframe', 'rail', 'cap', cap(np.concatenate([(BODY.ring(HINGE + .02)[::16] - [0, float(mid(HINGE))]) * .96 + [0, float(mid(HINGE))], np.full((75, 1), Z(HINGE + .02))], 1), (0, 0, -1)))
    bay, t = cut_convex(t, [lambda l, V: w - np.abs(V[:, 0]), lambda l, V: np.minimum(l[:, 0] - b0, b1 - l[:, 0]), lambda l, V: -V[:, 1] - 1.0]); t = panes(M, t); M.add('airframe', 'skin', 'body', t, 'body'); well(M, bay, .95, 9, False); yh = float(bay.V[np.argmax(np.abs(bay.V[:, 0])), 1])
    for sg, n in ((1, 'right'), (-1, 'left')): door(M, f'door-nose-{n}', trim(bay, lambda l, V: V[:, 0] * sg), 'body', 'body', (sg * w, yh, Z(17.4)), sg * 95 * D2R, False)
    visor(M); M.add('nose', 'steel', 'probe', orient(tube([[0, -.97, Z(.30)], [0, -.985, Z(-.35)], [0, -1.0, Z(-1.05)]], [.035, .022, .008], 10)))
    windows(M, BODY, np.arange(13.1, 42.6, .545), .36, (.145, .20), skip=[(10.7, 11.9), (26.9, 28.3)]); M.add('airframe', 'lampwhite', 'lamp', ball((0, .915, Z(61.62)), (.04, .04, .06), 12)); M.add('airframe', 'steel', 'cap', cap(np.concatenate([BODY.ring(61.655)[::20], np.full((60, 1), Z(61.655))], 1), (0, 0, 1)))


def panes(M, t):
    """the fixed windscreen the visor covers in flight, and the side windows"""
    az = lambda V: np.degrees(np.arctan2(np.abs(V[:, 0]), 10.6 - ZC - V[:, 2])); glass = lambda g: (M.add('canopy', 'rail', 'rail', walls(g, .03, -1)), M.add('canopy', 'glass', 'glass', plain(g.V - g.N * .01, g.F, g.N)))
    for a0, a1, y0, y1 in ((1.2, 11.5, .16, .90), (12.8, 22.5, .18, .90), (24.6, 37., .52, .92)):
        for sg in (1, -1): g, t = cut_convex(t, [lambda l, V: V[:, 0] * sg, lambda l, V: az(V) - a0, lambda l, V: a1 - az(V), lambda l, V: V[:, 1] - y0, lambda l, V: y1 - V[:, 1], lambda l, V: 10.4 - l[:, 0]]); glass(g)
    for s0, s1 in ((9.62, 10.02), (10.10, 10.42)):
        for sg in (1, -1): g, t = cut_convex(t, [lambda l, V: V[:, 0] * sg, lambda l, V: l[:, 0] - s0, lambda l, V: s1 - l[:, 0], lambda l, V: V[:, 1] - .56, lambda l, V: .92 - V[:, 1]]); glass(g)
    st = np.linspace(7.35, 12.2, 22); shell = tri(BODY.patch('room', st, 61)); M.add('cabin', 'cockpit', 'tub', inner(trim(shell, lambda l, V: V[:, 1] + .62), .05))
    for s, f in ((7.35, 1), (12.2, -1)): r = BODY.ring(s)[::20]; r = r[r[:, 1] > -.60]; r = np.concatenate([r, r[:1]]); M.add('cabin', 'cockpit', 'tub', cap(np.concatenate([r * [.985, 1] + [0, -.03], np.full((len(r), 1), Z(s))], 1), (0, 0, f)))
    q = np.linspace(-1, 1, 21); rows = lambda t_, cut, d: orient(Patch('shield', np.array([np.stack([q * (w - cut), y - .07 * q ** 4, Z(s + .10 * q ** 2)], -1) for y, s, w in t_])), d); M.add('cabin', 'cockpit', 'crew', rows(((.05, 7.75, .72), (.24, 8.00, .80), (.27, 8.30, .88), (.23, 8.55, .92)), 0, (0, 1, .1))); M.add('cabin', 'panel', 'crew', rows(((.20, 8.50, .92), (-.35, 8.42, .92)), .03, (0, 0, 1)))
    for sg in (1, -1): crew(M, sg * .42, .74, Z(9.55), -sg)
    return t


def visor(M):
    """the faired top of the nose: cheeks that stay with the skin, and between them the long glass that sinks into the nose when it droops"""
    st = np.linspace(4.35, 8.98, 64); rows, arcs = [], []
    for s in st:
        r = FAIR.ring(s, 3000); m = float(mid(s)) + .004; r = r[r[:, 1] > m]; r = r[np.argsort(np.arctan2(r[:, 0], r[:, 1] - m + .05))]; a = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(r, axis=0), axis=1))]); q = np.concatenate([np.linspace(0, a[-1] / 2, 31), np.linspace(a[-1] / 2, a[-1], 31)[1:]]); rows.append(np.stack([np.interp(q, a, r[:, 0]), np.interp(q, a, r[:, 1]) + .004, np.full(61, Z(s))], -1)); arcs.append(q - a[-1] / 2)
    P, A = np.array(rows), np.array(arcs); S = P[..., 2] + ZC; t = tri(orient(Patch('visor', P, uv=np.stack([S, A], -1), loc=np.stack([S, P[..., 0], A], -1)), (0, 1, -.2))); wide = lambda s: np.interp(s, [4.9, 5.6, 7.2, 8.9], [.40, .50, .66, .74])
    moving, cheeks = cut_convex(t, [lambda l, V: l[:, 0] - 4.95, lambda l, V: 8.86 - l[:, 0], lambda l, V: wide(l[:, 0]) - l[:, 2], lambda l, V: wide(l[:, 0]) + l[:, 2]]); front, back = cut_convex(cheeks, [lambda l, V: HINGE - l[:, 0]]); M.add('nose', 'skin', 'cheek', front, 'cheek'); M.add('airframe', 'skin', 'cheek', back, 'cheek'); M.add('nose', 'rail', 'rail', walls(front, .05, -1))
    for s0, s1 in ((5.12, 6.70), (6.81, 8.74)):                                       # four large panes between few, stout, dark frames
        for sg in (1, -1): g, moving = cut_convex(moving, [lambda l, V: l[:, 0] - s0, lambda l, V: s1 - l[:, 0], lambda l, V: wide(l[:, 0]) - .065 - l[:, 2] * sg, lambda l, V: l[:, 2] * sg - .032]); M.add('visor', 'rail', 'rail', walls(g, .045, -1)); M.add('visor', 'glass', 'glass', plain(g.V - g.N * .012, g.F, g.N))
    M.add('visor', 'skin', 'visor', moving, 'visor')


def wings(M):
    a = 'airframe'; W = lambda x: x / HALF; at = lambda s: (lambda w: (s - (TE - WING.chord(w))) / WING.chord(w)); slot = lambda h, g: (lambda w: h(w) + g / WING.chord(w)); inner_, outer_ = at(46.75), at(47.55)      # hinge lines square to the flight path
    f = lambda *q, **k: surface(M, WING, 'wing', *q, cap=False, **k); f(a, W(1.0), W(9.63), 0, slot(inner_, -.014), 60, 60); f(a, W(9.63), W(11.72), 0, slot(outer_, -.014), 12, 56); f(a, W(11.72), W(12.77), 0, 1, 18, 44, tip=True)
    for n, x0, x1, h in (('elevon-in-right', 1.62, 3.60, inner_), ('elevon-mid-right', 6.98, 9.60, inner_), ('elevon-out-right', 9.66, 11.69, outer_)): M.part(n, 'elevon-right', *hinge(WING, W(x0), W(x1), h), 18 * D2R); f(n, W(x0), W(x1), slot(h, .014), 1, 16, 12)
    for x0, x1, h in ((1.0, 1.60, inner_), (3.62, 6.96, inner_), (9.61, 9.63, inner_), (9.63, 9.65, outer_), (11.70, 11.72, outer_)): f(a, W(x0), W(x1), slot(h, -.014), 1, 3, 12)
    M.part('rudder', 'rudder', *hinge(FIN, .05, .50, .76), 25 * D2R); M.part('rudder-high', 'rudder', *hinge(FIN, .505, .93, .76), 25 * D2R); f = lambda *q, **k: surface(M, FIN, 'fin', *q, mir=False, **k); f(a, -.02, .05, 0, 1, 4, 46); f(a, .05, .935, 0, .76 - GAP, 34, 44); f(a, .935, 1, 0, 1, 10, 44, tip=True); f('rudder', .05, .50, .76 + GAP, 1, 16, 12); f('rudder-high', .505, .93, .76 + GAP, 1, 16, 12); f(a, .50, .505, .76 - GAP, 1, 2, 10); tip_cap(M, FIN, a, 'fin')
    for sg, m in ((1, 'lampgreen'), (-1, 'lampred')): c = WING.point(np.array(W(12.2)), np.array(.02), 0); M.add(a, m, 'lamp', ball((sg * c[0], c[1], c[2] + .10), (.05, .03, .20), 14))


def engines(M):
    a = 'airframe'; wx, wy = P_([38.4, 42, 48, 51.2], [.655, .665, .66, .60], .5, 0), P_([38.4, 40.5, 44, 48, 51.2], [.70, .82, .92, .82, .62], .5, 0); y0 = P_([38.4, 41, 45, 49, 51.2], [-2.02, -2.12, -2.24, -2.22, -2.18], .5, 0); q = P_([38.4, 44, 48, 51.2], [12, 9, 5, 2.4], .5, 0)
    for i, x in enumerate(ENG):
        ring = lambda s: (lambda e: np.stack([x + e[0], float(y0(s)) + e[1]], -1))(superellipse(np.linspace(-PI / 2, 1.5 * PI, 1200), float(wx(s)), float(wy(s)), float(q(s)))); lip = lambda X, Y: 38.9 + (-1.32 - Y) * .42      # the upper lip leads: the ramp above it slows the air
        st = np.concatenate([np.linspace(0, 1, 22) ** 1.4 * 2.6, np.linspace(2.6, 12.3, 44)[1:]]); tr, lp, duct = trunk(ring, lip, (x, -2.18, .60, 44.2), ZC, 38.9, 51.2, st, 2.6, m=81, r0=.016); [orient(t) for t in (tr, lp, duct)]; duct.N, duct.flip = -duct.N, not duct.flip; M.add(a, 'skin', 'trunk', tr, f'trunk-{i}', True); M.add(a, 'lip', 'lip', lp, None, True); M.add(a, 'duct', 'duct', duct, None, True)
        n = f'fan-{"io"[i]}-right'; M.part(n, 'fan', (x, -2.18, Z(44.15)), (0, 0, 1), 1.); fan(M, n, (x, -2.18, Z(44.15)), .60); c = (x, -2.18, Z(51.15))
        add = lambda mat, prof, d=None, n=40: M.add(a, mat, 'nozzle', orient(lathe(prof, c, sides=n), d), None, True); add('titan', [(-.05, .612), (.35, .640), (.95, .625), (1.40, .585)]); ln = orient(lathe([(1.40, .572), (.7, .53), (-.6, .50)], c, sides=40)); ln.N, ln.flip = -ln.N, not ln.flip; M.add(a, 'liner', 'nozzle', ln, None, True); add('seal', [(1.40, .585), (1.40, .572)], (0, 0, 1)); add('hot', [(-.55, .50), (-.55, .02)], (0, 0, 1))
        for k in range(8): t = PI * k / 4 + .2; M.add(a, 'seal', 'nozzle', tube([[x + r_ * math.cos(t), -2.18 + r_ * math.sin(t), c[2] + d] for d, r_ in ((.30, .645), (.95, .632), (1.36, .592))], .014, 6), None, True)


def gear(M):
    R = .395; ax = GND + R; z = Z(19.0); s = lambda p, *q, **k: strut(M, p, *q, **k); M.part('gear-nose', 'gear', (0, -1.15, z), (1, 0, 0), 96 * D2R); M.part('gear-nose-lower', 'steer', (0, ax, z), (0, 1, 0), -.9, (0, 1, 0), 'gear-nose'); M.part('wheel-nose', 'wheel', (0, ax, z), (1, 0, 0), 1., parent='gear-nose-lower')
    s('gear-nose', [0, -1.15, z], [0, ax + 1.0, z], .115, sides=24); s('gear-nose', [0, ax + 1.15, z], [0, ax + .95, z], .14, sides=24); s('gear-nose-lower', [0, ax + 1.45, z], [0, ax + .06, z], .075, 'chrome', 24); s('gear-nose-lower', [-.27, ax, z], [.27, ax, z], .05, 'metal'); s('gear-nose-lower', [0, ax + .24, z], [0, ax - .06, z], .10, sides=20)
    [s('gear-nose', [g * .07, ax + 1.7, z], [g * .28, -1.35, z + 1.35], .040, sides=12) for g in (1, -1)]; M.add('gear-nose', 'gear', 'gear', tube([[0, ax + .98, z + .11], [0, ax + .60, z + .34], [0, ax + .18, z + .09]], .034, 10)); M.add('gear-nose', 'gear', 'gear', box((0, ax + 1.9, z - .10), (.30, .20, .09))); [M.add('gear-nose', 'lampwhite', 'lamp', ball((g * .085, ax + 1.9, z - .16), (.065, .065, .035), 14)) for g in (1, -1)]
    for g in (1, -1): roll(M, 'wheel-nose', (g * .25, ax, z), R, .27, False)
    bogie(M, 'main', 3.86, Z(37.2), -1.35, GND, .60, .40, .37, (-.69, .69), (1.5, -1.5), ((0, 0, 1), -92 * D2R), .175); M.add('gear-main-right', 'door', 'door', box((4.22, -2.55, Z(37.2)), (.04, 2.1, 1.15)), None, True)
