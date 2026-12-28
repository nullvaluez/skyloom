"""The Talon's paint: straight-edged splinter in three grey-greens, dark teal edges, copper where the crew must look."""
import sys
from painter import *
import talon as v

p = Painter(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 4096); S, X, Y, AX, L, N, is_, edge = p.S, p.X, p.Y, p.AX, p.L, p.N, p.is_, p.edge
D2R = np.pi / 180
def sub(m, g): q = m.copy(); q[m] = g; return q

# ---------------------------------------------------------------- structure
m = is_('deck-top'); s, ax, x = S[m], AX[m], X[m]; sw = s - .55 * np.maximum(ax - .75, 0); ft = v.foot_top(s) + .085
a = p.frames(m, sw - saw(x, .50, .10), x, [1.62], 1.3, w=.006, band=.055, riv=False); lane = np.searchsorted([.86, 1.40, 1.94], ax) * 3 + (ax > ft) + (x > 0) * 40; b = p.frames(m, sw, x, [2.15, 3.05, 4.0, 4.9, 5.9, 7.0, 8.15, 9.3, 10.4, 11.5, 12.6], strips=lane, shift=.42, w=.0060); a2 = p.frames(m, s - saw(x, .44, .12), x, [13.95], 1.3, w=.006, band=.05); a3 = p.frames(m, s, x, [14.55], w=.006)
g = (s > 2.6) & (s < 13.9); p.line(sub(m, g), (ax - ft)[g], s[g], .008, band=.036); g = (s > 6.4) & (s < 13.9); cx = np.zeros(len(s), int); cx[g] = p.strings(sub(m, g), ax[g], s[g], [.86, 1.40, 1.94], w=.006); p.pid[m] = a * 3 + b * 101 + a2 * 211 + a3 * 97 + (ax > ft) * 1009 + cx * 5003 + (x > 0) * 77
for s0, s1, x0, x1, t in ((7.7, 8.25, .94, 1.30, -.14), (9.45, 10.0, 1.48, 1.86, .10), (12.1, 12.65, 1.46, 1.86, -.10), (8.6, 9.05, .52, .80, .10), (6.75, 7.25, .70, 1.0, .08)): p.door(m, s, ax, s0, s1, x0, x1, zig=.03, tone=t)
p.door(m, s, ax, 11.05, 11.60, 1.02, 1.34, .02, .007); p.grille(m, s, ax, 11.10, 11.55, 1.05, 1.31, 8); p.door(m, s, ax, 13.05, 13.45, .42, .74, .02, .006); p.grille(m, s, ax, 13.09, 13.41, .45, .71, 6)
p.door(m, s, ax, 6.95, 7.5, -.13, .13, .02, .006, tone=.18)
m = is_('deck-bot'); s, ax, x, arc = S[m], AX[m], X[m], L[m, 2]; bw, b0, b1 = v.NOSE_BAY
a = p.frames(m, s - saw(arc, .46, .10), arc, [1.62], 1.3, w=.006, band=.055, riv=False); b = p.frames(m, s, arc, [2.15, 2.85, 5.45, 6.4, 7.6, 8.8, 10., 11.2, 12.4, 13.6], w=.006); p.line(m, np.maximum(ax - bw, np.maximum(ax + b0 - s, s + ax - b1) / 1.414), s, .009, band=.05); g = (s > b0) & (s < b1); p.line(sub(m, g), ax[g], s[g], .009, riv=False)
g = (s > 1.7) & (s < 6.); p.line(sub(m, g), (ax - .80 * v.edge(s))[g], s[g], .006, band=.034); p.door(m, s, ax, 5.8, 9.9, -.52, .52, .02, .008, zig=.12); p.pid[m] = p.pid[m] % 997 * 7 + a * 5 + b * 131 + (x > 0) * 19 + (ax > .62) * 401
for s0, s1, a0, a1, t in ((2.3, 2.7, .46, .74, -.10), (3.3, 3.8, .54, .84, .08), (4.2, 4.7, .62, .92, -.12), (5.0, 5.4, .66, .96, .06)): p.door(m, s, np.abs(arc), s0, s1, a0, a1, zig=.025, tone=t)
m = tr = is_('trunk'); s, x, y, ax = S[m], X[m], Y[m], AX[m]; th = np.degrees(np.arctan2(y - v.ny(s), ax - v.nx(s))); rr = np.hypot(y - v.ny(s), ax - v.nx(s)); per = rr * th * D2R
p.line(m, (s - v.lip_station(ax, y) - .26) / 1.25, per, .006, riv=False, band=.045); b = p.frames(m, s + .15 * (y + .5), per, [7.6, 8.5, 11.4, 12.3, 13.2], w=.006); b2 = p.frames(m, s - saw(per, .34, .10), per, [14.0], 1.3, w=.006, band=.05); c = 0
for t0 in (-150., -8.): p.line(m, rr * (th - t0) * D2R, s, .006); c = c * 2 + (th > t0)
qm, qh, m0, m1, sl = v.MAIN_BAY; bay = np.minimum((np.cos((th - qm) * D2R) - np.cos(qh * D2R)) * rr / .72, np.minimum(s - m0 - sl * np.abs(th - qm), m1 - sl * np.abs(th - qm) - s) / 1.06); p.line(m, bay, s, .010, band=.05); p.pid[m] = b * 17 + b2 * 5 + c * 1201 + (x > 0) * 41 + (bay > 0) * 877
g = sub(m, N[m, 0] * np.sign(x) > .4)
for s0, s1, y0, y1, t in ((6.9, 7.4, -.66, -.38, -.12), (8.0, 8.4, -.34, -.12, .08), (11.7, 12.15, -.34, -.10, -.12)): p.door(g, S[g], Y[g], s0, s1, y0, y1, zig=.025, tone=t)
FOILS = dict(wing=(v.WING, [.115, .32, .55, .775], [.033, .17, .34, .485, .66, .81, .947]), fin=(v.FIN, [.14, .40, .68], [.117, .34, .60, .863]), stab=(v.STAB, [.14, .50, .82], [.08, .38, .66, .90])); SPAN = p.foils(FOILS)
m = is_('wing-up'); c, w = L[m, 0], L[m, 1]; ch = v.WING.chord(w)
for c0, c1, w0, w1, t in ((.36, .47, .05, .14, -.12), (.58, .68, .20, .29, .10), (.36, .46, .52, .63, -.10), (.60, .72, .68, .77, .10)): p.door(m, c * ch, w * SPAN['wing'], c0 * 4.6, c1 * 4.6, w0 * SPAN['wing'], w1 * SPAN['wing'], zig=.03, tone=t)
m = is_('stinger', 'boom'); p.frames(m, S[m], L[m, 2], [14.6, 15.5], w=.006); p.log('structure')

