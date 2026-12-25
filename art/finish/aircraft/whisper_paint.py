"""Whisper's paint: polished white, because the sun warms resin; orange only where others must see it, one midnight line down the boom."""
import sys
from painter import *
import whisper as v

p = Painter(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 4096); S, X, Y, AX, L, N, is_, edge = p.S, p.X, p.Y, p.AX, p.L, p.N, p.is_, p.edge
def sub(m, g): q = m.copy(); q[m] = g; return q

p.rim_w = .012; W = dict(w=.0022, k=.6, riv=False); m = is_('body'); p.line(m, X[m], S[m], **{**W, 'k': .25}); g = Y[m] < -.1; p.line(sub(m, g), np.maximum(AX[m] - .105, np.maximum(1.88 - S[m], S[m] - 2.40))[g], S[m][g], .004, k=.9, riv=False); p.pid[m] = 3
for nm, (f, h, ws) in {'wing': (v.IN, .82, [.083]), 'wingmid': (v.OUT, .82, []), 'wingtip': (v.TIP, .80, [.905]), 'fin': (v.FIN, .64, [.06]), 'stab': (v.STAB, .70, [.03])}.items():
    sp = np.linalg.norm((f.t - f.r) * [1, 1, 0])
    for sd in ('up', 'lo'):
        m = is_(f'{nm}-{sd}'); c, w = L[m, 0], L[m, 1]; ch = f.chord(w); p.line(m, (c - h) * ch, w * sp, .003, k=.8, riv=False); [p.line(m, (w - q) * sp, c * ch, **W) for q in ws]; p.pid[m] = 5
        if nm == 'wingmid' and sd == 'up': g = (w > .04) & (w < .46); p.line(sub(m, g), np.maximum(np.abs(w - .25) * sp - .19 * sp, np.abs((c - .52) * ch) - .035)[g], w[g], .003, k=.9, riv=False)                                  # the airbrake's cap
WHITE, NIGHT, GLOW = (np.array(c, np.float32) for c in p.info['house']); p.begin(p.info['house'], p.info['metal']); p.rough[:] = .13; body, fin = is_('body'), is_('fin-up', 'fin-lo')
tip = is_('wingtip-up', 'wingtip-lo'); wl = is_('winglet-up', 'winglet-lo'); w_ = L[:, 1]; p.paint(tip * edge((w_ - .60) * 1.98), GLOW, .16, role='a'); p.paint(tip * edge(.022 - np.abs(w_ - .565) * 1.98), NIGHT, .16, role='t'); p.paint(wl, GLOW, .16, role='a'); p.paint(body * edge(.10 - S), GLOW, .16, role='a')
line = np.interp(S, [0, .6, 2.4, 3.6, 4.6, 7.46], [-.12, -.10, -.03, .045, .07, .055]); thick = np.interp(S, [.2, 2.4, 6.2, 7.95], [.006, .013, .020, .024]); p.paint(body * edge(thick - np.abs(Y - line)), NIGHT, .15, role='t'); p.paint(fin, WHITE, .13); u = np.zeros(p.n, np.float32); u[fin] = L[fin, 0] * v.FIN.chord(L[fin, 1]); p.paint(fin * edge((Y - .82) + .30 * (u - .45)), NIGHT, .15, role='t'); p.paint(fin * edge(.018 - np.abs((Y - .74) + .30 * (u - .45))), GLOW, .16, role='a'); p.paint(is_('bullet'), NIGHT, .15, role='t')
T = p.text; side = lambda s0: np.where(X > 0, -(S - s0), S - s0); wall = body & (np.abs(N[:, 0]) > .35); ink = dict(c=NIGHT, r=.15, role='t'); p.stamp(fin, side(7.18), Y - .47, T('W7'), .27, **ink); p.stamp(wall, side(3.05), Y - .13, T('WHISPER', 120), .095, **ink); p.stamp(wall, side(4.95), Y - .125, T('D-7318', 120), .075, **ink); wl_ = is_('wing-lo') & (X > 0); p.stamp(wl_, X - 2.0, 2.62 - S, T('D-7318', 160), .36, **ink); p.stamp(is_('wing-up') & (X < 0), X + 2.1, 2.62 - S, T('W7'), .36, **ink)
for s0, y0 in ((2.62, .02), (1.42, -.31)): p.paint(body * edge(.018 - np.hypot(S - s0, Y - y0)), np.array([.03, .032, .036]), .4, role='h')
p.log('marks'); p.wear(grime=.12, tone=.0, dirt='#4a463e', tape=0.); bugs = (is_('wing-up', 'wing-lo', 'wingmid-up', 'wingmid-lo') * edge((.035 - L[:, 0]) * .7)) * ss(.80, .86, p.noise(60., 2)) * .5; p.shade(bugs, .55, .5); p.write()
