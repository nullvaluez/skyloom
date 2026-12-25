"""Sculpted buildings. Dimensions, observations and sources in the accompanying notes."""
from math import cos, sin, tau, pi
from build import paint, polar


def prayer(m):
    marble = paint("Han white marble", "#e1dfd6", "ashlar", 6, lit=.095)
    jade = paint("Painted brackets", "#21656b", "plain", 4, lit=.19)
    blue = paint("Cobalt glazed tile", "#23447c", "metal", 4, metal=.15, crown=.17)
    rib = paint("Glazed rolls", "#3b6295", "metal", 3, metal=.23, crown=.21)
    gold = paint("Gilt", "#f3b23c", "metal", 3, metal=.32, lit=.65)
    wood = paint("Cinnabar lacquer", "#be3220", "metal", 5, metal=.06, lit=.32)
    deep = paint("Recessed door", "#591e20", "plain", 3, lit=.12)
    n = [96, 48, 20][m.lod]
    for j in range(3):
        m.part = f"Marble stair {j+1}"
        r, z = 33 - j*5.4, j*1.95
        m.lathe(marble, [(r, z if j else -2), (r-.15, z+1.72), (r+.13, z+1.95),
                         (r-5.45 if j < 2 else 11, z+1.95)], n)
        if m.far:
            continue
        for i in range(8):
            a = i * pi/4
            for s in range(9 if m.near else 3):
                t = (s+1) / (9 if m.near else 3)
                radius = r+2.9-t*3.25
                m.block(marble, *polar(radius, a, z-.04), 1.45 if not m.near else .61, 4.3, t*1.95+.04, a, bottom=False)
            for side in (-1, 1):
                def post(rr, zz):
                    return polar(rr, a, zz, -side*2.1*sin(a), side*2.1*cos(a))
                m.rod(marble, post(r+3, z+.35), post(r-.4, z+2.46), .33, n=4)
            arc = pi/4 - 5/r
            for h, thick in ([(2.19, .21), (2.93, .105)] if m.near else [(2.85, .18)]):
                rail = [polar(r-.25, a+2.5/r+arc*k/6, z+h) for k in range(7)]
                for p, q in zip(rail, rail[1:]):
                    m.rod(marble, p, q, thick, n=4)
            if m.near:
                for k in range(8):
                    x, y, _ = polar(r-.25, a+2.5/r+arc*k/7, 0)
                    m.lathe(marble, [(.14, z+1.95), (.14, z+3.06), (.20, z+3.12), (.1, z+3.3)], 5, x, y, top=True)

    m.part = "Outer columns and screens"
    m.lathe(deep, [(11.95, 5.8), (11.95, 13.6)], n)
    if not m.far:
        for i in range(24):
            a = i * pi/12
            x, y, _ = polar(12.1, a, 0)
            m.lathe(wood, [(.36, 6), (.31, 13.8)], 10 if m.near else 5, x, y)
            if m.near:
                m.lathe(marble, [(.55, 5.85), (.55, 6.13), (.38, 6.39)], 10, x, y)
                for t in range(4):
                    b = a+(t+.5)*pi/48
                    m.block(wood, *polar(11.97, b, 6.2), .09, .65, 5.8, b)
                    m.block(gold, *polar(12.03, b, 9.75), .05, .59, .06, b)

    for i, (z, outer, neck, top) in enumerate([(13.25, 16.05, 10, 18.6), (20, 13.65, 7.6, 25.4), (26.85, 11.1, .81, 36.35)]):
        m.part = f"Glazed umbrella {i+1}"
        m.lathe(jade, [(outer-4.1, z-2.05), (outer-4.1, z-.54), (outer-.1, z)], n)
        m.lathe(gold, [(outer-.1, z), (outer, z+.16)], n)
        steps = [8, 4, 2][m.lod]
        profile = [(outer-(outer-neck)*t/steps, z+.16+(top-z-.16)*(.32*t/steps+.68*(t/steps)**2)) for t in range(steps+1)]
        m.lathe(blue, profile, n, top=True)
        if not m.far:
            for r, h in [(outer-4, z-1.5), (outer-3.87, z-.66)]:
                m.lathe(gold, [(r, h), (r, h+.13)], n)
        if m.near:
            for k in range(96):
                a = k*tau/96
                for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
                    w = .041
                    m.face(rib, polar(r0, a-w/r0, z0+.035), polar(r0, a+w/r0, z0+.035),
                           polar(r1, a+w/r1, z1+.035), polar(r1, a-w/r1, z1+.035))
                if k % 2 == 0:
                    m.block(wood, *polar(outer-3.76, a, z-1.52), .69, .36, .84, a)
                    m.block(jade, *polar(outer-3.59, a, z-1.18), .92, .92, .29, a)
                    m.block(gold, *polar(outer-3.32, a, z-.88), .68, .42, .22, a)
        if i == 0 and not m.far:
            m.block(blue, 0, -12.67, 10.8, 1.41, .28, 2.75)
            for y in [11.35, 12.12, 12.89]:
                m.block(gold, 0, -12.85, y, .46, .1, .42)
    m.lathe(gold, [(1, 36), (1.04, 36.55), (.52, 36.9), (.68, 37.45), (.12, 38.2)], [24, 12, 6][m.lod], top=True)


