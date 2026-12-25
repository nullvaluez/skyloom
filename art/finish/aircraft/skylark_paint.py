"""Skylark's paint: club white, a midnight stroke along the sides that lifts the tail, copper beside it, riveted sheet and beaded flaps."""
import sys
from painter import *
import skylark as v

p = Painter(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 4096); S, X, Y, AX, L, N, is_, edge = p.S, p.X, p.Y, p.AX, p.L, p.N, p.is_, p.edge
def sub(m, g): q = m.copy(); q[m] = g; return q

p.rim_w = .022; W = dict(w=.0032, k=.7, pitch=.055)
m = is_('body'); s, x, y, arc = S[m], X[m], Y[m], np.abs(L[m, 2]); a = p.frames(m, s, arc, [.72, 1.66, 1.98, 3.56, 4.52, 5.05, 5.62, 6.25, 6.9, 7.5, 8.15], **W); b = p.strings(sub(m, s > 1.7), Y[sub(m, s > 1.7)], S[sub(m, s > 1.7)], [-.44, .12], **W); p.pid[m] = a * 31 + (x > 0) * 7; p.pid[sub(m, s > 1.7)] += b * 1009
for s0, s1, y0, y1, side in ((2.50, 3.56, -.52, 1.03, 0), (4.62, 5.28, -.20, .50, -1), (.92, 1.18, .10, .30, 1)): g = sub(m, x * side >= 0); p.door(g, S[g], Y[g], s0, s1, y0, y1, .06, .006, tone=-.02)
p.line(sub(m, s < 1.66), (Y[m] - .02)[s < 1.66], s[s < 1.66], .004, k=.8, riv=False)                                      # the cowl's halves
FOILS = {'wing': (v.IN, [.12, .27, .50, .74], [.22, .42, .61, .80, .985]), 'wingtip': (v.OUT, [.12, .27, .50, .76], [.03, .22, .42, .62, .80, .90]), 'fin': (v.FIN, [.14, .62], [.04, .36, .66, .92]), 'stab': (v.STAB, [.14, .60], [.07, .38, .68, .92])}
SPAN = {k: np.linalg.norm((f.t - f.r) * [1, 1, 0]) for k, (f, _, _) in FOILS.items()}
for nm, (f, cs, ws) in FOILS.items():
    for sd in ('up', 'lo'):
        m = is_(f'{nm}-{sd}'); c, w = L[m, 0], L[m, 1]; ch = f.chord(w); i = np.zeros(m.sum(), int); k = np.zeros(m.sum(), int)
        for q in cs: p.line(m, (c - q) * ch, w * SPAN[nm], **W); k += c > q
        for q in ws: p.line(m, (w - q) * SPAN[nm], c * ch, **W); i += w > q
        g = (c > cs[-1] + .03) & (c < .97) & (w < .93)
        for q in np.arange(ws[0] * SPAN[nm] + .09, .92 * SPAN[nm], .155): p.line(sub(m, g), (w * SPAN[nm] - q)[g], (c * ch)[g], .010, k=.28, riv=False)       # beads stiffen the thin sheet
        p.pid[m] = k * 53 + i * 709 + (X[m] > 0) * 23 + (sd == 'up') * 31 + len(nm) * 7919
p.log('structure')

WHITE, NIGHT, COPPER = (np.array(c, np.float32) for c in p.info['house']); GREY = np.array([.50, .52, .54], np.float32) * WHITE.mean() / .76; p.begin(p.info['house'], p.info['metal']); p.rough[:] = .24; body, fin = is_('body'), is_('fin-up', 'fin-lo')
low = np.interp(S, [.4, 1.7, 3.6, 5.6, 7.4, 8.9], [-.24, -.30, -.30, -.10, .16, .36]); high = np.interp(S, [.4, 1.7, 3.6, 5.6, 7.4, 8.9], [.10, .06, .10, .44, .62, .80]); p.paint(body * edge(np.minimum(Y - low, high - Y)), NIGHT, .22, role='t'); p.paint(body * edge(.022 - np.abs(Y - low + .055)), COPPER, .24, role='a'); p.paint(body * edge(low - .12 - Y), GREY, .30)
p.paint(fin + is_('dorsal'), NIGHT, .22, role='t'); u = np.zeros(p.n, np.float32); u[fin] = L[fin, 0] * v.FIN.chord(L[fin, 1]) - .55 * (L[fin, 1] - .5); p.paint(fin * edge(.040 - np.abs(u - .30)), COPPER, .24, role='a'); p.paint(is_('spinner'), COPPER, .20, role='a')
tip = is_('wingtip-up', 'wingtip-lo'); d = (L[:, 1] - .60) * SPAN['wingtip'] - .35 * (L[:, 0] - .5); p.paint(tip * edge(d), NIGHT, .24, role='t'); p.paint(tip * edge(.045 - np.abs(d + .10)), COPPER, .24, role='a'); st = is_('stab-up', 'stab-lo'); p.paint(st * edge((L[:, 1] - .72) * SPAN['stab']), NIGHT, .24, role='t')
p.paint(is_('wing-lo', 'wingtip-lo') * (1 - np.clip(tip * edge(d) + tip * edge(.045 - np.abs(d + .10)), 0, 1)), GREY * 1.15, .30); sp = is_('spat'); p.paint(sp * edge(Y - v.GND - .27), NIGHT, .22, role='t'); p.paint(sp * edge(.010 - np.abs(Y - v.GND - .255)), COPPER, .24, role='a'); p.paint(is_('strut', 'leg'), WHITE * .95, .26)
gl = body * edge(.34 - AX) * edge(S - .75) * edge(1.80 - S) * (Y > .2); p.paint(gl, NIGHT * .8, .62, role='t'); walk = is_('wing-up') * edge(np.minimum(L[:, 0] - .14, .70 - L[:, 0]) * 1.66) * edge(.10 - np.abs(L[:, 1] * SPAN['wing'] - .80)); p.shade(walk, .62, .8); p.log('finish')
T = p.text; side = lambda s0: np.where(X > 0, -(S - s0), S - s0); wall = body & (np.abs(N[:, 0]) > .4); ink = dict(c=NIGHT, r=.24, role='t'); emblem = p.shape(512, 512, [(256, 74), (410, 410), (256, 328), (102, 410)], ring=46)
p.stamp(wall, side(5.55), Y - .20 - .0 * S, T('N90SK', 160), .30, WHITE, .24, 'h'); p.stamp(wall, side(1.28), Y + .10, T('SKYLARK', 120), .085, WHITE, .24, 'h'); p.stamp(fin, side(8.12), Y - 1.10, emblem, .46, WHITE * .95, .24, 'h'); wu = is_('wing-up'); p.stamp(wu & (X < 0), X + 2.0, 3.45 - S, T('N90SK', 160), .52, **ink); p.stamp(is_('wing-lo') & (X > 0), X - 2.0, 3.45 - S, T('N90SK', 160), .52, **ink)
p.stamp(wu & (X > 0), X - 1.15, 3.45 - S, T('NO STEP', 60), .045, **ink); p.log('marks'); p.wear(grime=.6, tone=.075, dirt='#4a443c', tape=0., age=.12)
oil = body * (Y < -.45) * np.exp(-np.abs(AX - .18) / .16) * ss(1.5, 1.8, S) * np.exp(-np.clip(S - 1.7, 0, 9) / 2.2) * ss(.15, .6, p.st); p.shade(oil, np.array([.42, .38, .34]), .55); p.write()
