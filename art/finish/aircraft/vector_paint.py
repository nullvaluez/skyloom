"""The VECTOR's paint: pearl, midnight and copper over a structure of frames, spars and doors."""
import sys
from painter import *
import vector as v

p = Painter(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 4096); S, X, Y, AX, L, N, is_, edge = p.S, p.X, p.Y, p.AX, p.L, p.N, p.is_, p.edge
D2R = np.pi / 180
def sub(m, g): q = m.copy(); q[m] = g; return q

# ---------------------------------------------------------------- structure
m = is_('deck-top'); s, ax, x = S[m], AX[m], X[m]; sw = s - .52 * np.maximum(ax - .75, 0)      # outboard joints run parallel to the wing's leading edge
a = p.frames(m, sw - saw(x, .46, .09), x, [1.86], 1.25, w=.006, band=.055, riv=False); ft = v.foot_top(s) + .085; lane = np.searchsorted([.92, 1.42, 1.93], ax) * 3 + (ax > ft) + (x > 0) * 40; b = p.frames(m, sw, x, [2.40, 2.95, 4.15, 4.90, 5.65, 6.75, 7.75, 8.85, 9.95, 11.1, 12.2, 13.3, 14.4, 15.25], strips=lane, shift=.42, w=.0060)
a2 = p.frames(m, s - saw(x, .40, .11), x, [16.02], 1.3, w=.006, band=.05); a3 = p.frames(m, s, x, [16.62])
g = (s > 3.3) & (s < 16.); p.line(sub(m, g), (ax - ft)[g], s[g], .008, band=.036); g = (s > 1.95) & (s < 7.3); p.line(sub(m, g), (ax - .60 * v.edge(s) - .10)[g], s[g], .005, band=.034)
g = (s > 8.05) & (s < 16.); cx = np.zeros(len(s), int); cx[g] = p.strings(sub(m, g), ax[g], s[g], [.92, 1.42, 1.93], w=.006); p.pid[m] = a * 3 + b * 101 + a2 * 211 + a3 * 97 + (ax > ft) * 1009 + cx * 5003 + (x > 0) * 77
for s0, s1, x0, x1, t in ((9.05, 9.62, 1.02, 1.34, -.16), (13.48, 14.08, 1.55, 1.84, -.20), (10.72, 11.36, 1.52, 1.84, -.12), (14.35, 14.95, .44, .84, -.22), (12.62, 13.12, .44, .80, .12), (7.45, 7.95, .62, .90, .08), (15.2, 15.85, 1.12, 1.70, -.14)): p.door(m, s, ax, s0, s1, x0, x1, zig=.03, tone=t)
p.door(m, s, ax, 13.05, 13.55, 1.06, 1.36, .02, .007); p.grille(m, s, ax, 13.10, 13.50, 1.09, 1.33, 8); p.grille(m, s, ax, 14.45, 14.75, .50, .76, 6); p.door(m, s, ax, 6.9, 7.2, .34, .52, .02, .005, tone=-.1); p.grille(m, s, ax, 6.94, 7.16, .37, .49, 5)      # bleed air leaves here
p.door(m, s, ax, 8.18, 8.78, -.13, .13, .02, .006, tone=.25)                                     # refuelling receptacle
m = is_('deck-bot'); s, ax, x, arc = S[m], AX[m], X[m], L[m, 2]; bw, b0, b1 = v.NOSE_BAY
a = p.frames(m, s - saw(arc, .42, .09), arc, [1.86], 1.25, w=.006, band=.055, riv=False); b = p.frames(m, s, arc, [2.40, 2.95, 3.55, 4.10, 6.72, 8.6, 9.8, 11.35, 12.4, 13.4, 14.4, 15.4, 16.3])
p.line(m, np.maximum(ax - bw, np.maximum(ax + b0 - s, s + ax - b1) / 1.414), s, .009, band=.05); g = (s > b0) & (s < b1); p.line(sub(m, g), ax[g], s[g], .009, riv=False)
g = (s > 1.95) & (s < 7.6); p.line(sub(m, g), (ax - .80 * v.edge(s))[g], s[g], .005, band=.034); p.door(m, s, ax, 6.95, 11.05, -.55, .55, .02, .008, zig=.12); g = (s > 6.9) & (s < 11.1); p.line(sub(m, g), ax[g], s[g], .008, riv=False)
p.pid[m] = p.pid[m] % 997 * 7 + a * 5 + b * 131 + (x > 0) * 19 + (ax > .66) * 401
for s0, s1, a0, a1, t in ((2.47, 2.86, .42, .70, -.10), (3.02, 3.46, .46, .78, .08), (3.62, 4.05, .52, .84, -.14), (4.55, 4.95, .62, .88, .06), (5.35, 5.95, .66, .94, -.08), (6.05, 6.5, .72, 1.02, -.12)): p.door(m, s, np.abs(arc), s0, s1, a0, a1, zig=.022, tone=t)
m = tr = is_('trunk'); s, x, y, ax = S[m], X[m], Y[m], AX[m]; th = np.degrees(np.arctan2(y - v.ny(s), ax - v.nx(s))); rr = np.hypot(y - v.ny(s), ax - v.nx(s)); per = rr * th * D2R
p.line(m, (s - v.lip_station(ax, y) - .20 - saw(per, .30, .10)) / 1.25, per, .006, riv=False, band=.045); b = p.frames(m, s - .20 * (y + .4), per, [8.95, 9.75, 12.62, 13.5, 14.4, 15.3, 16.1]); c = 0
for t0 in (-92., -150., -6.): p.line(m, rr * (th - t0) * D2R, s); c = c * 2 + (th > t0)
qm, qh, m0, m1, sl = v.MAIN_BAY; bay = np.minimum((np.cos((th - qm) * D2R) - np.cos(qh * D2R)) * rr / .73, np.minimum(s - m0 - sl * np.abs(th - qm), m1 - sl * np.abs(th - qm) - s) / 1.06); p.line(m, bay, s, .010, band=.05); p.pid[m] = b * 17 + c * 1201 + (x > 0) * 41 + (bay > 0) * 877
g = sub(m, th > -80)
for s0, s1, y0, y1, t in ((9.1, 9.6, -.62, -.36, -.12), (12.85, 13.35, -.50, -.24, .10), (13.75, 14.25, -.36, -.12, -.16), (14.7, 15.2, -.30, -.06, -.08)): p.door(g, S[g], Y[g], s0, s1, y0, y1, zig=.025, tone=t)
FOILS = dict(wing=(v.WING, [.118, .32, .53, .765], [.035, .17, .33, .50, .66, .81, .955]), fin=(v.FIN, [.14, .40, .69], [.09, .30, .52, .72, .90]), stab=(v.STAB, [.13, .50, .80], [.07, .36, .62, .84])); SPAN = p.foils(FOILS)
m = is_('wing-up'); c, w = L[m, 0], L[m, 1]; ch = v.WING.chord(w)
for c0, c1, w0, w1, t in ((.34, .44, .045, .13, -.12), (.54, .62, .19, .27, .10), (.64, .74, .36, .45, -.14), (.36, .46, .55, .66, -.10), (.63, .73, .69, .77, .10)): p.door(m, c * ch, w * SPAN['wing'], c0 * 5., c1 * 5., w0 * SPAN['wing'], w1 * SPAN['wing'], zig=.03, tone=t)
for nm in ('fin', 'stab'):
    m = is_(f'{nm}-up'); f = FOILS[nm][0]; c, w = L[m, 0] * f.chord(L[m, 1]), L[m, 1] * SPAN[nm]
    for a0, a1, b0, b1, t in (((1.10, 1.55, .42, .74, -.12), (.80, 1.12, 1.62, 1.92, .10)) if nm == 'fin' else ((.80, 1.20, .30, .58, -.12), (.95, 1.25, 1.35, 1.62, .08))): p.door(m, c, w, a0, a1, b0, b1, zig=.025, tone=t)
