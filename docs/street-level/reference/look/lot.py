# ---------------------------------------------------------------- the lot and the street (runs inside scene.py)
VIEW = A.get('view', 'kerb'); EYE = dict(kerb=(11.4, -14.9), door=(6.95, -4.75), wide=(4.6, -14.6), window=(2.2, -4.2), drone=(20, -26), down=(3.6, -11.9))[VIEW]
Y = [-60, -21.5, -21.35, -20.9, -17.1, -13.32, -12.86, -12.85, -10.72, -9.18, 0, 12, 60]; Z = [-.2, -.36, -.36, -.49, -.40, -.485, -.515, -.365, -.315, -.285, .0, .15, .6]
def gz(x, y, soft=True):
    x, y = np.asarray(x, float), np.asarray(y, float); z = np.interp(y, Y, Z)
    if soft: z = z + (.016*np.sin(x*.83+1.3)*np.sin(y*1.05+.4) + .008*np.sin(x*2.3+y*1.7)) * np.clip(np.minimum(np.abs(y+9.18), np.abs(y+12.86))/.8, 0, 1) * np.clip(-y/1.5, 0, 1)
    return z
DRIVES = [(10.05, 15.25, 0), (-22.75, -17.55, .4), (35.55, 40.75, .8), (-36.95, -31.75, .2)]; WALKS = [(6.25, 7.60, -4.35, -2.10), (7.60, 10.04, -4.35, -3.05)]; BED = (2.75, -1.55, 2.75, .95)
def bed(x, y): return ((x-BED[0])/BED[2])**4 + ((y-BED[1])/BED[3])**4 < 1
def paved(x, y, e=0.):
    p = (y > -10.72-e) & (y < -9.18+e)
    for a, b, o in DRIVES: k = np.clip((-10.72-y)/2.1, 0, 1)*.45; p |= (x > a-k-e) & (x < b+k+e) & (y > -12.9) & (y < -2.2+o)
    for a, b, c, d in WALKS: p |= (x > a-e) & (x < b+e) & (y > c-e) & (y < d+e)
    return p
def lawn(x, y):
    h = (y > -.75) & (x > -.05) & (x < 9.45) | (y > -2.25) & (x > 5.0) & (x < 15.95) & (y < 11) | (y > -.4) & ((x < -5) & (x > -24) | (x < -30) | (x > 25)) & (y < 11)
    return ~paved(x, y, .012) & ~h & ~bed(x, y) & (y > -12.68)

slabM, drive, kerbM, road, dirt = concrete('walk'), concrete('drive', (.43, .415, .385), oil=11.4), concrete('kerb', (.37, .36, .335), broom=(3., 60., 60.)), asphalt('road'), rough_stone('dirt', (.075, .062, .045), 90., .006)
def slab(g, c, off=0., j=.005, ch=.007, deep=.07):
    """c: four corners (x, y), counter clockwise."""
    c = np.array(c, float); m = c.mean(0); r = lambda k, dz: [(*(p + (m-p)/np.linalg.norm(m-p)*k*1.41), float(gz(*p, False))+off+dz) for p in c]; t = float(rng.uniform(.15, .85))
    b = [g.pts(q, t) for q in (r(j, -deep), r(j, -ch), r(j+ch*.35, -ch*.35), r(j+ch, 0))]
    for a, q in zip(b, b[1:]):
        for k in range(4): n = (k+1) % 4; g.f.append((a+k, a+n, q+n, q+k))
    g.f.append(tuple(range(b[-1], b[-1]+4)))
rect = lambda a, b, c, d: [(a, c), (b, c), (b, d), (a, d)]; g, d = Geo(), Geo(); ends = [-44.] + [v for a, b, _ in sorted(DRIVES) for v in (a, b)] + [62.]
for a, b in zip(ends[::2], ends[1::2]):
    e = np.linspace(a, b, max(2, round((b-a)/1.524)+1))
    for p, q in zip(e, e[1:]): slab(g, rect(p, q, -10.70, -9.18), float(rng.normal(.012, .003)))
for a, b, o in DRIVES:
    m = (a+b)/2; ys = np.linspace(-9.18, -2.21+o, 4)
    for p, q in zip(ys, ys[1:]):
        for u, w in ((a, m), (m, b)): slab(d, rect(u, w, p, q), .012+float(rng.normal(0, .0025)))
    for u, w in ((a, m), (m, b)): slab(d, rect(u, w, -10.70, -9.18), .012)
    slab(d, [(a-.45, -12.70), (m, -12.70), (m, -10.72), (a, -10.72)], .006); slab(d, [(m, -12.70), (b+.45, -12.70), (b, -10.72), (m, -10.72)], .006)
