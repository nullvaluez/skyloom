"""The F-35A's paint: one dark grey coat, joints sealed with wide paler tape that ends in saw teeth, low-visibility marks."""
import sys
from painter import *
import f35 as v

p = Painter(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 4096); S, X, Y, AX, L, N, is_, edge = p.S, p.X, p.Y, p.AX, p.L, p.N, p.is_, p.edge
D2R = np.pi / 180; T_ = .085                                   # tape width
def sub(m, g): q = m.copy(); q[m] = g; return q

# ---------------------------------------------------------------- structure: few, large panels
m = is_('deck-top'); s, ax, x = S[m], AX[m], X[m]; sw = s - .66 * np.maximum(ax - .85, 0); ft = v.foot_top(s) + .10
a = p.frames(m, sw - saw(x, .56, .13), x, [1.42], 1.35, w=.006, band=T_, riv=False); b = p.frames(m, sw - saw(x, .72, .11), x, [5.55, 7.75, 10.35], 1.2, w=.005, band=T_, riv=False); a2 = p.frames(m, s, x, [2.02, 3.25, 4.35, 6.65, 8.95, 9.75, 11.35], w=.005, riv=False)
a3 = p.frames(m, s - saw(x, .40, .12), x, [12.05], 1.3, w=.006, band=.06, riv=False)
g = (s > 1.5) & (s < 12.); p.line(sub(m, g), (ax - ft)[g], s[g], .006, band=T_, riv=False); g = (s > 5.0) & (s < 12.); p.line(sub(m, g), (ax - 1.36)[g], s[g], .005, band=T_, riv=False)
p.pid[m] = a * 3 + b * 101 + a2 * 211 + a3 * 97 + (ax > ft) * 1009 + (ax > 1.36) * 5003 + (x > 0) * 77
for s0, s1, x0, x1, t in ((5.95, 6.45, .98, 1.26, -.10), (7.1, 7.6, .92, 1.22, .08), (8.2, 8.75, .96, 1.27, -.12), (9.2, 9.6, .30, .62, .08), (10.7, 11.2, .34, .70, -.10), (2.35, 2.9, .62, .78, .06)): p.door(m, s, ax, s0, s1, x0, x1, zig=.035, tone=t)
p.door(m, s, ax, 5.62, 6.42, -.17, .17, .02, .007, zig=.05, tone=.10)                          # refuelling doors on the hump
m = is_('deck-bot'); s, ax, x, arc = S[m], AX[m], X[m], L[m, 2]; bw, b0, b1 = v.NOSE_BAY
a = p.frames(m, s - saw(arc, .50, .13), arc, [1.42], 1.35, w=.006, band=T_, riv=False); b = p.frames(m, s - saw(arc, .62, .10), arc, [3.95], 1.2, w=.005, band=T_, riv=False); a2 = p.frames(m, s, arc, [2.55, 4.75, 6.2, 9., 10.4], w=.005, riv=False)
p.line(m, np.maximum(ax - bw, np.maximum(ax + b0 - s, s + ax - b1) / 1.414), s, .009, band=.07, riv=False); g = (s > b0) & (s < b1); p.line(sub(m, g), ax[g], s[g], .009, riv=False)
g = (s > 1.5) & (s < 5.); p.line(sub(m, g), (ax - .80 * v.edge(s))[g], s[g], .005, band=T_, riv=False); p.pid[m] = p.pid[m] % 997 * 7 + a * 5 + b * 131 + a2 * 37 + (x > 0) * 19 + (ax > .80 * v.edge(s)) * 401
for s0, s1, a0, a1, t in ((2.1, 2.5, .50, .78, -.08), (3.0, 3.5, .56, .88, .06), (4.1, 4.6, .62, .92, -.08)): p.door(m, s, np.abs(arc), s0, s1, a0, a1, zig=.03, tone=t)
m = tr = is_('trunk'); s, x, y, ax = S[m], X[m], Y[m], AX[m]; th = np.degrees(np.arctan2(y - v.ny(s), ax - v.nx(s))); rr = np.hypot(y - v.ny(s), ax - v.nx(s)); per = rr * th * D2R; under = N[m, 1] < -.55; sb = sub(m, under)
p.line(m, (s - v.lip_station(ax, y) - .34 - saw(per, .40, .13)) / 1.25, per, .006, riv=False, band=T_); b = p.frames(m, s - .25 * (y + .4), per, [7.75, 9.95, 10.75, 11.55], w=.005, riv=False); b2 = p.frames(m, s - saw(per, .5, .12), per, [12.15], 1.3, w=.006, band=.06, riv=False)
p.line(m, rr * (th + 6.) * D2R, s, .005, band=T_, riv=False); qm, qh, m0, m1, sl = v.MAIN_BAY; bay = np.minimum((np.cos((th - qm) * D2R) - np.cos(qh * D2R)) * rr / .64, np.minimum(s - m0 - sl * np.abs(th - qm), m1 - sl * np.abs(th - qm) - s) / 1.06); p.line(m, bay, s, .010, band=.07, riv=False)
p.pid[m] = b * 17 + b2 * 5 + (th > -6) * 1201 + (x > 0) * 41 + (bay > 0) * 877
for x0, x1 in ((.08, .47), (.47, .86)): p.door(sb, S[sb], AX[sb], 6.55, 7.95, x0, x1, .02, .008, zig=.06, tone=.03); p.door(sb, S[sb], AX[sb], 9.7, 10.6, x0, x1, .02, .007, zig=.05)      # weapon bays, engine doors
g = sub(m, ~under)
for s0, s1, y0, y1, t in ((6.2, 6.65, -.55, -.28, -.08), (7.0, 7.6, -.62, -.34, .06), (10.1, 10.6, -.45, -.20, -.10)): p.door(g, S[g], Y[g], s0, s1, y0, y1, zig=.03, tone=t)
FOILS = dict(wing=(v.WING, [.130, .42, .755], [.028, .33, .66, .957]), fin=(v.FIN, [.14, .70], [.107, .46, .883]), stab=(v.STAB, [.15, .82], [.08, .50, .90])); SPAN = {k: np.linalg.norm((f.t - f.r) * [1, 1, 0]) for k, (f, _, _) in FOILS.items()}
for nm, (f, cs, ws) in FOILS.items():
    for sd in ('up', 'lo'):
        m = is_(f'{nm}-{sd}'); c, w = L[m, 0], L[m, 1]; ch = f.chord(w); j = np.zeros(m.sum(), int); i = np.zeros(m.sum(), int)
        for q in cs: p.line(m, (c - q) * ch, w * SPAN[nm], .006, band=T_ if q in (cs[0], cs[-1]) else 0, riv=False); j += c > q
        for q in ws: p.line(m, (w - q) * SPAN[nm] - (saw(c * ch, .80, .05) if 0 < ws.index(q) < len(ws) - 1 else 0), c * ch, .006, k=.8, band=T_, riv=False, fade=.3); i += w > q
        p.pid[m] = j * 53 + i * 709 + (X[m] > 0) * 23 + (sd == 'up') * 31 + len(nm) * 7919
