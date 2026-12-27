"""The reference scene: one suburban house front and its street, every part at its true size. No photograph, no downloaded surface.
  as a module    python scene.py out.png view=kerb w=960 h=540 spp=20 threads=4
  as a program   blender --background --python scene.py -- out.png view=kerb gpu=1
view: kerb door wide window drone down. More: sun= turn= (height and bearing of the sun), grass= (share of the blades), lens=, crop=x0,x1,y0,y1, lean=1 (light trees). The house and its number are invented."""
import bpy, sys, time, numpy as np, math, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from geo import *; from mats import *; from parts import *
ARGS = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:]; A = dict(a.split('=', 1) for a in ARGS[1:]); OUT = os.path.abspath(ARGS[0]); T0 = time.time()
opt = lambda k, d: type(d)(A.get(k, d))
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene
rng = np.random.default_rng(7); W = lambda *r: tuple(r)

# ---------------------------------------------------------------- materials
REDS = [(0, (.145, .045, .032)), (.35, (.23, .070, .045)), (.62, (.29, .098, .060)), (.85, (.20, .066, .058)), (1, (.36, .165, .10))]
TANS = [(0, (.25, .16, .11)), (.5, (.38, .27, .19)), (1, (.46, .36, .27))]
WOOD = [(0, (.045, .040, .036)), (.4, (.088, .078, .068)), (.75, (.125, .108, .090)), (1, (.17, .145, .12))]
COAL = [(0, (.028, .029, .032)), (.5, (.055, .057, .062)), (1, (.095, .097, .10))]
white = paint('trim', (.74, .73, .70)); M = dict(
    side=vinyl('siding', (.170, .225, .262)), trim=white, vinyl=paint('sash', (.80, .80, .78), .32, .15), glass=glass('glass'), blind=paint('blind', (.72, .71, .67), .5, .1), curtain=cloth('curtain', (.72, .69, .62)),
    room=plain('room', (.50, .44, .36), .9), dark=plain('dark', (.055, .042, .034), .5), lamp=light('lamp', (1., .62, .30), 9.), shutter=paint('shutter', (.018, .021, .026), .42, .2), door=paint('door', (.20, .018, .016), .24, .1),
    garage=paint('garage', (.73, .72, .69), .40, .3), gutter=paint('gutter', (.76, .75, .73), .33, .5), metal=metal('metal', (.62, .60, .56)), handle=metal('handle', (.30, .25, .19), .28), rubber=plain('rubber', (.02, .02, .02), .8),
    brick=brick('brick', REDS), mortar=rough_stone('mortar', (.40, .37, .325), 420., .0012), roof=shingle('roof', WOOD), conc=concrete('concrete'), base=concrete('foundation', (.34, .33, .31), broom=(4., 4., 4.)), black=paint('black', (.012, .012, .013), .35, .1))

# ---------------------------------------------------------------- the house
D2R = math.pi/180
def sloped(g, p, q, down, thick, y0, y1, tone=.5):
    """A board along p->q (x, z) in the plane of a gable, `down` deep below its upper edge."""
    p, q = np.array(p, float), np.array(q, float); d = (q-p)/np.linalg.norm(q-p); k = np.array([0, down/max(.2, abs(d[0]))])
    c = [p, q, q-k, p-k]; first = len(g.f); i = g.pts([(a[0], y, a[1]) for y in (y0, y1) for a in c], tone); g.f += [(i, i+1, i+2, i+3), (i+4, i+7, i+6, i+5)] + [(i+k, i+4+k, i+4+(k+1) % 4, i+(k+1) % 4) for k in range(4)]; g.outward(first)

