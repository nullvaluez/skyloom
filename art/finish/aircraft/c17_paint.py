"""The C-17's paint: one military grey in several depths, bright slats and flaps, a midnight cap on the fin behind a copper line, soot where the engines blow on the flaps."""
import sys
from painter import *
import c17 as v

p = Painter(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 4096); S, X, Y, AX, L, N, is_, edge = p.S, p.X, p.Y, p.AX, p.L, p.N, p.is_, p.edge
def sub(m, g): q = m.copy(); q[m] = g; return q

p.rim_w = .09; W = dict(w=.012, k=.55, riv=False)

# ---------------------------------------------------------------- structure
m = is_('body'); s, x, y, arc = S[m], X[m], Y[m], np.abs(L[m, 2])
a = p.frames(m, s, arc, [1.85, 3.9, 6.2, 8.5, 10.9, 13.3, 15.7, 18.1, 20.5, 22.9, 25.3, 27.7, 30.1, 32.4, 34.7, 37., 39.3, 41.6, 43.9, 46.2], **W); b = p.strings(m, y, s, [-2.7, -1.5, .1, 1.7, 2.9], **W); p.pid[m] = a * 31 + b * 1009 + (x > 0) * 77
for s0, s1, y0, y1, side in ((8.75, 9.75, -2.35, -.35, -1), (31.0, 32.0, -1.55, .45, 0), (12.3, 13.1, 1.75, 2.55, 0), (34.6, 35.3, 1.75, 2.45, 0), (9.95, 10.55, -1.6, -.95, 1), (15.2, 16.0, -.9, -.2, 1)): g = sub(m, x * side >= 0); p.door(g, S[g], Y[g], s0, s1, y0, y1, .12, .020, tone=-.04)
g = sub(m, (y < 1.) & (s > 30.2)); p.door(g, S[g], AX[g], 31.4, 37.6, -2.42, 2.42, .10, .022, tone=.03); p.door(g, S[g], AX[g], 37.7, 42.2, -1.75, 1.75, .3, .022, tone=.05)      # ramp and the cargo door behind it
m = is_('crown'); p.pid[m] = p.frames(m, S[m], L[m, 2], [15.2, 18., 20.8, 23.6, 26.4, 29.2, 32.], **W) * 13 + 5 * p.strings(m, L[m, 2], S[m], [-1.6, 0, 1.6], **W); m = is_('pod'); p.pid[m] = p.frames(m, S[m], L[m, 2], [18.4, 20.6, 22.3, 25.65, 29., 31.], **W) * 17 + (Y[m] > -2.5) * 7 + (X[m] > 0) * 3; p.line(m, Y[m] + 2.35, S[m], **W)
for s0, s1, y0, y1 in ((19.0, 20.0, -2.0, -1.5), (30.0, 30.7, -2.2, -1.6)): g = sub(m, N[m, 0] * np.sign(X[m]) > .4); p.door(g, S[g], Y[g], s0, s1, y0, y1, .06, .016, tone=-.08)
m = is_('nacelle'); s0 = np.where(AX[m] < 11, v.ENG[0][2], v.ENG[1][2]); p.pid[m] = p.frames(m, S[m] - s0, L[m, 1], [.48, 1.55, 3.05], **W) * 7 + (AX[m] < 11)
for q in (0., np.pi): p.line(m, (np.abs(np.abs(L[m, 2] - np.pi) - q)) * 1.28 - .02, S[m], .016, k=.6, riv=False)
FOILS = {'wing': (v.WING, [.12, .20, .42, .57, .70], [.13, .21, .29, .345, .43, .51, .59, .665, .76, .86, .965]), 'fin': (v.FIN, [.10, .38, .68], [.02, .20, .38, .475, .66, .80, .93]), 'stab': (v.STAB, [.12, .42, .70], [.07, .30, .53, .76, .955]), 'winglet': (v.WLT, [.5], [.5]), 'strake': (v.STRAKE, [.5], [.4])}
SPAN = {k: np.linalg.norm((f.t - f.r) * [1, 1, 0]) for k, (f, _, _) in FOILS.items()}
for nm, (f, cs, ws) in FOILS.items():
    for sd in ('up', 'lo'):
        m = is_(f'{nm}-{sd}'); c, w = L[m, 0], L[m, 1]; ch = f.chord(w); i = np.zeros(m.sum(), int); k = np.zeros(m.sum(), int)
        for q in cs: p.line(m, (c - q) * ch, w * SPAN[nm], **W); k += c > q
        for q in ws: p.line(m, (w - q) * SPAN[nm], c * ch, **W); i += w > q
        p.pid[m] = k * 53 + i * 709 + (X[m] > 0) * 23 + (sd == 'up') * 31 + len(nm) * 7919; p.trail[m] = np.maximum(p.trail[m], ss(.70, 1., c) * .4)
