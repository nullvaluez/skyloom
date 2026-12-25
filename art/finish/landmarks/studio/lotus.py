"""The ten unequal galleries of the ArtScience Museum surrounding its open oculus."""
from math import cos, sin, pi, tau
from build import paint, polar


def museum(m):
    skin = paint("White composite", "#e6e7e3", "metal", 8, metal=.08, lit=.24)
    lip = paint("Sunlit rim", "#f3f1e7", "metal", 4, metal=.17, lit=.36)
    glass = paint("Gallery skylight", "#40717f", "metal", 4, metal=.61, crown=.39)
    grey = paint("Steel basket", "#797c73", "metal", 3, lit=.37)
    water = paint("Lily pool", "#37635e", "metal", 28, metal=.5)
    n = [60, 30, 20][m.lod]
    m.part = "Water garden"
    m.lathe(grey, [(38, -3), (38, .95), (37.42, .95)], n)
    m.lathe(water, [(37.43, .84), (6.4, .84)], n)
    m.lathe(glass, [(8, -.1), (6, 4), (9.1, 11), (5.6, 13), (5.6, 1)], n)
    m.lathe(skin, [(6, 6), (13.6, 10.5), (12.8, 15), (5.6, 12.6)], n)
    if not m.far:
        for i in range(20):
            a = i*tau/20
            for d in [-1, 1]:
                m.rod(grey, polar(9, a, .21), polar(14.4, a+d*.41, 10.94), .24)
    # Cross-sections sweep up and flatten into a glazed end. The inner
    # slopes drain towards the centre. The opposite edge has much shorter fingers.
    lengths = [32, 35, 31, 26, 31, 39, 40, 37, 34, 36]
    heights = [28, 37, 49, 58, 44, 32, 25, 23, 21, 24]
    for j in range(10):
        m.part = "Gallery %02d" % (j+1)
        a = j*tau/10-.14
        count = [16, 7, 3][m.lod]
        across = [8, 4, 2][m.lod]
        def point(t, u, roof):
            radius = 10.1+(lengths[j]-10.1)*(t+.09*sin(pi*t)) - u*u*t**4*1.1
            width = (.308-.068*t**3)*radius
            # Rounded lower shell and a raked clerestory, facing the sky.
            rise = heights[j]-10.1
            radius -= (2.8+rise*.054)*t**2 if roof else 0
            z = 10.1 + (rise-6)*t**2 + 3.1*u*u*(.36+.64*t)
            if roof:
                z = 15.3+(rise-5.2)*(.29*t+.71*t*t)-.6*u*u
            return polar(radius, a, z, -u*width*sin(a), u*width*cos(a))
        for i in range(count):
            t, f = i/count, (i+1)/count
            for side in [-1, 1]:
                wall = [point(t, side, False), point(f, side, False), point(f, side, True), point(t, side, True)]
                m.face(skin, *(wall if side < 0 else reversed(wall)))
                if m.near:
                    m.rod(lip, point(t, side, True), point(f, side, True), .11, n=4)
                    m.rod(skin, point(t, side, False), point(f, side, False), .19, n=4)
            for k in range(across):
                u, v = -1+2*k/across, -1+2*(k+1)/across
                m.face(skin, point(t, v, False), point(f, v, False), point(f, u, False), point(t, u, False))
                m.face(skin, point(t, u, True), point(f, u, True), point(f, v, True), point(t, v, True))
        for k in range(across):
            u, v = -1+2*k/across, -1+2*(k+1)/across
            m.face(glass, point(1, u, False), point(1, v, False), point(1, v, True), point(1, u, True))
            if m.near:
                m.rod(lip, point(1, u, False), point(1, u, True), .106, n=4)
                for top in (True, False):
                    m.rod(lip, point(1, u, top), point(1, v, top), .21, n=5)
    m.part = "Oculus and lily gardens"
    m.lathe(grey, [(5.6, 12.62), (5.65, 13.03), (5.29, 13.03), (5.29, 8)], n)
    if m.near:
        lily = paint("Water lilies", "#618151", "plain")
        for j in range(8):
            a = j*tau/8
            m.rod(skin, polar(7, a, 1), polar(19.5, a, 11.2), .51, .92, 8)
            for i in range(45):
                b = a+.37*sin(9*i+j)
                x, y, _ = polar(29+5.3*sin(16*i+3*j), b, .9)
                m.face(lily, *[polar(.58+.35*cos(i), k*tau/7, .89+.012*(i%6), x, y) for k in range(7)])