p.log('structure')

# ---------------------------------------------------------------- finish
HULL, EDGE, MARK = (np.array(c, np.float32) for c in p.info['house']); TI = np.array(p.info['metal'], np.float32); p.begin(p.info['house'], TI); ex = v.edge(S); deck, top = is_('deck-bot', 'deck-top'), is_('deck-top')
p.rough[:] = .46; p.shade(is_('deck-bot', 'trunk', 'wing-lo', 'stab-lo'), 1. if p.plain else 1.10)
p.paint(edge(.085 * (1 - np.maximum(S - v.SW0, 0) / .15) - (ex - AX)) * deck * (S > 1.42), EDGE, .5, role='t')                                            # chine, leading edges, lips
for nm, (f, cs, ws) in FOILS.items():
    for sd in ('up', 'lo'):
        m = is_(f'{nm}-{sd}'); ch = f.chord(L[m, 1]); w = np.zeros(p.n, np.float32); w[m] = edge(.15 - L[m, 0] * ch); p.paint(w, EDGE, .52, role='t'); w[m] = edge(.06 - (1 - L[m, 0]) * ch); p.paint(w, EDGE * 1.3, .52, role='t'); w[m] = edge((L[m, 1] - .965) * SPAN[nm]); p.paint(w, EDGE * 1.2, .5, role='t')
p.paint(top * edge(1.42 + saw(X, .56, .13) - S) + is_('deck-bot') * edge(1.42 + saw(L[:, 2], .50, .13) - S), EDGE * 1.15, .48, role='t')                      # radome
ft = v.foot_top(S) + .10; p.paint(top * edge(ft - .06 - AX) * edge(S - 1.95 - saw(X, .30, .07)) * edge(5.20 - .40 * AX + saw(X, .24, .07) - S), EDGE, .52, role='t')      # canopy frame
an = np.arctan2(Y - v.ny(S), AX - v.nx(S)); arc = np.hypot(Y - v.ny(S), AX - v.nx(S)) * an; ld = S - v.lip_station(AX, Y); p.paint(tr * edge(.15 - ld), EDGE, .52, role='t')
ti = np.clip(top * edge(S - 12.05 - saw(X, .40, .12)) + is_('shroud') + tr * edge(S - 12.15 - saw(arc, .5, .12)), 0, 1); p.paint(ti, TI, .40, .8, role='h')
p.shade(is_('wing-up', 'wing-lo') * (L[:, 0] > .755) * (L[:, 1] < .74) * (L[:, 1] > .04), .86); p.shade(is_('fin-up', 'fin-lo') * (L[:, 0] > .70) * (L[:, 1] < .88) * (L[:, 1] > .11), 1.06 if p.plain else 1.24, .54)
for x0, x1, s0, s1 in ((.98, 1.24, 9.95, 10.4),): m = top & (AX > x0 - .05) & (AX < x1 + .05); p.door(m, S[m], AX[m], s0, s1, x0, x1, .02, .006); p.grille(m, S[m], AX[m], s0 + .04, s1 - .04, x0 + .03, x1 - .03, 8)      # the heat exchanger breathes out
p.worn(FOILS, dict(fin=('up', 'lo'), stab=('up',), wing=('up',)), .010, .46, (.30, .30, .295)); p.log('finish')

