"""The Mustang's finish: bare aluminium sheet by sheet, an olive glare panel, scarlet on the spinner, the nose and the rudder."""
import sys
from painter import *
import mustang as v

p = Painter(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 4096); S, X, Y, AX, L, N, is_, edge = p.S, p.X, p.Y, p.AX, p.L, p.N, p.is_, p.edge
def sub(m, g): q = m.copy(); q[m] = g; return q

# ---------------------------------------------------------------- structure: cowling, sheets, flush rivets
m = is_('body'); s, x, y, arc = S[m], X[m], Y[m], L[m, 2]; aa = np.abs(arc); cowl = s < 2.62; aft = s > 2.62
a = p.frames(m, s, arc, [.92, 1.62, 2.34, 2.62, 3.05, 3.66, 4.55, 5.42, 6.18, 6.86, 7.52, 7.98], w=.0045, pitch=.026, fade=.45); j = np.zeros(m.sum(), int)
for q0, g in ((.30, cowl), (.62, cowl), (.93, cowl), (.42, aft & (s > 5.3)), (.70, aft), (1.00, aft)): k = sub(m, g); p.line(k, aa[g] - q0 * np.interp(s[g], [.6, 4, 7, 9.3], [1, 1.05, .72, .3]), s[g], .0045, pitch=.026, fade=.45); j += (aa > q0 * np.interp(s, [.6, 4, 7, 9.3], [1, 1.05, .72, .3])) & g
p.pid[m] = a * 31 + j * 1009 + (x > 0) * 77
for s0, s1, a0, a1, t in ((1.05, 2.42, .30, .47, -.10), (5.05, 5.35, .74, .96, .08), (6.3, 6.62, .55, .72, -.08), (3.2, 3.5, .74, .95, .06)): p.door(m, s, aa, s0, s1, a0, a1, .03, .004, tone=t)
m = is_('scoop', 'chin'); p.pid[m] = p.frames(m, S[m], L[m, 2], [4.62, 5.35, 6.12], w=.0045, pitch=.026) * 13 + 5; p.line(m, S[m] - 6.05, L[m, 2], .008)
FOILS = dict(wing=(v.WING, [.14, .27, .41, .58, .76], [.027, .11, .20, .30, .40, .50, .565, .68, .79, .90, .96]), fin=(v.FIN, [.20, .59], [.33, .55, .78, .955]), stab=(v.STAB, [.22, .59], [.045, .32, .62, .935])); SPAN = p.foils(FOILS, fine=.0045, main=.0055, band=0., shift=.22, gone=.12)
for sd in ('up', 'lo'):
    m = is_(f'wing-{sd}'); c, w = L[m, 0], L[m, 1]; ch = v.WING.chord(w)
    for c0, c1, w0, w1, t in (((.17, .36, .325, .435, -.10), (.38, .56, .325, .435, .08)) if sd == 'up' else ((.16, .50, .16, .30, -.06),)): p.door(m, c * ch, w * SPAN['wing'], c0 * 2.1, c1 * 2.1, w0 * SPAN['wing'], w1 * SPAN['wing'], .03, .0045, tone=t)      # gun bays, wheel doors
# the forward half of this wing was filled, rubbed smooth and lacquered: hardly a joint shows there
smooth = is_('wing-up', 'wing-lo') * p.edge((.40 - L[:, 0]) * v.WING.chord(L[:, 1])) * (L[:, 1] > .03); p.seam *= 1 - .72 * smooth; p.rivet *= 1 - .9 * smooth; p.pid = np.where(smooth > .5, 4243 + (X > 0) * 7, p.pid)
p.log('structure')