m = is_('stinger', 'boom', 'shroud'); p.frames(m, S[m], L[m, 2], [16.9, 17.6, 18.3], fade=.3); m = is_('stinger'); q = np.abs(L[m, 2]); half = q.max()
for a0, a1 in ((16.98, 17.26), (17.68, 17.96)):                   # flare cartridges behind their caps, both shoulders of the tail
    u, w = (S[m] - a0) / (a1 - a0) * 5, (np.abs(q - .42 * half) - .02) / .22 * 4; g = (u > 0) & (u < 5) & (w > 0) & (w < 4); i = np.flatnonzero(m)[g]; r = np.hypot(u[g] % 1 - .5, w[g] % 1 - .5); p.vent[i] = np.maximum(p.vent[i], .55 * np.clip((.40 - r) / .06, 0, 1)); p.rel[i] -= .004 * (r < .40)
p.log('structure')

# ---------------------------------------------------------------- finish
PEARL, NIGHT, COPPER = (np.array(c, np.float32) for c in p.info['house']); GREY = np.array([.115, .140, .160], np.float32); FIELD = np.array([.335, .365, .385], np.float32); BELLY = np.array([.335, .375, .405], np.float32); TI = np.array(p.info['metal'], np.float32)
p.begin(p.info['house'], TI); ex = v.edge(S); deck = is_('deck-bot', 'deck-top'); top = is_('deck-top'); up = is_('deck-top', 'wing-up')
chev = S - .97 * AX; p.paint(edge((chev - 9.05) / 1.39) * up, FIELD); p.paint((edge((.46 - np.abs(chev - 9.51)) / 1.39) + edge((.10 - np.abs(chev - 10.32)) / 1.39)) * up, GREY)                    # a grey field behind chevrons that run with the leading edge
p.paint(is_('deck-bot', 'trunk', 'wing-lo', 'stab-lo', 'track'), BELLY)
p.paint(is_('fin-fillet'), NIGHT, .48, role='t')
p.paint(edge(.105 * (1 - np.maximum(S - 8.40, 0) / .13) - (ex - AX)) * deck * (S > 1.86), NIGHT * 1.18, .46, role='t')                                                                       # the chine
for nm, (f, cs, ws) in FOILS.items():
    for sd in ('up', 'lo'):
        m = is_(f'{nm}-{sd}'); ch = f.chord(L[m, 1]); w = np.zeros(p.n, np.float32)
        if nm == 'fin': w[m] = 1; p.paint(w, NIGHT, .48, role='t')
        else: t0 = .895 if nm == 'wing' else .84; w[m] = edge((L[m, 1] - t0) * SPAN[nm]); p.paint(w, NIGHT * 1.08, .42, role='t'); w[m] = edge(.014 - np.abs(L[m, 1] - t0 + .012) * SPAN[nm]); p.paint(w, COPPER, .36, role='a')      # dark tips behind a copper line
        w[m] = edge(.13 - L[m, 0] * ch); p.paint(w, NIGHT * (.8 if nm == 'fin' else 1.18), .48, role='t')
        if nm != 'fin': w[m] = edge(.075 - (1 - L[m, 0]) * ch); p.paint(w, NIGHT * 1.3, .5, role='t')