for u in ((6.27, 7.59, -3.24, -2.11), (6.27, 7.59, -4.35, -3.24), (7.61, 8.83, -4.35, -3.07), (8.83, 10.03, -4.35, -3.07)): slab(g, rect(*u), .014)
g.build('walk', slabM); d.build('drive', drive); g = Geo(); g.quad((-60, -10.74, -.40), (80, -10.74, -.40), (80, -9.16, -.36), (-60, -9.16, -.36)); [g.quad((a-.5, -12.72, -.45), (b+.5, -12.72, -.45), (b+.5, -2.2, -.12), (a-.5, -2.2, -.12)) for a, b, _ in DRIVES]; g.build('under', dirt)
g = Geo()
for x0 in np.arange(-60, 80, 3.05):
    rows = []; t = float(rng.uniform(.2, .8)); xs = np.linspace(x0+.004, x0+3.046, 13)
    for x in xs:
        k = max([float(np.clip(min(x-(a-1.05), (b+1.05)-x)/.6, 0, 1)) for a, b, _ in DRIVES]); top = -.363*(1-k) + -.488*k; rows.append([(x, y, z) for y, z in ((-12.70, top-.25), (-12.70, top-.004), (-12.706, top), (-12.830, top-.002), (-12.846, top-.008), (-12.852, top-.02-.002*k), (-12.872, -.508), (-12.885, -.514), (-13.32, -.487), (-13.33, -.60))])
    g.loft(rows, t)
g.build('kerb', kerbM); g = Geo(); g.loft([[(x, y, float(gz(x, y, False))+(.004 if y > -21 else 0)) for y in np.linspace(-13.33, -21.35, 22)] for x in (-70, 0, 90)]); g.build('road', road)
tar = plain('tar', (.012, .012, .013), .28); g = Geo()
for k in range(9):
    x, y = float(rng.uniform(-12, 26)), float(rng.uniform(-20, -13.6)); a = float(rng.choice([0, math.pi/2])) + float(rng.normal(0, .25)); L, R = [], []
    for i in range(int(rng.integers(30, 90))):
        a += float(rng.normal(0, .22)); x += .09*math.cos(a); y += .09*math.sin(a)
        if not -20.7 < y < -13.36: break
        w = .024*float(rng.uniform(.7, 1.4)); z = float(gz(x, y, False))+.008; L.append((x-w*math.sin(a), y+w*math.cos(a), z)); R.append((x+w*math.sin(a), y-w*math.cos(a), z))
    if len(L) > 3: g.loft([L, R])
g.build('tar', tar)

# soil under the grass, then the grass itself: more and finer blades near the eye
xs, ys = np.meshgrid(np.linspace(-70, 90, 321), np.concatenate([np.linspace(-12.86, 1, 80), np.linspace(1.5, 60, 30)]), indexing='ij'); zs = gz(xs, ys) - .012 - .10*paved(xs, ys, .25)
n, m = xs.shape; i = (np.arange(n-1)[:, None]*m + np.arange(m-1)).ravel(); soil = rough_stone('soil', (.085, .088, .038), 60., .012, .3); big('soil', np.stack([xs, ys, zs], -1).reshape(-1, 3), np.stack([i, i+m, i+m+1, i+1], 1), soil)
i = Geo(); i.quad((-70, -60, -.25), (90, -60, -.25), (90, -21.35, -.36), (-70, -21.35, -.36)); i.build('far lawn', soil)
def blade_mesh(p, H, w, lean, az, tone, curl=1.):
    """Seven points a blade: a strip that bends over."""
    n = len(p); d = np.stack([np.cos(az), np.sin(az)], 1); s = np.stack([-d[:, 1], d[:, 0]], 1); V = np.zeros((n, 7, 3)); h = np.zeros((n, 7))
    for k, (f, e) in enumerate(((0., 1.), (.38, .92), (.74, .62))):
        b = lean*(f**1.7)*H*curl; z = H*f*np.sqrt(np.clip(1-(lean*f)**2*.6, .2, 1)); c = p[:, :2] + d*b[:, None]
        for q, sg in ((0, -1), (1, 1)): V[:, 2*k+q, :2] = c + s*(sg*w*e*.5)[:, None]; V[:, 2*k+q, 2] = p[:, 2] + z; h[:, 2*k+q] = f
    b = lean*H*curl; V[:, 6, :2] = p[:, :2] + d*b[:, None]; V[:, 6, 2] = p[:, 2] + H*np.sqrt(np.clip(1-lean**2*.6, .1, 1)); h[:, 6] = 1
    i = np.arange(n)[:, None]*7; F = np.concatenate([i+[0, 1, 3], i+[0, 3, 2], i+[2, 3, 5], i+[2, 5, 4], i+[4, 5, 6]], 1).reshape(-1, 3); return V.reshape(-1, 3), F, np.repeat(tone, 7), h.ravel()
