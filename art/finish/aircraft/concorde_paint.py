"""Concorde's paint: bright white, a midnight speed line that is a hair at the nose and as tall as the body at the tail, copper under it, heat on the engine boxes."""
import sys
from painter import *
import concorde as v

p = Painter(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 4096); S, X, Y, AX, L, N, is_, edge = p.S, p.X, p.Y, p.AX, p.L, p.N, p.is_, p.edge
def sub(m, g): q = m.copy(); q[m] = g; return q

p.rim_w = .06; W = dict(w=.009, k=.42, riv=False)

# ---------------------------------------------------------------- structure
m = is_('body', 'nose', 'cheek', 'visor'); s, x, y, arc = S[m], X[m], Y[m], np.abs(L[m, 2]); a = p.frames(m, s, arc, [1.7, 4.3, 10.9, 14.2, 18.6, 23.2, 27.9, 32.6, 37.3, 42., 46.7, 51.4, 55.6, 59.], **W); b = p.strings(sub(m, S[m] > 11), Y[sub(m, S[m] > 11)], S[sub(m, S[m] > 11)], [-1.05, .92], **W); p.pid[m] = a * 31 + (x > 0) * 7
g = is_('body', 'cheek', 'nose'); p.line(g, S[g] - v.HINGE, np.abs(L[g, 2]), .014, k=.9, riv=False)
for s0, s1, y0, y1 in ((10.92, 11.72, -.72, .92), (27.15, 27.95, -.72, .92), (43.6, 44.3, -.70, .60)): g = is_('body'); p.door(g, S[g], Y[g], s0, s1, y0, y1, .12, .015, tone=-.02)
for s0, s1, y0, y1, side in ((20.4, 21.6, -1.45, -.85, 1), (47.2, 48.6, -.95, -.25, 1)): g = sub(is_('body'), X[is_('body')] * side > 0); p.door(g, S[g], Y[g], s0, s1, y0, y1, .08, .013, tone=-.03)
for sd in ('up', 'lo'):
    m = is_(f'wing-{sd}'); s, x = S[m], AX[m]; ch = v.WING.chord(L[m, 1]); i = p.frames(m, s, x, [24., 28., 31.5, 34.8, 37.6, 40.2, 42.6, 44.7], **W); k = p.strings(m, x, s, [2.6, 3.9, 6.8, 8.6, 10.4], **W); p.line(m, L[m, 0] * ch - .42, x, **{**W, 'k': .6}); p.line(sub(m, x > 1.6), (s - np.where(x < 9.63, 46.75, 47.55))[x > 1.6], x[x > 1.6], .02, k=.9, riv=False)
    p.pid[m] = i * 53 + k * 709 + (X[m] > 0) * 23 + (sd == 'up') * 31; p.trail[m] = np.maximum(p.trail[m], ss(44.5, 50, s) * .4)
m = is_('fin-up', 'fin-lo'); c, w = L[m, 0], L[m, 1]; ch = v.FIN.chord(w); i = np.zeros(m.sum(), int); H = np.linalg.norm((v.FIN.t - v.FIN.r) * [1, 1, 0])
for q in (.08, .36, .76): p.line(m, (c - q) * ch, w * H, **W); i += c > q
for q in (.05, .28, .5, .72, .93): p.line(m, (w - q) * H, c * ch, **W); i += 7 * (w > q)
p.pid[m] = i * 53; m = is_('trunk'); p.pid[m] = p.frames(m, S[m], Y[m], [39.6, 41.4, 43.6, 45.8, 48.2, 50.1], w=.011, k=.6, riv=False) * 7 + (AX[m] > 5.35) * 3 + (X[m] > 0); p.log('structure')

