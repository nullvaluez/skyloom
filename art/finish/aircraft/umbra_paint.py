"""Umbra's paint: slate over black, every joint a saw tooth in one of the planform's four directions, a copper hairline inside the dark edges, scorched tiles in the troughs."""
import sys
from painter import *
import umbra as v

p = Painter(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 4096); S, X, Y, AX, L, N, is_, edge = p.S, p.X, p.Y, p.AX, p.L, p.N, p.is_, p.edge
def sub(m, g): q = m.copy(); q[m] = g; return q

p.rim_w = .05; K = v.SWEEP; W = dict(w=.010, k=.75, riv=False); norm = (1 + K * K) ** .5
lead, trail = v.WING.lead(AX), v.WING.trail(AX); fore, aft = (S - lead) / norm, (trail - S) / norm                                                            # metres square to the edges

# ---------------------------------------------------------------- structure: joints run along the edges' directions or not at all
for nm in ('body', 'wing'):
    for sd in ('up', 'lo'):
        m = is_(f'{nm}-{sd}'); s, x = S[m], AX[m]; i = np.zeros(m.sum(), int)
        p.line(m, fore[m] - .46, x, .012, k=.9, riv=False, band=.05); p.line(m, aft[m] - .30, x, .012, k=.9, riv=False, band=.05)
        for k, c in enumerate((1.9, 3.7, 5.6, 7.6, 9.8, 12.2) if nm == 'body' else ()): p.line(m, (s - K * x - c) / norm, x, **W); i += s - K * x > c
        for k, c in enumerate((3.2, 6.2, 9.4, 12.6, 15.4) if nm == 'body' else ()): p.line(m, (s + K * x - c) / norm, x, **W); i += 11 * (s + K * x > c)
        for c in (9.55, 12.2, 14.9, 17.6, 20.05) if nm == 'wing' else (): d = (x - c) - .16 * saw(s - lead[m], .9, 1.) ; p.line(m, d, s, **W); i += 5 * (x > c)
        if nm == 'wing': p.line(m, (s - lead[m] - 1.55) / norm, x, **W); i += 3 * (s - lead[m] > 1.55)
        p.pid[m] = i * 31 + (X[m] > 0) * 7 + (sd == 'up') * 1009 + len(nm)
m = is_('body-lo'); nb, mb = v.NOSE_BAY, v.MAIN_BAY; s, x = S[m], AX[m]; p.line(m, np.maximum(x - nb[0], np.maximum(nb[1] + x - s, s + x - nb[2]) / 1.414), s, .012, band=.05, riv=False)
zz = .35 * np.abs(x - 3.56); p.line(m, np.maximum(np.maximum(mb[0] - x, x - mb[1]), np.maximum(mb[2] + zz - s, s - mb[3] + zz) / 1.06), s, .012, band=.05, riv=False)
for s0, s1, x0, x1, t in ((5.2, 6.6, .35, 1.6, -.10), (11.6, 12.8, .5, 1.7, .08), (6.4, 9.6, .28, 1.9, .05)): p.door(m, s, x, s0, s1, x0, x1, .02, .010, zig=.14, tone=t)
m = is_('body-up'); s, x = S[m], AX[m]; [p.door(m, s, x, s0, s1, x0, x1, .02, .009, zig=.10, tone=t) for s0, s1, x0, x1, t in ((7.2, 8.0, .30, .95, .12), (9.2, 10.1, .35, 1.0, -.12), (6.2, 7.0, 5.1, 5.9, .10), (8.4, 9.3, 5.2, 6.1, -.10), (11.2, 12.0, .3, .9, .10))]; p.log('structure')