GRASS = [(0, (.055, .105, .018)), (.45, (.095, .165, .030)), (.72, (.145, .205, .045)), (.86, (.27, .25, .095)), (1, (.40, .33, .17))]; grassM = blades('grass', GRASS)
K = opt('grass', 1.)
if K > 0:
    cs = .5; cx, cy = np.meshgrid(np.arange(-26, 34, cs)+cs/2, np.arange(-12.8, 7, cs)+cs/2, indexing='ij'); cx, cy = cx.ravel(), cy.ravel(); dist = np.hypot(cx-EYE[0], cy-EYE[1])
    dens = np.interp(dist, [1, 3, 6, 12, 20, 36], [11000, 10000, 6000, 2700, 1200, 420])*K; cnt = rng.poisson(dens*cs*cs); X = np.repeat(cx, cnt) + rng.uniform(-cs/2, cs/2, cnt.sum()); Yb = np.repeat(cy, cnt) + rng.uniform(-cs/2, cs/2, cnt.sum()); D = np.repeat(dist, cnt)
    nz = lambda x, y, s, p: .5+.5*np.sin(x*s+np.sin(y*s*1.3+p)*1.6+p)*np.sin(y*s*.9+np.sin(x*s*1.1+p*2)*1.5)
    k = lawn(X, Yb) & (rng.random(len(X)) > .72*nz(X, Yb, .8, .7)**4) & (rng.random(len(X)) > .45*paved(X, Yb, .13)); X, Yb, D = X[k], Yb[k], D[k]; n = len(X); patch = .5+.5*np.sin(X*1.9+np.sin(Yb*2.3)*1.4)*np.sin(Yb*1.6+np.sin(X*1.2)*1.7)
    H = rng.normal(.066, .012, n)*(.86+.28*patch)*np.interp(D, [6, 25], [1, 1.1]); wd = rng.normal(1, .2, n)*np.interp(D, [3, 6, 12, 20, 36], [.0034, .0046, .0085, .015, .030]); wild = rng.random(n) < .012; H[wild] *= 1.6
    tone = np.clip(rng.beta(2.2, 2.6, n)*.82 + .10*(patch-.5) + .22*(nz(X, Yb, .5, 2.)-.5), 0, .80); dry = rng.random(n) < .05+.24*nz(X, Yb, .42, 3.3)**2; tone[dry] = rng.uniform(.84, 1, dry.sum()); lean = np.clip(rng.gamma(2.2, .20, n), .05, 1.05); lean[dry] = np.clip(lean[dry]+.35, 0, 1.15); H[dry] *= .75
    V, F, t, h = blade_mesh(np.stack([X, Yb, gz(X, Yb)-.012], 1), H, np.abs(wd), lean, rng.uniform(0, 2*np.pi, n), tone); big('grass', V, F, grassM, t, h); print('blades', n, flush=True)

# beds: mulch, box, a cypress at the corner, grass clumps, flowers
def chips(name, n, inside, zf, mat, size=(.010, .045), lift=.02):
    x, y = inside(n); n = len(x); L = rng.uniform(*size, n); w = L*rng.uniform(.18, .45, n); a = rng.uniform(0, 6.28, n); tilt = rng.normal(0, .35, n); dx = np.stack([np.cos(a)*np.cos(tilt), np.sin(a)*np.cos(tilt), np.sin(tilt)], 1); dy = np.stack([-np.sin(a), np.cos(a), rng.normal(0, .3, n)], 1); c = np.stack([x, y, zf(x, y)+rng.uniform(0, lift, n)], 1)
    V = np.stack([c-dx*L[:, None]/2-dy*w[:, None]/2, c+dx*L[:, None]/2-dy*w[:, None]/2, c+dx*L[:, None]/2+dy*w[:, None]/2, c-dx*L[:, None]/2+dy*w[:, None]/2], 1).reshape(-1, 3); i = np.arange(n)[:, None]*4; big(name, V, (i+[0, 1, 2, 3]), mat, np.repeat(rng.random(n), 4))