def gable_roof(G, xc, half, ze, pitch, yf, yb, over=.30, rake=.28):
    """Roof with its ridge along y. ze: height of the wall's top."""
    c, s = math.cos(pitch), math.sin(pitch); L = (half+over)/c; zl = ze - over*math.tan(pitch) + .10; y0 = yf - rake
    shingles(G['roof'], (xc-half-over, yb, zl), (0, -1, 0), (c, 0, s), (-s, 0, c), yb-y0, L, rng); shingles(G['roof'], (xc+half+over, y0, zl), (0, 1, 0), (-c, 0, s), (s, 0, c), yb-y0, L, rng)
    zr = zl + (half+over)*math.tan(pitch); t = G['trim']
    for sx in (-1, 1): sloped(t, (xc+sx*(half+over), zl-.012), (xc, zr-.012), .175, 0, y0+.012, y0+.034); sloped(t, (xc+sx*(half+over), zl-.012), (xc, zr-.012), .045, 0, y0-.006, y0+.012); sloped(t, (xc+sx*(half+over-.02), zl-.17), (xc, zr-.17), .012, 0, y0+.03, yf+.02); sloped(t, (xc+sx*half, ze-.06), (xc, zr-.235), .14, 0, yf-.026-.02, yf-.01)
    y = y0
    while y < yb: # ridge caps
        b = min(y+.16, yb); t0 = float(np.clip(rng.normal(.5, .2), 0, 1)); w = .15
        for sx in (-1, 1): G['roof'].quad((xc, y, zr+.016), (xc, b, zr+.008), (xc+sx*w*c, b, zr+.006-w*s), (xc+sx*w*c, y, zr+.014-w*s), t0)
        G['roof'].poly([(xc-w*c, y, zr-w*s), (xc, y, zr), (xc+w*c, y, zr-w*s), (xc+w*c, y, zr+.014-w*s), (xc, y, zr+.016), (xc-w*c, y, zr+.014-w*s)], t0); y += .143
    for sx, spout in ((-1, None), (1, None)): # eaves: fascia, soffit
        x = xc+sx*(half+over); a, b = sorted((x-sx*.02, x)); t.box(a, b, y0+.03, yb, zl-.17, zl+.0); a, b = sorted((x-sx*.02, xc+sx*half)); t.box(a, b, y0+.03, yb, zl-.182, zl-.170)
    return zl, zr

def side_things(G, P):
    """What hangs and stands along the side of a house: meter and pipe, tap with a hose, dryer vent, air conditioner."""
    t, m, k, w = G['trim'], G['metal'], G['black'], G['gutter']
    u = 8.6; pbox(w, P, u-.14, u+.14, 1.45, 1.95, .012, .15, .5, .008); G['glass'].lathe((P(u, 0, .21)[0], P(u, 0, .21)[1], 1.66), [(.0, -.085), (.085, -.085), (.085, .085), (.0, .085)], 18); w.tube([P(u, 1.95, .07), P(u, 5.3, .07)], .024, 10); w.tube([P(u, .0, .07), P(u, 1.45, .07)], .024, 10)
    u = 7.7; m.tube([P(u, .62, .0), P(u, .62, .09), P(u, .57, .11)], .011, 8); reel = [P(u+.42+.19*math.cos(a)*(1+.004*a), .78+.19*math.sin(a)*(1+.004*a), .07+.045*math.sin(a*.37)) for a in np.linspace(0, 6.283*7, 260)]; k.tube(reel, .0085, 6); pbox(k, P, u+.36, u+.48, .72, .84, .0, .12, .5, .006); k.tube([P(u, .57, .11), P(u+.05, .34, .16), P(u+.2, .30, .14), P(u+.24, .62, .1)], .0085, 6)
    u = 5.6; pbox(t, P, u-.09, u+.09, .75, .93, .0, .035, .5, .004)
    for q in range(4): pbox(t, P, u-.08, u+.08, .76+q*.04, .765+q*.04, .03, .055, .4, .001)
    u = 4.9; q = G['conc']; a, b = P(u-.48, 0, .25), P(u+.48, 0, 1.21); q.box(min(a[0], b[0]), max(a[0], b[0]), min(a[1], b[1]), max(a[1], b[1]), -.2, .10, .5, .01); a, b = P(u-.38, 0, .35), P(u+.38, 0, 1.11); x0, x1, y0, y1 = min(a[0], b[0]), max(a[0], b[0]), min(a[1], b[1]), max(a[1], b[1])
    G['dark'].box(x0+.03, x1-.03, y0+.03, y1-.03, .11, .84); w.box(x0, x1, y0, y1, .82, .87, .5, .012); w.box(x0, x1, y0, y1, .10, .16, .5, .008)
    for q in range(24): z = .17+q*.027; w.box(x0+.004, x1-.004, y0+.004, y1-.004, z, z+.012)
    for x in (x0+.02, x1-.02):
        for y in (y0+.02, y1-.02): w.box(x-.02, x+.02, y-.02, y+.02, .12, .84)
    k.tube([P(u+.3, .35, .4), P(u+.34, .38, .2), P(u+.34, .42, .0)], .022, 8)

