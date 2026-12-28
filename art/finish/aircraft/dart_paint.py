"""Dart's finish: bare sheet panel by panel, a day-glow fin and tips from the test range, and an enormous grin round the chin."""
import sys
from painter import *
import dart as v

p = Painter(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 4096); S, X, Y, AX, L, N, is_, edge = p.S, p.X, p.Y, p.AX, p.L, p.N, p.is_, p.edge
def sub(m, g): q = m.copy(); q[m] = g; return q

p.rim_w = .030; W = dict(w=.0045, k=.95, pitch=.050)
m = is_('body'); s, x, y, arc = S[m], X[m], Y[m], np.abs(L[m, 2]); a = p.frames(m, s, arc, [.42, 1.30, 1.95, 4.62, 5.5, 6.4, 7.3, 8.2, 9.05, 9.9, 10.65], **W); b = p.strings(m, y, s, [-.46, .0, .40], **W); p.pid[m] = a * 31 + b * 1009 + (x > 0) * 77
for s0, s1, y0, y1, t in ((.62, 1.12, .06, .30, -.10), (2.1, 2.7, .05, .32, .10), (3.3, 4.2, -.42, -.10, -.08), (5.0, 5.4, .08, .34, .12), (8.4, 8.95, .10, .36, -.12), (6.6, 7.1, -.44, -.16, .10)): p.door(m, s, y, s0, s1, y0, y1, .04, .006, tone=t)
bw, b0, b1 = v.BAY; g = y < -.4; p.line(sub(m, g), np.maximum(np.abs(x) - bw, np.maximum(b0 - s, s - b1))[g], s[g], .008, band=.03)
FOILS = {'wing': (v.WING, [.08, .22, .42, .62], [.10, .24, .37, .495, .63, .77, .905]), 'fin': (v.FIN, [.12, .42, .74], [.10, .38, .66, .925]), 'keel': (v.KEEL, [.5], [.5])}; SPAN = {k: np.linalg.norm((f.t - f.r) * [1, 1, 0]) for k, (f, _, _) in FOILS.items()}
for nm, (f, cs, ws) in FOILS.items():
    for sd in ('up', 'lo'):
        m = is_(f'{nm}-{sd}'); c, w = L[m, 0], L[m, 1]; ch = f.chord(w); j = np.zeros(m.sum(), int); i = np.zeros(m.sum(), int)
        for q in cs: p.line(m, (c - q) * ch, w * SPAN[nm], **W); j += c > q
        for q in ws: p.line(m, (w - q) * SPAN[nm], c * ch, **W); i += w > q
        if nm == 'wing': p.line(m, (1 - c) * ch - .62, w * SPAN[nm], .009, k=1., band=.03); j += 7 * ((1 - c) * ch < .62)
        p.pid[m] = j * 53 + i * 709 + (X[m] > 0) * 23 + (sd == 'up') * 31 + len(nm) * 7919
p.log('structure')

METAL, INK, GLOW = (np.array(c, np.float32) for c in p.info['house']); p.begin(p.info['house'], p.info['metal']); p.rough[:] = .30; body, fin = is_('body'), is_('fin-up', 'fin-lo'); wing = is_('wing-up', 'wing-lo')
p.paint(body * edge(np.interp(S, [.0, 1.9, 2.2, 4.7], [.27, .33, .55, .20]) - AX) * (Y > .3) * edge(2.35 - S), INK, .62, role='t', keep=True); p.paint(is_('cone'), INK, .5, role='t'); p.paint(is_('lip'), GLOW, .34, role='a'); p.paint(body * edge(.13 - S), GLOW, .34, role='a')
sp = body * (Y > .60) * edge(S - 4.45) * edge(.17 - AX) * edge(10.4 - S); p.paint(sp, INK, .5, role='t')
u = np.zeros(p.n, np.float32); u[fin] = L[fin, 1] * SPAN['fin'] + .10 * L[fin, 0]; p.paint(fin * edge(u - 1.28), GLOW, .36, role='a'); p.paint(fin * edge(.05 - np.abs(u - 1.19)), INK, .4, role='t'); p.paint(fin * edge(.022 - np.abs(u - 1.05)), GLOW, .36, role='a')
u[wing] = L[wing, 1] * SPAN['wing']; p.paint(wing * edge(u - 3.18), GLOW, .36, role='a'); p.paint(wing * edge(.05 - np.abs(u - 3.09)), INK, .4, role='t'); p.paint(is_('keel-up', 'keel-lo'), INK, .45, role='t'); band = body * edge(.21 - np.abs(S - 9.48)); p.paint(band, GLOW, .36, role='a'); p.paint(body * edge(.03 - np.abs(np.abs(S - 9.48) - .27)), INK, .4, role='t')
hot = body * edge(S - 10.68); p.paint(hot, np.array([.42, .36, .30]), .36, .9, role='h'); p.log('finish')