# ---------------------------------------------------------------- finish
WHITE, NIGHT, COPPER = (np.array(c, np.float32) for c in p.info['house']); GREY, PALE = (np.array(c, np.float32) * WHITE.mean() / .78 for c in ([.50, .52, .535], [.66, .675, .685])); TI = np.array([.34, .31, .285], np.float32); p.begin(p.info['house'], p.info['metal']); p.rough[:] = .20; body = is_('body', 'nose', 'cheek', 'visor')
up = is_('wing-up'); p.paint(is_('wing-lo'), GREY, .32); d = L[:, 0] * v.WING.chord(L[:, 1]); p.paint(up * edge(S - 24) * edge(np.minimum(d - .42, np.where(AX < 9.63, 46.72, 47.52) - S)), PALE, .34); p.paint((up + is_('wing-lo')) * edge(.42 - d) * (S > 18.5), p.info['metal'], .26, 1., role='h')
base = np.interp(S, [2, 9, 14, 40, 50, 61], [-.96, -.45, -.12, -.10, .10, .80]); high = np.interp(S, [2, 8, 14, 36, 44, 50], [.035, .045, .070, .090, .75, 2.6]); p.paint(body * edge(np.minimum(Y - base, base + high - Y)) * (S > 2), NIGHT, .20, role='t')      # the speed line
p.paint(body * edge(.026 + .0020 * np.clip(S - 6, 0, 40) - np.abs(Y - base + .070 + .0030 * np.clip(S - 6, 0, 44))) * (S > 4), COPPER, .22, role='a'); p.paint(body * edge(S - 50.2), NIGHT, .20, role='t'); p.paint(body * edge(-1.18 - Y) * (S > 14) * (S < 50), GREY, .30)
fin = is_('fin-up', 'fin-lo'); p.paint(fin, NIGHT, .20, role='t'); u = d * 0; m = fin; u[m] = L[m, 0] * v.FIN.chord(L[m, 1]); low = edge((.925 - L[:, 1]) * 6.5); p.paint(fin * low * edge(.17 - np.abs(u - 1.05)), COPPER, .22, role='a'); p.paint(fin * low * edge(.05 - np.abs(u - .70)), WHITE, .22, role='h'); p.paint(body * edge(S - 60.4), p.info['metal'], .32, 1., role='h')
p.paint((up + is_('wing-lo')) * edge(AX - 12.02), NIGHT, .24, role='t'); p.paint((up + is_('wing-lo')) * edge(.05 - np.abs(AX - 11.93)), COPPER, .24, role='a')
p.paint(is_('visor'), np.array([.042, .046, .052]), .34)
tr = is_('trunk'); p.paint(tr, GREY * .92, .38); p.paint(tr * edge(.32 - (S - 38.9 - (-1.32 - Y) * .42)), p.info['metal'], .28, 1., role='h'); p.paint(tr * edge(S - 48.2), TI, .40, 1., role='h'); p.paint(is_('nose') * edge(1.7 - S), PALE * .9, .30)
walk = lambda d_, m: p.paint(edge(.012 - np.abs(d_)) * m, np.array([.10, .11, .12]), .4); walk(np.minimum(AX - 2.05, np.minimum(S - 27.5, 46.2 - S)), up * (AX < 3.4) * (S > 27.4) * (S < 46.3)); p.log('finish')

# ---------------------------------------------------------------- marks
T = p.text; side = lambda s0: np.where(X > 0, -(S - s0), S - s0); wall = is_('body') & (np.abs(N[:, 0]) > .3); ink = dict(c=NIGHT, r=.22, role='t'); emblem = p.shape(512, 512, [(256, 74), (410, 410), (256, 328), (102, 410)], ring=46)
p.stamp(wall, side(16.6), Y - 1.0, T('SKYLOOM'), .62, **ink); p.stamp(wall, side(14.2), Y + .62, T('CONCORDE', 120), .26, COPPER, .24, 'a'); p.stamp(wall, side(46.9), Y - .55, T('G-SKYL', 160), .36, WHITE, .24, 'h'); p.stamp(fin, side(54.1), Y - 4.55, emblem, 1.75, WHITE * .95, .22, 'h')
p.stamp(up & (X < 0), X + 6.9, 43.6 - S, T('G-SKYL', 160), 1.25, **ink); p.stamp(up & (X > 0), X - 6.9, 43.6 - S, emblem, 1.9, **ink); p.stamp(is_('wing-lo') & (X > 0), X - 9.6, 44.2 - S, T('G-SKYL', 160), 1.1, **ink)
p.log('marks'); p.wear(grime=.8, tone=.085, dirt='#4a443c', tape=0., age=.16)

# ---------------------------------------------------------------- heat on the boxes, soot behind the nozzles
q = np.clip((S - 48.3) / 2.6 + .16 * (p.st - .5), 0, 1); ramp = np.array([[1, 1, 1], [1.06, .97, .80], [1.02, .78, .50], [.80, .60, .64], [.58, .62, .82], [.72, .70, .68]]); hot = tr * (S > 48.2); p.col *= 1 + (np.stack([np.interp(q, np.linspace(0, 1, 6), ramp[:, i]) for i in range(3)], 1).astype(np.float32) - 1) * (hot * .8)[:, None]
p.shade(is_('wing-lo') * ss(46.5, 50.2, S) * np.exp(-((AX - 5.35) / 1.9) ** 4) * ss(.2, .6, p.st), np.array([.50, .46, .42]), .55); p.shade(is_('body') * (Y < -1.2) * ss(.45, .8, p.st) * .4, .76, .5); p.write()
