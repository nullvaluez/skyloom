"""Parts of an American suburban house at true size. A wall frame P(u, z, out) gives world points: u along the wall, out away from it."""
import numpy as np
from geo import Geo, cut
IN = .0254

def wall(ox, oy, dx, dy):
    """Frame of a wall that starts at (ox, oy) and runs along (dx, dy); 'out' is to the right hand of the run."""
    nx, ny = dy, -dx
    return lambda u, z, o=0.: (ox + dx*u + nx*o, oy + dy*u + ny*o, z)

def siding(g, P, u0, u1, z0, z1, holes=(), top=None, exposure=.1016, butt=.0125, rng=None):
    """Lap siding: every course leans out to its lower edge and throws a real shadow. top(z) gives (u0, u1) of a gable. h: how far below the course above, in courses."""
    z = z0
    while z < z1 - .004:
        zt = min(z + exposure, z1); cuts = sorted({z, zt, *[h for q in holes for h in (q[2], q[3]) if z < h < zt]})
        joints = sorted(rng.uniform(u0, u1, max(1, int((u1-u0)/3.6))))
        for a, b in zip(cuts, cuts[1:]):
            L0, R0 = top(a) if top else (u0, u1); L1, R1 = top(b) if top else (u0, u1)
            if R0 - L0 < .01: continue
            hs = [(q[0], q[1]) for q in holes if q[2] < b - 1e-6 and q[3] > a + 1e-6]; e = 1e-4
            for x, y in cut(L0, R0, hs):
                pieces = [x] + [j for j in joints if x + .2 < j < y - .2] + [y]
                for k, (p, q) in enumerate(zip(pieces, pieces[1:])):
                    t = float(rng.uniform(.2, .8)); lift = .0012*(k % 2); oa = .002 + butt*(1-(a-z)/exposure) + lift; ob = .002 + butt*(1-(b-z)/exposure) + lift
                    pt, qt = max(p, L1), min(q, R1)
                    if qt - pt < .002: pt = qt = (pt+qt)/2
                    ha, hb = 1-(a-z)/exposure, 1-(b-z)/exposure; g.quad(P(p, a, oa), P(q, a, oa), P(qt, b, ob), P(pt, b, ob), t, (ha, ha, hb, hb))
                    if abs(a - z) < 1e-6: g.quad(P(p, a, 0), P(q, a, 0), P(q, a, oa), P(p, a, oa), t)
        z += exposure

def bricks(g, mortar, P, u0, u1, z0, z1, holes=(), top=None, rng=None, L=.194, H=.0572, J=.0095, D=.03, soldier=()):
    """Running bond, every brick a body of its own, mortar 6 mm back."""
    row, z = 0, z0
    while z + H*.6 < z1:
        a, b = z, min(z+H, z1); u = u0 - (row % 2)*(L+J)/2; Lz, Rz = top(b) if top else (u0, u1)
        hs = [(q[0], q[1]) for q in holes if q[2] < b - .008 and q[3] > a + .008]
        while u < u1:
            for x, y in cut(max(u, Lz), min(u+L, Rz), hs) if min(u+L, Rz) > max(u, Lz) else ():
                if y - x < .02: continue
                t = float(np.clip(rng.normal(.5, .2), 0, 1)); j = rng.uniform(-.0014, .0014, 8); d = D + float(rng.uniform(-.0016, .0016)); c = .0035
                A = [(x+j[0], a+j[1]), (y+j[2], a+j[3]), (y+j[4], b+j[5]), (x+j[6], b+j[7])]; m = [(A[0][0]+c, A[0][1]+c), (A[1][0]-c, A[1][1]+c), (A[2][0]-c, A[2][1]-c), (A[3][0]+c, A[3][1]-c)]
                i = g.pts([P(p, q, 0) for p, q in A] + [P(p, q, d-c) for p, q in A] + [P(p, q, d) for p, q in m], t)
                for k in range(4):
                    n = (k+1) % 4; g.f += [(i+k, i+n, i+4+n, i+4+k), (i+4+k, i+4+n, i+8+n, i+8+k)]
                g.f.append((i+8, i+9, i+10, i+11))
            u += L + J
        z += H + J; row += 1
    zs = sorted({z0, z1, *[h for q in holes for h in q[2:4] if z0 < h < z1]})
    for a, b in zip(zs, zs[1:]):
        n = 1 if not top else 14
        for s in range(n):
            p, q = a+(b-a)*s/n, a+(b-a)*(s+1)/n; Lz, Rz = top(q) if top else (u0, u1)
            for x, y in cut(Lz, Rz, [(w[0], w[1]) for w in holes if w[2] < q-1e-6 and w[3] > p+1e-6]) if Rz > Lz else ():
                mortar.quad(P(x, p, D-.006), P(y, p, D-.006), P(y, q, D-.006), P(x, q, D-.006))

