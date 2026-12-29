"""The two World's Fair / skyline spheres and the Outer Banks daymark. Metres, Z up."""
from math import cos, sin, pi, tau

from build import coated as paint, ring, polar


def rim(m, mat, r, z, height, n, x=0, y=0, width=.12):
    m.lathe(mat, [(r-width, z), (r, z), (r, z+height), (r-width, z+height)], n, x, y)


def rail(m, mat, r, z, h, n, x=0, y=0):
    for dz in (.48*h, h):
        rim(m, mat, r, z+dz, .055, n, x, y, .05)
    for a, b in zip(ring(r-.025, z, n, x, y), ring(r-.025, z+h, n, x, y)):
        m.rod(mat, a, b, .032, n=4)


def reunion(m):
    bone = paint("Board-formed concrete", "#bdb6ac", "concrete", 8)
    bead = paint("Brushed collars", "#d0c9ba", "metal", 4, metal=.4)
    tubes = paint("Aluminium space frame", "#c6cacf", "metal", 4, metal=.62)
    shadow = paint("Open gallery", "#292d32", "louvres", 5)
    lift = paint("Elevator slot", "#47596b", "metal", 8, metal=.72, rough=.55)
    glass = paint("Reflective restaurant", "#678eac", "metal", 10, metal=.68, rough=.61, glow=.15, group=2)
    blinds = paint("Interior shades", "#94a1a5", "metal", 9, metal=.55, rough=.78, glow=.24, group=2)
    roof = paint("Service roof", "#85837e", "roof_membrane", 6)
    n = (60, 30, 15)[m.lod]
    m.part = "Service core and elevator tracks"
    m.curves.add(m.part)
    m.lathe(bone, [(4.2, -1), (4.2, 141)], n, top=True)
    m.lathe(bone, [(12, -1), (12, 4.6), (10, 5)], n, top=True)
    for i in range(3):
        a = tau*i/3 - .16
        x, y, _ = polar(9.65, a, 0)
        # The outer shafts are rectangular, their glass facing outwards.
        m.block(bone, 9.65*cos(a), 9.65*sin(a), 2, 3.7, 3.6, 140, a)
        if m.far:
            continue
        m.block(lift, 11.57*cos(a), 11.57*sin(a), 5, .28, 1.68, 135, a)
        for z in range(12, 139, 10):
            m.block(bone, 6*cos(a), 6*sin(a), z, 4.2, 1.7, .42, a)
            if m.near:
                for side in (-.8, .8):
                    m.rod(tubes, polar(4.1, a, z+1.4, -side*sin(a), side*cos(a)),
                          polar(8.1, a, z+1.4, -side*sin(a), side*cos(a)), .04, n=4)
        if m.near:
            for b in (a-.073, a+.073):
                m.rod(bead, polar(11.63, b, 5), polar(11.63, b, 139), .08, n=5)
            for z in range(9, 139, 5):
                m.block(bead, 11.73*cos(a), 11.73*sin(a), z, .09, 1.57, .062, a)
            z = (117, 69, 21)[i]
            m.block(bead, 11.79*cos(a), 11.79*sin(a), z, .26, 1.74, 3.22, a)
            m.block(glass, 11.94*cos(a), 11.94*sin(a), z+.55, .12, 1.46, 2.23, a)
    m.part = "Observation deck and revolving dining floors"
    m.lathe(bone, [(4.1, 135.7), (8.9, 137), (13.7, 140.9), (14.4, 141.8)], n, top=True)
    m.lathe(shadow, [(12.2, 141.6), (12.2, 146.9), (15.6, 147.3)], n)
    if not m.far:
        m.lathe(lift, [(12.33, 143.1), (12.33, 146.6)], n)
        rim(m, bead, 12.52, 146.55, .25, n, width=.42)
    rim(m, bead, 14.5, 141.55, 1.38, n, width=2.6)
    lower, upper = ring(15.45, 147.1, n), ring(15.45, 158.25, n)
    m.face(shadow, *reversed(lower))
    for i in range(n):
        m.face(blinds if i%13 in (1, 2, 7) else glass, lower[i-1], lower[i], upper[i], upper[i-1])
    m.lathe(roof, [(15.55, 158.2), (15.55, 158.7)], n, top=True)
    m.lathe(bone, [(5.6, 158.6), (5.6, 167), (4.9, 167.7)], n, top=True)
    if m.near:
        rail(m, tubes, 14.36, 142.93, 1.17, 72)
        for j in range(36):
            a = tau*j/36
            m.rod(shadow, polar(12.33, a, 143.12), polar(12.33, a, 146.68), .079, n=4)
            m.rod(bead, polar(12.35, a, 146.68), polar(15.35, a, 147.09), .074, n=4)
        for i in range(60):
            a = tau*i/60
            m.rod(bead, polar(15.47, a, 147), polar(15.47, a, 158.4), .07, n=4)
            if i % 3 == 0:
                m.rod(tubes, polar(14.24, a, 142.9), polar(14.24, a, 147.35), .09, n=5)
        for a in range(3):
            x, y, _ = polar(8.5, tau*a/3-.16, 0)
            turn = tau*a/3-.16
            m.block(bone, x, y, 158.5, 3.4, 3.4, 8.2, turn)
            m.block(bead, x, y, 165.96, 3.5, 3.5, .26, turn)
            m.block(roof, x, y, 166.7, 2.6, 2.6, .26, turn)
        m.lathe(shadow, [(4.36, 167.67), (4.36, 168.38)], 30, top=True)
        for j in range(6):
            x, y, _ = polar(3, j*pi/3, 0)
            m.lathe(tubes, [(.74, 168.35), (.74, 168.62)], 10, x, y, top=True)
        for z in (147.2, 158.1):
            rim(m, tubes, 15.52, z, .13, n)
    m.part = "Open triangular globe"
    lens = paint("Exterior diode lenses", "#e5ebf2", "lampglass", 4, glow=1.75, group=1)
    # Staggered parallels. Vertical chords join every other row, not the adjacent row.
    rows = []
    steps, bays = (12, 10) if m.far else (18, 15)
    for j in range(1, steps):
        angle = pi*j/steps
        line = ring(18*sin(angle), 153-18*cos(angle), bays, angle=(j%2)*pi/bays)
        rows.append(line)
        for i, p in enumerate(line):
            if j > 1:
                for q in (rows[-2][i], rows[-2][(i+(-1 if j%2 == 0 else 1))%bays]):
                    m.rod(tubes, p, q, (.102, .133, .18)[m.lod], n=(5, 3, 3)[m.lod])
            if j > 2:
                m.rod(tubes, p, rows[-3][i], .092 if m.near else .15, n=4 if m.near else 3)
            if m.near:
                v = (p[0]/18, p[1]/18, (p[2]-153)/18)
                m.rod(bead, [p[k]-.16*v[k] for k in range(3)], [p[k]+.26*v[k] for k in range(3)], .32, .23, 6)
                u = (-sin(tau*i/15+(j%2)*pi/15), cos(tau*i/15+(j%2)*pi/15), 0)
                w = (-u[1]*v[2], u[0]*v[2], sin(angle))
                m.face(lens, *[tuple(p[k]+.265*v[k]+.206*(cos(t)*u[k]+sin(t)*w[k]) for k in range(3))
                               for t in (b*tau/6 for b in range(6))])
    for p in rows[-1]:
        m.rod(tubes, p, (0, 0, 171), .115, n=4)