bz = lambda x, y: gz(x, y) + .07*np.clip(1-((x-BED[0])/BED[2])**4-((y-BED[1])/BED[3])**4, 0, 1)**.4
n = Net('mulch'); mulch = n.out(n.pbr(n.ramp(n.attr('tone'), [(0, (.030, .018, .012)), (.6, (.075, .044, .028)), (1, (.15, .095, .06))]), .95, spec=.15))
def in_bed(n): x, y = rng.uniform(-.05, 5.6, n), rng.uniform(-2.55, -.55, n); k = bed(x, y); return x[k], y[k]
xs, ys = np.meshgrid(np.linspace(-.05, 5.55, 90), np.linspace(-2.52, -.5, 40), indexing='ij'); n, m = xs.shape; i = (np.arange(n-1)[:, None]*m + np.arange(m-1)).ravel(); f = np.stack([i, i+m, i+m+1, i+1], 1); k = bed(xs, ys).ravel(); big('bed', np.stack([xs, ys, bz(xs, ys)], -1).reshape(-1, 3), f[k[f].all(1)], dirt); chips('chips', 46000, in_bed, bz, mulch)
def leafy(name, at, r, h, n, mat, leaf=.018, seed=1, cone=0., wide=.55, link=None):
    """Leaves on and just under a lumpy crown."""
    q = np.random.default_rng(seed); v = q.normal(size=(n, 3)); v /= np.linalg.norm(v, axis=1)[:, None]; v[:, 2] = np.where(v[:, 2] < -.55, -v[:, 2], v[:, 2]); lump = 1 + .07*np.sin(5*v[:, 0]+seed)*np.sin(4*v[:, 1]+2)*1.4 + .05*np.sin(11*v[:, 2]+9*v[:, 0]); deep = q.random(n)**.35
    c = v*(lump*(.62+.40*deep))[:, None]; z = (c[:, 2]+.62)/1.66; rr = r*(1-cone*z) if cone else r; P = np.stack([c[:, 0]*rr, c[:, 1]*rr, np.clip(z, .02, None)*h], 1)
    nn = v + q.normal(0, .55, (n, 3)); nn /= np.linalg.norm(nn, axis=1)[:, None]; a = np.cross(nn, q.normal(size=(n, 3))); a /= np.linalg.norm(a, axis=1)[:, None]; b = np.cross(nn, a); L = leaf*q.uniform(.7, 1.25, n)[:, None]
    V = np.stack([P-a*L*.5, P+b*L*wide*.5+nn*L*.10, P+a*L*.5, P-b*L*wide*.5+nn*L*.10], 1).reshape(-1, 3) + np.array(at); i = np.arange(n)[:, None]*4; return big(name, V, np.concatenate([i+[0, 1, 2], i+[0, 2, 3]], 1).reshape(-1, 3), mat, np.repeat(np.clip(.25*deep+q.random(n)*.75, 0, 1), 4), np.ones(4*n))
box = blades('box', [(0, (.018, .042, .012)), (.6, (.042, .085, .020)), (1, (.095, .145, .035))], .22); thuja = blades('thuja', [(0, (.020, .045, .018)), (.7, (.05, .088, .030)), (1, (.11, .13, .045))], .2)
for i, x in enumerate((1.35, 2.18, 3.02, 3.86)): leafy('box', (x, -1.30+.05*(-1)**i, float(bz(x, -1.3))-.03), .42+.03*(i % 3), .78+.05*(i % 2), 17000, box, .019, i+3)
leafy('thuja', (.42, -1.22, 0), .46, 2.35, 30000, thuja, .034, 9, .72, .4); leafy('box', (4.72, -1.45, 0), .36, .60, 13000, box, .018, 11)
straw = blades('straw', [(0, (.23, .17, .085)), (.6, (.42, .33, .18)), (1, (.55, .46, .29))], .4)
for x, y in ((1.0, -2.05), (2.6, -2.12), (4.2, -2.08), (9.05, -2.62)):
    n = 620; a = rng.uniform(0, 6.28, n); r = .10*np.sqrt(rng.random(n)); p = np.stack([x+r*np.cos(a), y+r*np.sin(a), np.full(n, float(gz(x, y)))], 1); V, F, t, h = blade_mesh(p, rng.uniform(.35, .72, n), np.full(n, .0042), rng.uniform(.25, 1.1, n), a+rng.normal(0, .5, n), rng.random(n)); big('clump', V, F, straw, t, h)
