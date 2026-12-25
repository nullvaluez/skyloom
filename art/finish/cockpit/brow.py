"""What stands, hangs and lies round the windscreen of a flight deck: a compass on its post, visors on a rail, wipers, and what the crew left on the shield.
M: the deck's frame, x from the aircraft's middle, y forward, z up from the eyes. Parts `compass`, `wiper` and `wiper2` move (living.js)."""
from deck import *

GOLD, INK = (.70, .47, .19), (.060, .062, .070)


def tint(K, rgb): K.pieces[-1]['rgb'] = np.tile(rgb, (len(K.pieces[-1]['V']), 1))


def compass(M, c, t=.74):
    """the card that swims in spirit and needs no current"""
    A, C = c.front[0], c.front[2]; p = lerp((0, A[1], A[2]), (0, C[1], C[2]), t); B = M.frame((0, p[1] - .112, p[2]), (R(90), 0, 0))      # x right, y up, z to the crew
    B.ring('black', .086, .070, .058, .027, -.050, 0, .014, .004, .0024, 6); B.box('black', (0, 0, -.0515), (.080, .064, .005), .002, None, 2); B.box('steel', (0, -.004, -.076), (.026, .034, .052), .004, None, 3); [B.screw(x, y, 0, .0022) for x in (-.0365, .0365) for y in (-.0275, .0275)]
    B.lathe('black', (0, .0345, -.022), [(.0085, 0), (.0085, .0040), (.0060, .0075), (0, .0085)], 18, (0, 1, 0)); D = B.frame((0, 0, -.0320), part='compass'); D.lathe('panel', (0, -.0112, 0), [(0, 0), (.0275, 0), (.0275, .0224), (0, .0224)], 56, (0, 1, 0), wear=0)
    for i in range(36):                                    # the far side of the card is what one reads: figures grow to the left
        a = -R(i * 10); k = D.frame((.0276 * math.sin(a), 0, .0276 * math.cos(a)), (0, a, 0)); k.box('white', (0, -.0078, 0), (.0008, .0060 if i % 3 == 0 else .0038, .0003), 0, wear=0)
        if i % 3 == 0: k.text(('N', '3', '6', 'E', '12', '15', 'S', '21', '24', 'W', '30', '33')[i // 3], (0, .0028, .0003), .0098, ink='print')
    B.box('red', (0, 0, -.0020), (.0010, .0268, .0005), 0, wear=0); S = B.frame((0, -.0470, -.006), (R(-16), 0, 0)); S.box('alloy', (0, 0, -.0014), (.072, .0200, .0018), .0006); S.box('paper', (0, 0, 0), (.068, .0166, .0006), .0002, wear=0)
    for y, t_ in ((.0038, 'FOR   N   30   60   E   120  150'), (-.0040, 'STEER 001  031  059  089  120  151')): S.text(t_, (0, y, .0005), .0031, ink='printShade')


def wipers(M, c):
    """arm and blade outside the glass, parked along the middle post; the part turns about its own y, and a positive angle carries the blade outboard"""
    for q in (-1, 1):
        A, B, C = (np.array((p[0] * q, p[1], p[2])) for p in c.front[:3]); u, e = (B - A) / np.linalg.norm(B - A), (C - A) / np.linalg.norm(C - A); n = np.cross(e, u) * q; H = np.linalg.norm(C - A); e = e * math.cos(R(6)) + u * math.sin(R(6))      # n: out into the wind
        W = M.on(A + u * .075 - e * .022 + n * .004, e, n * q).frame((0, 0, 0), part='wiper' if q < 0 else 'wiper2'); y = lambda h: q * h; r0, r1 = H * .20, H * .92; M.notes['wiper'] = [round(r0, 4), round(r1, 4)]
        W.lathe('steel', (0, 0, 0), [(.0125, 0), (.0125, .012), (.0080, .018), (0, .020)], 20, (0, q, 0)); W.sweep('black', bez([(-.018, y(.014), 0), (.050, y(.022), 0), (H * .34, y(.026), 0), (H * .56, y(.016), 0)], 16), [(-.0070, -.0030), (.0070, -.0030), (.0050, .0032), (-.0050, .0032)], (0, 1, 0))
        W.sweep('rubber', [(x, y(.0050), 0) for x in np.linspace(r0, r1, 12)], [(-.0034, .0022), (.0034, .0022), (.0010, -.0035), (-.0010, -.0035)][::q], (0, q, 0)); W.sweep('steel', [(x, y(.0088), 0) for x in np.linspace(r0 + .006, r1 - .006, 12)], [(-.0034, -.0014), (.0034, -.0014), (.0034, .0014), (-.0034, .0014)], (0, 1, 0))
        for s in (-1, 1): W.sweep('black', bez([(H * .56, y(.0165), 0), (H * .56 + s * H * .10, y(.0170), 0), (H * .56 + s * H * .20, y(.0100), 0)], 10), [(-.0042, -.0016), (.0042, -.0016), (.0042, .0016), (-.0042, .0016)], (0, 1, 0))


def visors(M, c):
    """a steel rail under the head of each windscreen with a plate of smoked plastic on it: the first officer has his down, the captain's is swung up under the lining"""
    for q in (-1, 1):
        A, B, C, D = (np.array((p[0] * q, p[1], p[2])) for p in c.front); inn = np.cross(D - C, A - C); inn = inn / np.linalg.norm(inn); inn = inn if inn[1] < 0 else -inn; up = (C - A) / np.linalg.norm(C - A); at = lambda t: C + (D - C) * t + inn * .062 - up * .012
        M.tube('steel', [tuple(at(t)) for t in np.linspace(.07, .96, 12)], .0034, 10); [M.sweep('steel', [tuple(at(t)), tuple(at(t) - inn * .030 + up * .010)], [(-.0050, -.0018), (.0050, -.0018), (.0050, .0018), (-.0050, .0018)], (0, 0, 1)) for t in (.09, .52, .94)]
        L_ = np.linalg.norm(D - C); w, h = min(.280, L_ * .40), .135; t = .60 if q > 0 else .55; V = M.on(at(t) + inn * .002, (D - C) * q, up - inn * .10 if q > 0 else -up - inn * .45); V.ring('black', w, h, w - .010, h - .010, -.0012, .0014, .016, .012, .0004, 6)
        V.pieces[-1]['V'] += (np.array(V.M)[:3, 1] * -(h * .5 + .004)).astype(np.float32); V.loft('smoke', [[(x, y - h * .5 - .004, 0) for x in np.linspace(-w * .5 + .004, w * .5 - .004, 4)] for y in np.linspace(-h * .5 + .004, h * .5 - .004, 3)], sheet=True); V.clear[-1]['extra'] = [[1, 0]] * 12
        for s in (-1, 1): V.lathe('black', (s * w * .36, -.0060, 0), [(.0080, -.013), (.0088, -.011), (.0088, .011), (.0080, .013)], 18, (1, 0, 0)); V.box('black', (s * w * .36, -.0150, .0010), (.022, .016, .0050), .002, None, 3)


def aviators(K):
    """sunglasses with gold rims, standing on their lenses; x across, y away from the reader"""
    edge = [2 * math.pi * i / 30 for i in range(30)]; lens = lambda s, k: [(s * .0335 + s * (.0268 * math.cos(a) * (1 + .07 * math.sin(a)) + .0016 * math.sin(a)) * k, .0045 * k * k + .0040 * (math.cos(a) * k), .0232 + .0222 * math.sin(a) * k * (1 - .10 * math.cos(a)) - .0010 * math.cos(2 * a) * k) for a in edge]
    for s in (-1, 1):
        K.loft('mirror', [lens(s, k) for k in (.002, .35, .70, .97)], True, wear=0); tint(K, (.045, .040, .034)); L_ = lens(s, 1.); K.tube('alloy', [*L_, L_[0]], .0009, 7, wear=0, up=(0, 1, 0)); tint(K, GOLD)
        K.tube('alloy', bez([(s * .0605, .0085, .0330), (s * .0665, .0110, .0335), (s * .0680, .0300, .0335), (s * .0670, .0900, .0330), (s * .0640, .1080, .0270), (s * .0610, .1260, .0030)], 26), .0008, 7, wear=0); tint(K, GOLD); K.tube('rubber', bez([(s * .0670, .0880, .0330), (s * .0640, .1080, .0270), (s * .0610, .1270, .0020)], 14), .0017, 8, wear=0)
        K.lathe('trim', (s * .0088, .0060, .0190), [(0, -.0010), (.0032, 0), (0, .0010)], 12, (s, -.6, 0), wear=0)
    for z, x in ((.0335, .0090), (.0405, .0150)): K.tube('alloy', bez([(-x, .0030, z), (0, -.0012, z + .0022), (x, .0030, z)], 10), .0009, 7, wear=0); tint(K, GOLD)


def release(K):
    """the flight's papers, folded once, and a pen"""
    K.loft('paper', [[(x, y, .0016 + .0120 * max(0, y / .10 - .35) ** 2 + .0060 * (x / .075) ** 2 * (1 - y / .12)) for x in np.linspace(-.075, .075, 9)] for y in np.linspace(-.052, .052, 8)], sheet='up', wear=0)
    for i in range(6): K.box('black', (-.010 * (i % 3), .032 - i * .0125, .0044 - .0004 * i), (.112 - .020 * (i % 3), .0013, .0002), 0, wear=0)
    P = K.frame((.012, -.012, .0085), (0, 0, R(24))); P.lathe('key', (-.068, 0, 0), [(.0006, 0), (.0032, .009), (.0044, .012), (.0046, .092), (.0043, .134), (0, .136)], 18, (1, 0, 0), wear=0); P.box('steel', (.044, 0, .0056), (.036, .0026, .0008), .0003, wear=0); P.lathe('steel', (-.056, 0, 0), [(.0047, 0), (.0047, .002)], 18, (1, 0, 0), wear=0)


def torch(K):
    """a torch with a red glass, for a deck that stays dark"""
    K.lathe('key', (-.060, 0, .0125), [(0, 0), (.0100, 0), (.0110, .002), (.0110, .078), (.0125, .088), (.0165, .100), (.0165, .116), (.0140, .118)], 28, (1, 0, 0), wear=.6); K.lathe('red', (.0565, 0, .0125), [(.0140, 0), (0, .001)], 24, (1, 0, 0), wear=0); [K.lathe('rubber', (-.050 + i * .008, 0, .0125), [(.0114, 0), (.0118, .002), (.0114, .004)], 24, (1, 0, 0), wear=0) for i in range(7)]


def notebook(K):
    """a leather notebook with its strap"""
    K.box('leather', (0, 0, .0075), (.150, .100, .015), .005, None, 4); tint(K, (.120, .052, .024)); K.box('paper', (.0015, -.0010, .0075), (.1490, .1000, .0100), .001, None, 1, wear=0); K.box('rubber', (.052, 0, .0075), (.0060, .1010, .0162), .0008, wear=0)


def rule(K):
    """a slide rule: the first officer's pride"""
    for y, w in ((0, .040),): K.box('white', (0, y, .0030), (.250, w, .0060), .0012, wear=.2)
    for y in (-.0095, .0095): K.box('black', (0, y, .0061), (.248, .0007, .0003), 0, wear=0)
    for i in range(62): x = -.118 + .236 * math.log10(1 + i * 9 / 61); [K.box('black', (x, y, .0061), (.0004, .0042 if i % 7 == 0 else .0026, .0002), 0, wear=0) for y in (-.0070, .0120)]
    K.box('alloy', (.042, 0, .0066), (.026, .044, .0030), .0010, wear=.3)


THINGS = dict(aviators=(aviators, -.36, .068, 21), release=(release, .22, .120, -14), torch=(torch, -.34, .085, 24), notebook=(notebook, .30, .118, -9), rule=(rule, -.02, .150, -7))      # where on the hood (x in halves of its width, y behind its edge), turned by


def hood(M, c):
    """the roof of the controls in the middle of the shield, and what lies on it"""
    w = .66 * c.wide / .95; d, top = .225, c.brow[0] - .022 + c.brow[1] + .0205; H = M.frame((0, c.lip + .034, top)); H.box('black', (0, d / 2, -.030), (w, d, .060), .012, None, 4); [H.screw(s * (w / 2 - .020), y, 0, .0026) for s in (-1, 1) for y in (.022, d - .022)]
    for i in range(16): H.box('rubber', (-w * .36 + i * w * .048, d - .030, .0002), (.0050, .032, .0008), .0003, wear=0)
    for name in c.left: f, x, y, a = THINGS[name]; f(H.frame((x * w / 2, y, .0004), (0, 0, R(a))))


def fan(M, c):
    """the little fan every old freighter has on its post"""
    B, D = np.array(c.front[1]), np.array(c.front[3]); p = lerp(B, D, .86); F = M.on((-(p[0] - .055), p[1] - .085, p[2]), (.93, -.36, 0), (0, 0, 1)); F.lathe('black', (0, 0, -.030), [(0, 0), (.0150, .001), (.0175, .006), (.0175, .030), (.0110, .036), (0, .038)], 24)
    for i in range(3): a = R(120 * i + 20); F.loft('rubber', [[((r * math.cos(a + t)), r * math.sin(a + t), .014 + .010 * t / .5) for t in (-.42, -.2, .05, .3, .5)] for r in (.012, .026, .044, .050)], sheet=True, wear=0)
    for r, z in ((.056, .010), (.050, .026), (.034, .031), (.016, .033)): F.tube('steel', [(r * math.cos(t), r * math.sin(t), z) for t in np.linspace(0, 2 * math.pi, 33)], .0009, 6, wear=0)
    for i in range(12): a = R(30 * i); F.tube('steel', [(r * math.cos(a), r * math.sin(a), z) for r, z in ((.012, .034), (.034, .0315), (.050, .0265), (.056, .010), (.050, -.006), (.018, -.014))], .0008, 5, wear=0)
    F.tube('steel', bez([(0, -.004, -.030), (0, -.020, -.050), (.004, -.012, -.075)], 10), .0050, 10); F.toggle(0, -.012, -.030, 1)


def cap(K):
    """the first officer's cap on his empty seat: he is back in a minute. y: where its peak points"""
    ring = [2 * math.pi * i / 44 for i in range(44)]; row = lambda z, a, b, y, up: [(a * math.sin(t), y + b * math.cos(t), z + up * math.cos(t)) for t in ring]
    K.loft('suit', [row(z, a, b, 0, 0) for z, a, b in ((.000, .0925, .1080), (.002, .0945, .1100), (.036, .0950, .1105), (.038, .0930, .1085))], True, wear=0); tint(K, (.012, .013, .019))
    K.loft('paper', [row(z, a, b, y, u) for z, a, b, y, u in ((.037, .0930, .1085, 0, 0), (.046, .1080, .1240, .004, .004), (.058, .1270, .1420, .008, .010), (.066, .1310, .1460, .010, .013), (.073, .1250, .1400, .010, .014), (.076, .0900, .1020, .010, .010), (.0745, .0400, .0460, .010, .004), (.0740, .0001, .0001, .010, 0))], True, wear=0); tint(K, (.620, .630, .650))
    K.tube('suit', [(.1312 * math.sin(t), .010 + .1462 * math.cos(t), .0665 + .013 * math.cos(t)) for t in np.linspace(0, 2 * math.pi, 45)], .0018, 6, wear=0); tint(K, (.012, .013, .019))
    peak = [[((.0945 + .046 * w * (1 - .10 * abs(u)) * math.cos(u * 1.05) ** .5) * math.sin(u * 1.12), (.1100 + .046 * w * math.cos(u * 1.05) ** .5) * math.cos(u * 1.12), .006 - .022 * w ** 1.4 - .010 * (1 - math.cos(u * 1.12)) * w) for u in np.linspace(-1, 1, 25)] for w in np.linspace(0, 1, 7)]
    K.loft('edge', peak, sheet='up', wear=0); tint(K, (.010, .010, .012)); K.tube('alloy', [(x * 1.008, y + .001, z + .010) for x, y, z in peak[0]], .0022, 7, wear=0); tint(K, GOLD)
    B = K.on((0, .1130, .034), (-1, 0, 0), (0, .10, 1)); B.lathe('alloy', (0, 0, 0), [(.0140, 0), (.0135, .0016), (.0100, .0026), (0, .0030)], 22, wear=0); tint(B, GOLD)
    for q in (-1, 1): B.box('alloy', (q * .0190, -.0010, .0010), (.0200, .0070, .0016), .0006, (0, 0, q * .20), wear=0); tint(B, GOLD)


def dress(M, c):
    if c.compass: compass(M, c)
    if c.wipers: wipers(M, c)
    if c.visors: visors(M, c)
    if c.left is not None: hood(M, c)
    if c.fan: fan(M, c)
    if c.crew['cloth'] == 'shirt': cap(M.frame((c.cx - .015, -.050, -.6400), (R(4), 0, R(148))))
