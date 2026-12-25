"""Flight decks: windows as panes in a moulded shell, levers, yokes, airline seats. x is measured from the aircraft's middle here;
a layout puts K.frame((cx, 0, 0)) round it, so both pilots' sides come from the same lines."""
from parts import *


def lerp(a, b, t): return tuple(np.array(a) + (np.array(b) - np.array(a)) * t)


def round_quad(c, r=.05, n=6):
    """outline of a four-cornered pane with rounded corners"""
    c = [np.array(p, float) for p in c]; out = []
    for i in range(4):
        a, p, b = c[i - 1], c[i], c[(i + 1) % 4]; u, v = (a - p) / np.linalg.norm(a - p), (b - p) / np.linalg.norm(b - p)
        for t in np.linspace(0, 1, n + 1): out.append((1 - t) ** 2 * (p + u * r) + 2 * t * (1 - t) * p + t * t * (p + v * r))
    return np.array(out)


def pane(K, corners, inward, trim=.030, depth=.034, mat='trim', aft=False):
    """A window: glass, rubber seal, a moulded reveal. corners go round from the lower front one; inward points into the deck. aft: the air runs along the foot, as on a side window, and not up from it."""
    L_ = round_quad(corners); n = Vector(inward).normalized(); mid = L_.mean(0); d = L_ - mid; d /= np.linalg.norm(d, axis=1, keepdims=True); row = lambda grow, up: [tuple(p + q * grow + np.array(n) * up) for p, q in zip(L_, d)]
    K.loft(mat, [row(0, .000), row(.002, .010), row(.010, depth - .006), row(.016, depth), row(trim, depth), row(trim + .006, depth - .006)], True, sheet=True, wear=.3)
    K.loft('rubber', [row(-.010, .002), row(-.008, .0055), row(.002, .0065), row(.004, .000)], True, sheet=True, wear=0)
    # glass: a grid over the pane, metres along it, distance to the seal; air runs from the first edge to the opposite one
    a, b, c, e = (np.array(p, float) for p in corners); g = 18; P = [[(a * (1 - u) + b * u) * (1 - v) + (e * (1 - u) + c * u) * v for u in np.linspace(0, 1, g + 1)] for v in np.linspace(0, 1, g + 1)]; W, H = np.linalg.norm(b - a), np.linalg.norm(e - a)
    bm = bmesh.new(); lay = bm.loops.layers.uv.new('u'); V = [[bm.verts.new(p) for p in r] for r in P]; far = []
    for i in range(g):
        for j in range(g):
            f = bm.faces.new((V[i][j], V[i][j + 1], V[i + 1][j + 1], V[i + 1][j]))
            for l, (y, x) in zip(f.loops, ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))): l[lay].uv = (y / g * H + 1, x / g * W) if aft else (x / g * W + 1, y / g * H)
    for i in range(g + 1):
        for j in range(g + 1): far.append(min(i, g - i) / g * H if min(i, g - i) / g * H < min(j, g - j) / g * W else min(j, g - j) / g * W)
    K.add(bm, 'canopy'); K.clear[-1]['extra'] = [[min(1, x / .6), 0] for x in far]


def liner(K, rows, mat='trim', seams=()):
    """moulded lining through rows of points"""
    K.loft(mat, rows, sheet=True, wear=.3)
    for s in seams: K.tube('rubber', s, .0012, 5, wear=0)


def lever(K, x, y, z, h, knob, part=None, mat='alloy', w=.010, lean=0.):
    k = K.frame((x, y, z), (lean, 0, 0), part=part); k.sweep(mat, [(0, 0, 0), (0, .002, h * .5), (0, .004, h)], [(-w / 2, -.004), (w / 2, -.004), (w / 2, .004), (-w / 2, .004)], (0, 1, 0)); knob(k.frame((0, .004, h))); return k


def yoke(K, at, lean=R(-12), wheel='wheel'):
    """column and wheel; the wheel turns on the column. Returns the wheel's frame"""
    C = K.frame(at, (lean, 0, 0), part='stick', pivot=(0, 0, -.30)); C.tube('panel', [(0, .02, -.32), (0, .015, -.16), (0, .010, -.03)], .024, 18); C.tube('rubber', [(0, .02, -.33), (0, .018, -.27)], .040, 18)
    H = C.frame((0, .004, 0), (R(18), 0, 0), part=wheel); H.box('panel', (0, -.012, 0), (.115, .050, .070), .016, None, 5); H.box('trim', (0, -.0385, 0), (.062, .004, .040), .006, None, 3)
    for q in (-1, 1):
        arm = [(q * .045, -.010, -.004), (q * .095, -.012, -.008), (q * .132, -.014, .004), (q * .147, -.014, .040), (q * .150, -.012, .085), (q * .143, -.010, .118)]; H.tube('panel', bez(arm[:4], 14), .0145, 16, up=(0, 1, 0)); H.tube('leather', bez(arm[2:], 20), .0175, 18, up=(0, 1, 0)); H.box('panel', (q * .140, -.012, .130), (.030, .032, .026), .009, None, 4)
        H.lathe('red' if q < 0 else 'key', (q * .140, -.030, .130), [(.0062, 0), (.0062, .003), (.0048, .0045), (0, .0048)], 16, (0, -1, 0)); H.box('key', (q * .118, -.026, .112), (.014, .008, .020), .003, (0, 0, 0), 3)
    H.sweep('steel', [(-.030, -.040, .042), (0, -.041, .044), (.030, -.040, .042)], [(-.004, -.002), (.004, -.002), (.004, .002), (-.004, .002)], (0, 0, 1)); N = H.frame((0, -.0408, 0), (R(90), 0, 0)); N.box('paper', (0, -.0015, .0002), (.0560, .0350, .0006), .0002, wear=0); [N.text(t, (0, .0095 - i * .0066, .0008), z, ink='printShade') for i, (t, z) in enumerate((('LANDING', .0048), ('GEAR DOWN', .0036), ('FLAPS SET', .0036), ('LIGHTS ON', .0036)))]; return H


def seat(K, at, side=1):
    """an airline pilot's seat in sheepskin, with arms, rails and its five-point belt"""
    S = K.frame(at); S.box('fleece', (0, 0, 0), (.460, .460, .110), .048, (R(4), 0, 0), 6); S.box('fleece', (0, -.265, .345), (.440, .110, .600), .050, (R(-12), 0, 0), 6); S.box('fleece', (0, -.352, .735), (.270, .090, .170), .042, (R(-12), 0, 0), 6)
    S.box('panel', (0, -.02, -.090), (.420, .420, .070), .014, None, 3); S.box('panel', (0, -.330, .330), (.400, .060, .560), .020, (R(-12), 0, 0), 4); S.box('steel', (0, -.03, -.180), (.200, .260, .120), .010, None, 2)
    for q in (-1, 1): S.box('leather', (q * .275, -.050, .205), (.060, .300, .048), .018, None, 5); S.box('panel', (q * .275, -.215, .110), (.030, .040, .200), .008, None, 3); strap(S, [(q * .060, -.420, .430), (q * .064, -.405, .600), (q * .070, -.345, .668), (q * .076, -.285, .640), (q * .082, -.238, .520), (q * .088, -.176, .260), (q * .080, -.120, .110), (q * .040, -.020, .070)], .044, .0024, cross=(.34,))
    S.box('steel', (0, .000, .068), (.060, .050, .016), .006, None, 3)
