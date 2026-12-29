"""US civic architecture. Local +Y faces the main entrance. All lengths in metres."""
from math import cos, sin, pi, tau, sqrt

from build import coated as paint, ring, polar
from us_towers import rim, rail


def dome(m, mat, x, y, z, r, rise, n, courses):
    m.lathe(mat, [(r*cos(i*pi/2/courses), z+rise*sin(i*pi/2/courses))
                  for i in range(courses+1)], n, x, y)


def course(m, mat, x, y, z, w, d, h, thickness):
    for s in (-1, 1):
        m.block(mat, x, y+s*(d-thickness)/2, z, w, thickness, h)
        m.block(mat, x+s*(w-thickness)/2, y, z, thickness, d-2*thickness, h)


def observatory_letters(m, mat):
    # Original single-line capitals in a 4 by 6 grid. The front faces north.
    letters = {
        "A": "002640 1333", "B": "00063645443303 33414000", "E": "46060040 0333",
        "F": "000646 0333", "G": "4516050110404323", "H": "0006 4046 0343",
        "I": "2026", "O": "103041453616050110", "R": "00063645443303 2340",
        "S": "453616050413332241301001", "T": "0646 2620", "V": "062046", "Y": "062346 2320",
    }
    for i, c in enumerate("GRIFFITH OBSERVATORY"):
        for stroke in letters.get(c, "").split():
            pts = [((10-i)*.469-int(x)*.073, 14.79, 8.97+int(z)*.069)
                   for x, z in zip(stroke[::2], stroke[1::2])]
            for p, q in zip(pts, pts[1:]):
                m.rod(mat, p, q, .025, n=4)


# The Astronomers Monument on the front lawn (OpenStreetMap node 576589857).
# The lawn there lies half a metre below the observatory's own point.
MONUMENT = (-.3, 64.2, -.49)


def astronomer(m, stone, shade, at, facing, who):
    """One robed figure, 2.43 m from hem to crown, facing outwards from the pylon."""
    c, s = cos(facing), sin(facing)

    def p(u, v, z):  # u to the figure's side, v forwards, z up from the feet
        return (at[0]+u*s+v*c, at[1]-u*c+v*s, at[2]+z)

    n = (20, 8, 4)[m.lod]

    def oval(z, a, b, v=0, fold=0, u=0):
        # Every second point stands out: the hanging folds of a gown.
        return [p(u+a*cos(t)*(1+fold*(-1)**i), v+b*sin(t)*(1+fold*(-1)**i), z)
                for i, t in ((i, tau*i/n) for i in range(n))]

    if m.far:
        m.loft(stone, [oval(0, .43, .32), oval(1.9, .4, .24), oval(2.43, .13, .13)], top=True)
        return
    ripple = .11 if m.near else 0
    m.loft(stone, [oval(0, .43, .33, 0, ripple), oval(.14, .40, .31, 0, ripple),
                   oval(.85, .33, .25, 0, ripple*.9), oval(1.34, .28, .21, 0, ripple*.45),
                   oval(1.72, .37, .24), oval(1.9, .41, .21), oval(2.0, .23, .16), oval(2.09, .09, .09)],
           top=True)
    head = [(2.07, .085), (2.13, .135), (2.24, .165), (2.34, .15), (2.41, .09), (2.43, .025)]
    m.loft(stone, [oval(z, r*.94, r, .025) for z, r in (head if m.near else head[::2]+head[-1:])], top=True)
    # A cloak hangs from the shoulders behind the gown.
    m.loft(shade, [[p(*q) for q in ((-w, -d-.02, z), (w, -d-.02, z), (w, -d+.11, z), (-w, -d+.11, z))]
                   for z, w, d in ((.12, .37, .27), (1.1, .31, .2), (1.92, .34, .15))], top=True, bottom=True)
    hands = {"globe": .14, "scope": .2, "book": .19, "compass": .13, "scroll": .2, "sphere": .13}[who]
    for side in (-1, 1):
        shoulder, elbow = p(side*.36, 0, 1.86), p(side*.46, .07, 1.43)
        hand = p(side*hands, .34, 1.5 if who != "scope" else 1.5+side*.17)
        m.rod(stone, shoulder, elbow, .125, .10, 7 if m.near else 4)
        m.rod(stone, elbow, hand, .095, .062, 7 if m.near else 4)
        if m.near:  # the hanging mouth of the sleeve
            m.rod(stone, p(side*.45, .1, 1.45), p(side*.4, .12, 1.12), .09, .025, 6)
    if not m.near:
        return
    # What he holds tells the six apart.
    if who in ("globe", "sphere"):
        m.lathe(stone, [(.02, at[2]+1.43), (.11, at[2]+1.47), (.15, at[2]+1.57), (.11, at[2]+1.67), (.02, at[2]+1.71)],
                12, *p(0, .38, 0)[:2], top=True)
    elif who == "scope":
        m.rod(shade, p(-.27, .39, 1.24), p(.29, .39, 1.9), .045, .068, 8)
    elif who == "book":
        m.block(shade, *p(0, .37, 1.43), .42, .09, .33, facing-pi/2)
    elif who == "compass":
        for side in (-1, 1):
            m.rod(shade, p(0, .39, 1.72), p(side*.13, .39, 1.27), .019, n=5)
    else:
        m.rod(stone, p(-.25, .37, 1.5), p(.25, .37, 1.5), .057, n=8)
        m.block(stone, *p(0, .39, 1.12), .25, .02, .37, facing-pi/2)
    # Face, then beards, caps and long hair.
    m.rod(stone, p(0, .17, 2.29), p(0, .215, 2.2), .022, .032, 5)
    for side in (-1, 1):
        m.block(shade, *p(side*.058, .163, 2.285), .055, .03, .024, facing-pi/2)
    if who in ("scope", "compass", "sphere"):
        m.loft(stone, [oval(1.89, .045, .03, .2), oval(2.06, .09, .06, .17), oval(2.17, .11, .05, .13)], top=True)
    if who in ("globe", "book"):
        m.loft(stone, [oval(2.33, .2, .2, .02), oval(2.4, .19, .19, .02), oval(2.47, .07, .07, .02)], top=True)
    if who in ("scroll", "globe", "compass"):
        m.loft(stone, [oval(1.95, .2, .09, -.09), oval(2.2, .19, .11, -.07), oval(2.36, .13, .11, -.04)],
               top=True, bottom=True)


