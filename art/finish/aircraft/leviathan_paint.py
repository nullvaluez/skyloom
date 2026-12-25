"""Leviathan's paint: white over a pale belly, a midnight tail that starts where the fin's leading edge would run on through the body,
one copper line from the keel to the tip of the fin, dark protective coat between the spars."""
import sys
from painter import *
import leviathan as v

p = Painter(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 4096); S, X, Y, AX, L, N, is_, edge = p.S, p.X, p.Y, p.AX, p.L, p.N, p.is_, p.edge
def sub(m, g): q = m.copy(); q[m] = g; return q

p.rim_w = .11

# ---------------------------------------------------------------- structure: skin joints, doors, spars
m = is_('body'); s, x, y, arc = S[m], X[m], Y[m], np.abs(L[m, 2]); W = dict(w=.013, k=.42, riv=False)      # a big aircraft's joints are a hair, not a grid
a = p.frames(m, s, arc, [1.05, 5.65, 8.4, 11.2, 14.0, 16.8, 19.6, 22.4, 25.2, 28.0, 30.8, 33.6, 36.4, 39.2, 42.0, 44.8, 47.6, 50.4, 53.2, 56.0, 59.0, 62.0, 65.4], **W); b = p.strings(m, y, s, [-2.55, -1.05, .55, 1.95, 2.95], **W); p.pid[m] = a * 31 + b * 1009 + (x > 0) * 77
p.line(m, s - 5.62, arc, .022, k=.6, riv=False)                       # the nose lifts here
for s0, s1, y0, y1, side in ((9.0, 10.07, -.55, 1.40, 0), (58.0, 59.0, -.10, 1.75, 0), (12.6, 13.3, 2.25, 3.95, 0), (47.8, 51.3, -.60, 2.50, -1), (14.6, 17.3, -2.75, -1.05, 1), (52.2, 54.6, -1.95, -.45, 1)): p.door(sub(m, (x * side >= 0)), S[sub(m, x * side >= 0)], Y[sub(m, x * side >= 0)], s0, s1, y0, y1, .16, .022, tone=-.02)
m = is_('belly'); p.pid[m] = p.frames(m, S[m], L[m, 2], [20.5, 24, 27.5, 31, 34.5, 38], **W) * 13; m = is_('nacelle'); s0 = np.where(AX[m] < 16, v.ENG[0][2], v.ENG[1][2]); p.pid[m] = p.frames(m, S[m] - s0, L[m, 1], [.55, 1.62, 2.55], **W) * 7 + (AX[m] < 16)
for q in (0., np.pi): p.line(m, (np.abs(np.abs(L[m, 2] - np.pi) - q)) * 1.42 - .02, S[m], .022, riv=False)
FOILS = {'wing': (v.IN, [.10, .16, .42, .60, .735], [.30, .42, .55, .68, .80, .92]), 'wingtip': (v.OUT, [.13, .20, .44, .60, .735], [.08, .18, .29, .40, .52, .60, .70, .80, .90]), 'fin': (v.FIN, [.12, .42, .69], [.10, .30, .50, .70, .957]), 'stab': (v.STAB, [.12, .42, .71], [.16, .36, .56, .76, .957]), 'winglet': (v.WLT, [.5], [.5])}
SPAN = {k: np.linalg.norm((f.t - f.r) * [1, 1, 0]) for k, (f, _, _) in FOILS.items()}
for nm, (f, cs, ws) in FOILS.items():
    for sd in ('up', 'lo'):
        m = is_(f'{nm}-{sd}'); c, w = L[m, 0], L[m, 1]; ch = f.chord(w); i = np.zeros(m.sum(), int); k = np.zeros(m.sum(), int); U = {**W, 'w': .020, 'k': .65} if nm.startswith('wing') else W
        for q in cs: p.line(m, (c - q) * ch, w * SPAN[nm], **U); k += c > q
        for q in ws: p.line(m, (w - q) * SPAN[nm], c * ch, **U); i += w > q
        p.pid[m] = k * 53 + i * 709 + (X[m] > 0) * 23 + (sd == 'up') * 31 + len(nm) * 7919; p.trail[m] = np.maximum(p.trail[m], ss(.62, 1., c) * .5)
p.log('structure')