# ---------------------------------------------------------------- finish
HULL, TEAL, COPPER = (np.array(c, np.float32) for c in p.info['house']); DARK, PALE, BELLY = np.array([.058, .080, .086], np.float32), np.array([.455, .505, .480], np.float32), np.array([.33, .375, .37], np.float32); TI = np.array(p.info['metal'], np.float32)
p.begin(p.info['house'], TI); ex = v.edge(S); deck, top = is_('deck-bot', 'deck-top'), is_('deck-top'); under = is_('deck-bot', 'trunk', 'wing-lo', 'stab-lo')
fins = is_('fin-up', 'fin-lo'); u, w_ = np.where(fins, S * .9 + 3, S), np.where(fins, L[:, 1] * 2.85 + 1, X * 1.02 + 9); tone = p.splinter(u, w_, 2.35, (.42, .36, .22)); p.paint((tone == 1) * (1 - under), DARK); p.paint((tone == 2) * (1 - under), PALE); p.paint(under + is_('track'), BELLY)
p.paint(edge(.10 * (1 - np.maximum(S - v.SW0, 0) / .13) - (ex - AX)) * deck * (S > 1.62), TEAL, .48, role='t'); p.paint(is_('deck-bot') * edge(.012 - np.abs(ex - AX - .145)) * (S > 1.65) * (S < 5.6), COPPER, .36, role='a')
for nm, (f, cs, ws) in FOILS.items():
    for sd in ('up', 'lo'):
        m = is_(f'{nm}-{sd}'); ch = f.chord(L[m, 1]); w = np.zeros(p.n, np.float32); w[m] = edge(.13 - L[m, 0] * ch); p.paint(w, TEAL, .5, role='t'); w[m] = edge(.07 - (1 - L[m, 0]) * ch); p.paint(w, TEAL * 1.3, .5, role='t'); t0 = dict(wing=.93, fin=.88, stab=.90)[nm]; w[m] = edge((L[m, 1] - t0) * SPAN[nm]); p.paint(w, TEAL, .46, role='t'); w[m] = edge(.014 - np.abs(L[m, 1] - t0 + .010) * SPAN[nm]); p.paint(w, COPPER, .36, role='a')