p.paint(top * edge(1.86 + saw(X, .46, .09) - S) + is_('deck-bot') * edge(1.86 + saw(L[:, 2], .42, .09) - S), np.array([.155, .185, .205]), .50)                                # radome
p.paint(top * edge(.30 - AX) * edge(S - 1.95 - saw(X, .46, .09)) * edge(3.75 - S), NIGHT * .75, .62, role='t', keep=True); ft = v.foot_top(S) + .085                               # glare panel, canopy frame, spine
p.paint(top * edge(ft - .05 - AX) * edge(S - 3.45 - saw(X, .30, .07)) * edge(7.34 - .45 * AX + saw(X, .22, .06) - S), NIGHT * .85, .48, role='t')
p.paint(top * edge(np.interp(S, [7.3, 9, 15.9], [.30, .24, .17]) - AX) * edge(S - 7.0) * edge(15.95 + saw(X, .40, .11) - S), NIGHT * 1.25, .46, role='t')
an = np.arctan2(Y - v.ny(S), AX - v.nx(S)); arc = np.hypot(Y - v.ny(S), AX - v.nx(S)) * an; ld = S - v.lip_station(AX, Y); p.paint(tr * edge(.15 - ld), NIGHT * 1.15, .5, role='t'); p.paint(tr * edge(.012 - np.abs(ld - .185)), COPPER, .36, role='a')
ti = np.clip(top * edge(S - 16.02 - saw(X, .40, .11)) + is_('shroud') + tr * edge(S - 16.1 - saw(arc, .3, .08)) + is_('stinger') * edge(17.6 - S), 0, 1); p.paint(ti, TI, .36, 1., role='h'); p.paint(is_('boom'), NIGHT * 1.2, .45, role='t'); p.paint(is_('stinger') * edge(S - 17.6), GREY, .48); p.paint(is_('stinger') * edge(S - 18.3), NIGHT * 1.1, .55, role='t')
m = is_('fin-up', 'fin-lo'); fh = L[:, 1] * 2.95; u = L[:, 0] * v.FIN.chord(L[:, 1]) - .62 * (L[:, 1] - .5) * SPAN['fin']; ends = edge(fh - .295) * edge(2.655 - fh)
rud = (L[:, 0] > .69) & (L[:, 1] > .092) & (L[:, 1] < .898); p.shade(m * rud, 1.06 if p.plain else 1.38, .52); p.shade(is_('fin-lo') * 1., 1. if p.plain else 1.22); p.paint(m * edge(.045 - (1 - L[:, 0]) * v.FIN.chord(L[:, 1])), PEARL * .80, .46); p.paint(m * edge(fh - 2.655 - .012), PEARL * .62, .52)                                       # a rudder of another skin, inner faces that must read against dark land from behind, a bright trailing edge, a pale glass-fibre cap over the aerials
p.paint(m * edge(.010 - np.abs(L[:, 0] * v.FIN.chord(L[:, 1]) - .42)) * ends, NIGHT * .45, .6, role='t')                      # the seam of the leading-edge aerial
p.paint(m * edge(.115 - np.abs(u - 1.18)) * ends, COPPER, .34, role='a'); p.paint(m * edge(.026 - np.abs(u - .955)) * ends, PEARL, .36, role='h'); p.paint(is_('deck-bot') * edge(.013 - np.abs(ex - AX - .150)) * (S > 1.9) * (S < 6.6), COPPER, .36, role='a')
p.paint(is_('scoop') * edge(.10 - (S - np.where(AX > .9, 11.75, 9.95))), NIGHT * 1.15, .5, role='t')
# non-slip walkways on the shoulders and wing roots, edged with a fine line
walk = lambda d, m: (p.shade(edge(d) * m, .50, .80), p.paint(edge(.007 - np.abs(d)) * m, NIGHT * 1.2, .5, role='t')); wu = is_('wing-up')
walk(np.minimum(.17 - np.abs(AX - 1.76), np.minimum(S - 8.75, 15.4 - S)), top); walk(np.minimum(.15 - np.abs(L[:, 1] * SPAN['wing'] - .42), np.minimum(L[:, 0] - .15, .74 - L[:, 0]) * 5.), wu); walk(np.minimum(.12 - np.abs(AX - ft - .16), np.minimum(S - 5.2, 6.75 - S)), top)
track = np.maximum(top * edge(.14 - np.abs(AX - 1.76)) * edge(np.minimum(S - 8.8, 15.3 - S)), wu * edge(.12 - np.abs(L[:, 1] * SPAN['wing'] - .42)) * edge(np.minimum(L[:, 0] - .15, .74 - L[:, 0]) * 5.)); p.shade(track * ss(.42, .66, p.noise(1.7, 3)), 1.75, .60)                                       # grit worn off where they walk most
p.shade(is_('wing-up', 'wing-lo') * (L[:, 0] > .765) * (L[:, 1] < .95) * (L[:, 1] > .037), .74); p.worn(FOILS, dict(fin=('up', 'lo'), stab=('up', 'lo'), wing=('up',)), .015); p.log('finish')