def monument(m):
    stone = paint("Monument concrete", "#eeece3", "plain", 3)
    shade = paint("Monument recesses", "#cfccc2", "plain", 3)
    walk = paint("Monument paving", "#c3bdb1", "limestone", 3)
    bronze = paint("Armillary bronze", "#8d6b3d", "metal", 3, metal=.72, rough=1.15)
    x, y, ground = MONUMENT
    m.part = "Astronomers Monument"
    m.curves.add(m.part)

    def hexagon(mat, low, high, r0, r1=None, **caps):
        m.loft(mat, [ring(r, ground+z, 6, x, y) for r, z in ((r0, low), (r1 or r0, high))], **caps)

    # Three steps of 0.3 m, then the die on which the astronomers stand.
    hexagon(walk, -.6, .3, 3.9, top=True)
    hexagon(stone, .3, .6, 3.4, top=True)
    hexagon(stone, .6, .9, 2.92, top=True)
    hexagon(stone, .9, 1.68, 2.42, top=True)
    hexagon(shade, 1.68, 1.76, 2.3)
    hexagon(stone, 1.76, 1.9, 2.5, top=True, bottom=True)
    # Six-sided pylon. A corner stands between each pair of figures.
    # In courses: light and shadow are baked at the corners.
    levels = (1.9, 3.1, 4.4, 5.6, 7.3, 9.05)
    for low, high in zip(levels, levels[1:]):
        hexagon(stone, low, high, *(1.58-.8*(z-1.9)/7.15 for z in (low, high)))
    hexagon(stone, 9.05, 9.28, .96, top=True, bottom=True)
    hexagon(stone, 9.28, 9.55, .66, .46, top=True)
    names = ("scope", "globe", "book", "compass", "sphere", "scroll")
    for i, who in enumerate(names):
        a = tau*(i+.5)/6  # faces of the hexagon; one looks north
        apothem = cos(pi/6)
        astronomer(m, stone, shade, (x+1.82*cos(a), y+1.82*sin(a), ground+1.9), a, who)
    # Low round wall, open to the north and south where the walk passes.
    steps = (48, 24, 12)[m.lod]
    for i in range(steps):
        a, b = tau*i/steps, tau*(i+1)/steps
        if abs(cos((a+b)/2)) < .2:
            continue
        for low, high, inner, outer, mat in ((-.55, .42, 5.72, 6.02, stone), (.42, .52, 5.66, 6.08, shade)):
            rows = [[polar(inner, a, ground+z, x, y), polar(outer, a, ground+z, x, y),
                     polar(outer, b, ground+z, x, y), polar(inner, b, ground+z, x, y)] for z in (low, high)]
            m.loft(mat, rows, top=True, bottom=mat is shade)
    # Armillary sphere: its highest point stands 11.4 m above the lawn.
    centre, radius = ground+10.5, .87
    m.rod(bronze, (x, y, ground+9.5), (x, y, centre-radius+.02), .16, .07, 8)
    segments, sides, thick = ((32, 6, .032), (16, 4, .045), (8, 3, .065))[m.lod]

    def hoop(tilt, turn, lift=0, scale=1.0):
        def at(t):
            u, v, w = radius*scale*cos(t), radius*scale*sin(t)*cos(tilt), radius*scale*sin(t)*sin(tilt)
            return (x+u*cos(turn)-v*sin(turn), y+u*sin(turn)+v*cos(turn), centre+w+lift)
        for i in range(segments):
            m.rod(bronze, at(tau*i/segments), at(tau*(i+1)/segments), thick, n=sides)

    hoop(pi/2, pi/2)  # meridian
    hoop(0, 0)  # horizon
    if not m.far:
        hoop(pi/2, 0)
        hoop(.98, 0)  # equator at this latitude
        hoop(.57, 0)  # ecliptic
    if m.near:
        for lift in (-.34, .34):
            hoop(0, 0, lift, sqrt(1-(lift/radius)**2))
    # The axis points north at the latitude of Los Angeles.
    lat = .595
    axis = (0, cos(lat)*radius*1.04, sin(lat)*radius*1.04)
    m.rod(bronze, (x, y-axis[1], centre-axis[2]), (x, y+axis[1], centre+axis[2]), .028, n=5)
    m.lathe(bronze, [(.02, centre-.14), (.1, centre-.1), (.14, centre), (.1, centre+.1), (.02, centre+.14)],
            (12, 8, 4)[m.lod], x, y, top=True)