def sunsphere(m):
    blue = paint("Fair blue enamel", "#204586", "metal", 6, metal=.22, glow=.16, group=1)
    core = paint("Ivory lift bank", "#b3c1c6", "metal", 6, metal=.17)
    joint = paint("Glazing bars", "#352e2d", "metal", 6, metal=.42)
    window = paint("Welcome centre", "#708b9f", "metal", 8, metal=.68, rough=.65, glow=.29, group=2)
    reveal = paint("Visitor entrance", "#c78a25", "metal", 5, metal=.15, glow=.25, group=2)
    gold = [paint("Gold glass "+str(i), colour, "metal", 16, metal=.91, rough=.55, glow=.125, group=2)
            for i, colour in enumerate(("#a46726", "#bc792c", "#d9a963", "#e7c788", "#dab664", "#b79a68"))]
    m.part = "Hexagonal base and lifts"
    m.lathe(blue, [(6.1, -.45), (6.1, .65)], 6, top=True)
    for i in range(3):
        x, y, _ = polar(1.65, tau*i/3, 0)
        m.lathe(core, [(1.52, .5), (1.52, 61)], 8 if m.far else 12, x, y, top=True)
    m.part = "Welcome centre and entrance"
    m.lathe(reveal, [(4.8, .51), (4.8, 5.4)], 6, top=True)
    m.lathe(window, [(8.43, 5.55), (8.43, 9.32)], 6)
    m.lathe(core, [(8.7, 5.13), (8.7, 5.86)], 6, bottom=True, top=True)
    m.lathe(core, [(8.7, 9.26), (8.7, 10.1)], 6, bottom=True, top=True)
    if not m.far:
        for i in range(6):
            a = tau*(i+.5)/6
            m.block(window, 4.21*cos(a), 4.21*sin(a), .62, .17, 2.31, 2.59, a)
            if m.near:
                for offset in (-1.13, 0, 1.13):
                    m.block(core, 4.31*cos(a)-offset*sin(a), 4.31*sin(a)+offset*cos(a), .64, .14, .09, 2.61, a)
                m.block(core, 4.31*cos(a), 4.31*sin(a), 3.18, .18, 2.5, .14, a)
                m.block(core, *polar(13.22, i*pi/3, -.56), 1.72, 1.16, 1.23, i*pi/3)
            m.rod(core, polar(8.46, i*pi/3, 5.8), polar(8.46, i*pi/3, 9.5), .18, n=5)
            for j in range(-2, 3):
                m.block(joint, 7.32*cos(a)-1.41*j*sin(a), 7.32*sin(a)+1.41*j*cos(a),
                        5.83, .082, .055, 3.45, a)
        m.block(core, 0, -10.76, 4.93, 8.91, 6.76, .36)
        m.block(blue, 0, -10.76, 5.29, 8.74, 6.59, .15)
        for s in (-1, 1):
            m.block(core, 4.06*s, -11.58, 0, .29, .33, 5)
            m.block(blue, 4.06*s, -9.35, 4.44, .32, 9, .49)
        if m.near:
            for s in (-1, 1):
                for j in range(6):
                    x = 3.87*s
                    m.rod(blue, (x, -5.58-j*1.66, .04), (x, -5.58-j*1.66, 1.18), .058, n=4)
                for z in (.36, .71, 1.18):
                    m.rod(core, (s*3.87, -5.58, z), (s*3.87, -13.88, z), .052, n=5)
            for j in range(15):
                m.block(core, 0, -7.94-.42*j, 5.45, 8.54, .074, .12)
            for j in range(6):
                m.block(core, 0, -4.5-.37*j, -.17, 3.26, .41, .8-.12*j)
    m.lathe(blue, [(4.9, 58.7), (5.2, 60.3)], 12, bottom=True, top=True)
    m.part = "Six flared piers and diagonal stays"
    def feet(i):
        return ring(4.63 + 8.7*max(0, 1-i/9)**2, 2.825*i-.25, 6)
    for j in range(21):
        bot, top = feet(j), feet(j+1)
        for i in range(6):
            m.rod(blue, bot[i], top[i], .265 if j < 6 else .19, n=5 if m.near else 3)
            if m.far:
                continue
            if j >= 3:
                m.rod(blue, top[i], top[i-1], .115, n=4 if m.near else 3)
            elif i != 5 and j == 1 and m.near:
                m.rod(blue, bot[i], top[i-1], .105, n=4)
            if j >= 4:
                m.rod(blue, bot[i], top[i-1], .079, n=4)
                if m.near:
                    m.rod(blue, bot[i-1], top[i], .065, n=4)
            if m.near and j >= 8:
                m.rod(blue, bot[i], polar(3.6, tau*i/6, bot[i][2]), .14, n=4)
    m.part = "Faceted golden observation rooms"
    # 30 columns, twelve visible latitudes, deep coloured transoms at the real joints.
    n = (30, 24, 15)[m.lod]
    rings = [ring(11.43*cos(a), 69.65+11.43*sin(a), n) for a in [(-63+i*12)*pi/180 for i in range(13)]]
    for j, (a, b) in enumerate(zip(rings, rings[1:])):
        for i in range(n):
            band = (0, 0, 1, 2, 3, 3, 4, 4, 5, 5, 5, 5)[j]
            m.face(gold[band-1 if band and (i+3*j)%7 == 0 else band], a[i-1], a[i], b[i], b[i-1])
            if m.near:
                m.rod(joint, a[i], b[i], .076, n=4)
            if m.near or (not m.far and j in (2, 4, 6, 8)):
                m.rod(joint, a[i-1], a[i], .088 if j in (2, 4, 6, 8) else .063, n=4)
    m.lathe(blue, [(1.82, 80.91), (1.82, 81.08)], n, top=True)
    if m.near:
        rail(m, joint, 1.62, 81.08, .72, 12)


