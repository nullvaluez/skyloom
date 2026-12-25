"""Skyloom Runway: the pavement-marking numerals as a real font file.
First-party outlines, no dependencies (writes the TrueType tables by hand).
  python build-runway-font.py SkyloomRunway.ttf          (stroke 84, for sizes a pilot reads from afar)
  python build-runway-font.py SkyloomRunway-Bold.ttf 122  (for text sizes, beside the bold words)
Grid: cap height 700, body 300 wide, stroke 84 or 122, tabular advance 366 (UPM 1000).
A glyph is a set of centre-line paths, each stroked to one contour (two for a closed path), and of plain
polygons where strokes would meet at an angle: these figures stand 350 pixels high on a wide screen, so no
end of a stroke may stick out of another. TrueType fills non-zero, so overlaps need no booleans."""
import math, struct, sys

S = int(sys.argv[2]) if len(sys.argv) > 2 else 84; H = S / 2; W = 300; CAP = 700; ADV = 366; R = 88
L, RR, B, T = H, W - H, H, CAP - H

def arc(cx, cy, r, a0, a1, n=8):
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)),
             cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]

def rrect(x0, y0, x1, y1, r=R):
    r = min(r, (x1 - x0) / 2 - 1, (y1 - y0) / 2 - 1)
    return arc(x1 - r, y1 - r, r, 0, 90) + arc(x0 + r, y1 - r, r, 90, 180) + arc(x0 + r, y0 + r, r, 180, 270) + arc(x1 - r, y0 + r, r, 270, 360)

def slant(x0, y0, x1, y1, wide):
    """A diagonal between two heights with level ends; `wide` is what a level cut through it measures."""
    return [(x0, y0), (x0 + wide, y0), (x1 + wide, y1), (x1, y1)]

M = 372
DOT = S + 58 # what a point or a colon takes
X4, Y4, D4 = (236, 118, 106) if S > 100 else (238, 146, 94)  # the four: its stem, its bar, its thin side; a bold one has no room for more
TILT = S * 1.13 # a level cut through a diagonal, for the same weight to the eye
G = {
 '0': [('c', rrect(L, B, RR, T))],
 '1': [('p', [(186 - H, 0), (186 - H, 700 - S * 1.22), (44, 700 - S * 1.22 - 96), (44, 700 - 118), (186 - H + 10, 700), (186 + H, 700), (186 + H, 0)])],
 '2': [('o', [(L, 512)] + arc(L + R, T - R, R, 180, 90) + arc(RR - R, T - R, R, 90, 0) + [(RR, 470)]), ('p', [(0, S - 1), (TILT + 6, S - 1), (W, 470), (W - S, 470)]), ('p', [(0, 0), (W, 0), (W, S), (0, S)])],
 '3': [('o', [(L, 540)] + arc(L + R, T - R, R, 180, 90) + arc(RR - R, T - R, R, 90, 0) + arc(RR - 74, M + 74, 74, 0, -90) + [(96, M)]),
       ('o', [(96, M)] + arc(RR - R, M - R, R, 90, 0) + arc(RR - R, B + R, R, 0, -90) + arc(L + R, B + R, R, 270, 180) + [(L, 160)])],
 '4': [('p', [(X4 - H, 0), (X4 + H, 0), (X4 + H, 700), (X4 - H, 700)]), ('p', slant(-6, Y4, X4 + H - 1.02 * D4, 700, D4)), ('p', [(-6, Y4), (W + 20, Y4), (W + 20, Y4 + .88 * S), (-6, Y4 + .88 * S)])],
 '5': [('o', [(W - 10, T), (L, T), (L, 420)] + arc(RR - R, 420 - R, R, 90, 0) + arc(RR - R, B + R, R, 0, -90) + arc(L + R, B + R, R, 270, 180) + [(L, 160)])],
 '6': [('c', rrect(L, B, RR, 420)), ('o', [(RR, 540)] + arc(RR - R, T - R, R, 0, 90) + arc(L + R, T - R, R, 90, 180) + [(L, 230)])],
 '7': [('p', [(0, 700 - S), (W, 700 - S), (W, 700), (0, 700)]), ('p', slant(66, 0, W - TILT, 700 - S + 1, TILT))],
 '8': [('c', rrect(L, B, RR, M)), ('c', rrect(L + 6, M, RR - 6, T))],
 '9': [('c', rrect(L, 280, RR, T)), ('o', [(L, 160)] + arc(L + R, B + R, R, 180, 270) + arc(RR - R, B + R, R, 270, 360) + [(RR, 470)])],
 'N': [('o', [(L, 0), (L, 700)]), ('o', [(RR, 0), (RR, 700)]), ('o', [(L, 690), (RR, 10)])],
 'E': [('o', [(L, 0), (L, 700)]), ('o', [(L, T), (W, T)]), ('o', [(L, B), (W, B)]), ('o', [(L, 360), (262, 360)])],
 'S': [('o', [(RR, 530)] + arc(RR - R, T - R, R, 0, 90) + arc(L + R, T - R, R, 90, 180) + arc(L + 80, 372 + 80, 80, 180, 225) + arc(RR - 80, 330 - 80, 80, 45, 0) + arc(RR - R, B + R, R, 0, -90) + arc(L + R, B + R, R, 270, 180) + [(L, 170)])],
 'W': [('o', [(44, 700), (128, 6)]), ('o', [(128, 6), (224, 560)]), ('o', [(224, 560), (320, 6)]), ('o', [(320, 6), (404, 700)])],
 'L': [('o', [(L, 700), (L, 0)]), ('o', [(L, B), (W, B)])],
 'C': [('o', [(RR, 520)] + arc(RR - R, T - R, R, 0, 90) + arc(L + R, T - R, R, 90, 180) + arc(L + R, B + R, R, 180, 270) + arc(RR - R, B + R, R, 270, 360) + [(RR, 180)])],
 'R': [('o', [(L, 0), (L, 700)]), ('o', [(L, T)] + arc(RR - R, T - R, R, 90, 0) + arc(RR - R, 330 + R, R, 0, -90) + [(L, 330)]), ('o', [(150, 330), (RR + 2, 0)])],
 '.': [('o', [(DOT / 2, 0), (DOT / 2, S)])], ',': [('p', [(DOT / 2 - H, S), (DOT / 2 + H, S), (DOT / 2 + H * .4, -.95 * S), (DOT / 2 - H * .8, -.95 * S)])], ':': [('o', [(DOT / 2, 120), (DOT / 2, 120 + S)]), ('o', [(DOT / 2, 440), (DOT / 2, 440 + S)])],
 '/': [('o', [(24, -40), (230, 740)])], '-': [('o', [(30, 350), (250, 350)])], '\u2212': [('o', [(30, 350), (270, 350)])], '+': [('o', [(20, 350), (280, 350)]), ('o', [(150, 220), (150, 480)])],
 '\u00b0': [('t', arc(94, 606, 62, 0, 360, 24)[:-1])], ' ': [],
}
WIDTH = {'.': DOT, ',': DOT, ':': DOT, '/': 290, '\u00b0': 210, ' ': 190, 'W': 450, '-': 300, '\u2212': 330, '+': 330}

