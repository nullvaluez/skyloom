"""Meridian's paint: pearl above, midnight below a wave that rises to the engines, two pinstripes riding on it, polished edges."""
import sys
from painter import *
import meridian as v

p = Painter(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 4096); S, X, Y, AX, L, N, is_, edge = p.S, p.X, p.Y, p.AX, p.L, p.N, p.is_, p.edge
def sub(m, g): q = m.copy(); q[m] = g; return q

p.rim_w = .035; W = dict(w=.005, k=.45, riv=False)
m = is_('body'); s, x, y, arc = S[m], X[m], Y[m], np.abs(L[m, 2]); a = p.frames(m, s, arc, [1.02, 4.25, 5.55, 12.2, 14.6, 16.9, 18.2], **W); p.pid[m] = a * 31 + (x > 0) * 7
for s0, s1, y0, y1, side in ((4.55, 5.35, -.78, .78, -1), (9.05, 9.75, -.12, .62, 1), (15.0, 15.8, -.45, .22, -1), (1.75, 2.25, -.35, .02, 0)): g = sub(m, x * side >= 0); p.door(g, S[g], Y[g], s0, s1, y0, y1, .07, .008, tone=-.02)
m = is_('nacelle'); d0 = S[m] - v.ENG[2]; p.pid[m] = p.frames(m, d0, L[m, 1], [.24, .95, 2.05], w=.006, k=.6, riv=False) * 7
for q in (0., np.pi): p.line(m, (np.abs(np.abs(L[m, 2] - np.pi) - q)) * .62 - .01, S[m], .007, k=.6, riv=False)
m = is_('belly'); p.pid[m] = p.frames(m, S[m], L[m, 2], [7.6, 9.2, 10.4, 11.8], **W) * 13
FOILS = {'wing': (v.WING, [.115, .18, .42, .60, .735], [.20, .34, .48, .61, .77, .955]), 'fin': (v.FIN, [.09, .38, .70], [.04, .35, .65, .93]), 'stab': (v.STAB, [.12, .42, .70], [.08, .5, .945]), 'winglet': (v.WLT, [.5], [.5])}
SPAN = {k: np.linalg.norm((f.t - f.r) * [1, 1, 0]) for k, (f, _, _) in FOILS.items()}
for nm, (f, cs, ws) in FOILS.items():
    for sd in ('up', 'lo'):
        m = is_(f'{nm}-{sd}'); c, w = L[m, 0], L[m, 1]; ch = f.chord(w); i = np.zeros(m.sum(), int); k = np.zeros(m.sum(), int)
        for q in cs: p.line(m, (c - q) * ch, w * SPAN[nm], **{**W, 'k': .6}); k += c > q
        for q in ws: p.line(m, (w - q) * SPAN[nm], c * ch, **W); i += w > q
        p.pid[m] = k * 53 + i * 709 + (X[m] > 0) * 23 + (sd == 'up') * 31 + len(nm) * 7919
p.log('structure')

WHITE, NIGHT, COPPER = (np.array(c, np.float32) for c in p.info['house']); GREY, COAT = (np.array(c, np.float32) * WHITE.mean() / .765 for c in ([.52, .535, .55], [.30, .32, .34])); p.begin(p.info['house'], p.info['metal']); p.rough[:] = .16; body = is_('body')
wave = -.62 + .20 * np.sin(np.clip((S - 1.0) / 11., 0, 1) * np.pi) * -1 + 1.95 * np.clip((S - 9.5) / 8.5, 0, 1) ** 1.7; p.paint((body + is_('fin-up', 'fin-lo')) * edge(wave - Y), NIGHT, .15, role='t'); p.paint(is_('belly', 'fillet'), NIGHT, .18, role='t')
p.paint(body * edge(.028 - np.abs(Y - wave - .060)) * (S > .9), COPPER, .16, role='a'); p.paint(body * edge(.011 - np.abs(Y - wave - .125)) * (S > 1.1), NIGHT, .16, role='t'); p.paint(is_('fin-up', 'fin-lo'), NIGHT, .15, role='t')
fin = is_('fin-up', 'fin-lo'); u = np.zeros(p.n, np.float32); u[fin] = L[fin, 0] * v.FIN.chord(L[fin, 1]); p.paint(fin * edge(.045 - np.abs(u - .62)), COPPER, .16, role='a'); p.paint(fin * edge(.014 - np.abs(u - .50)), WHITE, .16, role='h'); p.paint(is_('bullet'), NIGHT, .16, role='t')
for nm, c0, c1, le in (('wing', .18, .60, .115), ('stab', .12, .70, .07)):
    for sd in ('up', 'lo'): m = is_(f'{nm}-{sd}'); p.paint(m, GREY, .24); ch = FOILS[nm][0].chord(L[m, 1]); w = np.zeros(p.n, np.float32); w[m] = edge(np.minimum(L[m, 0] - c0, c1 - L[m, 0]) * ch); p.paint(w, COAT if nm == 'wing' and sd == 'up' else GREY * .9, .34); w[m] = edge((le - L[m, 0]) * ch); p.paint(w, p.info['metal'], .16, 1., role='h')
m = is_('fin-up', 'fin-lo'); w = np.zeros(p.n, np.float32); w[m] = edge((.05 - L[m, 0]) * v.FIN.chord(L[m, 1])); p.paint(w, p.info['metal'], .16, 1., role='h')
wl = is_('winglet-up', 'winglet-lo'); p.paint(wl, NIGHT, .16, role='t'); p.paint(wl * edge(.02 - np.abs(L[:, 1] * SPAN['winglet'] - .20)), COPPER, .16, role='a'); nac = is_('nacelle'); d = S - v.ENG[2]; p.paint(nac, WHITE, .15); p.paint(nac * edge(.24 - d), p.info['metal'], .14, 1., role='h'); p.paint(nac * edge(-.02 - (Y - v.ENG[1]) + .16 * np.clip(d - .4, 0, 3)), NIGHT, .15, role='t'); p.paint(nac * edge(.013 - np.abs(-.02 - (Y - v.ENG[1]) + .16 * np.clip(d - .4, 0, 3) + .035)) * (d > .24), COPPER, .16, role='a'); p.paint(is_('pylon'), WHITE, .2); p.paint(body * edge(S - 18.75), p.info['metal'], .25, 1., role='h'); p.log('finish')
T = p.text; side = lambda s0: np.where(X > 0, -(S - s0), S - s0); wall = body & (np.abs(N[:, 0]) > .3); emblem = p.shape(512, 512, [(256, 74), (410, 410), (256, 328), (102, 410)], ring=46); ink = dict(c=NIGHT, r=.18, role='t')
p.stamp(wall & (Y > .4), side(13.2), Y - .66, T('N20SK', 160), .26, **ink); p.stamp(wall, side(2.95), Y + .28, T('MERIDIAN', 120), .10, **ink); p.stamp(fin, side(16.55), Y - 2.55, emblem, .95, WHITE * .95, .18, 'h'); p.stamp(is_('wing-up') & (X < 0), X + 5.9, 12.05 - S, T('N20SK', 160), .52, **ink)
p.log('marks'); p.wear(grime=.32, tone=.035, dirt='#4a443c', tape=0., age=.05); p.shade(is_('pylon', 'track') * ss(.4, .8, p.st) * .4, .8, .4); p.write()