def house():
    G = {k: Geo() for k in ('side', 'trim', 'vinyl', 'glass', 'blind', 'curtain', 'room', 'dark', 'lamp', 'shutter', 'door', 'garage', 'gutter', 'metal', 'handle', 'rubber', 'brick', 'mortar', 'roof', 'conc', 'base', 'black')}
    top0, eave = .20, 5.65; t = G['trim']; front = wall(0, 0, 1, 0)
    # the bay in front: brick below, siding above, a gable of its own
    bay = wall(.7, -.7, 1, 0); bw = 4.3; tri = [(.62+k*1.03, .90) for k in range(3)]; H1 = [(u, u+w, .95, 2.60) for u, w in tri]; H2 = [(.80, 1.70, 3.62, 5.07), (2.60, 3.50, 3.62, 5.07)]
    out = lambda H, c=.05: [(a-c, b+c, e-.05, f+.10) for a, b, e, f in H]
    bricks(G['brick'], G['mortar'], bay, 0, bw, .02, 2.98, [(tri[0][0]-.05, tri[2][0]+.95, .90, 2.70)], rng=rng)
    pitch = 40*D2R; xc, half = .7+bw/2, bw/2; gtop = lambda z: (0, bw) if z < eave else (min(half, (z-eave)/math.tan(pitch)), max(half, bw-(z-eave)/math.tan(pitch)))
    siding(G['side'], bay, 0, bw, 3.06, eave+half*math.tan(pitch), out(H2, .09), gtop, rng=rng)
    pbox(t, bay, -.03, bw+.03, 2.98, 3.03, 0, .075); pbox(t, bay, -.03, bw+.03, 3.03, 3.075, 0, .045)
    for u, w in tri: window(G, bay, u, .95, w, 1.65, .03, rng, (3, 2), .065, 'curtain' if u != tri[1][0] else 'sheer', lamp=u == tri[2][0], room=(0, bw))
    for u, w in tri[:2]: pbox(t, bay, u+w-.02, u+w+.15, .885, 2.70, -.06, .05)
    a, b = tri[0][0]-.08, tri[2][0]+.98; pbox(t, bay, a, b, 2.60, 2.675, -.02, .059); pbox(t, bay, a-.015, b+.015, 2.675, 2.70, -.02, .08); pbox(t, bay, a-.015, b+.015, .894, .926, -.02, .09)
    for a, b, e, f in H2: window(G, bay, a, e, b-a, f-e, .014, rng, (2, 2), .09, 'blind', room=(0, bw))
    for u in (0, bw-.10): pbox(t, bay, u-.012 if u == 0 else u, u+.10 if u == 0 else u+.112, 3.075, eave-.05, 0, .022)
    lv = (half-.30, half+.30, 6.25, 6.85); pbox(t, bay, lv[0]-.07, lv[1]+.07, lv[2]-.07, lv[3]+.07, 0, .035)
    y = lv[2]
    while y < lv[3]-.02: G['dark'].quad(bay(lv[0], y, .036), bay(lv[1], y, .036), bay(lv[1], y+.05, .036), bay(lv[0], y+.05, .036)); t.quad(bay(lv[0], y, .052), bay(lv[1], y, .052), bay(lv[1], y+.045, .037), bay(lv[0], y+.045, .037)); y += .055
    for P, a, b in ((wall(5.0, -.7, 0, 1), 0, .7), (wall(.7, 0, 0, -1), 0, .7)):
        bricks(G['brick'], G['mortar'], P, a, b, .02, 2.98, rng=rng); siding(G['side'], P, a, b, 3.06, eave, rng=rng); pbox(t, P, a, b, 2.98, 3.03, 0, .075)
    zb, _ = gable_roof(G, xc, half, eave, pitch, -.7, 3.4)
    gutter(G, (5.31, -.96), (5.31, -.02), (1, 0), zb-.005, rng, 0, dz_ := .02, (5.0, -.60)); gutter(G, (.39, -.96), (.39, -.02), (-1, 0), zb-.005, rng, 0, .02, (.7, -.60))
    # the main wall: brick behind the porch, siding above
    dz = .36; du = 6.35
    bricks(G['brick'], G['mortar'], front, 5.0, 9.4, dz-.024, 2.72, [(du-.10, du+.91+.07+.36+.10, 0, dz+2.05+.17)], rng=rng); door(G, front, du, dz, .91, 2.05, .03, rng)
    H = [(6.75, 7.65, 3.62, 5.07)]; siding(G['side'], front, 5.0, 9.4, 3.1, eave, out(H, .09), rng=rng); window(G, front, 6.75, 3.62, .9, 1.45, .014, rng, (2, 2), .09, 'curtain', lamp=True, shutters=True, room=(5.0, 9.4))
    siding(G['side'], front, 0, .7, .30, eave, rng=rng); pbox(t, front, 0, .10, .30, eave, 0, .022)
    # side walls and back
    p31 = 31*D2R; side = lambda z: (0, 10.) if z < eave else (min(5., (z-eave)/math.tan(p31)), max(5., 10-(z-eave)/math.tan(p31)))
    HS = [(2.2, 3.0, 1.50, 2.60), (3.6, 4.4, 3.75, 5.05)]; left = wall(0, 10, 0, -1)
    for a, b, e, f in HS: window(G, left, a, e, b-a, f-e, .014, rng, (2, 2), .09, 'blind' if e > 3 else 'curtain', room=(.4, 6.))
    side_things(G, left)
    for P in (wall(9.4, 0, 0, 1), left): siding(G['side'], P, 0, 10, .30, eave+5*math.tan(p31), out(HS, .09) if P is left else (), top=side, rng=rng); pbox(t, P, 0, .1, .3, eave, 0, .022); pbox(t, P, 9.9, 10, .3, eave, 0, .022)
    siding(G['side'], wall(9.4, 10, -1, 0), 0, 9.4, .30, eave, rng=rng, exposure=.3)
    # the main roof
    c, s = math.cos(p31), math.sin(p31); o = .35; zl = eave - o*math.tan(p31) + .10; L = (5+o)/c; x0, x1 = -.28, 9.68
    under = lambda u, v: not (abs(u+x0-xc) < half*.75 and v*s+zl < zl + 1.1)
    shingles(G['roof'], (x0, -o, zl), (1, 0, 0), (0, c, s), (0, -s, c), x1-x0, L, rng); shingles(G['roof'], (x1, 10+o, zl), (-1, 0, 0), (0, -c, s), (0, s, c), x1-x0, L, rng); zr = zl+(5+o)*math.tan(p31)
    x = x0
    while x < x1: G['roof'].quad((x, 5, zr+.016), (min(x+.16, x1), 5, zr+.008), (min(x+.16, x1), 5-.15*c, zr+.006-.15*s), (x, 5-.15*c, zr+.014-.15*s), float(rng.uniform(.2, .8))); G['roof'].quad((x, 5, zr+.016), (x, 5+.15*c, zr+.014-.15*s), (min(x+.16, x1), 5+.15*c, zr+.006-.15*s), (min(x+.16, x1), 5, zr+.008), .5); x += .143
    for a, b in ((x0, .42), (5.28, x1)): t.box(a, b, -o, -o+.02, zl-.17, zl); t.box(a, b, -o+.02, 0, zl-.182, zl-.17)
    t.box(x0, x1, 10+o-.02, 10+o, zl-.17, zl)
    for x in (x0, x1-.022):
        for sy in (-1, 1):
            a, b = (5+sy*(5+o), zl-.012), (5., zr-.012); g = Geo(); sloped(g, a, b, .175, 0, x, x+.022); i = len(t.v); t.v += [(p[1], p[0], p[2]) for p in g.v]; t.t += g.t; t.h += g.h; t.f += [tuple(k+i for k in f[::-1]) for f in g.f]
    gutter(G, (x0, -o), (.42, -o), (0, -1), zl-.005, rng); gutter(G, (5.30, -o), (x1, -o), (0, -1), zl-.005, rng)
    for at in ((3.4, 6.2), (7.7, 4.2)): z = zl + (at[1]+o if at[1] < 5 else 10+o-at[1])*math.tan(p31); G['dark'].lathe((*at, z-.05), [(.085, 0), (.062, .10), (.045, .11), (.045, .42), (.036, .42), (.036, .2)], 16)
    # the porch
    q = G['conc']; q.box(5.02, 9.38, -1.78, -.02, -.30, dz-.022, .5, .012); q.box(5.6, 8.6, -2.10, -1.78, -.30, .185, .45, .012); py = -1.97; zp = 2.70; pp = math.atan2(3.24-zp-.06, -py)
    shingles(G['roof'], (4.98, py, zp+.04), (1, 0, 0), (0, math.cos(pp), math.sin(pp)), (0, -math.sin(pp), math.cos(pp)), 4.42, -py/math.cos(pp), rng); t.box(4.98, 9.4, py, py+.02, zp-.12, zp+.035); t.box(4.98, 9.4, -1.74, -1.56, 2.42, zp-.05, .5, .004); t.box(4.98, 9.4, py+.02, 0, zp-.055, zp-.045)
    for k in range(48): t.box(5.0+k*.092, 5.0+k*.092+.004, py+.05, -.05, zp-.0585, zp-.055, .1)
    gutter(G, (4.98, py), (9.4, py), (0, -1), zp+.03, rng); pbox(t, front, 5.0, 9.4, 3.06, 3.12, 0, .05)
    for x in (5.36, 8.72):
        z0 = dz-.022; t.box(x-.10, x+.10, -1.75, -1.55, z0, 2.42, .5, .006); t.box(x-.135, x+.135, -1.785, -1.515, z0, z0+.16, .5, .008); t.box(x-.12, x+.12, -1.77, -1.53, z0+.16, z0+.19, .5, .008); t.box(x-.13, x+.13, -1.78, -1.52, 2.30, 2.42, .5, .008); t.box(x-.115, x+.115, -1.765, -1.535, 2.265, 2.30, .5, .008)
    # the garage wing
    gf = wall(9.4, -2.2, 1, 0); gw, ze, pg = 6.5, 3.0, 33*D2R; gu, ww, hh = .81, 4.88, 2.13; gt = lambda z: (0, gw) if z < ze else (min(gw/2, (z-ze)/math.tan(pg)), max(gw/2, gw-(z-ze)/math.tan(pg)))
    bricks(G['brick'], G['mortar'], gf, 0, gw, .0, 2.78, [(gu-.11, gu+ww+.11, -1, hh+.135)], rng=rng); garage(G, gf, gu, -.035, ww, hh, .03, rng); pbox(t, gf, -.02, gw+.02, 2.78, 2.83, 0, .075); pbox(t, gf, -.02, gw+.02, 2.83, 2.87, 0, .045)
    siding(G['side'], gf, 0, gw, 2.86, ze+gw/2*math.tan(pg), [(gw/2-.42, gw/2+.42, 3.45, 4.15)], gt, rng=rng); lv = (gw/2-.36, gw/2+.36, 3.52, 4.08); pbox(t, gf, lv[0]-.07, lv[1]+.07, lv[2]-.07, lv[3]+.07, 0, .035); y = lv[2]
    while y < lv[3]-.02: t.quad(gf(lv[0], y, .055), gf(lv[1], y, .055), gf(lv[1], y+.045, .038), gf(lv[0], y+.045, .038)); G['dark'].quad(gf(lv[0], y+.045, .037), gf(lv[1], y+.045, .037), gf(lv[1], y+.055, .037), gf(lv[0], y+.055, .037)); y += .055
    for P, a, b in ((wall(9.4, 0, 0, -1), 0, 2.2), ): bricks(G['brick'], G['mortar'], P, a, b, .0, 2.78, rng=rng)
    siding(G['side'], wall(15.9, -2.2, 0, 1), 0, 6.7, .2, ze, rng=rng); zg, _ = gable_roof(G, 9.4+gw/2, gw/2, ze, pg, -2.2, 4.5)
    gutter(G, (9.1, -2.45), (9.1, 0.), (-1, 0), zg-.005, rng, 0, .0, (9.4, -2.10))
    G['base'].box(0, 9.4, .02, 10, -.4, .31); [G['base'].box(a, b, c, 4.5, -.4, d) for a, b, c, d in ((9.42, 10.10, -2.18, .21), (15.20, 15.88, -2.18, .21), (10.10, 15.20, -2.16, -.04))]
    # by the door: number, lantern, bell
    L = G['black']; P = front; u, z, f = 8.02, 2.0, .034; pbox(L, P, u-.055, u+.055, z-.02, z+.10, f, f+.018); L.tube([P(u, z+.04, f+.01), P(u, z+.07, f+.09), P(u, z+.02, f+.12)], .008, 8)
    x, yy = u, -(f+.12); L.lathe((x, yy, z-.02), [(.075, .0), (.078, .012), (.03, .07), (.0, .085)], 4); L.lathe((x, yy, z-.29), [(.0, 0), (.052, .008), (.055, .02)], 4)
    for a in range(4): b = a*math.pi/2; L.tube([(x+.054*math.cos(b), yy+.054*math.sin(b), z-.27), (x+.074*math.cos(b), yy+.074*math.sin(b), z-.02)], .005, 6)
    G['glass'].lathe((x, yy, z-.27), [(.050, 0), (.069, .245)], 4); G['lamp'].lathe((x, yy, z-.24), [(.0, 0), (.022, .03), (.026, .06), (.012, .10), (.0, .11)], 12)
    return G

