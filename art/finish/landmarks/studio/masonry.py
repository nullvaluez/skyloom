"""Open galleries in Pisa and corbelled terraces in Yucatán."""
from math import cos, sin, pi, tau
from build import paint, polar


def pisa(m):
    ivory = paint("San Giuliano marble", "#eee6d1", "limestone", 3, lit=.21)
    grey = paint("Banded stone", "#8f9289", "limestone", 3, lit=.16)
    shade = paint("Recessed drum", "#b8ae99", "ashlar", 4, lit=.094)
    shutters = paint("Oculus", "#302d28", "plain")
    bronze = paint("Bells", "#857152", "metal", 3, lit=.34)
    n = [90, 36, 14][m.lod]
    m.lathe(grey, [(10.8, -2), (10.8, .16), (9.5, .25), (8.15, .53)], n, top=True)
    # Inclination towards the south. Later courses partly compensate at the top.
    def lean(p):
        x, y, z = p
        return x, y*.9977-.070*z+.000115*z*z, z*.9977+y*(.070-.00023*z)
    m.transform = lean

    def arcade(base, h, r, bays, width, bottom=False):
        rise = r*sin(pi/bays) - width*.72
        spring = base+h-rise-.58
        for i in range(bays):
            a = (i+.5)*tau/bays
            x, y, _ = polar(r, a, 0)
            column = [(width*1.5, base), (width*1.5, base+.25), (width, base+.32),
                      (width*.91, spring-.32), (width*1.55, spring-.14), (width*1.55, spring)]
            m.lathe(ivory, column if m.near else [(width*1.18, base), (width, spring)], 8 if m.near else 4, x, y)
            if m.near:
                m.block(ivory, x, y, spring-.12, width*3.35, width*3.2, .21, a, bottom=False)
                if bottom:
                    b = a + pi/bays
                    m.block(grey, *polar(r-.22, b, base+4.2), .09, .86, .86, b)
                    m.block(ivory, *polar(r-.14, b, base+4.37), .1, .5, .52, b)
            # Barrel intrados, front and back of each archivolt, truly open through the wall.
            b = a + pi/bays
            def at(t, depth, z):
                return polar(r*cos(pi/bays)+depth, b, z, -sin(b)*t, cos(b)*t)
            half = r*sin(pi/bays)
            rim = width*1.42
            sides = 10 if m.near else 4
            inner = [(-half, spring)] + [(-rise*cos(j*pi/sides), spring+rise*sin(j*pi/sides)) for j in range(sides+1)] + [(half, spring)]
            for (u, z), (v, zz) in zip(inner, inner[1:]):
                fr, to = at(u, rim, z), at(v, rim, zz)
                back, end = at(u, -rim, z), at(v, -rim, zz)
                m.face(ivory, fr, to, at(v, rim, base+h), at(u, rim, base+h))
                if m.near:
                    m.face(shade, to, fr, back, end)
                    m.face(shade, end, back, at(u, -rim, base+h), at(v, -rim, base+h))
                    m.face(grey, at(u, rim+.01, z), at(v, rim+.01, zz),
                           at(v, rim+.01, zz+.09), at(u, rim+.01, z+.09))

    for i in range(7):
        m.part = "Blind arcade" if i == 0 else f"Loggia {i}"
        z, h = ((-.6, 11.45) if not i else (10.85+(i-1)*6.12, 6.12))
        r = 7.46 if not i else 5.9
        m.lathe(shade, [(r, z), (r, z+h)], n)
        m.lathe(ivory, [(r, z+h-.48), (7.99, z+h-.32), (8.16, z+h), (8.16, z+h+.11),
                         (r-.04, z+h+.11)], n)
        m.lathe(grey, [(8.04, z+h-.24), (8.12, z+h-.14)], n)
        if not m.far:
            arcade(z, h, 7.6, 30 if i else 15, .22 if i else .35, not i)
            if m.near:
                for j in range(1, 5 if i else 10):
                    m.lathe(grey, [(r+.025, z+j), (r+.025, z+j+.11)], n)
                for j in range(4):
                    a = j*pi/2 + i*.24
                    m.block(shutters, *polar(r+.012, a, z+1), .08, .68, 1.53, a)
        else:
            m.lathe(ivory, [(7.65, z), (7.65, z+h-.3)], n)
    m.part = "Open belfry"
    m.lathe(ivory, [(8, 47.6), (8, 48.25), (4.3, 48.25)], n)
    m.lathe(shade, [(4.3, 48.25), (4.3, 55.7)], n)
    if not m.far:
        arcade(48.26, 7.5, 5.53, 12, .33)
        for j in range(7):
            x, y, _ = polar(4.98, (j*2 if j < 6 else 11)*pi/6, 0)
            m.lathe(bronze, [(.74, 51.5), (.65, 51.65), (.49, 52), (.39, 52.77), (.06, 52.91)], 10, x, y, top=True)
            if m.near:
                a = (j*2 if j < 6 else 11)*pi/6
                m.block(shutters, x, y, 52.83, .32, 3.09, .26, a)
                m.lathe(bronze, [(.1, 51.19), (.16, 51.33), (.09, 51.61)], 8, x, y)
    m.lathe(ivory, [(6.02, 55.4), (6.27, 55.74), (6.27, 56.24), (5.98, 56.24), (5.98, 55.95)], n, top=True)
    if m.near:
        for j in range(36):
            m.block(ivory, *polar(6.1, j*pi/18, 56.24), .31, .49, .48, j*pi/18)