p.paint(top * edge(1.62 + saw(X, .50, .10) - S) + is_('deck-bot') * edge(1.62 + saw(L[:, 2], .46, .10) - S), DARK * .9, .50); ft = v.foot_top(S) + .085
p.paint(top * edge(.28 - AX) * edge(S - 1.70 - saw(X, .5, .10)) * edge(2.95 - S), TEAL * .7, .62, role='t', keep=True); p.paint(top * edge(ft - .05 - AX) * edge(S - 2.62 - saw(X, .30, .07)) * edge(7.75 - .45 * AX + saw(X, .22, .06) - S), TEAL * .8, .5, role='t')
ld = S - v.lip_station(AX, Y); p.paint(tr * edge(.17 - ld), TEAL, .5, role='t'); p.paint(tr * edge(.012 - np.abs(ld - .205)), COPPER, .36, role='a'); an = np.arctan2(Y - v.ny(S), AX - v.nx(S)); arc = np.hypot(Y - v.ny(S), AX - v.nx(S)) * an
ti = np.clip(top * edge(S - 13.95 - saw(X, .44, .12)) + tr * edge(S - 14.0 - saw(arc, .34, .10)) + is_('stinger') * edge(15.4 - S), 0, 1); p.paint(ti, TI, .38, 1., role='h'); p.paint(is_('boom'), TEAL * 1.2, .46, role='t'); p.paint(is_('stinger') * edge(S - 15.4), DARK, .5)
walk = lambda d, m: (p.shade(edge(d) * m, .45, .80), p.paint(edge(.007 - np.abs(d)) * m, TEAL, .5, role='t')); walk(np.minimum(.16 - np.abs(AX - 1.66), np.minimum(S - 7.3, 13.2 - S)), top); walk(np.minimum(.14 - np.abs(L[:, 1] * SPAN['wing'] - .40), np.minimum(L[:, 0] - .15, .75 - L[:, 0]) * 5.), is_('wing-up'))
p.shade(is_('wing-up', 'wing-lo') * (L[:, 0] > .775) * (L[:, 1] < .945) * (L[:, 1] > .035), .80); p.shade(is_('fin-up', 'fin-lo') * (L[:, 0] > .68) * (L[:, 1] < .861) * (L[:, 1] > .119), .82, .52); p.paint(is_('scoop') * edge(.10 - (S - np.where(AX > .9, 9.60, 8.55))), TEAL, .5, role='t')
track = np.maximum(top * edge(.13 - np.abs(AX - 1.66)) * edge(np.minimum(S - 7.35, 13.1 - S)), is_('wing-up') * edge(.11 - np.abs(L[:, 1] * SPAN['wing'] - .40)) * edge(np.minimum(L[:, 0] - .15, .75 - L[:, 0]) * 5.)); p.shade(track * ss(.42, .66, p.noise(1.7, 3)), 1.6, .60)
p.worn(FOILS, dict(fin=('up', 'lo'), stab=('up', 'lo'), wing=('up',)), .015); p.log('finish')