def shingles(g, O, U, V, N, width, slope, rng, exposure=.143, inside=None):
    """Laminated asphalt shingles: courses of tabs with two thicknesses. inside(u, v) says where there is roof."""
    O, U, V, N = (np.array(a, float) for a in (O, U, V, N)); v = 0.; at = lambda u, w, n: O + U*u + V*w + N*n
    g.quad(at(0, 0, .002), at(width, 0, .002), at(width, slope, .002), at(0, slope, .002), .3)
    while v < slope - .01:
        u = -float(rng.uniform(0, .2)); top = min(v+exposure*1.05, slope); bend = rng.uniform(-.0022, .0022)
        while u < width:
            w = float(rng.choice([.09, .14, .18, .24, .30], p=[.14, .24, .26, .22, .14])); a, b = max(u, 0), min(u+w, width); u += w
            if b - a < .01: continue
            if inside and not inside((a+b)/2, v + exposure*.5): continue
            n = float(rng.choice([.0045, .0095])) + float(rng.uniform(0, .0012)); t = float(np.clip(rng.normal(.5, .24), 0, 1)); y = v + bend + float(rng.uniform(-.0015, .0015))
            i = g.pts([at(a, y, 0), at(b, y, 0), at(b, y, n), at(a, y, n), at(b, top, .003), at(a, top, .003)], t); g.f += [(i, i+1, i+2, i+3), (i+3, i+2, i+4, i+5), (i, i+3, i+5), (i+1, i+4, i+2)]
        v += exposure

def raised(g, P, u0, u1, z0, z1, face, deep=.009, edge=.028, tone=.5):
    """A raised panel: a groove round it, a slope, a field."""
    r = lambda k, o: [P(u0+k, z0+k, o), P(u1-k, z0+k, o), P(u1-k, z1-k, o), P(u0+k, z1-k, o)]
    rows = [r(0, face), r(.006, face-deep), r(.012, face-deep), r(edge, face-.0015)]; base = [g.pts(q, tone) for q in rows]
    for a, b in zip(base, base[1:]):
        for k in range(4): n = (k+1) % 4; g.f.append((a+k, a+n, b+n, b+k))
    g.f.append(tuple(range(base[-1], base[-1]+4)))

def field(g, P, u0, u1, z0, z1, face, panels, tone=.5):
    """A flat face with rectangles left out for its panels."""
    us = sorted({u0, u1, *[u for p in panels for u in p[:2]]}); zs = sorted({z0, z1, *[z for p in panels for z in p[2:]]})
    for a, b in zip(us, us[1:]):
        for c, d in zip(zs, zs[1:]):
            m, n = (a+b)/2, (c+d)/2
            if not any(p[0] < m < p[1] and p[2] < n < p[3] for p in panels): g.quad(P(a, c, face), P(b, c, face), P(b, d, face), P(a, d, face), tone)

