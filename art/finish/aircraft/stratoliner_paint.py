"""Stratoliner's paint: pearl white, a midnight fin with the emblem cropped by its edges, and three ribbons that run on from the fin's leading edge round the body."""
import sys
from painter import *
import stratoliner as v

p = Painter(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 4096); S, X, Y, AX, L, N, is_, edge = p.S, p.X, p.Y, p.AX, p.L, p.N, p.is_, p.edge
def sub(m, g): q = m.copy(); q[m] = g; return q

p.rim_w = .08; W = dict(w=.011, k=.34, riv=False)

# ---------------------------------------------------------------- structure: five barrels, doors, spars. A composite body has few joints.
m = is_('body'); s, x, y, arc = S[m], X[m], Y[m], np.abs(L[m, 2]); a = p.frames(m, s, arc, [1.55, 12.9, 19.6, 33.4, 42.8, 50.1], w=.013, k=.45, riv=False); p.pid[m] = a * 31
for d in v.DOORS: p.door(m, s, y, d - .53, d + .53, -.62, 1.26, .20, .020, tone=-.015)
for s0, s1, y0, y1, side in ((9.9, 12.6, -2.25, -.72, 1), (38.4, 41.0, -2.0, -.70, 1), (43.2, 44.3, -1.2, -.25, 1), (5.95, 6.55, -2.2, -1.75, -1)): g = sub(m, x * side >= 0); p.door(g, S[g], Y[g], s0, s1, y0, y1, .10, .018, tone=-.02)
m = is_('belly'); p.pid[m] = p.frames(m, S[m], L[m, 2], [18.5, 21.5, 24.5, 27.4, 30.8, 34.], **W) * 13; m = is_('nacelle'); s0 = v.ENG[2]; p.pid[m] = p.frames(m, S[m] - s0, L[m, 1], [.55, 2.05], w=.013, k=.6, riv=False) * 7
for q in (0., np.pi): p.line(m, (np.abs(np.abs(L[m, 2] - np.pi) - q)) * 1.72 - .02, S[m], .016, k=.6, riv=False)
FOILS = {'wing': (v.IN, [.085, .16, .40, .60, .74], [.36, .52, .68, .81, .985]), 'wingmid': (v.OUT, [.125, .20, .42, .60, .735], [.025, .27, .52, .77, .99]), 'wingtip': (v.FAR, [.135, .20, .44, .75], [.01, .32, .64, .95]), 'rake': (v.TIP, [.14], [.02, .5]), 'fin': (v.FIN, [.10, .40, .69], [.06, .35, .65, .945]), 'stab': (v.STAB, [.12, .42, .71], [.16, .42, .68, .945])}
SPAN = p.foils(FOILS, fine=.013, main=.021, band=0., riv=False)
p.log('structure')

# ---------------------------------------------------------------- finish
WHITE, NIGHT, COPPER = (np.array(c, np.float32) for c in p.info['house']); GREY, COAT, SHEET, ICE = (np.array(c, np.float32) * WHITE.mean() / .73 for c in ([.45, .47, .49], [.215, .235, .250], [.56, .58, .59], [.33, .46, .58])); p.begin(p.info['house'], p.info['metal']); p.rough[:] = .22; body, fin = is_('body'), is_('fin-up', 'fin-lo')
p.paint(is_('belly', 'fillet', 'track'), GREY, .30); p.paint(is_('dome'), WHITE * .94, .34); p.paint(body * edge(-1.62 - Y) * (S < 44), GREY, .30)
tail = S - 43.30 - (Y - 2.55) * 1.0084                                                                                                                       # metres behind the fin's leading edge, run on through the body
for a, b, c, r in ((.35, 99., NIGHT, 't'), (-.95, .10, COPPER, 'a'), (-1.75, -1.20, ICE, 'h')): p.paint((body + fin) * edge(np.minimum(tail - a, b - tail)), c, .22, role=r)
p.paint(fin, NIGHT, .22, role='t'); p.paint(body * edge(S - 54.6), p.info['metal'], .34, 1., role='h')
for nm, c0, c1 in (('wing', .16, .60), ('wingmid', .20, .60), ('wingtip', .20, .75), ('stab', .12, .71)):
    for sd in ('up', 'lo'):
        m = is_(f'{nm}-{sd}'); p.paint(m, SHEET if sd == 'up' else GREY, .30); w = np.zeros(p.n, np.float32); ch = FOILS[nm][0].chord(L[m, 1]); w[m] = edge(np.minimum(L[m, 0] - c0, c1 - L[m, 0]) * ch); p.paint(w, COAT * (1.6 if nm == 'stab' else 1) if sd == 'up' else COAT * 1.5, .46); w[m] = edge((dict(wing=.085, wingmid=.125, wingtip=.135, stab=.05)[nm] - L[m, 0]) * ch); p.paint(w, p.info['metal'], .24, 1., role='h')