clay, mums, orange, stalk = rough_stone('clay', (.33, .125, .062), 90., .0008), blades('mums', [(0, (.52, .20, .012)), (.6, (.72, .37, .025)), (1, (.80, .55, .08))], .3), rough_stone('pumpkin', (.60, .17, .018), 14., .0006, .12), rough_stone('stalk', (.12, .10, .045), 60.)
def pumpkin(x, y, z, R):
    g = Geo(); rows = []
    for f in np.linspace(.04, .97, 18):
        a = f*math.pi; rows.append([(x+R*math.sin(a)*(1-.085*abs(math.cos(4.5*q))**5)*math.cos(q), y+R*math.sin(a)*(1-.085*abs(math.cos(4.5*q))**5)*math.sin(q), z+R*.80*(1-math.cos(a))-(.10*R*math.exp(-((math.pi-a)/.35)**2))) for q in np.linspace(0, 2*math.pi, 72, endpoint=False)])
    g.loft(rows, .5, True); g.build('pumpkin', orange, True); g = Geo(); g.tube([(x, y, z+1.42*R), (x+.01, y, z+1.66*R), (x+.035, y+.01, z+1.84*R)], [.022, .015, .017], 7); g.build('stalk', stalk)
pumpkin(6.02, -1.52, .338, .155); pumpkin(6.33, -1.36, .338, .10); pumpkin(5.84, -1.95, .185, .12)
g = Geo(); pot = [(.0, .0), (.105, .0), (.145, .24), (.160, .24), (.160, .285), (.142, .285), (.135, .25), (.0, .25)]; g.lathe((8.16, -.42, .338), pot, 28); g.lathe((6.02, -.42, .338), pot, 28); g.build('pots', clay, True); leafy('mums', (8.16, -.42, .56), .25, .36, 5200, mums, .026, 21, wide=.9); leafy('mums', (6.02, -.42, .56), .25, .36, 5200, mums, .026, 22, wide=.9)
q_ = np.random.default_rng(31)
for name_, mat_, n_, thick_, tone_ in (('wreath', thuja, 3600, .052, .55), ('berries', mums, 700, .060, .5)):
    a_, b_ = q_.uniform(0, 6.283, n_), q_.uniform(0, 6.283, n_); r_ = thick_*np.sqrt(q_.random(n_)); c_ = np.stack([6.805+(.205+r_*np.cos(b_))*np.cos(a_), .010-np.abs(r_*np.sin(b_))-.006, 1.90+(.205+r_*np.cos(b_))*np.sin(a_)], 1); t_ = np.stack([-np.sin(a_), np.zeros(n_), np.cos(a_)], 1) + q_.normal(0, .55, (n_, 3)); t_ /= np.linalg.norm(t_, axis=1)[:, None]; s_ = np.cross(t_, q_.normal(size=(n_, 3))); s_ /= np.linalg.norm(s_, axis=1)[:, None]; L_ = (.036 if name_ == 'wreath' else .020)*q_.uniform(.7, 1.2, n_)[:, None]
    V_ = np.stack([c_-t_*L_*.5, c_+s_*L_*.22, c_+t_*L_*.5, c_-s_*L_*.22], 1).reshape(-1, 3); i_ = np.arange(n_)[:, None]*4; big(name_, V_, i_+[0, 1, 2, 3], mat_, np.repeat(np.clip(q_.normal(tone_, .25, n_), 0, 1), 4), np.ones(4*n_))
coir = rough_stone('coir', (.13, .085, .045), 700., .004); g = Geo(); g.box(6.42, 7.20, -.60, -.13, .336, .354, .5, .004); g.build('mat', coir)

# the letter box at the kerb
g, f = Geo(), Geo(); x, y = 9.25, -12.42; z = float(gz(x, y)); r = -.487; g.box(x-.045, x+.045, y-.045, y+.045, z-.1, r+1.13, .5, .005); g.box(x-.049, x+.049, y-.36, y+.056, r+1.02, r+1.104, .5, .005); g.build('post', white)
prof = [(-.082, 0), (-.082, .13)] + [(-.082*math.cos(a), .13+.082*math.sin(a)) for a in np.linspace(.2, math.pi-.2, 12)] + [(.082, .13), (.082, 0)]
b0 = f.pts([(x+p, y-.40, r+1.105+q) for p, q in prof]); b1 = f.pts([(x+p, y+.09, r+1.105+q) for p, q in prof]); n = len(prof); f.f += [(b0+k, b0+(k+1) % n, b1+(k+1) % n, b1+k) for k in range(n)] + [tuple(range(b1, b1+n)), tuple(range(b0+n-1, b0-1, -1))]; f.box(x-.012, x+.012, y-.425, y-.40, r+1.25, r+1.285); f.build('box', M['black'])
g = Geo(); g.box(x+.084, x+.088, y-.20, y-.18, r+1.19, r+1.39); g.box(x+.084, x+.088, y-.20, y-.10, r+1.335, r+1.39); g.build('flag', plain('red', (.45, .015, .012), .4)); number('1126', (x+.0835, y-.02, r+1.165), .075, M['blind'], .002, math.pi/2); number('1126', (x-.0835, y-.24, r+1.165), .075, M['blind'], .002, -math.pi/2)