def pbox(g, P, u0, u1, z0, z1, o0, o1, tone=.5, bevel=.002):
    """A box in a wall's frame, with a small chamfer in front."""
    b = min(bevel, (u1-u0)*.4, (z1-z0)*.4, (o1-o0)*.4); r = lambda k, o: [P(u0+k, z0+k, o), P(u1-k, z0+k, o), P(u1-k, z1-k, o), P(u0+k, z1-k, o)]
    base = [g.pts(q, tone) for q in (r(0, o0), r(0, o1-b), r(b, o1))]
    for a, c in zip(base, base[1:]):
        for k in range(4): n = (k+1) % 4; g.f.append((a+k, a+n, c+n, c+k))
    g.f.append(tuple(range(base[-1], base[-1]+4)))

def window(G, P, u, z, w, h, face, rng, grid=(2, 2), casing=.09, inside='blind', lamp=False, shutters=False, room=(-9, 99)):
    """Double hung window: casing, sill, frame, two sashes, bars between the panes, glass, and a room behind."""
    t, v = G['trim'], G['vinyl']; c = casing
    pbox(t, P, u-c, u, z-.02, z+h, 0, face+.022); pbox(t, P, u+w, u+w+c, z-.02, z+h, 0, face+.022)
    pbox(t, P, u-c-.015, u+w+c+.015, z+h, z+h+c*1.15, 0, face+.027); pbox(t, P, u-c-.03, u+w+c+.03, z+h+c*1.15, z+h+c*1.15+.022, 0, face+.048)
    i = t.pts([P(u-c-.03, z-.055, 0), P(u+w+c+.03, z-.055, 0), P(u+w+c+.03, z-.055, face+.055), P(u-c-.03, z-.055, face+.055), P(u-c-.03, z-.026, face+.055), P(u+w+c+.03, z-.026, face+.055), P(u+w+c+.03, z, 0), P(u-c-.03, z, 0)])
    t.f += [(i, i+3, i+2, i+1), (i+3, i+4, i+5, i+2), (i+4, i+7, i+6, i+5), (i, i+7, i+4, i+3), (i+1, i+2, i+5, i+6)]
    f = .038; back = -.10
    for a, b, d, e in ((u, u+f, z, z+h), (u+w-f, u+w, z, z+h), (u+f, u+w-f, z+h-f, z+h), (u+f, u+w-f, z, z+f)): pbox(v, P, a, b, d, e, back, face-.012)
    r = .044; mid = z + h/2
    for (a, b), o in (((mid-.02, z+h-f), face-.030), ((z+f, mid+.024), face-.062)):
        x0, x1 = u+f, u+w-f
        for p, q, d, e in ((x0, x0+r, a, b), (x1-r, x1, a, b), (x0+r, x1-r, b-r, b), (x0+r, x1-r, a, a+r)): pbox(v, P, p, q, d, e, o-.03, o)
        gx0, gx1, gz0, gz1 = x0+r, x1-r, a+r, b-r; tilt = rng.uniform(-.0016, .0016, 4)
        G['glass'].quad(P(gx0, gz0, o-.012+tilt[0]), P(gx1, gz0, o-.012+tilt[1]), P(gx1, gz1, o-.012+tilt[2]), P(gx0, gz1, o-.012+tilt[3]))
        for k in range(1, grid[0]): s = gx0+(gx1-gx0)*k/grid[0]; pbox(v, P, s-.008, s+.008, gz0, gz1, o-.024, o-.016)
        for k in range(1, grid[1]): s = gz0+(gz1-gz0)*k/grid[1]; pbox(v, P, gx0, gx1, s-.008, s+.008, o-.024, o-.016)
    pbox(v, P, u+w/2-.035, u+w/2+.035, mid+.024, mid+.038, face-.062, face-.034)          # the lock
    if inside == 'blind':
        low = z + f + (h-2*f)*float(rng.uniform(.0, .55)); s = z+h-f-.05
        while s > low:
            a = .62; dz, do = .0125*np.sin(a), .0125*np.cos(a); y = -.155+face; bow = .001
            G['blind'].quad(P(u+f+.01, s-dz, y+do), P(u+w-f-.01, s-dz, y+do), P(u+w-f-.01, s+dz, y-do), P(u+f+.01, s+dz, y-do)); s -= .0215
        pbox(G['blind'], P, u+f+.01, u+w-f-.01, low-.02, low, face-.17, face-.14)
    if inside in ('curtain', 'sheer'):
        for a, b in ((u-.05, u+w*.27), (u+w*.73, u+w+.05)) if inside == 'curtain' else ((u-.05, u+w+.05),):
            n = 60; x = np.linspace(a, b, n); y = face-.22 + .035*np.sin((x-a)*2*np.pi/.105 + rng.uniform(0, 6)) + .012*np.sin((x-a)*2*np.pi/.043)
            G['curtain'].loft([[P(p, z0, q) for p, q in zip(x, y)] for z0 in np.linspace(z-.45, z+h+.12, 4)])
    # the room: floor, ceiling, walls, a picture, a lamp
    R = G['room']; a, b, lo, hi, d = max(u-1.2, room[0]+.15), min(u+w+1.3, room[1]-.15), z-.85, z+h+.35, -4.2; k = face-.24
    R.quad(P(a, lo, k), P(b, lo, k), P(b, lo, d), P(a, lo, d), .15); R.quad(P(a, hi, k), P(a, hi, d), P(b, hi, d), P(b, hi, k), .95)
    R.quad(P(a, lo, d), P(b, lo, d), P(b, hi, d), P(a, hi, d), .7); R.quad(P(a, lo, k), P(a, lo, d), P(a, hi, d), P(a, hi, k), .7); R.quad(P(b, lo, k), P(b, hi, k), P(b, hi, d), P(b, lo, d), .7)
    for p, q, m, n in ((a, u-c*.2, lo, hi), (u+w+c*.2, b, lo, hi), (u-c*.2, u+w+c*.2, lo, z-.03), (u-c*.2, u+w+c*.2, z+h+.03, hi)): R.quad(P(p, m, k), P(p, n, k), P(q, n, k), P(q, m, k), .7)
    pbox(G['dark'], P, u+w*.25, u+w*.25+.9, z+.25, z+.95, d, d+.03); pbox(G['dark'], P, u+w*.1, u+w*.1+1.9, lo, lo+.8, d+.2, d+1.1, bevel=.08)
    if lamp:
        c0 = P(u+w*.72, lo+1.05, d+1.0); G['lamp'].lathe(c0, [(.16, 0), (.11, .26)], 18); G['dark'].lathe((c0[0], c0[1], lo), [(.10, 0), (.02, .04), (.02, 1.05)], 10)
    if shutters:
        for a in (u-c-.02-.36, u+w+c+.02):
            S = G['shutter']; b = a+.36; o = face+.03; s = .05; ps = [(a+s, b-s, z+.03+s, z+h*.46), (a+s, b-s, z+h*.46+s, z+h-s)]
            field(S, P, a, b, z-.01, z+h+.01, o, ps); pbox(S, P, a, b, z-.01, z+h+.01, face, o-.012)
            for p, q, m, n in ps:
                y = m
                while y < n - .01: S.quad(P(p, y, o-.004), P(q, y, o-.004), P(q, min(y+.036, n), o-.012), P(p, min(y+.036, n), o-.012)); S.quad(P(p, y, o-.013), P(q, y, o-.013), P(q, y, o-.004), P(p, y, o-.004)); y += .034
            for e0, e1, m, n in ((a, a+.001, z-.01, z+h+.01), (b-.001, b, z-.01, z+h+.01)): pbox(S, P, e0, e1, m, n, face, o)