p.paint(is_('rake-up', 'rake-lo'), SHEET, .28); m = is_('rake-up', 'rake-lo'); w = np.zeros(p.n, np.float32); w[m] = edge((L[m, 1] - .30) * SPAN['rake']); p.paint(w, NIGHT, .24, role='t'); w[m] = edge(.05 - np.abs(L[m, 1] - .27) * SPAN['rake']); p.paint(w, COPPER, .26, role='a')
p.shade(is_('wing-up', 'wingmid-up') * (L[:, 0] > .735), .80)
LINE = NIGHT * .9                                                 # where nobody may step: thin lines round spoilers and flaps, one along each spar
for nm, spoilers, cuts in (('wing', (.615, .728, .37, .795), (.36, .81)), ('wingmid', (.615, .722, .03, .965), (.03, .52, .955))):
    f = FOILS[nm][0]; p.flaps(f'{nm}-up', f, SPAN[nm], spoilers, 5, .737, cuts, LINE)
    m = is_(f'{nm}-up'); c, w = L[m, 0], L[m, 1]; q = np.zeros(p.n, np.float32); q[m] = edge(.018 - np.abs(c - .575) * f.chord(w)) * ((w * SPAN[nm] * 1.6 % 1) < .62) * (w > .36 if nm == 'wing' else w < .9); p.paint(q, LINE, .4, role='t')
nac = is_('nacelle'); dq = S - v.ENG[2]; p.paint(nac, NIGHT, .20, role='t'); p.paint(nac * edge(.55 - dq), p.info['metal'], .24, 1., role='h'); p.paint(nac * edge(.045 - np.abs(dq - .70)), COPPER, .24, role='a'); p.paint(is_('pylon'), GREY, .32); p.log('finish')

# ---------------------------------------------------------------- windows and marks
T = p.text; side = lambda s0: np.where(X > 0, -(S - s0), S - s0); wall = body & (np.abs(N[:, 0]) > .25); ink = dict(c=NIGHT, r=.24, role='t'); emblem = p.shape(512, 512, [(256, 74), (410, 410), (256, 328), (102, 410)], ring=46)
p.stamp(wall, side(13.6), Y - 1.90, T('SKYLOOM'), 1.35, **ink); p.stamp(wall, side(9.75), Y + .52, T('STRATOLINER', 120), .30, COPPER, .26, 'a'); p.stamp(wall, side(38.7), Y - 1.55, T('N787SK', 160), .42, **ink)
p.stamp(fin, side(51.6), Y - 7.6, p.shape(700, 700, [(350, 40), (610, 640), (350, 500), (90, 640)]), 5.6, WHITE * .92, .24, 'h')
wu = is_('wingmid-up'); p.stamp(wu & (X < 0), X + 14.2, 30.35 - S, T('N787SK', 160), 1.25, **ink); p.stamp(is_('wingmid-lo') & (X > 0), X - 14.2, 30.35 - S, T('N787SK', 160), 1.25, **ink); p.stamp(nac & (N[:, 0] * np.sign(X) > .2), np.where(X > 0, -(dq - 1.75), dq - 1.75), Y - v.ENG[1] - .75, emblem, .85, WHITE, .24, 'h')
p.stamp(body & (N[:, 1] > .45), X, 24.4 - S, emblem, 3.5, **ink)      # on the roof, where the camera sits behind it for hours
for d in v.DOORS: p.paint(wall * edge(np.minimum(.10 - np.abs(S - d), .15 - np.abs(Y - .78))), np.array([.03, .032, .036]), .12, role='h')
p.log('marks'); p.wear(grime=.7, tone=.06, dirt='#4a443c', tape=0., age=.13)
low = is_('wing-lo') * ss(.45, .85, L[:, 0]) + is_('track') * .8; p.shade(np.exp(-((AX - v.ENG[0]) / 1.3) ** 4) * low * ss(.2, .6, .7 * p.st + .3 * p.big), np.array([.66, .61, .56]), .5); p.shade(is_('pylon', 'track') * ss(.4, .8, p.st) * .6, .72, .5)      # what the engines and the wheels leave
apu = body * ss(53.2, 55.6, S) * ss(-.2, .5, N[:, 1]); p.shade(apu * ss(.30, .62, p.st) * .8, np.array([.52, .48, .44]), .5); roof = body * (N[:, 1] > .1) * ss(.44, .72, p.noise(5., 3, lambda P: P * np.array([1, 1, .05], np.float32))) * np.maximum(np.exp(-np.maximum(S - 27., 0) / 2.4) * (S > 27.) * (AX < .35), np.exp(-np.maximum(S - 41.3, 0) / 3.) * (S > 41.3) * (AX < .7)); p.shade(roof * .5, np.array([.70, .66, .62]), .4)      # soot of the auxiliary turbine, streaks behind what stands on the roof
p.shade((is_('belly') * ss(26, 31, S) + body * (Y < -1.7) * ss(29, 33, S) * (1 - ss(40, 50, S))) * ss(.38, .75, p.st) * .7, np.array([.66, .61, .56]), .5); p.write()