G = house(); objs = {k: g.build('hero-'+k, M[k]) for k, g in G.items() if g.v}; print('house', sum(len(g.f) for g in G.values()), 'faces', round(time.time()-T0, 1), 's', flush=True)

def number(text, at, size, mat, deep=.006, turn=0.):
    c = bpy.data.curves.new('no', 'FONT'); c.body = text; c.size = size; c.extrude = deep/2; c.bevel_depth = .0011; c.align_x = 'CENTER'; c.space_character = 1.12; c.materials.append(mat)
    o = bpy.data.objects.new('no', c); o.location = at; o.rotation_euler = (math.pi/2, 0, turn); S.collection.objects.link(o)
g = Geo(); pbox(g, wall(0, 0, 1, 0), 8.02-.20, 8.02+.20, 1.455, 1.645, .031, .046, bevel=.004); pbox(g, wall(0, 0, 1, 0), 8.02-.18, 8.02+.18, 1.475, 1.625, .046, .0475, bevel=.001); g.build('plate', M['vinyl'])
number('1126', (8.02, -.0515, 1.502), .145, M['black'])

def again(at, turn, mirror, swap):
    """The same meshes elsewhere, in other colours."""
    from mathutils import Matrix
    m = Matrix.Translation(at) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Scale(-1 if mirror else 1, 4, (1, 0, 0)) @ Matrix.Translation((-8, 0, 0))
    for k, o in objs.items():
        c = o.copy(); S.collection.objects.link(c); c.matrix_world = m
        if k in swap: c.material_slots[0].link = 'OBJECT'; c.material_slots[0].material = swap[k]
sage, cream, stone, coal, tan = vinyl('sage', (.27, .32, .235)), vinyl('butter', (.62, .53, .34)), vinyl('white', (.66, .66, .63)), shingle('coal', COAL), brick('tan', TANS); green = paint('green', (.03, .07, .05)); navy = paint('navy', (.015, .03, .07))
again((-15.5, .4, .0), 0, True, dict(side=cream, brick=tan, roof=coal, shutter=green, door=navy)); again((33.5, .8, .05), 0, False, dict(side=stone, brick=tan, roof=coal, door=green)); again((-39, .2, 0), 0, False, dict(side=sage, roof=coal, door=navy))
for i, x in enumerate((-22, 3, 29)): again((x, -36.5, 0), math.pi, i % 2 == 0, [dict(side=sage, brick=tan, roof=coal), dict(side=stone, door=navy, roof=coal), dict(side=cream, brick=tan)][i])
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lot.py')).read())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'shot.py')).read())