def door(G, P, u, z, w, h, face, rng):
    """Six panel door with frame, threshold, side light, handle and lock."""
    t, c = G['trim'], .10
    side = .36; x1 = u + w + .07 + side
    pbox(t, P, u-c, u, z, z+h+.02, 0, face+.024); pbox(t, P, x1, x1+c, z, z+h+.02, 0, face+.024); pbox(t, P, u+w, u+w+.07, z, z+h, -.1, face-.01)
    for e in ((u-.02, u, z, z+h), (x1, x1+.02, z, z+h), (u-.02, x1+.02, z+h-.004, z+h+.016)): pbox(t, P, *e, -.12, face+.004)          # the frame itself: without it one looks past the door from the side
    pbox(t, P, u-c-.02, x1+c+.02, z+h, z+h+.15, 0, face+.03); pbox(t, P, u-c-.05, x1+c+.05, z+h+.15, z+h+.185, 0, face+.07)
    pbox(G['metal'], P, u, x1, z-.02, z+.022, -.1, face+.03)
    o = face-.055; s, D = .115, G['door']; m = (u+u+w)/2; rows = [(z+.24, z+.80), (z+.93, z+1.52), (z+1.64, z+h-.12)]
    ps = [(a, b, q, r) for q, r in rows for a, b in ((u+s, m-.055), (m+.055, u+w-s))]; field(D, P, u, u+w, z+.012, z+h, o, ps)
    for p in ps: raised(D, P, *p, o, .012, .045)
    pbox(D, P, u, u+w, z+.012, z+h, o-.045, o-.016)
    a, b = u+w+.07, x1; ps = [(a+.07, b-.07, z+.74, z+h-.10)]; field(t, P, a, b, z, z+h, o, ps); raised(t, P, a+.07, b-.07, z+.12, z+.62, o+.0004, .008, .03)
    G['glass'].quad(P(ps[0][0], ps[0][2], o-.012), P(ps[0][1], ps[0][2], o-.012), P(ps[0][1], ps[0][3], o-.012), P(ps[0][0], ps[0][3], o-.012))
    for e in ((ps[0][0]-.018, ps[0][0]), (ps[0][1], ps[0][1]+.018)): pbox(t, P, *e, ps[0][2]-.018, ps[0][3]+.018, o-.01, o+.008)
    for e in ((ps[0][2]-.018, ps[0][2]), (ps[0][3], ps[0][3]+.018)): pbox(t, P, ps[0][0], ps[0][1], *e, o-.01, o+.008)
    R = G['room']; R.quad(P(a, z, -3), P(b, z, -3), P(b, z+h, -3), P(a, z+h, -3), .7); R.quad(P(a-.3, z, -.2), P(b+.3, z, -.2), P(b+.3, z, -3), P(a-.3, z, -3), .15)
    k = u + .068; H = G['handle']; pbox(H, P, k-.032, k+.032, z+.90, z+1.16, o, o+.012, bevel=.006)
    H.tube([P(k, z+1.14, o+.01), P(k, z+1.12, o+.052), P(k, z+1.04, o+.062), P(k, z+.95, o+.052), P(k, z+.925, o+.01)], .0085, 10); pbox(H, P, k-.036, k+.036, z+1.24, z+1.31, o, o+.018, bevel=.016)
    H.tube([P(k, z+1.275, o+.018), P(k, z+1.275, o+.028)], .017, 16)