p.log('structure')

# ---------------------------------------------------------------- finish
GREY, NIGHT, COPPER = (np.array(c, np.float32) for c in p.info['house']); DARK, PALE, COAT, SHEET = (np.array(c, np.float32) for c in ([.105, .118, .130], [.340, .360, .372], [.150, .165, .176], [.50, .52, .53])); p.begin(p.info['house'], p.info['metal']); p.rough[:] = .42; body = is_('body')
p.paint(body * edge(-1.75 - Y) + is_('pod') * edge(-2.95 - Y) + is_('wing-lo', 'stab-lo', 'fillet'), PALE, .42); p.paint(body * edge(1.85 - S), DARK, .46)
p.paint(body * edge(np.minimum(np.minimum(S - 1.95, 4.1 - S), 1.02 - AX)) * (Y > 0), DARK * .55, .62)                                                             # against glare ahead of the windscreen
p.paint(is_('crown') * edge(1.30 - AX) + body * (Y > 2) * edge(1.05 - AX) * edge(np.maximum(np.minimum(S - 9.4, 14.6 - S), np.minimum(S - 32.0, 38.2 - S))), COAT, .72); p.paint((is_('crown') * edge(.035 - np.abs(AX - 1.30)) + body * (Y > 2) * edge(.035 - np.abs(AX - 1.05)) * edge(np.maximum(np.minimum(S - 9.4, 14.6 - S), np.minimum(S - 32.0, 38.2 - S)))), DARK * .6, .5)      # the way over the back
for nm, c0, c1 in (('wing', .20, .57), ('stab', .12, .70)):
    for sd in ('up', 'lo'):
        m = is_(f'{nm}-{sd}'); ch = FOILS[nm][0].chord(L[m, 1]); w = np.zeros(p.n, np.float32)
        if sd == 'up': w[m] = edge(np.minimum(L[m, 0] - c0, c1 - L[m, 0]) * ch); p.paint(w, COAT if nm == 'wing' else GREY * .80, .55); w[m] = edge((L[m, 0] - .70) * ch); p.paint(w, PALE * 1.05, .40)
        w[m] = edge((dict(wing=.12, stab=.05)[nm] - L[m, 0]) * ch); p.paint(w, SHEET, .30, .55, role='h')
