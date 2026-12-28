"""How the glove of a flyer is cut: knitted cloth on the back, leather in the palm that goes round the tips and the inner side of the thumb, an outside seam between them, three darts over the back of the hand, an elastic at the
wrist. Told at places on the skin of the pose it is sewn in (hand_poses.BIND)."""
import numpy as np
from glove import FINGERS, ORDER, THUMB, Hand, bell, ss
from hand_poses import BIND

DARTS = (((.0178, .0820), (.0125, .0300)), ((-.0020, .0850), (-.0012, .0290)), ((-.0205, .0800), (-.0135, .0300)))      # over the back, between the knuckles and toward the wrist: x, y


def stitch(d, along, pitch, r=.00042): f = np.abs(((along / pitch) % 1) - .5) * 2; return ss(r + .00028, r - .00010, np.maximum(np.abs(d), (f - .62) * .0016 + r))


def grain(p, who):
    """m round the hand and along it, for the ribs of the knit: each finger and the back of the hand as a piece of its own. who: whose a place is, 0 the hand, 1..5 the fingers"""
    h = Hand(BIND); out = np.array(p[:, :2], float)
    for i, n in enumerate(ORDER):
        o = THUMB[0] if n == 'thumb' else FINGERS[n][0]; l = L_(n); near = np.full(len(p), 9.); m = who == i + 1
        for j, at in ((1, 0.), (2, l[0]), (3, l[1])): b, M, L, *_ = h.bones[f'{n}{j}']; q = (p - b) @ M; d = np.linalg.norm(q - np.stack([0 * q[:, 0], np.clip(q[:, 1], 0, L), 0 * q[:, 0]], 1), axis=1); g = m & (d < near); near = np.where(g, d, near); out[g] = np.stack([np.arctan2(q[g, 0], q[g, 2]) * .0100 + o[0], q[g, 1] + at + o[1]], 1)
    return out


def cut(p):
    """-> dict: seam (m from the seam, below 0 in the leather), leather 0..1, thread 0..1, high (m the stuff stands out), worn (0..1, .5 as new), who (0 the hand, 1..5 the fingers)"""
    h = Hand(BIND); d, w, along, side, _ = h.field(p, True, True); r = np.where(w == 0, .0160, .0100); whole = np.array([1., sum(THUMB[1]), *(sum(FINGERS[k][1]) for k in ORDER[1:])])[w]
    s = (side + np.where(w == 1, -.22, .10) + .03 * np.sin(along * 110 + w)) * r; root = np.where(w == 1, ss(.058, .018, along), 0.); s = s * (1 - root) + (p[:, 2] + .0016) * root; s = np.where((w == 0) | (root > .8), np.maximum(s, .0165 - p[:, 1]), s); s = np.minimum(s, np.where(w == 0, .05, whole - .0085 + .0030 * side - along))
    thread = np.maximum(stitch(s + .0019, along, .0027, .00034), stitch(s + .0046, along, .0027, .00034)) * (1 - ss(0., .3, root)); high = .00055 * ss(.0004, -.0004, s) * ss(-.0085, -.0010, s) - .00050 * bell(s + .0019, .0008) - .00030 * bell(s + .0046, .0007) - .00045 * bell(s - .0008, .0007)
    back = (w == 0) & (p[:, 2] > 0); dart = np.full(len(p), .05); at = np.zeros(len(p))
    for a, b in DARTS: a, b = np.array(a), np.array(b); v = b - a; L = np.linalg.norm(v); v = v / L; q = p[:, :2] - a; t = np.clip(q @ v, 0, L); e = np.linalg.norm(q - v * t[:, None], axis=1) + .004 * ((t <= 0) | (t >= L)); near = back & (e < dart); dart = np.where(near, e, dart); at = np.where(near, t, at)
    high = high + .00100 * bell(dart, .00095) - .00045 * bell(dart - .0024, .0010); thread = np.maximum(thread, stitch(dart - .0017, at, .0026, .00030)); hem = p[:, 1] + .0035; thread = np.maximum(thread, np.maximum(stitch(p[:, 1] - .0065, p[:, 0], .0027, .00032), stitch(p[:, 1] - .0150, p[:, 0], .0027, .00032)) * (p[:, 2] > -.004))
    L = np.array([(9., 9.)] + [(t[1][0], t[1][0] + t[1][1]) for t in (THUMB, *(FINGERS[n] for n in ORDER[1:]))])[w]; lea = ss(.00020, -.00020, s); rub = np.where(w == 0, bell(p[:, 1] - .092, .014) * (p[:, 2] > 0), np.maximum(bell(along - L[:, 0], .010), bell(along - L[:, 1], .009)) * ss(-.2, .7, side)); tip = np.where(w > 0, ss(whole - .022, whole - .004, along), 0.); pad = ss(-.25, -.95, side)
    worn = .5 + .20 * rub * (1 - lea) - .22 * tip * lea - .16 * pad * lea - .10 * bell(s, .0030) - .12 * bell(dart, .0020) - .08 * ss(.030, .0, p[:, 1])
    return dict(seam=s, leather=lea, thread=thread, high=high, worn=np.clip(worn, 0, 1), who=w)


def L_(n): l = (THUMB if n == 'thumb' else FINGERS[n])[1]; return l[0], l[0] + l[1]