# ---------------------------------------------------------------- the grin: lips, a dark throat, two rows of long teeth, a narrow eye that looks where it is going. Paint on sheet metal carries .12 in the metal channel (hero-material.js)
WHITE, RED, THROAT = np.array([.84, .83, .79], np.float32), np.array([.42, .016, .012], np.float32), np.array([.070, .007, .009], np.float32); jaw = body * (np.abs(N[:, 0]) > .12) * (Y < .25); END = 2.02; t = np.clip((S - .13) / (END - .13), 0, 1)
up = -.045 - .085 * t + .085 * np.maximum(np.sin(t * np.pi), 0) ** 1.2 + .10 * ss(.72, 1, t); low = -.42 + .06 * np.sin(t * np.pi) + .385 * ss(.30, 1, t); gap = np.minimum(np.minimum(up - Y, Y - low), np.minimum(S - .10, END - S))      # the corner of the mouth turns up
lip = 1 - ss(.80, 1, t) * .96; p.paint(jaw * edge(gap + .052 * lip) * (S > .13), INK, .42, role='t'); p.paint(jaw * edge(gap + .034 * lip) * (S > .13), RED, .36, .12, 'h'); p.paint(jaw * edge(gap), THROAT, .5, .12, 'h')
for q, line, long in (((S - .10) / .172, up - Y, .170), ((S - .10) / .172 + .5, Y - low, .135)): f = q - np.floor(q); k = 1 - np.abs(2 * f - 1); h = long * np.sqrt(np.clip(1 - .75 * t, 0, 1)) * (1 - (1 - k) ** 1.5); p.paint(jaw * edge(gap) * edge(np.minimum(h - line, (k - .10) * .06)), WHITE, .26, .12, 'h')
u, w = (S - 1.30) * .95 + (Y - .185) * .32, (Y - .185) * .95 - (S - 1.30) * .32; lid = .062 - 2.6 * u ** 2; side_ = body * (np.abs(N[:, 0]) > .3)      # an almond, tilted down towards the nose, cut by a heavy brow
eye_ = np.minimum(lid - w, w + .048 - 1.7 * u ** 2); p.paint(side_ * edge(eye_ + .026), INK, .42, role='t'); p.paint(side_ * edge(np.minimum(eye_, .022 + .10 * (u + .15) - w)), WHITE, .28, .12, 'h'); p.paint(side_ * edge(np.minimum(.040 - np.hypot(u + .035, w - .004), np.minimum(eye_, .022 + .10 * (u + .15) - w))), RED, .28, .12, 'h'); p.paint(side_ * edge(.019 - np.hypot(u + .040, w - .002)), INK, .25, role='t')
T = p.text; side = lambda s0: np.where(X > 0, -(S - s0), S - s0); wall = body & (np.abs(N[:, 0]) > .35); ink = dict(c=INK, r=.42, role='t'); emblem = p.shape(512, 512, [(256, 74), (410, 410), (256, 328), (102, 410)], ring=46)
p.stamp(wall, side(7.35), Y - .33, T('SK 58'), .40, **ink); p.stamp(wall, side(8.62), Y - .30, emblem, .42, **ink); p.stamp(fin, side(9.75), L[:, 1] * SPAN['fin'] - .78, T('58'), .46, **ink); wu = is_('wing-up'); p.stamp(wu & (X < 0), X + 1.55, 8.55 - S, emblem, .95, **ink); p.stamp(wu & (X > 0), X - 1.55, 8.55 - S, T('58'), .85, **ink); p.stamp(wall, side(3.05), Y - .50, T('DART', 120), .12, **ink)
for sg in (1, -1): p.stamp(wu & (X * sg > 0), (S - 8.1) * -sg, 1.15 - AX, T('NO STEP', 60), .05, **ink)
p.log('marks'); p.wear(grime=.75, tone=.42, dirt='#2a2723', tape=0.)
h = np.clip((S - 10.6) / .95 + .2 * (p.st - .5), 0, 1); ramp = np.array([[1, 1, 1], [1.06, .95, .76], [1.0, .76, .50], [.76, .58, .64], [.56, .62, .84]]); p.col *= 1 + (np.stack([np.interp(h, np.linspace(0, 1, 5), ramp[:, i]) for i in range(3)], 1).astype(np.float32) - 1) * (hot * .85)[:, None]
smoke = body * np.exp(-np.abs(Y + .50) / .10) * ss(1.45, 1.7, S) * np.exp(-np.clip(S - 1.6, 0, 9) / 1.4) * ss(.1, .6, p.st); p.shade(smoke, .35, .6); p.write()