def hatteras(m):
    stone = paint("Granite quoins", "#ae9d87", "granite", 4)
    brick = paint("Red brick", "#9c3932", "brickwork", 4)
    coal = paint("Black limewash", "#19191b", "plain", 4)
    white = paint("White limewash", "#ede9dc", "plain", 4)
    iron = paint("Cast iron", "#252529", "metal", 3, metal=.38)
    light = paint("Lantern", "#d0cabb", "metal", 3, metal=.64, rough=.75, glow=1.7, group=1)
    recess = paint("Deep recess", "#282625", "plain", 4)
    n = (64, 32, 16)[m.lod]
    m.part = "Octagonal granite foundation"
    m.lathe(stone, [(7.15, -.6), (7.15, .37), (6.96, .37), (6.96, .76), (6.76, .76), (6.76, 1.13),
                    (6.54, 1.13), (6.54, 1.5)], 8, top=True)
    m.lathe(brick, [(6.37, 1.4), (6.37, 7.25)], 8)
    m.lathe(stone, [(6.4, 6.78), (6.4, 7.15), (6.74, 7.44), (6.74, 7.74), (6.46, 7.9)], 8, top=True)
    rim(m, recess, 6.75, 7.45, .073, 8)
    if not m.far:
        for i in range(8):
            a = i*tau/8
            for j in range(10 if m.near else 1):
                h = .575 if m.near else 5.75
                m.block(stone, 6.20*cos(a), 6.20*sin(a), 1.45+h*j, .44, 1.5 if j%2 else .98, h-.01, a)
        a = pi/8
        for z, w, h, r, mat in [(1.4, 2.55, 4.8, 5.96, stone), (1.42, 1.76, 4.35, 6.12, recess), (6.04, 3, .36, 6.08, stone)]:
            m.block(mat, r*cos(a), r*sin(a), z, .38, w, h, a)
        m.block(stone, 7.15*cos(a), 7.15*sin(a), -.13, 2.24, 3.01, 1.66, a)
        if m.near:
            def door(r, u, z):
                return (r*cos(a)-u*sin(a), r*sin(a)+u*cos(a), z)
            timber = paint("Oxide red entrance", "#74332c", "plain", 4)
            m.block(timber, *door(6.33,0,1.56), .08, 1.51, 3.99, a)
            for u in (-.53, 0, .53):
                m.block(recess, *door(6.38,u,4.72), .045, .44, .66, a)
                m.block(iron, *door(6.38,u,1.61), .055, .027, 3.08, a)
            m.block(stone, *door(6.39,.57,3.09), .13, .14, .32, a)
            m.face(stone, door(6.37,-1.49,6.32), door(6.37,1.49,6.32), door(6.37,0,6.87))
            for side in (-1, 1):
                m.rod(stone, door(6.39,1.52*side,6.31), door(6.39,0,6.89), .091, n=5)
                m.block(stone, *door(6.26,1.09*side,5.36), .5, .49, .68, a)
                for i in range(7):
                    m.block(stone, *door(7.25, side*(1.63+i*.34), -.1), 2.11, .35, 1.49-.21*i, a)
                for r in (6.29,8.24):
                    m.rod(iron, door(r,1.49*side,2.42), door(r,3.77*side,.96), .04, n=5)
                    for u in (1.49, 3.77):
                        z = 2.42 if u < 2 else .96
                        m.rod(iron, door(r,u*side,z-.94), door(r,u*side,z), .04, n=5)
            m.rod(iron, door(8.24,-1.49,2.42), door(8.24,1.49,2.42), .04, n=5)
    m.part = "Interleaved double spiral"
    m.curves.add(m.part)
    # Split directly on the two helices. Each band has constant angular width.
    steps = (72, 36, 24)[m.lod]
    last = None
    for j in range(steps+1):
        t = j/steps
        edge = ring(4.945-2.33*t, 7.87+42.67*t, n, angle=t*tau*1.5-.44)
        if last:
            for i in range(n):
                m.face((coal, white)[(i//(n//4))%2], last[i], last[(i+1)%n], edge[(i+1)%n], edge[i])
        last = edge
    if not m.far:
        for j in range(6):
            z, a = 11.6+6.84*j, pi/8+(j%2)*pi
            r = 4.945-(z-7.87)*2.33/42.67
            for mat, dr, w, h, dz in [(stone, 0, .82, 1.95, 0), (recess, .054, .63, 1.7, .12), (stone, .12, .99, .10, -.05)]:
                m.block(mat, r*cos(a), r*sin(a), z+dz, .12+dr*2, w, h, a)
            if m.near:
                for dz in (.66,1.19):
                    m.block(iron, (r+.115)*cos(a), (r+.115)*sin(a), z+dz, .06, .66, .045, a)
    m.part = "Bracketed galleries and lantern"
    m.lathe(iron, [(2.61, 50.46), (2.71, 50.95), (2.71, 53.08), (4.42, 53.16), (4.42, 53.48)], n, top=True)
    m.lathe(iron, [(2.23, 53.46), (2.23, 55.94), (2.44, 56.07), (2.44, 56.26)], n, top=True)
    m.lathe(light, [(1.86, 56.25), (1.86, 58.46)], 16, top=True)
    m.lathe(iron, [(2.04, 58.41), (2.04, 58.64), (1.4, 59.06), (.32, 59.43), (.22, 59.78), (.055, 60.5)], n, bottom=True, top=True)
    for i in range(16):
        a = tau*i/16
        m.rod(iron, polar(2.53, a, 50.4), polar(4.07, a, 53.22), .148, .057, 4)
        m.rod(iron, polar(1.865, a, 56.25), polar(1.865, a, 58.49), .069, n=4)
        if m.near:
            m.rod(iron, polar(2.58, a, 51.92), polar(3.6, a, 52.45), .076, n=4)
    if not m.far:
        rail(m, iron, 4.37, 53.46, 1.05, 40)
        rail(m, iron, 2.4, 56.26, .87, 24)
    if m.near:
        for z in (56.84, 57.92):
            rim(m, iron, 1.895, z, .044, 16, width=.056)
        for j in range(8):
            a = tau*j/8+pi/16
            m.rod(iron, polar(2.12,a,58.64), polar(.31,a,59.46), .054, n=4)
            m.rod(iron, polar(2.24,a,55.21), polar(2.64,a,56.23), .065, n=4)


MODELS = {"reunion-tower": reunion, "sunsphere": sunsphere, "cape-hatteras": hatteras}