# ---------------------------------------------------------------- marks
right, left, out = X > 0, X < 0, N[:, 0] * np.sign(X) > .25; T = p.text; side = lambda s0: np.where(X > 0, -(S - s0), S - s0); outer = is_('fin-up'); RED, AMBER = lin('#a8342a'), lin('#d8a21c')
emblem = p.shape(512, 512, [(256, 74), (410, 410), (256, 328), (102, 410)], ring=46)
for m, sg in ((outer & right, -1), (outer & left, 1)): p.stamp(m, (S - 16.22) * sg, fh - 1.12, T('SK 07'), .30, PEARL, .4, 'h'); p.stamp(m, (S - 16.20) * sg, fh - .84, T('SKYLOOM INTERCEPTOR WING', 60), .058, PEARL, .4, 'h')
tk, bt = tr & out, is_('deck-bot') & out; ink = dict(c=NIGHT * 1.1, r=.42, role='t')
p.stamp(tk, side(9.95), Y + .50, T('07'), .42, **ink); p.stamp(tk, side(13.05), Y + .28, emblem, .58, **ink); p.stamp(wu & left, X + 4.75, 13.35 - S, emblem, .98, **ink); p.stamp(is_('wing-lo') & right, X - 4.75, 13.35 - S, emblem, .98, **ink); p.stamp(wu & right, X - 4.75, 13.35 - S, T('07'), .92, **ink)
p.stamp(bt, side(4.05), Y + .475, T('VECTOR'), .125, **ink); p.stamp(bt, side(4.75), Y + .50, T('CREW CHIEF', 60), .034, **ink); p.stamp(tk, side(9.28), Y + .83, T('DANGER  JET INTAKE', 60), .045, RED, .42)
for sg in (1, -1):
    m = top & (X * sg > 0); [p.stamp(m, (S - a) * -sg, b - AX, T('NO STEP', 60), .055, **ink) for a, b in ((8.35, 1.28), (11., .74), (13.9, .62))]; m = wu & (X * sg > 0); [p.stamp(m, (S - a) * -sg, b - AX, T('NO STEP', 60), .055, **ink) for a, b in ((14.72, 3.45), (14.45, 5.55), (12.4, 4.6))]