def garage(G, P, u, z, w, h, face, rng):
    """Sectional door: four sections, eight raised panels each, glass in the top one."""
    t, D, c = G['trim'], G['garage'], .11; o = face-.09
    pbox(t, P, u-c, u, z, z+h, 0, face+.022); pbox(t, P, u+w, u+w+c, z, z+h, 0, face+.022); pbox(t, P, u-c-.02, u+w+c+.02, z+h, z+h+.16, 0, face+.028); pbox(t, P, u-c-.04, u+w+c+.04, z+h+.16, z+h+.185, 0, face+.06)
    for a, b in ((u, u+.03), (u+w-.03, u+w)): pbox(t, P, a, b, z, z+h, o, face-.004)
    s = h/4
    for k in range(4):
        a, b = z+k*s+.004, z+(k+1)*s-.004; n = 8; m = w/n; ps = [(u+i*m+.05, u+(i+1)*m-.05, a+.085, b-.085) for i in range(n)]; off = float(rng.uniform(-.0015, .0015)); field(D, P, u, u+w, a, b, o+off, ps)
        for i, p in enumerate(ps):
            if k == 3:
                G['glass'].quad(P(p[0], p[2], o-.012), P(p[1], p[2], o-.012), P(p[1], p[3], o-.012), P(p[0], p[3], o-.012))
                for e in ((p[0]-.02, p[0]), (p[1], p[1]+.02)): pbox(D, P, *e, p[2]-.02, p[3]+.02, o-.01, o+.01)
                for e in ((p[2]-.02, p[2]), (p[3], p[3]+.02)): pbox(D, P, p[0], p[1], *e, o-.01, o+.01)
            else: raised(D, P, *p, o+off, .010, .032)
        D.quad(P(u, b, o+off), P(u+w, b, o+off), P(u+w, b, o-.03), P(u, b, o-.03)); D.quad(P(u, a, o-.03), P(u+w, a, o-.03), P(u+w, a, o+off), P(u, a, o+off))
    pbox(G['rubber'], P, u, u+w, z-.012, z+.02, o-.04, o+.006); R = G['dark']; R.quad(P(u-.15, z, -.5), P(u+w+.15, z, -.5), P(u+w+.15, z+h+.3, -.5), P(u-.15, z+h+.3, -.5)); pbox(t, P, u-.02, u+w+.02, z+h-.004, z+h+.10, o-.02, .0)

