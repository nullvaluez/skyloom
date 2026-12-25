"""The gallop of deer.py's bones: a transverse gallop, 2.2 strides a second. Hind feet land one after the other far under the belly, the back stretches, the forefeet reach
and land, then all four are gathered under an arched back and nothing touches the ground. Feet follow a path, elbows, hocks and knees are solved from it.
All turning is about x, so a bone's pose is one texel: cos, sin, and where it moves up and forward: y' = c y + s f + ty, f' = -s y + c f + tf."""
import numpy as np
from deer import BONES
from forms import A, spline

FRAMES = 48
LAND = dict(femL=.00, femR=.11, humL=.40, humR=.52)                  # when each foot comes down
STAND = .25
Z = lambda p: p[2] + 1j * p[1]                                       # the plane they run in: forward + i up
J = {'hum': [A(0, 1.060, .360), A(0, .685, .352), A(0, .390, .398), A(0, .138, .394)], 'fem': [A(0, .930, -.460), A(0, .700, -.285), A(0, .475, -.625), A(0, .138, -.567)]}
# where the fetlock goes, relative to its place at rest: phase within the stride, forward, up. The first two are the foot on the ground.
PATH = {'hum': [(0, .40, -.030), (STAND * .5, .00, -.050), (STAND, -.44, .010), (.36, -.46, .230), (.48, -.22, .400), (.62, .08, .400), (.76, .36, .330), (.88, .52, .190)],
        'fem': [(0, .56, -.020), (STAND * .5, .06, -.045), (STAND, -.50, .020), (.35, -.60, .190), (.47, -.40, .360), (.62, .04, .360), (.78, .44, .250), (.90, .64, .100)]}
UPPER = {'hum': [(0, 17), (STAND, -20), (.40, -12), (.60, 14), (.80, 24)], 'fem': [(0, 30), (STAND, -16), (.40, -6), (.60, 24), (.80, 38)]}    # swing of the upper bone, degrees
TOE = {'hum': [(0, 14), (STAND * .5, 22), (STAND, -8), (.36, -70), (.55, -78), (.78, -36), (.92, 4)], 'fem': [(0, 10), (STAND * .5, 20), (STAND, -14), (.36, -62), (.55, -66), (.78, -28), (.92, 0)]}


def ring(rows, u):
    """a smooth closed curve through rows of (phase, values...)"""
    R = np.array(rows, float); p, v = R[:, 0], R[:, 1:]; p = np.concatenate([p[-2:] - 1, p, p[:3] + 1]); v = np.concatenate([v[-2:], v, v[:3]]); m = (v[2:] - v[:-2]) / (p[2:] - p[:-2])[:, None]; u = u % 1; i = np.searchsorted(p, u, 'right') - 1; h = p[i + 1] - p[i]; t = (u - p[i]) / h
    return (2 * t ** 3 - 3 * t * t + 1) * v[i] + (t ** 3 - 2 * t * t + t) * h * m[i - 1] + (-2 * t ** 3 + 3 * t * t) * v[i + 1] + (t ** 3 - t * t) * h * m[i]


def pose(u):
    """bone -> (turn as a complex number, pivot at rest, pivot now)"""
    w = lambda at, amp: amp * np.cos(2 * np.pi * (u - at)); deg = np.pi / 180; turn = lambda a: np.exp(1j * a * deg); out = {}
    up, pitch, bend = w(.90, .050), w(.24, 6.), 7 + w(.92, 15.); mid0 = .980j - .10; mid = mid0 + 1j * up + w(.15, .02)
    loin = pitch; chest = pitch - bend * .55 + 2; pelvis = pitch + bend * .75 - 3
    def add(b, a, p0, p): out[b] = (turn(a), p0, p)
    at = lambda b, q: out[b][2] + out[b][0] * (q - out[b][1])
    add('loin', loin, mid0, mid); add('chest', chest, .98j + .04, at('loin', .98j + .04)); add('pelvis', pelvis, 1.0j - .27, at('loin', 1.0j - .27))
    add('neck1', -7 + w(.16, 6), .98j + .47, at('chest', .98j + .47)); add('neck2', -12 + w(.20, 6), 1.115j + .69, at('neck1', 1.115j + .69)); add('head', 7 + w(.30, 4), 1.28j + .90, at('neck2', 1.28j + .90)); add('tail', -62 + w(.05, 14), 1.05j - .66, at('pelvis', 1.05j - .66))
    for leg, seg, trunk in (('hum', ('hum', 'rad', 'can', 'pas'), 'chest'), ('fem', ('fem', 'tib', 'met', 'toe'), 'pelvis')):
        P0, K0, H0, F0 = (Z(p) for p in J[leg]); a0, a1 = K0 - P0, None; l1, l2 = abs(H0 - K0), abs(F0 - H0)
        for side in 'RL':
            t = u - LAND[leg + side]; f, y = ring(PATH[leg], t); swing = ring(UPPER[leg], t)[0]; P = at(trunk, P0); th = turn(swing + (chest if leg == 'hum' else pelvis) * .35); K = P + th * (K0 - P0); goal = F0 + f + 1j * y
            d = goal - K; r = min(abs(d), (l1 + l2) * .997); r = max(r, abs(l1 - l2) + .05); d = d / abs(d); cosA = np.clip((l1 * l1 + r * r - l2 * l2) / (2 * l1 * r), -1, 1); ang = np.arccos(cosA) * (1 if leg == 'hum' else -1); H = K + d * l1 * np.exp(1j * ang); F = K + d * r        # a knee bends forward, a hock back
            q1, q2 = (H - K) / (H0 - K0), (F - H) / (F0 - H0); q1, q2 = q1 / abs(q1), q2 / abs(q2); q3 = q2 * turn(ring(TOE[leg], t)[0])
            for b, q, p0, p in zip(seg, (th, q1, q2, q3), (P0, K0, H0, F0), (P, K, H, F)): out[b + side] = (q, p0, p)
    return out


def clip(frames=FRAMES):
    """(bones, frames, 4)"""
    C = np.empty((len(BONES), frames, 4))
    for i in range(frames):
        for b, (q, p0, p) in pose(i / frames).items(): t = p - q * p0; C[BONES.index(b), i] = q.real, q.imag, t.imag, t.real
    return C


def skin(m, C):
    """positions and normals in the pose C (bones, 4)"""
    M = (C[m['B']] * m['W'][..., None]).sum(1); c, s, ty, tf = M.T; V, N = m['V'], m['N']; r = np.sqrt(c * c + s * s); V = np.stack([V[:, 0], c * V[:, 1] + s * V[:, 2] + ty, -s * V[:, 1] + c * V[:, 2] + tf], 1)
    return V, np.stack([N[:, 0] * r, c * N[:, 1] + s * N[:, 2], -s * N[:, 1] + c * N[:, 2]], 1) / r[:, None]


if __name__ == '__main__':
    import sys
    from look import sheet, shots
    m = dict(np.load(sys.argv[1])); C = clip(); n = int(sys.argv[3]) if len(sys.argv) > 3 else 8; W = int(sys.argv[4]) if len(sys.argv) > 4 else 460; pics = []
    for i in range(n): q = dict(m); q['V'], q['N'] = skin(m, C[:, i * FRAMES // n]); pics += shots(q, [sys.argv[5] if len(sys.argv) > 5 else '7.5:1.3:.9/0:.95:.15/23'], W)
    sheet(pics, 4, sys.argv[2])
