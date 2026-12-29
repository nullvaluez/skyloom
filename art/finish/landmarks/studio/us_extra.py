"""San Antonio and Los Angeles. Local +Y is north before the site rotation."""
from math import cos, sin, pi, tau

from build import coated as paint, polar, ring
from us_towers import rim


def americas(m):
    concrete = paint("Fluted concrete", "#cdbfa9", "concrete", 8)
    stone = paint("Precast fins", "#e0d6c6", "concrete", 7)
    satin = paint("Champagne aluminium", "#b4afa1", "metal", 5, metal=.65, rough=1.4)
    frame = paint("Mullions", "#c2c3ba", "metal", 5, metal=.52)
    steel = paint("Dark anodised rails", "#444648", "metal", 4, metal=.58)
    shadow = paint("Recessed machinery", "#373736", "louvres", 5)
    pane = paint("Dining glass", "#415775", "metal", 8, metal=.77, rough=.68, glow=.12, group=2)
    lounge = paint("Gallery glass", "#876e55", "panes", 5, glow=.79, group=2)
    lit = paint("Shaded tables", "#817665", "metal", 7, metal=.55, rough=.72, glow=.46, group=2)
    edge = paint("Light under eaves", "#ffe4b1", "lampglass", 4, glow=.58, group=2)
    roof = paint("Flat roof", "#989998", "roof_membrane", 6)
    red = paint("Aviation red", "#c83f32", "metal", 5, metal=.28, rough=1.6)
    white = paint("Aviation white", "#ebe8e1", "metal", 5, metal=.28, rough=1.6)
    n = (96, 48, 16)[m.lod]

    m.part = "Hemisfair pavilion and theatre"
    m.lathe(concrete, [(24.2, -1), (24.2, .6)], n, top=True)
    m.lathe(lounge, [(22.8, .55), (22.8, 5.8)], n)
    m.lathe(roof, [(23.9, 5.8), (23.9, 6.2)], n, bottom=True, top=True)
    m.lathe(satin, [(13.9, 6.18), (13.9, 8.6), (11.6, 10)], n, top=True)
    m.lathe(stone, [(8.75, -1), (8.75, 7.4)], n//2, -5.8, 21.4, top=True)
    if not m.far:
        rim(m, satin, 24, 5.56, .88, n)
        rim(m, frame, 8.84, 6.8, .82, n//2, -5.8, 21.4)
        for i in range(36):
            a = tau*i/36
            if abs(a-1.84) < .36:
                continue
            m.block(stone, *polar(22.8, a, .5), .82, .56, 5.3, a)
            if m.near:
                b = a+pi/36
                m.block(frame, *polar(22.78, b, .5), .16, .09, 5.3, b)
                if i % 6 == 0:
                    m.block(satin, *polar(23.71, b, 3.84), 2.74, 3.45, .33, b)
                    for s in (-1, 1):
                        m.rod(steel, polar(22.76,b+.055*s,5.37), polar(24.92,b+.055*s,4.12), .048, n=4)
        for z in (2.9, 4.45):
            rim(m, steel, 22.87, z, .14, n)

    m.part = "Slipformed shaft and three lift wells"
    # Each well replaces a recessed bay between two projecting fins.
    sides = 15
    for i in range(sides):
        a = tau*i/sides+.18
        well = i % 5 == 0
        r = 5.08 if well else 6.02
        arc = [(6.86, -.5), (6.86, -.33), (r, -.33), (r, .33), (6.86, .33), (6.86, .5)]
        for j, ((r0, u), (r1, v)) in enumerate(zip(arc, arc[1:])):
            p, q = polar(r0, a+u*tau/sides, 9.8), polar(r1, a+v*tau/sides, 9.8)
            mat = (shadow if well else concrete) if j == 2 else stone
            m.face(mat, p, q, (*q[:2], 167), (*p[:2], 167))
        if not well or m.far:
            continue
        for s in (-1, 1):
            m.block(steel, *polar(5.87, a+s*.131, 10), .31, .09, 156.4, a)
            if m.near:
                m.rod(frame, polar(5.42, a+s*.104, 10), polar(5.42, a+s*.104, 166.5), .032, n=4)
        z = (42, 89, 138)[i//5]
        m.block(frame, *polar(5.92, a, z), 1.53, 1.57, 3.1, a)
        m.block(pane, *polar(6.69, a, z+.72), .07, 1.28, 1.73, a)
        if m.near:
            for t in range(14, 165, 6):
                m.block(steel, *polar(5.28, a, t), .41, 1.54, .09, a)

    m.part = "Revolving restaurant and radial soffit"
    m.lathe(satin, [(6.74, 166.36), (14.82, 166.36), (15.09, 168.58)], n)
    bottom, top = ring(15.09, 168.58, n), ring(15.71, 173.45, n)
    for i in range(n):
        mat = lit if int(48*i/n)%13 in (3, 6, 7) else pane
        m.face(mat, bottom[i-1], bottom[i], top[i], top[i-1])
    m.lathe(satin, [(15.71, 173.45), (16.04, 176.05)], n, top=True)
    if not m.far:
        rim(m, frame, 15.46, 170.98, .084, n)
        rim(m, steel, 16.15, 175.92, .26, n, width=.31)
        for i in range(48):
            a = tau*i/48
            m.rod(frame, polar(15.12, a, 168.55), polar(15.75, a, 173.5), .078, n=4)
            if m.near:
                for b in (a, a+pi/48):
                    m.block(frame, *polar(11.24, b, 166.12), 7.1, .11, .28, b)
                    for r, z in ((14.84, 166.38), (15.73, 173.45)):
                        m.rod(steel, polar(r, b, z), polar(r+.28, b, z+2.26), .044, n=4)
        if m.near:
            rim(m, frame, 7.94, 166.05, .36, n)
            rim(m, steel, 14.9, 166.1, .36, n)
            rim(m, steel, 13.53, 165.96, .17, n, width=.31)
            rim(m, satin, 9.73, 166.01, .15, n, width=.18)

    m.part = "Open observation walk"
    m.lathe(lounge, [(13.92, 176), (13.92, 179.94)], n)
    m.lathe(pane, [(16.12, 176.12), (16.23, 177.02)], n)
    m.lathe(steel, [(13.86, 179.91), (16.95, 179.91)], n)
    m.lathe(frame, [(16.95, 179.91), (16.95, 180.48), (16.6, 180.64)], n, top=True)
    if not m.far:
        rim(m, frame, 16.22, 176.01, .18, n, width=.4)
        rim(m, frame, 16.27, 177, .085, n)
        rim(m, edge, 16.68, 179.75, .14, n, width=.65)
        rim(m, steel, 16.91, 180.47, .12, n, width=.42)
        for i in range(24):
            a = tau*i/24
            m.rod(satin, polar(16.06, a, 176), polar(16.6, a, 180), .113, n=5)
            if m.near:
                for b in (a+tau/48, a+tau/96, a+3*tau/96):
                    m.rod(frame, polar(16.22, b, 177), polar(16.61, b, 180), .035, n=4)
                m.rod(edge, polar(14.22,a,179.79), polar(15.93,a,179.79), .057, n=4)
        if m.near:
            for z in (177.61, 178.23, 178.85, 179.47):
                rim(m, steel, 16.24+.13*(z-177), z, .042, n, width=.04)
            rim(m, steel, 16.58, 181.21, .12, n)
            for p in ring(16.51, 180.63, 72):
                m.rod(frame, p, (*p[:2], 181.25), .043, n=4)

    m.part = "Roof plant and broadcast antenna"
    k = n//2
    m.lathe(shadow, [(8.26, 180.6), (8.26, 184.1)], k)
    m.lathe(roof, [(8.4, 184.1), (8.4, 184.53)], k, top=True)
    m.lathe(satin, [(4.28, 184.48), (4.28, 189.18), (3.9, 189.59)], k, top=True)
    if not m.far:
        for i in range(12):
            a = tau*i/12
            m.block(roof, *polar(10.2, a, 180.6), 2.16, 2.83, 1.48, a)
            if m.near:
                x, y, _ = polar(10.2, a, 0)
                m.lathe(shadow, [(.77, 182.06), (.77, 182.19)], 12, x, y, top=True)
                m.lathe(satin, [(.23, 182.17), (.23, 182.26)], 8, x, y, top=True)
                for j in range(4):
                    b = j*pi/4
                    m.rod(frame, polar(.72,b,182.22,x,y), polar(.72,b+pi,182.22,x,y), .036, n=4)
        for a in (0, 2.15, 4.32):
            m.rod(frame, polar(3.72, a, 189.5), polar(3.72, a, 194.7), .08, .04)
            m.rod(steel, polar(7.65, a, 184.49), polar(.66, a, 195.3), .036, n=4)
    for i in range(7):
        mat = red if i % 2 == 0 else white
        z = 189.54+5.58*i
        r = .68 if i < 3 else .37
        m.lathe(mat, [(r, z), (r, z+5.58)], (12, 8, 5)[m.lod], top=i in (2, 6))
        if m.near and i >= 2:
            for dz in (.8, 3.5):
                m.rod(mat, (0, 0, z+dz), (-1.58, 0, z+dz), .09)
                m.rod(mat, (-1.58, 0, z+dz-.56), (-1.58, 0, z+dz+.56), .091)
            for a in (0, tau/3, 2*tau/3):
                m.rod(mat, polar(.56, a, z), polar(.56, a, z+5.58), .065, n=4)


def city_hall(m):
    stone = paint("Ivory terra cotta", "#ddd9d0", "limestone", 6)
    trim = paint("Carved surrounds", "#f1ede3", "limestone", 5)
    shade = paint("Recessed masonry", "#b5aca1", "ashlar", 7)
    base = paint("Granite plinth", "#b9b2a9", "ashlar", 7)
    bronze = paint("Dark bronze", "#45403d", "metal", 6, metal=.54, rough=1.25)
    glass = paint("Office sash", "#4e5759", "metal", 6, metal=.54, rough=.98, glow=.08, group=2)
    occupied = paint("Warm office", "#927a60", "panes", 5, glow=.63, group=2)
    gold = paint("Lobby lamps", "#fce0b4", "lampglass", 4, glow=1.12, group=2)
    arcade = paint("In shadow", "#423d38", "plain", 6)
    tile = paint("Mission clay", "#b7684d", "brickwork", 4)
    ridge = paint("Tile hip", "#c68058", "plain", 5)
    roof = paint("Service roofs", "#aca69d", "roof_gravel", 5)
    duct = paint("Galvanised steel", "#949595", "metal", 6, metal=.43, rough=1.8)

    # Work in a facade's tangent and outward normal. Zero faces Main Street.
    def point(i, r, u, z):
        c, s = ((1, 0), (0, 1), (-1, 0), (0, -1))[i]
        return (c*r-s*u, s*r+c*u, z)

    def pier(mat, i, r, u, z, w, d, h):
        m.block(mat, *point(i, r, u, z), d, w, h, i*pi/2)

    def panel(mat, i, r, u, z, w, h):
        m.face(mat, *(point(i, r, u+x, z+t) for x, t in
                      ((-w/2, 0), (w/2, 0), (w/2, h), (-w/2, h))))

    def bays(i, r, mid, spacing, columns, z, rows, storey, width=1.31):
        for j in range(columns):
            u = mid+(j-(columns-1)/2)*spacing
            if m.far:
                panel(glass, i, r+.08, u, z, width*.72, rows*storey-.9)
                continue
            for k in range(rows):
                h = z+k*storey
                active = (j*37+k*13+i*7+int(mid)) % 17 in (2, 3, 9, 13)
                panel(occupied if active else glass, i, r+.09, u, h, width, storey*.62)
                if m.near:
                    panel(shade, i, r+.13, u, h-.16, width+.22, .16)
                    panel(trim, i, r+.13, u, h+storey*.32, width, .077)

    def arch(i, r, u, z, w, h):
        points = [point(i, r, u-w/2, z), point(i, r, u+w/2, z)]
        n = 10 if m.near else 5
        for k in range(n+1):
            a = pi*k/n
            points.append(point(i, r, u+w*cos(a)/2, z+h-w/2+w*sin(a)/2))
        m.face(arcade, *points)
        if m.near:
            for side in (-1, 1):
                pier(trim, i, r+.13, u+side*w*.5, z, .27, .36, h-w/2)
                pier(trim, i, r+.13, u+side*w*.5, z+h-w/2-.25, .55, .53, .29)
            for p, q in zip(points[2:], points[3:]):
                m.rod(trim, p, q, .2, n=4)
            panel(glass, i, r+.05, u, z, w*.76, h-w/2-.29)
            panel(gold, i, r+.08, u, z+h-w/2-.8, w*.68, .35)

    m.part = "Civic block and open courts"
    m.block(base, 0, 0, -7, 76.9, 131.6, 13, bottom=False)
    for s in (-1, 1):
        m.block(stone, s*30, 0, 5.9, 16.55, 131, 13.9, bottom=False)
        m.block(stone, 0, s*57.6, 5.9, 43.45, 15.96, 13.9, bottom=False)
        m.block(stone, 0, s*17.25, 5.91, 44.5, 10.1, 13.85, bottom=False)
    m.block(stone, 16, 0, 5.98, 12.8, 25, 13.74, bottom=False)
    for i in range(4):
        edge, length = (38.275, 131) if i%2 == 0 else (65.58, 76.6)
        for z, d, h in ((5.93, .65, .51), (15.8, .8, .51), (19.58, 1, .72)):
            pier(trim, i, edge, 0, z, length, d, h)
        for side in (-1, 1):
            side_count = 13 if i%2 == 0 else 8
            mid = side*(41.2 if i%2 == 0 else 23)
            bays(i, edge, mid, 3.46, side_count, 7.46, 2, 4.15, 1.77)
            if not m.far:
                bays(i, edge, mid, 3.46, side_count, 16.71, 1, 2.91)
                for j in range(side_count+1):
                    pier(stone, i, edge+.12, mid+(j-side_count/2)*3.46, 6.32, .69, .51, 9.47)
        if i != 2:
            for j in range(-2, 3):
                arch(i, edge+.14, j*3.45, 6.45, 2.56, 8.69)
            bays(i, edge, 0, 3.45, 5, 16.82, 1, 2.7)
    if not m.far:
        for s in (-1, 1):
            for i in (0, 2):
                bays(i, -21.725, 36*s, 2.96, 8, 7.5, 3, 3.83)
            for i in (1, 3):
                bays(i, -49.62, 16*s, 2.7, 4, 7.5, 3, 3.83)

    m.part = "Spring Street loggia and stair"
    m.block(stone, -38.84, 0, 3.9, 5, 34.85, 16.78)
    m.block(trim, -39.1, 0, 20.56, 5.55, 35.4, .72)
    for side in (-1, 1):
        m.block(trim, -39.89, side*15, 4.1, 5, 4.95, 17.65)
        m.block(base, -48.42, side*13.65, -.6, 14.21, 1.94, 8.53)
    for j in range(-2, 3):
        arch(2, 41.43, 4.69*j, 7.36, 4.02, 9.47)
        if m.near:
            for u in (-1.32, -.44, .44, 1.32):
                pier(bronze, 2, 41.62, 4.69*j+u, 7.36, .073, .13, 7.24)
            for z in (10.36, 13.56, 14.43):
                pier(bronze, 2, 41.62, 4.69*j, z, 3.98, .14, .095)
            for t in range(1, 6):
                a = t*pi/6
                m.rod(bronze, point(2,41.61,4.69*j,14.79),
                      point(2,41.61,4.69*j+1.96*cos(a),14.79+1.96*sin(a)), .064, n=4)
    if m.near:
        for i in range(6):
            y = (i-2.5)*4.69
            m.lathe(trim, [(.66,7.28), (.66,7.94), (.47,8.34), (.43,14.07),
                           (.67,14.47), (.67,14.91)], 12, -41.61,y,top=True)
            m.rod(bronze, (-55.28,y,3.53), (-41.59,y,8.34), .065, n=5)
            for k in range(7):
                z = 2.46+.8*k
                m.rod(bronze, (-55.28+2.28*k,y,z), (-55.28+2.28*k,y,z+1.07), .053, n=5)
        for side in (-1, 1):
            panel(arcade, 2, 42.44, 15*side, 16.13, .57, 2.37)
        for i in range(-5,6):
            m.block(trim, -41.63, i*2.37, 19.81, .58, 1.68, .46)
        for s in (-1, 1):
            for j in range(5):
                y = s*(22.3+3.46*j)
                for k in range(4):
                    m.block(bronze,-38.43,y-.64+.425*k,7.46,.17,.069,6.75)
    # The ground rises 2.4 m at the bottom of the steps and 5.6 m at the loggia.
    steps = (30, 10, 2)[m.lod]
    for k in range(steps):
        m.block(base, -55.56+14.24*(k+.5)/steps, 0, -.8, 14.24/steps+.03, 25.4, 3.16+5*(k+1)/steps)

    m.part = "North and south council wings"
    for s in (-1, 1):
        m.block(stone, 0, 32.2*s, 5.95, 19.8, 36, 37.43, bottom=False)
        m.block(trim, 0, 32.2*s, 42.15, 20.87, 36.62, .85)
        m.block(stone, 0, 32.2*s, 43.3, 17.94, 34.5, 2)
        a, b = s*15.1, s*49.84
        low = [(-9.23, min(a,b), 45.22), (9.23, min(a,b), 45.22),
               (9.23, max(a,b), 45.22), (-9.23, max(a,b), 45.22)]
        high = [(0, min(a,b)+6.6, 49.14)]*2+[(0, max(a,b)-6.6, 49.14)]*2
        m.strip(tile, low, high)
        if not m.far:
            m.rod(ridge, high[0], high[2], .16)
            for p, q in zip(low, high):
                m.rod(ridge, p, q, .14)
        for i in (0, 2):
            bays(i, 9.9, s*32.83, 2.84, 11, 8.03, 9, 3.77)
        bays(1 if s == 1 else 3, 50.2, 0, 2.96, 6, 21.5, 5, 4.03)
    m.block(stone, 19.6, 0, 19.68, 15, 20.4, 25.2)
    m.block(trim, 19.6, 0, 43.86, 15.9, 21.3, 1.14)
    bays(0, 27.1, 0, 3.02, 5, 21.37, 5, 4.21)

    m.part = "Setback tower and corner buttresses"
    m.block(stone, 0, 0, 6, 20, 20, 115, bottom=False)
    for i in range(4):
        bottom = 19.68 if i == 2 else 44.9 if i == 0 else 42.96
        pier(stone, i, 12.65, 0, bottom, 20.1, 6, 102-bottom)
        pier(trim, i, 13.06, 0, 98.92, 20.35, 5.9, 1.32)
        if i == 2:
            bays(i, 15.65, 0, 2.94, 5, 21.1, 6, 3.81)
        bays(i, 15.65, 0, 2.94, 5, 45.49, 13, 4.08, 1.48)
        bays(i, 10, 0, 2.94, 5, 102.61, 2, 3.74, 1.37)
        for s in (-1, 1):
            pier(trim, i, 15.42, s*8.57, bottom, 3.08, 1.26, 102.71-bottom)
            pier(trim, i, 13, 9.91*s, 26.5, 1.09, 5.84, 76.25)
        if not m.far:
            for j in range(-2, 4):
                pier(trim, i, 15.85, (j-.5)*2.94, 44.71, .59, .68, 48.93)
            pier(trim, i, 15.79, 0, 93.5, 14.85, .81, .77)
        x, y, _ = point(i, 10.66, 10.66, 0)
        for z, depth, width, h in ((19.61, 3.1, 6.89, 39), (58.6, 2.5, 4, 43.77), (102.3, 2.14, 3.42, 12.8)):
            r = .925 if z > 100 else 1
            m.block(trim, x*r, y*r, z, depth, width, h, i*pi/2+pi/4)

    m.part = "Tom Bradley Room and stepped roof"
    m.block(trim, 0, 0, 109.46, 20.82, 20.82, .93)
    for i in range(4):
        for j in range(-2, 3):
            panel(arcade, i, 10.12, j*2.98, 110.45, 1.88, 8.69)
            panel(glass, i, 10.16, j*2.98, 110.71, 1.16, 8.12)
            panel(bronze, i, 7.76, j*.99, 124.72, .53, 2.07)
        for j in range(6):
            u = (j-2.5)*2.98
            pier(trim, i, 10.07, u, 110.41, .98, 1.15, 8.96)
            if m.near:
                for z in (110.41, 118.78):
                    pier(trim, i, 10.18, u, z, 1.32, 1.46, .58)
    m.block(trim, 0, 0, 119.27, 21.08, 21.08, 1.96)
    m.block(stone, 0, 0, 121.19, 20.26, 20.26, 1.65)
    m.block(stone, 0, 0, 122.78, 15.38, 15.38, 4.9)
    for i in range(9):
        w = 16.42-1.55*i
        z = 127.65+1.12*i
        m.block(shade, 0, 0, z, w, w, 1.12, bottom=False)
        if not m.far:
            m.block(trim, 0, 0, z+.84, w+.14, w+.14, .24)
            if m.near:
                for j in range(4):
                    for sign in (-1, 1):
                        pier(shade, j, w/2+.06, sign*w*.37, z+.12, .32, .25, .81)
    m.lathe(bronze, [(.48, 137.73), (.34, 138.4)], 8, top=True)
    if m.near:
        m.part = "Roof galleries and cooling plant"
        for s in (-1, 1):
            for t in (-1, 1):
                m.block(roof, s*30.4, t*34.5, 19.79, 8.44, 46.2, .45)
                m.block(duct, s*31, t*35.5, 20.2, 2.61, 28.8, 1.23)
                for j in range(4):
                    m.block(duct, s*30.94, t*(25.3+j*6.4), 21.39, 3.1, .35, .23)
                for j in range(2):
                    x, y = s*(18.6+j*6.7), t*57.3
                    m.block(duct, x, y, 19.74, 6.6, 5.8, 2.3)
                    m.lathe(arcade, [(2.28, 22), (2.28, 22.24)], 16, x, y, top=True)
                    for a in (0, pi/3, 2*pi/3):
                        m.block(duct, x, y, 22.25, 4.63, .38, .11, a)
                for j in range(2):
                    m.rod(duct, (s*8.72, t*(4.5+j*2), 123.45),
                          (s*9.25, t*(4.5+j*2), 123.88), .61, 1.08, n=10)


MODELS = {"tower-americas": americas, "la-city-hall": city_hall}