def stroke(kind, pts):
    if kind == 'p':
        a = sum(pts[i - 1][0] * pts[i][1] - pts[i][0] * pts[i - 1][1] for i in range(len(pts)))
        return [pts if a < 0 else pts[::-1]]
    p = [pts[0]]
    for q in pts[1:]:
        if math.hypot(q[0] - p[-1][0], q[1] - p[-1][1]) > .5: p.append(q)
    closed = kind in 'ct'; h = 30 if kind == 't' else H
    if closed and math.hypot(p[0][0] - p[-1][0], p[0][1] - p[-1][1]) < .5: p.pop()
    n = len(p); left = []; right = []
    for i, (x, y) in enumerate(p):
        a = p[i - 1] if (i or closed) else None; b = p[(i + 1) % n] if (i < n - 1 or closed) else None
        d = []
        for u, v in ((a, (x, y)), ((x, y), b)):
            if u and v:
                l = math.hypot(v[0] - u[0], v[1] - u[1]); d.append(((v[0] - u[0]) / l, (v[1] - u[1]) / l))
        nx = sum(-e[1] for e in d); ny = sum(e[0] for e in d); l = math.hypot(nx, ny) or 1; nx /= l; ny /= l
        m = h / max(.5, nx * -d[0][1] + ny * d[0][0])
        left.append((x + nx * m, y + ny * m)); right.append((x - nx * m, y - ny * m))
    cs = [left, right[::-1]] if closed else [left + right[::-1]]
    if closed:  # outer clockwise, inner counter-clockwise
        area = lambda c: sum(c[i - 1][0] * c[i][1] - c[i][0] * c[i - 1][1] for i in range(len(c))) / 2
        o, i_ = (cs[0], cs[1]) if abs(area(cs[0])) > abs(area(cs[1])) else (cs[1], cs[0])
        return [o if area(o) < 0 else o[::-1], i_ if area(i_) > 0 else i_[::-1]]
    c = cs[0]; a = sum(c[i - 1][0] * c[i][1] - c[i][0] * c[i - 1][1] for i in range(len(c)))
    return [c if a < 0 else c[::-1]]