# ---------------------------------------------------------------- finish
WHITE, NIGHT, COPPER = (np.array(c, np.float32) for c in p.info['house']); GREY, COAT, SHEET = (np.array(c, np.float32) * WHITE.mean() / .707 for c in ([.43, .45, .47], [.205, .222, .235], [.55, .57, .58])); p.begin(p.info['house'], p.info['metal']); p.rough[:] = .26; body, belly = is_('body'), is_('belly', 'fillet', 'track'); fin = is_('fin-up', 'fin-lo')
line = -1.35 + .22 * np.clip((S - 6) / 30, 0, 1); p.paint(body * edge(line - Y), GREY, .30); p.paint(belly, GREY, .32); p.paint(body * edge(.075 - np.abs(Y - line - .16)) * (S > 5.7), NIGHT, .28, role='t')
tail = S - 51.70 - (Y - 2.55) * 1.0427; p.paint((body + fin) * edge(tail + .55), NIGHT, .24, role='t'); p.paint((body + fin) * edge(.44 - np.abs(tail - 2.0)), COPPER, .26, role='a'); p.paint((body + fin) * edge(.07 - np.abs(tail - 1.36)), WHITE, .26, role='h')      # metres behind the fin's leading edge, run on through the body
p.paint(body * edge(S - 68.05), p.info['metal'], .34, 1., role='h')
for nm, c0, c1 in (('wing', .16, .60), ('wingtip', .20, .60), ('stab', .12, .71)):
    for sd in ('up', 'lo'):
        m = is_(f'{nm}-{sd}'); p.paint(m, SHEET if sd == 'up' else GREY, .32); w = np.zeros(p.n, np.float32); ch = FOILS[nm][0].chord(L[m, 1]); w[m] = edge(np.minimum(L[m, 0] - c0, c1 - L[m, 0]) * ch); p.paint(w, COAT * (1.5 if nm == 'stab' else 1) if sd == 'up' else COAT * 1.5, .48)
        if nm != 'stab': w[m] = edge((dict(wing=.10, wingtip=.13)[nm] - L[m, 0]) * ch); p.paint(w, p.info['metal'], .26, 1., role='h')
        else: w[m] = edge((.05 - L[m, 0]) * ch); p.paint(w, p.info['metal'], .26, 1., role='h')
p.paint(is_('winglet-up', 'winglet-lo'), NIGHT, .24, role='t'); nac = is_('nacelle'); s0 = np.where(AX < 16, v.ENG[0][2], v.ENG[1][2]); p.paint(nac, WHITE, .26, role='h'); p.paint(nac * edge(S - s0 - 1.62), NIGHT, .26, role='t'); p.paint(nac * edge(.055 - np.abs(S - s0 - 1.55)), COPPER, .28, role='a'); p.paint(is_('pylon'), GREY, .34)
p.shade(is_('wing-up', 'wingtip-up') * edge(.05 - np.abs((L[:, 0] - .60) * 8)), .4); p.shade(is_('wing-up', 'wingtip-up') * (L[:, 0] > .735), .80)
for nm, spoilers, n, cuts in (('wing', (.615, .722, .32, .90), 4, (.30, .92)), ('wingtip', (.615, .722, .03, .51), 5, (.02, .52, .90))): p.flaps(f'{nm}-up', FOILS[nm][0], SPAN[nm], spoilers, n, .737, cuts, NIGHT * .9)
p.log('finish')

# ---------------------------------------------------------------- marks
T = p.text; side = lambda s0: np.where(X > 0, -(S - s0), S - s0); wall = body & (np.abs(N[:, 0]) > .3); ink = dict(c=NIGHT, r=.26, role='t')
p.stamp(wall & (Y > -.9), side(20.2), Y - 1.05, T('LEVIATHAN'), 1.75, **ink); p.stamp(wall, side(37.0), Y - 1.05, T('CARGO'), 1.75, COPPER, .26, 'a'); emblem = p.shape(512, 512, [(256, 74), (410, 410), (256, 328), (102, 410)], ring=46)
p.stamp(fin, side(62.4), Y - 8.6, emblem, 3.4, WHITE, .26, 'h'); p.stamp(wall, side(57.6), Y - 2.45, T('N747SK', 160), .55, WHITE, .26, 'h'); p.stamp(nac & (Y > -3.6 + 1.1 * (AX > 16)), np.where(X > 0, -(S - s0 - .95), S - s0 - .95), Y + np.where(AX < 16, 3.35, 2.25), T('SKYLOOM', 160), .30, **ink)
wu = is_('wingtip-up'); p.stamp(wu & (X < 0), X + 20.4, 40.6 - S, T('N747SK', 160), 1.5, **ink); p.stamp(is_('wingtip-lo') & (X > 0), X - 20.4, 40.6 - S, T('N747SK', 160), 1.5, **ink)
p.log('marks'); p.wear(grime=.85, tone=.085, dirt='#4a443c', tape=0., age=.15)
blow = lambda x0, w_: np.exp(-((AX - x0) / w_) ** 4); low = is_('wing-lo', 'wingtip-lo') * ss(.45, .85, L[:, 0]) + is_('track') * .8      # what the engines and the wheels leave
p.shade(np.maximum(blow(v.ENG[0][0], 1.2), blow(v.ENG[1][0], 1.1)) * low * ss(.2, .6, .7 * p.st + .3 * p.big), np.array([.60, .55, .50]), .5); p.shade(is_('pylon', 'track') * ss(.4, .8, p.st) * .7, .66, .5)
p.shade((is_('belly') * ss(30, 35, S) + body * (Y < -1.5) * ss(33, 38, S) * (1 - ss(47, 60, S))) * ss(.38, .75, p.st) * .8, np.array([.62, .57, .52]), .5); p.write()