# trees: limbs that fork down to twigs
def tree(seed, H, r0, leaves=0):
    q = np.random.default_rng(seed); seg, tips = [], []; st = [(np.zeros(3), np.array([.02, .01, 1.]), H*.98, r0, 0)]
    while st:
        p, d, L, r, lv = st.pop(); n = max(3, int(L/(.55 if lv < 2 else .16+.05*(lv < 4)))); s = L/n; kids = ({0: 15, 1: 9, 2: 6, 3: 4} if opt('lean', 0) else {0: 17, 1: 11, 2: 8, 3: 6, 4: 4}).get(lv, 0); start = {0: .24, 1: .22, 2: .12}.get(lv, .1); at = np.sort(q.uniform(start, 1, kids)); j = 0
        for i in range(n):
            f0, f1 = i/n, (i+1)/n; a, b = r*(1-f0*.86)**.9, r*(1-f1*.86)**.9; d = d + q.normal(0, .035+.045*lv, 3) + np.array([0, 0, .045 if lv else .02]); d /= np.linalg.norm(d); e = p + d*s; seg.append((*p, *e, a, b))
            while j < len(at) and at[j] <= f1:
                w = q.normal(size=3); w -= d*(w@d); w /= np.linalg.norm(w); an = q.uniform(.55, 1.05) if lv else q.uniform(.65, 1.15)*(1.15-.5*at[j]); nd = d*math.cos(an)+w*math.sin(an); st.append((p.copy(), nd, L*(.60 if lv else .52)*(1.12-at[j]*.62)*q.uniform(.75, 1.2), max(.0016, min(a*.62, r*.5)), lv+1)); j += 1
            p = e
        if lv >= (2 if opt('lean', 0) else 3): tips.append((*p, *d))
    s = np.array(seg); a, b, ra, rb = s[:, :3], s[:, 3:6], s[:, 6], s[:, 7]; d = b-a; d /= np.linalg.norm(d, axis=1)[:, None]; u = np.cross(d, np.where(np.abs(d[:, 2:3]) < .9, [[0, 0, 1.]], [[1., 0, 0]])); u /= np.linalg.norm(u, axis=1)[:, None]; v = np.cross(d, u); N = 4 if opt('lean', 0) else 6; V = []
    for c, r in ((a, ra), (b+d*.004, rb)):
        for k in range(N): t = k*2*np.pi/N; V.append(c + (u*np.cos(t)+v*np.sin(t))*r[:, None])
    V = np.stack(V, 1).reshape(-1, 3); i = np.arange(len(s))[:, None]*2*N; F = np.concatenate([i+[k, (k+1) % N, N+(k+1) % N, N+k] for k in range(N)], 1).reshape(-1, 4); return V, F, np.array(tips)