def cathedral(m):
    white = paint("Ivory concrete", "#eeeae1", "concrete", 6, lit=.38)
    glass = [paint("Cathedral glass " + str(i), c, "metal", 4, metal=.52, crown=.26) for i, c in
             enumerate(["#52919e", "#366985", "#396e9d", "#7db0b1", "#6c98a3"])]
    frame = paint("Patinated framing", "#38535a", "metal", 4, lit=.15)
    bronze = paint("Cross", "#897048", "metal", 3, lit=.75)
    water = paint("Reflecting pool", "#336874", "metal", 32, metal=.57, crown=.06)
    m.part = "Circular reflecting basin"
    sides = [80, 48, 16][m.lod]
    m.lathe(white, [(35, -2.5), (35, .56), (34.55, .56), (34.55, .41)], sides)
    m.lathe(water, [(34.55, .41), (28, .41)], sides)
    m.lathe(white, [(28.8, -.8), (28.8, .98), (27.6, .98)], sides)
    m.part = "Stained glass nave"
    rows = [18, 9, 4][m.lod]
    def radius(z):
        return 8.5 + .034*(z-24)**2
    for i in range(16):
        a = i*pi/8
        for j in range(rows):
            z, top = .76+j*23.2/rows, .76+(j+1)*23.2/rows
            cols = [6, 3, 1][m.lod]
            for k in range(cols):
                b, c = a+pi/8*k/cols, a+pi/8*(k+1)/cols
                p, q = polar(radius(z), b, z), polar(radius(z), c, z)
                r, s = polar(radius(top), c, top), polar(radius(top), b, top)
                m.face(glass[(i+j//3+k//2) % 5], p, q, r, s)
                if m.near:
                    m.rod(frame, p, s, .055, n=4)
                    if j % 2 == 0:
                        m.rod(frame, p, q, .058, n=4)
    m.part = "Sixteen swept piers"
    count = [32, 15, 6][m.lod]
    for i in range(16):
        a = i*pi/8
        profile = []
        for j in range(count+1):
            t = j/count
            z = 33*t
            r = radius(z) + (7.5*max(0, (z-20)/13)**1.5)
            w = .58*(1-t**9)+.06
            d = .64+4*sin(pi*t)**1.7
            profile.append([polar(r+u, a, z, -v*sin(a), v*cos(a))
                            for u, v in ((-.31, -w), (d, -w*.36), (d, w*.36), (-.31, w))])
        m.loft(white, profile, top=True)
    m.part = "Lantern"
    m.lathe(white, [(8.45, 23.7), (8.45, 25), (3, 26.3), (1, 26.8)], sides, top=True)
    m.block(bronze, 0, 0, 26.75, .47, .47, 10.2)
    m.block(bronze, 0, 0, 33.9, 5.15, .45, .45)


MODELS = {"prayer-hall": prayer, "brasilia-cathedral": cathedral}