# ---------------------------------------------------------------- finish
ALU, OLIVE, RED = (np.array(c, np.float32) for c in p.info['house']); p.begin(p.info['house'], p.info['metal']); BLACK = np.array([.018, .018, .020], np.float32); p.rough[:] = .30; body, out = is_('body'), N[:, 0] * np.sign(X) > .3
glare = body * edge(np.interp(S, [.6, 1.4, 3.1], [.20, .235, .30]) - AX) * edge(3.10 - S) * (N[:, 1] > .2); nose = is_('spinner') + (is_('body', 'chin', 'chin-lip')) * edge(1.02 + .10 * np.clip(-Y, 0, 1) - S)
p.paint(nose, RED, .30, role='a'); p.paint(body * edge(.030 - np.abs(S - 1.07 - .10 * np.clip(-Y, 0, 1))), BLACK, .4, role='t'); p.paint(glare, OLIVE, .72, role='t', keep=True)
m = is_('fin-up', 'fin-lo'); p.paint(m * edge((L[:, 0] - .60) * v.FIN.chord(L[:, 1])), RED, .34, role='a'); p.paint(is_('wing-up', 'wing-lo') * edge((L[:, 1] - .962) * SPAN['wing']), RED, .34, role='a'); p.paint(is_('stab-up', 'stab-lo') * edge((L[:, 1] - .94) * SPAN['stab']), RED, .34, role='a')
# recognition bands round the wings and the tail
p.paint(is_('wing-up', 'wing-lo') * edge(.19 - np.abs(L[:, 1] - .50) * SPAN['wing']) * (L[:, 0] < .764), BLACK, .42, role='t'); p.paint(body * edge(.17 - np.abs(S - 7.72)), BLACK, .42, role='t'); p.paint(is_('stab-up', 'stab-lo') * edge(.17 - np.abs(L[:, 1] - .50) * SPAN['stab']), BLACK, .42, role='t')
p.paint(smooth * (1 - p.trim) * (1 - p.acc), ALU * np.array([.93, .94, .95]), .40); p.metal = np.maximum(p.metal, .12 * smooth * (1 - p.trim) * (1 - p.acc))      # aluminium lacquer: a trace of metal means paint
wu = is_('wing-up'); walk = np.minimum(np.minimum(AX - .47, .80 - AX), np.minimum(L[:, 0] - .24, .72 - L[:, 0]) * 2.3); p.paint(wu * edge(walk), BLACK * 1.6, .85, role='t', keep=True)      # the way up to the cockpit
for z0 in (3.35,): r = np.hypot(AX - 1.32, S - z0); p.paint(wu * edge(.012 - np.abs(r - .085)), RED, .4, role='a'); p.paint(wu * edge(.055 - r), np.array([.30, .30, .31]), .35, .6)      # fuel caps
rib = is_('fin-up', 'fin-lo') * (L[:, 0] > .605); p.rel += .0022 * rib * np.exp(-(((L[:, 1] * SPAN['fin'] / .155) % 1 - .5) * .155 / .010) ** 2); tab = np.minimum(.055 - np.abs(L[:, 1] * SPAN['fin'] - .62), (L[:, 0] - .88) * 2.); p.line(rib > 0, np.minimum(.17 - np.abs(L[rib > 0, 1] * SPAN['fin'] - .60), (L[rib > 0, 0] - .84) * 1.1), S[rib > 0], .005, riv=False)      # doped fabric over the ribs of the rudder, its trim tab
p.log('finish')

# ---------------------------------------------------------------- marks
right, left = X > 0, X < 0; T = p.text; side = lambda s0: np.where(X > 0, -(S - s0), S - s0); wu, wl = is_('wing-up'), is_('wing-lo'); ink = dict(c=BLACK, r=.42, role='t'); emblem = p.shape(512, 512, [(256, 74), (410, 410), (256, 328), (102, 410)], ring=46); bs = body & out
p.stamp(bs, side(6.42), Y - .02, T('SK'), .52, **ink); p.stamp(bs & right, side(5.62), Y - .02, T('W'), .52, **ink); p.stamp(bs & left, side(5.62), Y - .02, T('W'), .52, **ink); p.stamp(bs, side(7.18), Y - .06, emblem, .52, **ink)
p.stamp(bs, side(1.75), Y + .13, T('HIGH NOON'), .20, RED, .36, 'a'); f = is_('fin-up', 'fin-lo'); p.stamp(f, side(8.72), Y - .80, T('451207', 160), .15, **ink)
p.stamp(wu & left, X + 3.70, 3.75 - S, emblem, 1.02, **ink); p.stamp(wl & right, X - 3.70, 3.75 - S, emblem, 1.02, **ink); p.stamp(wu & right, X - 3.95, 3.75 - S, T('SK W'), .72, **ink)
p.stamp(wu & right, X - 1.32, 3.20 - S, T('FUEL 100 OCTANE', 60), .028, **ink); p.stamp(wu & left, X + 1.32, 3.20 - S, T('FUEL 100 OCTANE', 60), .028, **ink); rng = np.random.default_rng(2); p.boots(wu & left, X, -S, [(-.63 - .06 * (-1) ** k, -(3.95 - .30 * k), rng.uniform(-8, 8), k % 2) for k in range(5)], alpha=.34)
for t, a, b, h in (('AVGAS 100', 3.9, .30, .030), ('NO STEP', 4.6, -.30, .032), ('LIFT HERE', 7.35, .05, .030)): p.stamp(bs, side(a), Y - b, T(t, 60), h, **ink)
p.log('marks'); p.wear(grime=.6, tone=.34, dirt='#2f2a24', tape=0.); p.rough += (p.h[1] - .5) * .16 * (1 - p.trim)            # every sheet has its own polish

# exhaust stain, oil under the cowling, gun smoke
st = body * ss(1.3, 1.9, S) * ss(6.2, 2.4, S) * np.exp(-((Y - .06 + .035 * (S - 1.5)) / (.055 + .035 * np.maximum(S - 1.4, 0))) ** 2); p.shade(np.clip(st * (.55 + .7 * p.st), 0, .85), np.array([.36, .32, .28]), .62)
p.shade(is_('wing-up') * np.clip(1 - np.abs(X) / 1.0, 0, 1) * ss(.2, .6, L[:, 0]) * ss(.45, .75, p.st) * .6, .55, .5); p.shade(is_('body', 'chin') * (N[:, 1] < -.6) * ss(1.2, 2.4, S) * ss(.5, .8, p.st) * .5, .5, .5)
p.write()