# ---------------------------------------------------------------- finish
SLATE, BLACK, COPPER = (np.array(c, np.float32) for c in p.info['house']); LIGHT, DEEP, TILE = (np.array(c, np.float32) for c in ([.108, .114, .121], [.042, .045, .049], [.184, .167, .149])); p.begin(p.info['house'], p.info['metal']); p.rough[:] = .40; skin = is_('body-up', 'body-lo', 'wing-up', 'wing-lo', 'split-up', 'split-lo'); up = is_('body-up', 'wing-up', 'split-up')
a, b = S - K * AX, S + K * AX                                                                                                                                # a chevron field on the back, lighter where the sun would lie
p.paint(up * edge((a - 1.9) / norm) * edge((5.6 - a) / norm), LIGHT, .42); p.paint(up * edge(.10 - np.abs(a - 6.05) / norm) * (AX < 21), LIGHT, .42); p.paint(is_('body-up') * edge((b - 12.6) / norm) * edge((a - 5.6) / norm), DEEP, .44); p.paint(is_('body-lo', 'wing-lo', 'split-lo'), DEEP, .44)
p.paint(skin * edge(.46 - fore) + skin * edge(.30 - aft), BLACK, .52, role='t'); p.paint(skin * edge(.016 - np.abs(fore - .56)), COPPER, .34, role='a'); p.paint(skin * edge((AX - 21.35)), BLACK, .5, role='t')
p.paint(is_('cowl'), DEEP, .42); m = is_('cowl'); s0 = 5.05 + .62 * np.abs(((np.clip((AX - v.POD) / 1.30, -1, 1) + 1) * 1.5) % 1 - .5) * 2; p.paint(m * edge(.13 - (S - s0) * .8), BLACK, .5, role='t'); p.paint(m * edge(.014 - np.abs((S - s0) * .8 - .19)), COPPER, .34, role='a')
g = is_('body-up') * edge(1.15 - np.abs(AX)) * edge(S - 1.75 - .5 * AX) * edge(2.62 + .35 * AX - S); p.paint(g, BLACK, .62, role='t', keep=True)                                 # against glare ahead of the panes
tr = is_('trough'); p.paint(tr, TILE, .55, .35, role='h'); q, r = S * 3.2, X * 3.2; near = lambda t: np.abs(t - np.round(t)); joint = np.minimum(near(r), near(q + .5 * np.floor(r))) / 3.2; p.shade(tr * edge(.006 - joint), .35)      # brick-laid tiles, 31 cm
p.log('finish')

# ---------------------------------------------------------------- marks, dark on dark
T = p.text; emblem = p.shape(512, 512, [(256, 74), (410, 410), (256, 328), (102, 410)], ring=46); mark = dict(c=np.array([.19, .197, .205], np.float32), r=.40, role='h'); wu = is_('wing-up')
p.stamp(wu & (X < 0), X + 13.0, 10.3 - S, emblem, 1.5, **mark); p.stamp(wu & (X > 0), X - 13.0, 10.2 - S, T('SK 09'), .95, **mark); p.stamp(is_('wing-lo') & (X > 0), X - 13., 10.3 - S, emblem, 1.5, **mark); p.stamp(is_('body-up'), np.where(X > 0, -(S - 8.6), S - 8.6), 1.62 - AX, T('UMBRA', 120), .34, COPPER, .36, 'a')
for sg in (1, -1): p.stamp(is_('body-up') & (X * sg > 0), (S - 4.2) * -sg, 2.05 - AX, T('NO STEP', 60), .06, **mark)
p.log('marks'); p.wear(grime=.7, tone=.20, dirt='#17171a', tape=.22)

# ---------------------------------------------------------------- heat in and behind the troughs
u = np.clip((S - 11.7) / 3.0 + .22 * (p.st - .5), 0, 1); ramp = np.array([[1.25, 1.10, .92], [1.15, .86, .56], [.88, .62, .58], [.62, .62, .84], [.72, .72, .74]]); p.col *= 1 + (np.stack([np.interp(u, np.linspace(0, 1, 5), ramp[:, i]) for i in range(3)], 1).astype(np.float32) - 1) * (tr * .8)[:, None]
soot = is_('body-up') * ss(1.7, .9, np.abs(AX - 2.9)) * ss(11.4, 12.6, S) * ss(.2, .6, p.st); p.shade(soot, np.array([.50, .46, .44]), .6); p.write()