def gutter(G, a, b, out, z, rng, spout=None, ground=0., toward=None):
    """K-style gutter from a to b (x, y), out = unit vector away from the wall. A down pipe with elbows at `spout` (0 or 1)."""
    a, b, out = (np.array(q, float) for q in (a, b, out)); prof = [(0, .127), (0, 0), (.080, 0), (.086, .018), (.104, .050), (.121, .074), (.123, .112), (.131, .116), (.131, .127), (.121, .127)]; n = 24
    g = G['gutter']; rows = []
    for k in range(n+1):
        p = a + (b-a)*k/n; sag = -.004*np.sin(np.pi*((k*4/n) % 1)) - .012*k/n
        rows.append([(p[0]+out[0]*o, p[1]+out[1]*o, z-.127+q+sag) for o, q in prof])
    first = len(g.f); g.loft(rows); [g.f.append(tuple(i for i in (g.pts(r) + np.arange(len(r)))[::s])) for r, s in ((rows[0], 1), (rows[-1], -1))]; g.outward(first, True)
    if spout is not None:
        p = (a, b)[spout] + (b-a)/np.linalg.norm(b-a)*(.10 if spout == 0 else -.10); w = p + out*.012 if toward is None else np.array(toward, float); q = p + out*.075
        d = (b-a)/np.linalg.norm(b-a)
        def pipe(path):
            rows = []; path = [np.array(c, float) for c in path]; rib, dep = .038, .026
            for i, c in enumerate(path):   # the ring stands square to the way of the pipe, or an elbow comes out flat
                T = path[min(i+1, len(path)-1)]-path[max(i-1, 0)]; T /= np.linalg.norm(T); e1 = np.array([d[0], d[1], 0.]); e1 -= T*(e1 @ T); e1 /= np.linalg.norm(e1); e2 = np.cross(e1, T); ring = [(-rib, -dep), (-rib*.33, -dep), (-rib*.2, -dep+.006), (rib*.2, -dep+.006), (rib*.33, -dep), (rib, -dep), (rib, dep), (rib*.33, dep), (rib*.2, dep-.006), (-rib*.2, dep-.006), (-rib*.33, dep), (-rib, dep)]
                rows.append([c + e1*x + e2*y for x, y in ring])
            g.loft(rows, .5, True)
        e = w + out*.032
        pipe([(q[0], q[1], z-.12), (q[0], q[1], z-.18), (e[0], e[1], z-.36), (e[0], e[1], z-.43), (e[0], e[1], ground+.22), (e[0]+out[0]*.03, e[1]+out[1]*.03, ground+.13), (e[0]+out[0]*.26, e[1]+out[1]*.26, ground+.07)])
        for s in (.25, .7): c = ground + (z-ground)*s; g.box(e[0]-abs(d[0])*.052-.004, e[0]+abs(d[0])*.052+.004, e[1]-abs(d[1])*.052-.034, e[1]+abs(d[1])*.052+.034, c, c+.025)