sill = top & (AX < 1); p.stamp(sill, side(5.75), Y - .40, p.shape(200, 200, [(100, 8), (192, 180), (8, 180)]), .115, RED, .4, 'h'); p.stamp(sill, side(4.62), Y - .31, p.shape(520, 160, [(6, 80), (140, 6), (140, 46), (514, 46), (514, 114), (140, 114), (140, 154)]), .070, AMBER, .4, 'h')
for q in (8.18, 8.78): p.paint(top * edge(.010 - np.abs(S - q)) * (AX < .13), PEARL, .4, role='h')
for m, sg in ((is_('fin-lo') & right, 1), (is_('fin-lo') & left, -1)): p.stamp(m, (S - 16.05) * sg, fh - 1.05, emblem, .62, PEARL, .4, 'h')      # seen from the chase: the ring on the inner faces
rng = np.random.default_rng(7); steps = [(1.72 + .07 * (-1) ** k + rng.uniform(-.02, .02), 9.0 + .33 * k + rng.uniform(-.05, .05), 180 * (k > 9) + rng.uniform(-9, 9), k % 2) for k in range(19)]
for sg in (1, -1): p.boots(top & (X * sg > 0), AX, -S, [(a, -b, h, l) for a, b, h, l in (steps if sg > 0 else steps[4:13])]); p.boots(wu & (X * sg > 0), AX, -S, [(2.72 + .06 * (-1) ** k, -(10.3 + .31 * k), rng.uniform(-14, 14), k % 2) for k in range(9)], alpha=.16)
p.log('marks'); p.wear(tone=.20, touch=.11)

# ---------------------------------------------------------------- heat, soot, scuffs
q = np.clip((S - 15.95) / 1.5 + .18 * (p.st - .5) + .10 * (p.h[2] - .5), 0, 1); ramp = np.array([[.95, .98, 1.02], [.93, .95, .98], [.98, .94, .87], [.86, .82, .85], [.78, .81, .88], [.80, .80, .80]])                                       # straw, bronze, violet, blue
p.col *= 1 + (np.stack([np.interp(q, np.linspace(0, 1, 6), ramp[:, i]) for i in range(3)], 1).astype(np.float32) - 1) * (ti * .6)[:, None]; p.rough += ti * .10 * (p.st - .3)
hot = ss(12.6, 16.0, S + .7 * (p.st - .5)) * ss(.86, .34, np.abs(AX - 1.42)) * (top + tr) * (1 - ti); p.shade(hot * ss(.22, .58, .6 * p.st + .4 * p.big), np.array([.74, .72, .70]), .52)                                            # cooked paint ahead of the nozzles
dump = is_('boom', 'stab-up') * ss(.42, .70, p.noise(7., 3, lambda P: P * np.array([1, 1, .10], np.float32))) * ss(17.6, 18.6, S); p.shade(dump * .5, np.array([.62, .56, .48]), .5)
p.shade((is_('stinger', 'boom', 'stab-up') * ss(16.6, 19, S) * .5 + top * ss(16.7, 17.2, S) * .4) * ss(.35, .7, p.st), .58)
le = tr * np.exp(-np.maximum(ld, 0) / .025); p.paint(.7 * ss(.80, .86, p.noise(34., 2) * .75 + le * .22 + .14 * p.noise(5., 1)) * ss(.3, .8, le), np.array([.36, .36, .35]), .38, .6)                                                        # a few chips on the intake lips
p.write()