wu = is_('wing-up'); p.paint(wu * edge(.03 - np.abs((L[:, 0] - .225) * v.WING.chord(L[:, 1]))) * (L[:, 1] < .66) * (L[:, 1] > .11) + wu * edge(.03 - np.abs((L[:, 0] - .545) * v.WING.chord(L[:, 1]))) * (L[:, 1] < .66) * (L[:, 1] > .11), np.array([.52, .50, .44]), .5)      # walkway lines
fin = is_('fin-up', 'fin-lo'); cap_ = Y - 8.55 - .30 * (S - 45.); p.paint(fin * edge(cap_), NIGHT, .34, role='t'); p.paint(fin * edge(.11 - np.abs(cap_ + .20)), COPPER, .34, role='a'); p.paint(is_('bullet'), NIGHT, .34, role='t'); w = np.zeros(p.n, np.float32); w[fin] = edge((.05 - L[fin, 0]) * v.FIN.chord(L[fin, 1])); p.paint(w, SHEET, .30, .55, role='h')
p.paint(is_('winglet-up', 'winglet-lo'), NIGHT, .34, role='t'); p.paint(is_('winglet-up', 'winglet-lo') * edge(.05 - np.abs(L[:, 1] * SPAN['winglet'] - .42)), COPPER, .34, role='a'); p.paint(is_('strake-up', 'strake-lo'), GREY * .85)
nac = is_('nacelle'); s0 = np.where(AX < 11, v.ENG[0][2], v.ENG[1][2]); p.paint(nac * edge(.48 - (S - s0)), DARK, .40); p.paint(nac * edge(.045 - np.abs(S - s0 - .60)), COPPER, .36, role='a'); p.paint(nac * edge(S - s0 - 3.95), p.info['metal'], .38, .8, role='h'); p.paint(is_('pylon', 'track'), GREY * 1.12, .42); p.log('finish')

# ---------------------------------------------------------------- marks
T = p.text; side = lambda s0: np.where(X > 0, -(S - s0), S - s0); wall = body & (np.abs(N[:, 0]) > .3); ink = dict(c=DARK * .55, r=.42, role='t'); emblem = p.shape(512, 512, [(256, 74), (410, 410), (256, 328), (102, 410)], ring=46)
p.stamp(wall, side(12.6), Y - .85, T('SKYLOOM AIRLIFT'), .92, **ink); p.stamp(wall, side(41.2), Y - 1.55, T('17-0747', 160), .55, **ink); p.stamp(wall, side(33.9), Y - .55, emblem, 1.05, **ink)
p.stamp(fin, side(45.6), Y - 7.0, T('SK 17'), 1.15, **ink); p.stamp(fin, side(45.3), Y - 5.85, T('HEAVY LIFT WING', 90), .30, **ink); p.stamp(fin, side(47.25), Y - 10.15, emblem, 1.45, np.array([.62, .64, .66]), .34, 'h')
p.stamp(wu & (X < 0), X + 17.4, 27.6 - S, emblem, 2.3, **ink); p.stamp(wu & (X > 0), X - 17.2, 27.5 - S, T('SK 17'), 1.35, **ink); p.stamp(is_('wing-lo') & (X > 0), X - 17.4, 27.6 - S, emblem, 2.3, **ink)
p.stamp(nac & (N[:, 0] * np.sign(X) > .2), np.where(X > 0, -(S - s0 - 2.25), S - s0 - 2.25), Y - np.where(AX < 11, .72, .42), T('DANGER  JET INTAKE', 80), .13, lin('#a5402f'), .42, 'h'); p.stamp(is_('pod') & (N[:, 0] * np.sign(X) > .3), side(20.4), Y + 2.62, T('NO STEP', 60), .13, **ink)
for q in ((12.7, 2.15), (34.95, 2.10)): p.paint(wall * edge(np.minimum(.12 - np.abs(S - q[0]), .15 - np.abs(Y - q[1]))), np.array([.03, .032, .036]), .12, role='h')
p.log('marks'); p.wear(grime=1.05, tone=.15, dirt='#2f2d2a', tape=0., age=.08)

# ---------------------------------------------------------------- what the engines and the ground leave
blow = lambda x0, w_: np.exp(-((AX - x0) / w_) ** 2); hit = np.maximum(blow(7.9, 1.25), blow(14.4, 1.25)); low = is_('wing-lo') * ss(.35, .75, L[:, 0]) + is_('track') * .9 + wu * ss(.72, .95, L[:, 0]) * .7
p.shade(hit * low * ss(.18, .55, .75 * p.st + .25 * p.big), np.array([.42, .36, .31]), .62); p.shade(is_('pylon') * ss(.4, .8, p.st) * .6, .66, .55); p.shade((body * (Y < -2.2) + is_('pod') * (Y < -2.6)) * ss(.42, .80, p.st) * .7, .62, .6); p.write()