def griffith(m):
    monument(m)
    plaster = paint("Ivory render", "#d3d3cc", "limestone", 6)
    light = paint("Cast stone", "#fff9e9", "plain", 5)
    roof = paint("Roof walk", "#bcb1a2", "roof_membrane", 7)
    dark = paint("Bronze dome", "#726d69", "metal", 9, metal=.35, rough=1.72)
    brass = paint("Shutter", "#585958", "metal", 5, metal=.43, rough=1.45)
    rib = paint("Seam strips", "#948684", "metal", 9, metal=.48)
    copper = paint("Patinated skylight", "#719f94", "copper", 6)
    pane = paint("Bronze glazing", "#465956", "metal", 4, metal=.51, rough=.83, glow=.42, group=2)
    lamp = paint("Pier finials", "#ffeacb", "lampglass", 4, glow=1.4, group=2)
    n = (64, 32, 16)[m.lod]
    m.part = "Hillside retaining walls and terraces"
    m.block(plaster, 0, -6, -10, 61, 36, 10.25)
    for s in (-1, 1):
        m.block(plaster, 33*s, -4, -10, 5.8, 28, 10.22)
        m.block(roof, 24*s, -10, .22, 23, 27, .15)
        m.block(plaster, 24*s, -23.7, -.3, 23.6, .6, 1.65)
        m.block(plaster, 35.58*s, -5.3, -.3, .68, 36.5, 1.68)
        m.block(plaster, 23.84*s, -2.25, .31, 17.72, 2.75, 1.32)
        m.block(roof, 23.84*s, -2.25, 1.63, 17.76, 2.8, .14)
        m.block(plaster, 24*s, -22.55, .38, 12.8, 1.8, .44)
        if not m.far:
            for j in range(4):
                x = (16.85+3.44*j)*s
                m.block(pane, x, -1.29, 2.09, 1.01, .23, 3.26)
                m.block(light, x, -1.3, 5.34, 1.44, .44, .2)
                m.block(pane, 15.04*s, -5.55-3.69*j, 1.22, .22, 1.56, 4.21)
                m.block(light, 15.13*s, -4.36-3.69*j, .34, .4, .52, 7.48)
            for j in range(6):
                m.block(plaster, s*27.97, -14-j*.74, .35, 9.42, .79, 1-.14*j)
            if m.near:
                for j in range(9):
                    m.block(brass, s*24.04, -5.3-j*.94, .38, 21, .035, .025)
                for j in range(13):
                    m.block(brass, s*(15.85+1.48*j), -11, .38, .04, 17.2, .022)
            for j in range(8):
                m.block(light, 35.73*s, -22+j*4.8, -7, .65, .74, 8.4)
            for j in range(22):
                m.block(light, s*32.55, -.55+j*.47, .25, 4.7, .51, .325*(j+1))
    m.part = "Entrance and exhibition galleries"
    m.block(plaster, 0, 5, .2, 59.5, 12.5, 6.95)
    m.block(plaster, 0, -7.5, .2, 30, 33, 7.4)
    m.block(roof, 0, 5.05, 7.16, 57.5, 11.6, .12)
    course(m, light, 0, 5, 7.25, 59.8, 12.9, .85, .44)
    m.block(plaster, 0, 7.6, 0, 19.7, 14.2, 10.15)
    m.block(pane, 0, 14.76, .32, 10.2, .24, 7.4)
    for s in (-1, 1):
        m.block(light, 7.41*s, 14.95, .22, 4.66, 1.45, 10.62)
        if not m.far:
            for j in range(3):
                m.block(pane, (6.35+j*1.08)*s, 15.70, 3.5, .38, .13, 5.24)
            for j in range(5):
                m.block(pane, (12+j*2.5)*s, 11.32, .59, 1.32, .15, 5.22)
                m.block(light, (10.78+j*2.5)*s, 11.45, .25, .43, .55, 6.65)
    m.block(light, 0, 14.88, 7.62, 10.32, .6, .51)
    m.block(light, 0, 14.71, 8.12, 10.32, .13, 2.04)
    if m.near:
        m.part = "Stepped entrance, relief letters and pierced screens"
        observatory_letters(m, brass)
        for i in range(-9, 10):
            m.block(plaster, i*.52, 15.06, 8.12, .31, .53, .22)
        for j in range(-5, 6):
            x = j*.81
            m.block(brass, x, 15.01, .46, .074, .13, 5.49)
            m.block(copper, x, 15.04, 5.06, .47, .09, .36)
        for z in (.61, 2.34, 4.76, 5.63):
            m.block(brass, 0, 15.04, z, 9.24, .11, .09)
        for j in range(-4, 5):
            m.block(plaster, j*1.06, 15.17, 7.46, .67, .63, .29)
        for s in (-1, 1):
            m.block(lamp, 2.04*s, 14.96, 6.36, .56, .16, .56)
            for j in range(5):
                x = (12+j*2.5)*s
                for k in range(7):
                    m.block(brass, x, 11.46, 1.04+k*.66, 1.29, .15, .071)
                for k in range(4):
                    m.block(brass, x+(k-1.5)*.34, 11.46, .62, .053, .16, 5.12)
                m.block(light, x, 11.43, 5.87, 1.49, .38, .18)
            for j in range(24):
                x = (10.38+j*.75)*s
                m.block(light, x, 11.33, 6.62, .43, .38, .29)
            for j in range(12):
                m.block(light, 4.96*s, 15.06, .35+.61*j, .4, .48, .44)
    for i in range(-2, 3):
        m.block(brass, 1.85*i, 14.9, .28, .2, .26, 7.47)
    m.loft(copper, [[(x*r, 7.4+y*r, z) for x, y in ((-1,-1),(1,-1),(1,1),(-1,1))]
                     for r, z in ((6.55,10.15), (2.1,12.14), (.48,12.46))], top=True)
    m.part = "Planetarium drum and buttresses"
    y = -23.1
    m.lathe(plaster, [(15.34, -12.5), (15.34, 5.2), (14.45, 7.94), (14.3, 10.45)], 24, 0, y, top=True)
    for r, z in [(15.56, 4.96), (14.55, 8.14), (14.58, 10.25)]:
        rim(m, light, r, z, .33, 48, 0, y, .62)
    for i in range(13):
        a = i*pi/12+pi
        x, yy, _ = polar(15.12, a, 0, 0, y)
        m.block(light, x, yy, -9, 1.53, .78, 15.28, a)
        m.rod(plaster, (x, yy, 5.21), polar(14.22, a, 10.72, 0, y), .58, .36, 6)
        if not m.far:
            m.rod(lamp, polar(14.22, a, 10.69, 0, y), polar(14.22, a, 11.36, 0, y), .29, .22, 8)
            if i < 12:
                for offset in (.08, .17):
                    u = a+offset
                    for z in (-2.8, 2.53):
                        m.block(pane, 15.28*cos(u), y+15.28*sin(u), z, .18, .48, 1.32, u)
    m.part = "Planetarium copper courses"
    m.curves.add(m.part)
    dome(m, dark, 0, y, 10.45, 13.33, 13.02, n, (28, 12, 6)[m.lod])
    if not m.far:
        for j in range(1, 9):
            a = j*pi/20
            rim(m, rib, 13.33*cos(a)+.06, 10.43+13.02*sin(a), .065, n, 0, y)
    if m.near:
        m.lathe(brass, [(.43,23.42),(.43,23.55)], 16, 0, y, top=True)
        for i in range(32):
            a = tau*i/32
            line = [polar(13.35*cos(j*pi/40), a, 10.45+13.05*sin(j*pi/40), 0, y) for j in range(20)]
            for p, q in zip(line, line[1:]):
                m.rod(rib, p, q, .024, n=3)
    m.part = "Zeiss refractor and solar telescopes"
    m.curves.add(m.part)
    for x in (-29.37, 29.37):
        m.lathe(plaster, [(6.54, 0), (6.54, 7.1), (5.92, 7.5), (5.92, 10.85)], n//2, x, 5.1, top=True)
        rim(m, light, 6.68, 7.14, .39, n//2, x, 5.1, .9)
        rim(m, brass, 5.96, 10.47, .48, n//2, x, 5.1)
        dome(m, brass, x, 5.1, 10.95, 5.86, 5.81, n//2, (12, 7, 4)[m.lod])
        if not m.far:
            for j in range(12):
                a = tau*j/12
                m.block(pane, x+5.84*cos(a), 5.1+5.84*sin(a), 8.25, .21, .65, 1.31, a)
            for side in (-.88, .88):
                for j in range(16):
                    def arch(t):
                        return (x+side, 5.1+5.86*cos(t*pi/16), 10.88+5.98*sin(t*pi/16))
                    m.rod(dark, arch(j), arch(j+1), .155, n=5)
        if m.near:
            rail(m, brass, 6.33, 7.53, .91, 32, x, 5.1)



def terminal(m):
    stone = paint("Indiana limestone", "#c4b49e", "ashlar", 9)
    cornice = paint("Sunlit reveals", "#f1dfc5", "limestone", 7)
    roof = paint("Membrane", "#7f7977", "roof_membrane", 8)
    silver = paint("Rotunda roof", "#b4b1aa", "metal", 9, metal=.38, rough=1.6)
    bronze = paint("Bronze window frames", "#4a3932", "metal", 8, metal=.42)
    dark = paint("Marquise", "#312b2c", "metal", 8, metal=.48)
    pane = paint("Rotunda glazing", "#54575e", "metal", 6, metal=.55, rough=.78, glow=.5, group=2)
    clock = paint("Opal glass", "#fff4db", "plain", 6, glow=1.8, group=1)
    hands = paint("Vermilion hands", "#ec3827", "plain", 4, glow=1, group=1)
    n = (64, 32, 16)[m.lod]
    m.part = "Rail platform, rear offices and service wings"
    m.block(stone, 0, -33.5, -10.5, 75, 65, 21)
    m.block(roof, 0, -39, 10.5, 73, 52, .27)
    m.block(stone, 0, -54, 10.35, 48, 17, 9.45)
    m.block(roof, 0, -54, 19.8, 47.2, 16.24, .2)
    m.block(stone, 0, -62, -10.5, 39.8, 12, 28.5)
    if not m.far:
        for i in range(-5, 6):
            for z in (-6.65, -2.25, 2.15, 6.55, 10.95, 15.35):
                m.block(pane, i*3.54, -68.04, z, 1.54, .2, 2.29)
        for s in (-1, 1):
            for i in range(4):
                for z in (-6.4, -2.1, 2.2, 6.5, 11, 15.35):
                    m.block(pane, s*(24.3+i*3), -66.31, z, 1.28, .21, 2.6)
    for side in (-1, 1):
        m.block(stone, side*38.5, -51, -10.5, 26, 25.5, 24.8)
        m.block(roof, side*38.5, -51, 14.3, 25.5, 25, .35)
        m.block(stone, side*29, -60, -10.5, 14, 12.5, 31.7)
        for j in range(3):
            m.block(stone, (31.6+j*1.72)*side, -24, 9, 1.86, 43.1, 11-j*2.5)
            m.block(roof, (31.62+j*1.72)*side, -24, 20-j*2.5, 1.56, 42.7, .2)
        if not m.far:
            for j in range(8):
                for z in (-5.8, -1.6, 2.65, 7, 11.1):
                    m.block(pane, side*51.55, -61+j*2.87, z, .16, 1.5, 2.5)
    m.part = "Quarter-circle arrivals and departures"
    for side in (-1, 1):
        def wing(r, a, z):
            return (side*(31+r*sin(a)), 22-r*cos(a), z)
        for i in range(n//2):
            a, b = i*pi/n, (i+1)*pi/n
            for r, mat, z0, z1 in [(22, stone, -2, 9.55), (53.5, stone, -4.5, 9.55),
                                    (21.8, cornice, 9.43, 10), (53.7, cornice, 9.43, 10)]:
                pts = [wing(r,a,z0), wing(r,b,z0), wing(r,b,z1), wing(r,a,z1)]
                if (side == 1) == (r < 30):
                    pts.reverse()
                m.face(mat, *pts)
            for r, R, h, mat in [(21.8, 53.7, 9.93, roof), (36.2, 36.65, 10.04, cornice)]:
                pts = [wing(r,a,h), wing(R,a,h), wing(R,b,h), wing(r,b,h)]
                m.face(mat, *(pts if side == 1 else reversed(pts)))
        m.block(stone, side*68.75, 22, -2, 31.7, 1.2, 11.98)
        for u in (56, 65, 78, 83):
            m.block(cornice, side*u, 22.55, -.68, 1.18, 1.35, 10.9)
        m.block(pane, side*70, 22.68, .1, 16, .22, 6.62)
        if not m.far:
            for r, count, delta in [(21.91, 10, -.11), (53.6, 22, .11)]:
                for j in range(count):
                    t = (j+.5)*pi/(2*count)
                    x, y, _ = wing(r, t, 0)
                    m.block(pane, x, y, .04, 1.8, .27, 6.61, side*t)
                    if m.near:
                        m.block(bronze, x, y+(-delta), 3.1, 1.85, .46, .19, side*t)
                        m.block(cornice, x, y, 6.63, 2.18, .53, .27, side*t)
    m.part = "Half dome and concentric auditorium ribs"
    m.curves.add(m.part)
    # The forward portion is a short barrel, the back a quarter sphere.
    m.block(stone, 0, -15.1, -3, 63.9, 30, 12.02)
    def half(t):
        return [(31.98*cos(t)*cos(i*pi/n), -16-31.98*cos(t)*sin(i*pi/n), 9+31*sin(t)) for i in range(n, -1, -1)]
    for j in range(n//4):
        a, b = j*pi/(n//2), (j+1)*pi/(n//2)
        m.strip(silver, half(a), half(b), False)
    for i in range(n):
        a, b = i*pi/n, (i+1)*pi/n
        def arch(r, t, y):
            return (r*cos(t), y, 9+r*sin(t)*31/32)
        m.face(silver, arch(32,a,0), arch(32,b,0), arch(32,b,-16), arch(32,a,-16))
        m.face(stone, arch(32,a,0), arch(22.8,a,0), arch(22.8,b,0), arch(32,b,0))
        m.face(pane, (0,-.34,9), arch(22.82,b,-.34), arch(22.82,a,-.34))
        m.face(stone, arch(22.8,a,0), arch(22.8,a,-.4), arch(22.8,b,-.4), arch(22.8,b,0))
        if not m.far:
            for r, y in [(31.98,.08),(28.96,.08),(23,.08),(32.18,-4.8),(32.18,-15.95)]:
                m.rod(cornice, arch(r,a,y), arch(r,b,y), .16, n=4)
    m.part = "Nine glazed bays and entrance canopy"
    for side in (-1, 1):
        for j in range(3):
            m.block(stone, (30.6+j*1.62)*side, -13.2-j*1.7, 0, 3.6, 27, 21.5-3.1*j)
        m.block(stone, side*28.9, 1.28, -.5, 7.6, 4.2, 18)
        m.block(dark, side*28.9, 1.28, 17.5, 6.88, 3.95, .25)
    for i in range(-4, 5):
        x = i*5.09
        if i:
            xp = x-(2.545 if i > 0 else -2.545)
            h = 22*sqrt(1-(xp/22.8)**2)
            m.block(cornice, xp, .02, 8.6, 1.77, .98, h+1.8)
            if abs(i) == 1:
                m.block(stone, xp, .32, 9, 1.51, .89, 26.44)
                m.block(cornice, xp, .53, 34.83, 1.54, 1.04, .76)
            if m.near:
                m.block(stone, xp, .52, 8.36, .98, .24, h+.55)
        if not m.far:
            h = 21.9*sqrt(1-(x/22.8)**2)
            m.block(bronze, x, -.20, 9, .17, .36, h)
            for j in range(1, int(h/1.75)):
                m.block(bronze, x, -.19, 9+1.75*j, 3.58, .37, .14)
                if m.near:
                    m.block(bronze, x, -.23, 8.12+1.75*j, 3.35, .28, .063)
    m.block(dark, 0, 1.61, 6.82, 49.45, 4.64, 1.21)
    m.block(pane, 0, .19, 0, 48.2, .69, 6.86)
    if not m.far:
        for i in range(-11, 12):
            m.block(bronze, i*2.07, .61, 0, .18, .43, 6.91)
        for h in (6.93, 7.7):
            m.block(bronze, 0, 3.98, h, 49.45, .17, .12)
        m.block(cornice, 0, 3.99, 7.78, 49.61, .27, .27)
        for side in (-1, 1):
            for j in range(3):
                x = side*(20.8+j*5.05)
                m.block(stone, x, 6.25, -1.5, 1.01, 1.12, 13.51-1.36*j)
                m.block(clock, x, 6.25, 12.01-1.36*j, .91, .93, 1.69)
                m.block(bronze, x, 6.25, 13.7-1.36*j, 1.11, 1.13, .16)
            for k in range(8):
                m.block(bronze, side*(63.1+1.93*k), 22.91, .13, .19, .27, 6.62)
        if m.near:
            for i in range(-20, 21):
                m.block(clock, i*1.17, 4.09, 7.15, .66, .08, .24)
            for j in range(-10, 11):
                x = j*2.07
                m.block(bronze, x, .77, 3.14, 1.93, .15, .14)
                m.block(bronze, x, .79, 4.39, 1.93, .14, .16)
                for side in (-1, 1):
                    m.block(cornice, x+.24*side, .81, 1.22, .044, .11, .73)
            for r in (23.55, 24.53):
                for k in range(n):
                    m.rod(cornice, arch(r,pi*k/n,.09), arch(r,pi*(k+1)/n,.09), .126, n=5)
            for i in range(80):
                a = pi*(i+.5)/80
                m.rod(bronze, arch(24.08,a,.08), arch(24.43,a,.08), .064, n=4)
    m.part = "Eighteen-foot clock"
    # The projecting dial spans the two central uprights.
    m.rod(bronze, (0,.49,20.3), (0,1.03,20.3), 3.04, n=n)
    for mat, r, y in [(bronze, 3.04, 1.03), (clock, 2.74, 1.07)]:
        pts = [(x, y, 20.3+z) for x, z, _ in ring(r, 0, n)]
        m.face(mat, *reversed(pts))
    if not m.far:
        for j in range(12):
            a = tau*j/12
            m.rod(bronze, (2.04*sin(a), 1.15, 20.3+2.04*cos(a)), (2.67*sin(a), 1.15, 20.3+2.67*cos(a)), .146, n=5)
            m.rod(bronze, (1.33*sin(a), 1.11, 20.3+1.33*cos(a)), (2.05*sin(a), 1.11, 20.3+2.05*cos(a)), .048, n=4)
        if m.near:
            for j in range(60):
                a = tau*j/60
                m.rod(bronze, (2.51*sin(a),1.12,20.3+2.51*cos(a)), (2.7*sin(a),1.12,20.3+2.7*cos(a)), .035, n=4)
    for x, z in [(-1.4, .68), (1.92, 1.17)]:
        m.rod(hands, (0, 1.34, 20.3), (x, 1.34, 20.3+z), .181, .127, 6)
    m.part = "Cascading fountain on the axis of the clock"
    water = paint("Green-blue water", "#5fa39c", "metal", 8, metal=.55, rough=.55)
    foam = paint("Water over the lips", "#cfe3df", "plain", 4)
    basin = paint("Pale basin concrete", "#e4dccb", "limestone", 6)
    count = (12, 6, 3)[m.lod]
    step = 30/count
    for j in range(count):
        y = 32+(j+.5)*step
        h = 1.3-3.1*j/count
        m.block(basin, 0, y, -5.4, 14.4, step+.01, h+5.4)
        m.block(water, 0, y, h, 12.6, step, .08)
        if not m.far:
            m.block(foam, 0, y+step/2-.07, h-3.1/count, 12.6, .16, 3.1/count+.11)
    for s in (-1, 1):
        # One sloping cheek wall to each side, so the steps lie inside a basin.
        rows = [[(s*6.3-.5, y, -5.4), (s*6.3+.5, y, -5.4), (s*6.3+.5, y, top), (s*6.3-.5, y, top)]
                for y, top in ((62, -1.3), (32, 1.82))]
        m.loft(basin, rows, top=True, bottom=True)
    # The wider pool at the foot, to the far end of the mapped basin.
    m.block(basin, 0, 69, -5.4, 20, 14, 3.1)
    m.block(water, 0, 69, -2.3, 18.4, 12.6, .09)
    course(m, basin, 0, 69, -2.3, 20, 14, .62, .8)



def capitol(m):
    stone = paint("Prairie limestone", "#d5c6ae", "ashlar", 9)
    pier = paint("Carved piers", "#ebdfc7", "limestone", 7)
    coursework = paint("Shadow courses", "#ac967a", "limestone", 6)
    shadow = paint("Arcade recess", "#4e463c", "plain", 8)
    light = paint("Recessed windows", "#5a524a", "panes", 7, glow=.63, group=2)
    roof = paint("Flat lead roof", "#666562", "roof_gravel", 8)
    gold = paint("Gold mosaic", "#bd9249", "metal", 5, metal=.83, rough=.96, glow=.18, group=0)
    bronze = paint("Verdigris", "#528877", "copper", 5)
    n = (48, 24, 12)[m.lod]
    m.part = "Four open courtyards"
    course(m, stone, 0, 0, -2.45, 133.2, 133.2, 16.1, 19.1)
    course(m, roof, 0, 0, 13.65, 132, 132, .44, 18.1)
    course(m, pier, 0, 0, 13.47, 134, 134, .84, 1.04)
    course(m, coursework, 0, 0, 3.18, 133.7, 133.7, .52, .71)
    m.block(stone, 0, 0, -1.6, 30.6, 132.6, 19.4)
    m.block(stone, 0, 0, -1.6, 131.9, 27.8, 19.5)
    for s in (-1, 1):
        m.block(stone, s*35.1, 0, 16, 22, 24, 7.38)
        m.block(stone, 0, s*35.1, 16, 24, 22, 7.38)
        m.block(roof, 0, s*56, 17.71, 29, 19, .69)
        m.block(roof, s*56, 0, 17.88, 19, 27, .62)
        for j in range(n//2):
            a, b = tau*j/n, tau*(j+1)/n
            def vault(t, y):
                return (11.98*cos(t), y*s, 23.25+3.13*sin(t))
            pts = [vault(a, 23), vault(b, 23), vault(b, 46), vault(a, 46)]
            m.face(roof, *(reversed(pts) if s > 0 else pts))
        m.block(roof, s*35, 0, 23.36, 22, 24, .36)
    m.part = "Colonnades and vertical window reveals"
    def bay(mat, u, r, z, w, d, h):
        m.block(mat, u*cos(a)-r*sin(a), u*sin(a)+r*cos(a), z, w, d, h, a)
    for side in range(4):
        a = side*pi/2
        if not m.far:
            for i in range(12):
                for s in (-1, 1):
                    x = s*(17.62+4.07*i)
                    bay(light, x, 66.65, 4.37, 2.08, .21, 6.32)
                    bay(shadow, x, 66.65, .78, 1.9, .21, 1.6)
                    if m.near:
                        bay(coursework, x, 66.83, 8.32, 2.2, .44, .22)
                        bay(pier, x+1.9*s, 66.72, 3.74, .48, .36, 9.45)
                        bay(shadow, x, 47.42, 4.5, 1.95, .36, 6.26)
            for s in (-1, 1):
                for j in range(6):
                    u = s*(18.4+4.83*j)
                    bay(shadow, u, 13.93, 8.18, 3.35, .29, 5)
                    pts = [(u+1.675*cos(k*pi/10), 13.98, 13.17+1.675*sin(k*pi/10)) for k in range(11)]
                    m.face(shadow, *[(x*cos(a)-y*sin(a), x*sin(a)+y*cos(a), z) for x,y,z in reversed(pts)])
        bay(stone, 0, 64.8, 0, 25.4, 6.4, 20.65)
        for i in (-1, 0, 1):
            bay(light, 4.52*i, 68.14, 10.1, 2.96, .34, 8.18)
        bay(coursework, 0, 67.96, 9.2, 25.6, .74, .66)
        bay(shadow, 0, 68.18, 3.54, 12.42, .39, 5.6)
        for i in (-1.5, -.5, .5, 1.5):
            bay(pier, 3.7*i, 68.54, 3.5, .91, 1.3, 5.65)
        if side == 0:
            count = 22 if m.near else 6
            for j in range(count):
                bay(stone, 0, 68.9+(j+.5)*17/count, -.5, 19, 17/count+.05, 4.39-3.75*j/count)
    # 400 ft to the top of the Sower. From the courtyard roofs up, the shaft and
    # gallery share one vertical scale, so that the dome springs at 103.5 m.
    squeeze = (103.5-14)/(110.27-14)
    m.transform = lambda p: (p[0], p[1], 14+(p[2]-14)*squeeze) if p[2] > 14 else p
    m.part = "Stepped tower shaft and engaged columns"
    for w,z,h in [(34.4, 14, 15.4), (28.6, 29, 7), (22.6, 35, 49), (20.94, 84, 6), (18.43, 90, 15.2), (16.8, 105, 5.2)]:
        m.block(stone, 0, 0, z, w, w, h)
        if not m.far:
            course(m, pier, 0, 0, z+h-.33, w+.46, w+.46, .43, .65)
    for side in range(4):
        a = pi*side/2
        for i in range(-3, 4):
            u = 1.88*i
            bay(shadow, u, 11.35, 38.2, .82, .25, 37.63)
            if not m.far:
                bay(pier, u-.82, 11.44, 37, .46, .48, 40.6)
                bay(shadow, u, 11.31, 78.3, .85, .18, 2.6)
            if m.near:
                for f in range(11):
                    bay(coursework, u, 11.48, 39.12+3.4*f, .9, .22, .64)
        for i in range(-1, 2):
            bay(shadow, i*2.19, 9.23, 90.92, 1.31, .31, 12.13)
            if m.near:
                for u in (-.78, .78):
                    bay(pier, i*2.19+u, 9.39, 91, .22, .42, 12.15)
                bay(coursework, i*2.19, 9.31, 90.42, 2.21, .49, .48)
        for i in (-1, 1):
            bay(pier, 9.32*i, 11.06, 31, 3.7, 1.47, 53.29)
            bay(pier, 7.89*i, 9.09, 86, 2.41, 1.29, 18.66)
            if not m.far:
                bay(coursework, 8.13*i, 9, 103.7, 2.9, 1.98, 1.2)
                bay(pier, 8.13*i, 9, 105, 1.5, 1.43, 3.09)
            if m.near:
                for z in (82.44, 83.38):
                    bay(coursework, 9.32*i, 11.79, z, 3.51, .22, .19)
                for j in range(3):
                    bay(shadow, (8.6+j*.73)*i, 11.84, 77.96, .32, .16, 2.86)
    m.part = "Mosaic frieze and octagonal gallery"
    blue = paint("Cobalt tesserae", "#58748a", "plain", 4)
    ochre = paint("Ochre tesserae", "#d6a34e", "metal", 5, metal=.35)
    m.lathe(stone, [(9.44, 104.18), (9.44, 109.48), (8.48, 110.32)], n, top=True)
    for i in range(8):
        a = i*pi/4
        bay(blue, 0, 9.45, 106.07, 6.26, .15, 3.64)
        if not m.far:
            for sign in (-1, 1):
                bay(pier, 3.33*sign, 9.48, 105.68, .63, .76, 4.57)
                for z in (106.17, 107.41):
                    def edge(u, h):
                        return (u*cos(a)-9.63*sin(a), u*sin(a)+9.63*cos(a), h)
                    m.rod(ochre, edge(0,z+1.67), edge(2.91*sign,z), .19, n=4)
            bay(coursework, 0, 9.53, 109.71, 6.51, .36, .37)
            bay(pier, 0, 9.62, 105.48, 6.53, .39, .45)
            if m.near:
                for j in range(-3, 4):
                    bay(shadow, j*.81, 9.51, 104.54, .48, .11, .57)
                for j in range(-2, 3):
                    bay(ochre, j*1.12, 9.55, 109.32, .83, .16, .16)
                bay(ochre, 0, 9.56, 106.21, 4.42, .15, .11)
                bay(ochre, 0, 9.56, 106.47, 2.71, .15, .12)
    m.transform = lambda p: p
    m.part = "Gilded dome"
    m.curves.add(m.part)
    dome(m, gold, 0, 0, 103.5, 8.48, 8.63, n, (18, 9, 5)[m.lod])
    rim(m, blue, 8.51, 103.51, .46, n)
    m.part = "The Sower above the sheaf"
    # The sheaf pedestal is 13.5 ft, the Sower above it 19 ft.
    m.lathe(bronze, [(.98, 111.9), (.75, 114), (1.05, 115.67), (.96, 116.17)], 12, top=True)
    m.transform = lambda p: (p[0], p[1], p[2]-4.25)
    # Separate stride, bag, lowered head and throwing hand against the sky.
    for side in (-1, 1):
        knee = (side*.62, .18*side, 121.74)
        m.rod(bronze, (side*.73, 0, 120.33), knee, .17, .24, 7)
        m.rod(bronze, knee, (side*.29, 0, 122.92), .24, .39, 8)
    m.loft(bronze, [ring(r, z, 9, x) for x, r, z in [(.04,.68,122.62),(.13,.51,123.44),
                                                       (.36,.74,124.48),(.47,.31,125.11)]], bottom=True, top=True)
    m.lathe(bronze, [(.28, 124.91), (.42, 125.56), (.34, 125.96), (.14, 126.15)], 9, .58, .05, top=True)
    m.rod(bronze, (.75,.02,124.56), (1.76,.1,124.26), .32, .2, 7)
    m.rod(bronze, (1.76,.1,124.26), (2.1,.43,123.56), .22, .15, 6)
    m.rod(bronze, (-.18,.16,124.55), (-.93,.4,123.12), .34, .2, 7)
    m.lathe(bronze, [(.18,122.45),(.54,122.75),(.45,123.42)], 8, -.64,.32,top=True)
    if m.near:
        for i in range(12):
            a = tau*i/12
            # Ears of the sheaf, written in the figure's coordinates.
            m.rod(bronze, polar(.76,a,117.97), polar(1.03,a,120.17), .074, n=4)
        m.rod(bronze, (.84,.23,124.59), (-.65,.74,123.26), .121, n=5)
    m.transform = lambda p: p


MODELS = {"griffith-observatory": griffith, "union-terminal": terminal, "nebraska-capitol": capitol}