barkM = bark('bark'); fall = blades('fall', [(0, (.30, .055, .015)), (.35, (.50, .16, .02)), (.7, (.62, .33, .035)), (1, (.36, .22, .07))], .45); V, F, tips = tree(4, 11.5, .165); t1 = big('tree', V, F, barkM, smooth=True); t1.location = (-3.1, -11.7, float(gz(-3.1, -11.7))-.05); print('tree', len(F), 'faces', len(tips), 'tips', flush=True)
V, F, tips = tree(12, 15, .21); t2 = big('tree2', V, F, barkM, smooth=True); t2.location = (24, -11.8, -.35)
hole = np.sin(tips[:, 0]*1.3+1.)*np.sin(tips[:, 1]*1.2+2.)*np.sin(tips[:, 2]*.9+.5); k = rng.random(len(tips)) < np.clip(.92-.95*(tips[:, 2]/15.)**2, .06, .9)*np.where(hole > .12, .22, .86); per = opt('lean', 0)*36 or 6; tp = np.repeat(tips[k], per, 0); n = len(tp); own = np.repeat(np.clip(rng.normal(.45, .24, int(k.sum())), 0, 1), per); c = tp[:, :3] + rng.normal(0, .34 if opt('lean', 0) else .15, (n, 3)) - np.abs(rng.normal(0, .10, n))[:, None]*[0, 0, 1]; nn = rng.normal(size=(n, 3)); nn /= np.linalg.norm(nn, axis=1)[:, None]; a = np.cross(nn, rng.normal(size=(n, 3))); a /= np.linalg.norm(a, axis=1)[:, None]; b = np.cross(nn, a); L = rng.uniform(.07, .13, n)[:, None]; LV = np.stack([c-a*L*.5, c+b*L*.42, c+a*L*.5, c-b*L*.42], 1).reshape(-1, 3); i = np.arange(n)[:, None]*4; t3 = big('crown', LV, i+[0, 1, 2, 3], fall, np.repeat(np.clip(own + rng.normal(0, .10, n), 0, 1), 4), np.ones(4*n)); t3.location = (24, -11.8, -.35)
fall2 = blades('fall2', [(0, (.13, .15, .018)), (.4, (.36, .30, .030)), (.75, (.58, .40, .045)), (1, (.28, .19, .07))], .45)
def spruce(seed, H, R):
    """Whorls of hanging branches with needles, a dark tree between the bright ones."""
    q = np.random.default_rng(seed); P, A, B = [], [], []
    for j in range(300):
        f = (j/300)**.92; z0 = H*(.04+.94*f); L = R*(1-f)**.8*q.uniform(.78, 1.12)+.12; a = j*2.39996+q.normal(0, .2); m = int(50+620*(L/R)**1.7); s = q.uniform(.06, 1, m)**.72; w = q.uniform(-1, 1, m)*.34*L*(1.05-s*.75); d = np.array([math.cos(a), math.sin(a), 0]); e = np.array([-d[1], d[0], 0])
        p = d*(L*s)[:, None] + e*w[:, None]; p[:, 2] = z0 - .30*L*s + .20*L*s**2 - .10*np.abs(w) + q.normal(0, .035, m); t = d*.75 + e*(np.sign(w)*.65)[:, None]; t[:, 2] = -.18+q.normal(0, .25, m); P.append(p); A.append(t/np.linalg.norm(t, axis=1)[:, None])
    P, A = np.concatenate(P), np.concatenate(A); n = len(P); u = np.cross(A, q.normal(size=(n, 3))); u /= np.linalg.norm(u, axis=1)[:, None]; L = q.uniform(.12, .24, n)[:, None]; V = np.stack([P-u*.022, P+u*.022, P+A*L+u*.010, P+A*L-u*.010], 1).reshape(-1, 3); i = np.arange(n)[:, None]*4
    return big('spruce', V, i+[0, 1, 2, 3], blades('needles', [(0, (.010, .024, .014)), (.6, (.028, .055, .028)), (1, (.075, .11, .05))], .15), np.repeat(np.clip(q.normal(.4, .22, n), 0, 1), 4), np.ones(4*n))
sp = spruce(3, 13.5, 2.9); sp.location = (-12.5, 21, 0)
for i, (x, y, s) in enumerate(((-9.2, 24, .86), (52, 22, .95), (-40, 25, 1.05), (3.6, 34, 1.2))): c = sp.copy(); S.collection.objects.link(c); c.location = (x, y, 0); c.scale = (s, s, s); c.rotation_euler = (0, 0, i*1.3)
for i in range(46):
    if i < 14: x, y = float(rng.uniform(-45, 60)), float(rng.uniform(14, 26))
    else: x, y = float(rng.uniform(-110, 130)), float(rng.uniform(34, 95))
    src = [t1, t2, (t2, t3), (t2, t3)][i % 4]
    for o in (src if isinstance(src, tuple) else (src,)): c = o.copy(); S.collection.objects.link(c); s = float(np.random.default_rng(i).uniform(.85, 1.35)); c.location = (x, y, float(gz(0, y, False))-.1); swap = o is t3 and i % 8 in (2, 7); c.material_slots[0].link = 'OBJECT' if swap else 'DATA'; swap and setattr(c.material_slots[0], 'material', fall2); c.scale = (s, s, s); c.rotation_euler = (0, 0, i*2.4)