# ---------------------------------------------------------------- marks
right, left, out = X > 0, X < 0, N[:, 0] * np.sign(X) > .25; T = p.text; side = lambda s0: np.where(X > 0, -(S - s0), S - s0); fh = L[:, 1] * 2.85; outer, wu = is_('fin-up'), is_('wing-up'); ink = dict(c=TEAL * .7, r=.42, role='t'); emblem = p.shape(512, 512, [(256, 74), (410, 410), (256, 328), (102, 410)], ring=46)
for m, sg in ((outer & right, -1), (outer & left, 1)): p.stamp(m, (S - 14.05) * sg, fh - 1.25, T('SK 31'), .34, PALE, .4, 'h'); p.stamp(m, (S - 14.05) * sg, fh - .94, T('SKYLOOM HEAVY WING', 60), .060, PALE, .4, 'h')
tk, bt = tr & out, is_('deck-bot') & out; p.stamp(tk, side(8.75), Y + .62, T('31'), .40, **ink); p.stamp(tk, side(12.6), Y + .30, emblem, .50, **ink); p.stamp(wu & left, X + 4.55, 11.75 - S, emblem, .92, **ink); p.stamp(is_('wing-lo') & right, X - 4.55, 11.75 - S, emblem, .92, **ink); p.stamp(wu & right, X - 4.55, 11.75 - S, T('31'), .86, **ink)
p.stamp(bt, side(3.6), Y + .46, T('TALON'), .125, **ink); p.stamp(tk, side(7.55), Y + .84, T('DANGER  JET INTAKE', 60), .045, lin('#b83a2a'), .42, 'h'); sill = top & (AX < 1)
for a, b in ((7.6, 1.2), (10.4, .74), (12.4, .62)):
    for sg in (1, -1): p.stamp(top & (X * sg > 0), (S - a) * -sg, b - AX, T('NO STEP', 60), .055, **ink)
p.stamp(sill, side(4.85), Y - .47, p.shape(200, 200, [(100, 8), (192, 180), (8, 180)]), .115, lin('#b83a2a'), .4, 'h'); p.stamp(sill, side(3.85), Y - .40, p.shape(520, 160, [(6, 80), (140, 6), (140, 46), (514, 46), (514, 114), (140, 114), (140, 154)]), .070, lin('#d8a21c'), .4, 'h')
for m, sg in ((is_('fin-lo') & right, 1), (is_('fin-lo') & left, -1)): p.stamp(m, (S - 14.1) * sg, fh - 1.15, emblem, .56, PALE, .4, 'h')
rng = np.random.default_rng(3)
for sg in (1, -1): p.boots(top & (X * sg > 0), AX, -S, [(1.62 + .07 * (-1) ** k, -(7.6 + .33 * k), 180 * (k > 9) + rng.uniform(-9, 9), k % 2) for k in range(16)]); p.boots(wu & (X * sg > 0), AX, -S, [(2.82 + .06 * (-1) ** k, -(8.9 + .31 * k), rng.uniform(-14, 14), k % 2) for k in range(9)], alpha=.16)
p.log('marks'); p.wear(tone=.17, touch=.10)
q = np.clip((S - 13.9) / 1.2 + .18 * (p.st - .5) + .10 * (p.h[2] - .5), 0, 1); ramp = np.array([[.94, .97, 1.02], [.99, .96, .88], [.96, .84, .70], [.80, .72, .74], [.66, .70, .82], [.78, .78, .78]]); p.col *= 1 + (np.stack([np.interp(q, np.linspace(0, 1, 6), ramp[:, i]) for i in range(3)], 1).astype(np.float32) - 1) * (ti * .62)[:, None]
hot = ss(11.2, 14.0, S + .7 * (p.st - .5)) * ss(.84, .34, np.abs(AX - 1.24)) * (top + tr) * (1 - ti); p.shade(hot * ss(.22, .58, .6 * p.st + .4 * p.big), np.array([.68, .59, .52]), .52); p.shade((is_('stinger', 'boom', 'stab-up') * ss(14.8, 16.6, S) * .5) * ss(.35, .7, p.st), .60)
p.write()