def castillo(m):
    stone = [paint("Weathered limestone " + str(i), c, "ashlar", 3.15, lit=.09)
             for i, c in enumerate(["#b5a585", "#c9b99b", "#b9ae99", "#af9e82"])]
    edge = paint("Coping", "#d5c3a3", "limestone", 3.2, lit=.14)
    black = paint("Deep reveals", "#413729", "ashlar", 2.3)
    def square(r, h):
        cut = min(1.24, r*.061)
        return [(x*cos(a)-y*sin(a), x*sin(a)+y*cos(a), h)
                for a in [0, pi/2, pi, 1.5*pi] for x, y in [(r-cut, -r), (r, -r+cut)]]
    m.part = "Nine battered terraces"
    for j in range(9):
        z, r = j*2.67, 27.6-2.14*j
        m.strip(stone[(j*3) % 4], square(r, z if j else -1.8), square(r-.68, z+2.31))
        m.strip(edge, square(r-.68, z+2.31), square(r-.58, z+2.67))
        m.strip(stone[1], square(r-.58, z+2.67), square(r-2.14, z+2.67))
        if m.near:
            for a in [0, pi/2, pi, 1.5*pi]:
                for sign in [-1, 1]:
                    # Shallow framed panels on the sloping walls beside the stairs.
                    for f in range(2):
                        def wall(t, h):
                            p = sign*(4.3+(r-5.9)*(f+t)*.5)
                            d = r-.68*h/2.31+.047
                            return (d*cos(a)-p*sin(a), d*sin(a)+p*cos(a), z+h)
                        pts = [wall(.04, .51), wall(.96, .51), wall(.96, 1.99), wall(.04, 1.99)]
                        m.face(stone[3], *(pts if sign == 1 else reversed(pts)))
                        for p, q in zip(pts, pts[1:]+pts[:1]):
                            m.rod(edge, p, q, .076, n=4)
    m.face(stone[1], *square(8.34, 24.03))
    for j in range(4):
        m.part = f"Stair and balustrades {j+1}"
        a = j*pi/2
        def pt(r, t, z):
            return (r*cos(a)-t*sin(a), r*sin(a)+t*cos(a), z)
        count = [91, 18, 1][m.lod]
        landing = 10.17
        d = (36.06-landing)/count
        for i in range(count):
            z = 24.03*(i+1)/count
            r = 36.06-i*d
            if m.near:
                m.face(stone[i % 4], pt(r,-3,z-24.03/count), pt(r,3,z-24.03/count), pt(r,3,z), pt(r,-3,z))
                m.face(edge, pt(r,-3,z), pt(r,3,z), pt(r-d,3,z), pt(r-d,-3,z))
            else:
                m.face(stone[1], pt(r,-3,z-24.03/count), pt(r,3,z-24.03/count), pt(r-d,3,z), pt(r-d,-3,z))
        for sign in (-1, 1):
            v = 3.53*sign
            for t in [v+.59, v-.59]:
                pts = [pt(36.1,t,-.65), pt(36.1,t,.79), pt(landing,t,24.66), pt(landing,t,0)]
                m.face(stone[0], *(pts if t < v else reversed(pts)))
            m.face(edge, pt(36.1,v-.59,.79), pt(36.1,v+.59,.79), pt(landing,v+.59,24.66), pt(landing,v-.59,24.66))
            m.block(stone[1], *pt(landing-.22,v,23.76), .45,1.18,.9,a)
            m.block(stone[2], *pt(36,v,-.27), 1.2,1.2,1.1,a)
            if j == 1 and m.near:
                m.block(stone[0], *pt(36.95,v,.04), 1.9,1.32,.52,a)
                m.block(edge, *pt(36.86,v,.78), 1.68,1.22,.59,a)
                for s in [-1,1]:
                    m.block(black, *pt(36.51,v+s*.605,.92), .31,.18,.25,a)
                    m.block(edge, *pt(37.51,v+s*.44,.4), .2,.21,.42,a)
    m.part = "Summit sanctuary"
    for h, w, d, z, mat in [(.42,14.3,10.8,24,edge), (4.58,13.6,10.1,24.42,stone[1]),
                            (.44,14.31,10.8,28.25,edge), (.95,13.83,10.3,28.69,stone[0]),
                            (.36,14.4,10.9,29.64,edge)]:
        m.block(mat,0,0,z,w,d,h,bottom=False)
    for j in range(4):
        a, r = j*pi/2, 5.08 if j % 2 else 6.83
        m.block(black, *polar(r,a,24.39), .14, 6.4 if j == 1 else 2.4, 3.8, a)
    if not m.far:
        for x in [-1.15, 1.15]:
            m.lathe(stone[0], [(.44,24.4),(.34,24.8),(.32,27.7),(.53,28.31)], 10, x, 5.12)
        for x in range(-6, 7):
            m.block(stone[x % 4],x,5.27,28.8,.73,.32,.73)