for i, (x, y) in enumerate(((-9, -27), (12, -26), (17, -48), (-26, -47), (38, -27))):
    for o in ((t2, t3) if i % 2 else (t1,)): c = o.copy(); S.collection.objects.link(c); c.location = (x, y, -.3); c.rotation_euler = (0, 0, i*1.7)

# board fences between the houses, greyed cedar
n = Net('cedar'); c = n.ramp(n.attr('tone'), [(0, (.105, .080, .060)), (.5, (.170, .132, .098)), (1, (.245, .205, .165))]); c = n.times(c, n.fit(n.noise(1., 4., .65, (30., 30., 1.4)), .3, .7, .66, 1.2)); cedar = n.out(n.pbr(c, .86, n.bump(n.noise(1., 3., .6, (60., 60., 2.)), .0015, .7), spec=.2)); g = Geo()
for a, b, y in ((-7.55, .0, 6.4), (15.95, 25.4, 2.9)):
    x = a
    while x < b-.02:
        z = float(gz(x, y))+.04; w = min(.139, b-x); top = z+1.80+float(rng.normal(0, .004)); t = float(np.clip(rng.normal(.5, .22), 0, 1)); d = float(rng.uniform(0, .004)); f = [(x, z), (x+w, z), (x+w, top-.03), (x+w-.03, top), (x+.03, top), (x, top-.03)]
        i = g.pts([(u, y-d, v) for u, v in f] + [(u, y+.019, v) for u, v in f], t); g.f += [tuple(range(i, i+6)), tuple(range(i+11, i+5, -1))] + [(i+k, i+6+k, i+6+(k+1) % 6, i+(k+1) % 6) for k in range(6)]; x += .146
    for x in np.arange(a+.1, b, 2.4): g.box(x, x+.09, y+.06, y+.15, float(gz(x, y))-.1, float(gz(x, y))+1.72, .35)
    for h in (.35, 1.45): g.box(a, b, y+.02, y+.06, h, h+.09, .4)
g.build('fence', cedar)

# fallen leaves: most under the tree and along the kerb
ang = np.linspace(0, 2*np.pi, 21)[:-1]; ro = np.array([1., .62, .80, .42, .78, .50, .86, .40, .60, .34, .30, .34, .60, .40, .86, .50, .78, .42, .80, .62]); shape = np.stack([ro*np.cos(ang), ro*np.sin(ang)], 1)*.055
n = 2600; k = rng.random(n); x = np.where(k < .45, rng.normal(-1.5, 3.6, n), rng.uniform(-14, 18, n)); y = np.where(k < .45, rng.normal(-9.6, 2.2, n), rng.uniform(-12.6, -.9, n)); g0 = (k > .74); x[g0] = rng.uniform(-16, 24, g0.sum()); y[g0] = -12.90 - np.abs(rng.normal(0, .13, g0.sum())); ok = ~((y > -2.2) & (x > 5) | (y > -.8)); x, y = x[ok], y[ok]; n = len(x)
s = rng.uniform(.65, 1.25, n); a = rng.uniform(0, 6.28, n); cv = rng.normal(0, 6., n); tx, ty = rng.normal(0, .28, n), rng.normal(0, .28, n); grassy = lawn(x, y); z0 = gz(x, y, True) + np.where(grassy, rng.uniform(.030, .060, n), np.where(y < -12.85, .022, .022)); P = shape[None]*s[:, None, None]; X = P[..., 0]*np.cos(a)[:, None]-P[..., 1]*np.sin(a)[:, None]; Yl = P[..., 0]*np.sin(a)[:, None]+P[..., 1]*np.cos(a)[:, None]
soft = np.where(grassy, 1., .25)[:, None]; Zl = (X*tx[:, None]+Yl*ty[:, None])*soft + cv[:, None]*(P**2).sum(-1); Zl -= np.minimum(0, Zl.min(1))[:, None]*np.where(grassy, 0, 1)[:, None]; V = np.concatenate([np.stack([x, y, z0], 1)[:, None], np.stack([x[:, None]+X, y[:, None]+Yl, z0[:, None]+Zl], -1)], 1); m = 20; i = np.arange(n)[:, None]*(m+1); F = np.concatenate([i+[0, 1+k, 1+(k+1) % m] for k in range(m)], 1).reshape(-1, 3)
dead = blades('dead', [(0, (.20, .055, .018)), (.3, (.36, .13, .025)), (.6, (.50, .27, .05)), (1, (.27, .16, .07))], .3); big('leaves', V.reshape(-1, 3), F, dead, np.repeat(rng.random(n), m+1), np.ones(n*(m+1)))