# ---------------------------------------------------------------- marks: grey on grey
right, left, out = X > 0, X < 0, N[:, 0] * np.sign(X) > .25; T = p.text; side = lambda s0: np.where(X > 0, -(S - s0), S - s0); fh = L[:, 1] * 2.42; outer, wu = is_('fin-up'), is_('wing-up'); ink = dict(c=MARK, r=.46, role='a'); dark = dict(c=EDGE, r=.46, role='t')
emblem = p.shape(512, 512, [(256, 74), (410, 410), (256, 328), (102, 410)], ring=46)
for m, sg in ((outer & right, -1), (outer & left, 1)): p.stamp(m, (S - 11.35) * sg, fh - 1.30, T('SK'), .34, **ink); p.stamp(m, (S - 11.35) * sg, fh - .96, T('AF 35-011', 80), .10, **ink); p.stamp(m, (S - 11.85) * sg, fh - 1.98, emblem, .34, **ink)
tk, bt = tr & out, is_('deck-bot') & out
p.stamp(tk, side(7.25), Y + .10, emblem, .42, **ink); p.stamp(bt, side(4.05), Y + .40, T('011'), .20, **ink); p.stamp(wu & left, X + 3.55, 9.05 - S, emblem, .72, **ink); p.stamp(is_('wing-lo') & right, X - 3.55, 9.05 - S, emblem, .72, **ink); p.stamp(wu & right, X - 3.60, 9.15 - S, T('SK 011'), .42, **ink)
p.stamp(bt, side(4.15), Y + .60, T('DANGER  JET INTAKE', 60), .036, lin('#b0483c'), .46, 'h'); sill = top & (AX < 1)
for a, b in ((7.2, 1.10), (9.4, .86)):
    for sg in (1, -1): p.stamp(top & (X * sg > 0), (S - a) * -sg, b - AX, T('NO STEP', 60), .050, **ink)
p.stamp(sill, side(3.95), Y - .56, p.shape(200, 200, [(100, 8), (192, 180), (8, 180)]), .10, lin('#a8483c'), .46, 'h'); p.stamp(sill, side(3.30), Y - .50, p.shape(520, 160, [(6, 80), (140, 6), (140, 46), (514, 46), (514, 114), (140, 114), (140, 154)]), .060, lin('#b89a3c'), .46, 'h')
for m, sg in ((is_('fin-lo') & right, 1), (is_('fin-lo') & left, -1)): p.stamp(m, (S - 11.5) * sg, fh - 1.02, emblem, .46, **ink)      # what one sees from behind
rng = np.random.default_rng(5); [p.boots(top & (X * sg > 0), AX, -S, [(.98 + .07 * (-1) ** k, -(6.4 + .32 * k), rng.uniform(-10, 10), k % 2) for k in range(11)], alpha=.13) for sg in (1, -1)]
p.log('marks'); p.wear(grime=.9, tone=.13, dirt='#26262a', tape=.13, touch=.075)

q = np.clip((S - 12.0) / 1.0 + .18 * (p.st - .5) + .10 * (p.h[2] - .5), 0, 1); ramp = np.array([[1, 1, 1], [1.05, .97, .82], [1.02, .80, .52], [.78, .58, .62], [.55, .60, .82], [.74, .72, .70]])
p.col *= 1 + (np.stack([np.interp(q, np.linspace(0, 1, 6), ramp[:, i]) for i in range(3)], 1).astype(np.float32) - 1) * (ti * .7)[:, None]
hot = ss(10.2, 12.2, S + .5 * (p.st - .5)) * ss(.95, .45, AX) * (top + tr) * (1 - ti); p.shade(hot * ss(.25, .60, .6 * p.st + .4 * p.big), np.array([.76, .68, .61]), .55); p.shade((is_('boom', 'stab-up') * ss(12.6, 15., S) * .5) * ss(.35, .7, p.st), .55)
p.write()