def build(path):
    names = ['.notdef'] + list(G); glyf = b''; loca = [0]; hmtx = b''; xmaxs = []; mp = mc = 0
    for g in names:
        cs = [] if g == '.notdef' else [[(round(x), round(y)) for x, y in c] for k, pts in G[g] for c in stroke(k, pts)]
        side = 0 if g == ' ' else 33; adv = WIDTH.get(g, ADV)
        if cs:
            cs = [[(x + (side if g not in WIDTH else 0), y) for x, y in c] for c in cs]
            xs = [x for c in cs for x, _ in c]; ys = [y for c in cs for _, y in c]
            d = struct.pack('>hhhhh', len(cs), min(xs), min(ys), max(xs), max(ys)); e = -1
            for c in cs: e += len(c); d += struct.pack('>H', e)
            pts = [q for c in cs for q in c]; d += struct.pack('>H', 0) + b'\x01' * len(pts); px = py = 0; X = Y = b''
            for x, y in pts: X += struct.pack('>h', x - px); Y += struct.pack('>h', y - py); px, py = x, y
            d += X + Y; d += b'\0' * (-len(d) % 4); mp = max(mp, len(pts)); mc = max(mc, len(cs))
            hmtx += struct.pack('>Hh', adv, min(xs)); xmaxs.append(max(xs))
        else: d = b''; hmtx += struct.pack('>Hh', adv, 0)
        glyf += d; loca.append(len(glyf))
    n = len(names); cps = sorted((ord(g), i) for i, g in enumerate(names) if i)
    segs = [(c, c, (i - c) & 0xffff) for c, i in cps] + [(0xffff, 0xffff, 1)]; sc = len(segs); sr = 2 * 2 ** int(math.log2(sc))
    sub = struct.pack('>HHHHHHH', 4, 16 + 8 * sc, 0, sc * 2, sr, int(math.log2(sr / 2)), sc * 2 - sr) + b''.join(struct.pack('>H', s[1]) for s in segs) + b'\0\0' + b''.join(struct.pack('>H', s[0]) for s in segs) + b''.join(struct.pack('>H', s[2]) for s in segs) + b'\0\0' * sc
    fam = 'Skyloom Runway'; recs = [(1, fam), (2, 'Regular'), (3, fam + ' 1'), (4, fam), (5, 'Version 1.0'), (6, 'SkyloomRunway')]
    strs = b''; nr = b''
    for i, s in recs: b = s.encode('utf-16-be'); nr += struct.pack('>HHHHHH', 3, 1, 0x409, i, len(b), len(strs)); strs += b
    t = {
     'OS/2': struct.pack('>HhHHHhhhhhhhhhhh10sIIII4sHHHhhhHHIIhhHHH', 4, ADV, 700 if S > 100 else 400, 5, 0, 650, 600, 0, 75, 650, 600, 0, 350, 50, 300, 0, b'\0' * 10, 1, 0, 0, 0, b'SKYL', 0x40, 32, 0x2212, 800, -200, 0, 900, 200, 1, 0, 500, 700, 0, 32, 1),
     'cmap': struct.pack('>HHHHI', 0, 1, 3, 1, 12) + sub, 'glyf': glyf,
     'head': struct.pack('>IIIIHHqqhhhhHHhhh', 0x10000, 0x10000, 0, 0x5F0F3CF5, 11, 1000, 3800000000, 3800000000, 0, -100, max(xmaxs), 760, 0, 8, 2, 1, 0),
     'hhea': struct.pack('>IhhhHhhhhhhhhhhhH', 0x10000, 800, -200, 0, ADV, 0, 0, max(xmaxs), 1, 0, 0, 0, 0, 0, 0, 0, n), 'hmtx': hmtx,
     'loca': b''.join(struct.pack('>I', o) for o in loca), 'maxp': struct.pack('>IHHHHHHHHHHHHHH', 0x10000, n, mp, mc, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0),
     'name': struct.pack('>HHH', 0, len(recs), 6 + 12 * len(recs)) + nr + strs, 'post': struct.pack('>IIhhIIIII', 0x30000, 0, -75, 50, 1, 0, 0, 0, 0)}
    cks = lambda b: sum(struct.unpack('>%dI' % ((len(b) + 3) // 4), b + b'\0' * (-len(b) % 4))) & 0xffffffff
    k = len(t); e = int(math.log2(k)); off = 12 + 16 * k; head = struct.pack('>IHHHH', 0x10000, k, 16 * 2 ** e, e, 16 * k - 16 * 2 ** e); body = b''; at = 0
    for tag in sorted(t):
        b = t[tag]; head += struct.pack('>4sIII', tag.encode(), cks(b), off + len(body), len(b))
        if tag == 'head': at = off + len(body)
        body += b + b'\0' * (-len(b) % 4)
    f = bytearray(head + body); struct.pack_into('>I', f, at + 8, (0xB1B0AFBA - cks(bytes(f))) & 0xffffffff); open(path, 'wb').write(f); print(path, len(f), 'bytes', n, 'glyphs')
build(sys.argv[1])
