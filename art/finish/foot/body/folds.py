"""Sleeves, trousers and the jacket of the pilot as cloth that is pulled over him (sew.c): cut as tubes, put on the straight limb, gathered at the hem, and then the limb is bent and turned as he holds it.
Each in the space of its own limb: the joint at the origin, the hinge along x, the part at the body along -y, the other one bent up toward z.   writes work/body/<name>.npz: V the shapes (shot, along, round, 3), from the hand or foot to the body

  ecores.sh python folds.py [sleeve leg jacket]"""
import os, sys, time
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
from glove import cone, smin, ss
from limbs_of import BENT, FORE, KNEE, LONG, ROLL, SHIN, STRAP, THIGH, UPPER, ZIP, roll_share
from sew import sew
WORK = os.path.join(HERE, '..', 'work', 'body'); os.makedirs(WORK, exist_ok=True)


def line(bend, root, tip, ends, soft=.035, n=400):
    """the middle of a limb from the hand to the body, bent by so many degrees: places, ways and m from the joint (below 0 toward the hand)"""
    a = np.radians(bend); s = np.linspace(-tip * ends[1], root * ends[0], n); th = a * (1 - ss(-soft, soft, s)); T = np.stack([0 * s, -np.cos(th), -np.sin(th)], 1); P = np.concatenate([[(0, 0, 0)], np.cumsum((T[1:] + T[:-1]) / 2 * np.diff(s)[:, None], 0)]); return P - np.array([np.interp(0, s, P[:, k]) for k in range(3)]), T, s


def rings(bend, roll, radius, ns, na, root, tip, ends, share, wavy=None):
    """a tube round that middle; radius(s): of every ring; roll: degrees the hand is turned about the limb, share(s) of it here"""
    P, T, s = line(bend, root, tip, ends); at = np.linspace(s[0], s[-1], ns); C, D = (np.stack([np.interp(at, s, A[:, k]) for k in range(3)], 1) for A in (P, T)); D /= np.linalg.norm(D, axis=1, keepdims=True); X = np.tile([1., 0, 0], (ns, 1)); Y = np.cross(D, X)
    a = np.arange(na)[None] * 2 * np.pi / na - np.radians(roll) * share(at)[:, None]; r = np.broadcast_to(radius(at)[:, None], a.shape); r = r if wavy is None else r + wavy(at)[:, None] * np.cos(np.arange(na)[None] * 2 * np.pi / na * 11 + 2 * np.sin(np.arange(na)[None] * 2 * np.pi / na * 2)); return (C[:, None] + X[:, None] * (np.cos(a) * r)[..., None] + Y[:, None] * (np.sin(a) * r)[..., None]), at


def tube(ns, na):
    """triangles of a tube of cloth, their diagonals crossing"""
    F = []
    for i in range(ns - 1):
        for j in range(na): a, b, c, d = i * na + j, i * na + (j + 1) % na, (i + 1) * na + (j + 1) % na, (i + 1) * na + j; F += [(a, b, c), (a, c, d)] if (i + j) % 2 else [(a, b, d), (b, c, d)]
    return np.array(F)


def grid(field, lo, hi, voxel):
    n = np.ceil((np.array(hi) - lo) / voxel).astype(int) + 1; z, y, x = np.meshgrid(*[lo[k] + np.arange(n[k]) * voxel for k in (2, 1, 0)], indexing='ij'); return field(np.stack([x.ravel(), y.ravel(), z.ravel()], 1)).reshape(x.shape).astype(np.float32)


def limb(bend, root, tip, R, knob=None):
    """the flesh: two cones that run into each other at the joint; R: radii at the body, at the joint, thickest of the farther part and where, at the hand; knob: (place, radius) of the bone that stands out behind"""
    a = np.radians(bend); d = np.array([0, np.cos(a), np.sin(a)]); r0, r1, r2, at, r3 = R
    def f(p):
        q = cone(p, (0, -root * 1.1, 0), (0, 0, 0), r0, r1); m = d * tip * at; q = smin(q, smin(cone(p, (0, 0, 0), m, r1, r2), cone(p, m, d * tip * 1.06, r2, r3), .010), .022)
        if knob: h = np.array([0, np.cos(a / 2), np.sin(a / 2)]); o = np.array([0, -np.sin(a / 2), np.cos(a / 2)]) * -knob[0] + h * 0; q = smin(q, np.linalg.norm(p - o, axis=1) - knob[1], .016)
        return q
    return f


def garment(name, root, tip, ends, flesh, knob, cut, hem, share, keys, shots, down, ns, na, slack, stiff, voxel=.005, strap=None, **kw):
    """keys: (second, bend, roll, how far the hem is closed 0..1). cut(s): radius the cloth is cut to; hem(s): what of that is left where it is held; stiff(a, s): N m round the tube (0..1) and along it (m from the joint); strap: m from the joint where it is held instead of at its hem"""
    t0 = time.time(); wavy = lambda s: .0022 * (ss(-tip * ends[1] + .03, -tip * ends[1], s) if strap is None else np.exp(-((s - strap) / .008) ** 2)); shape = lambda b, r, h: rings(b, r, lambda s: cut(s) * (1 - h) + h * np.minimum(cut(s), hem(s)), ns, na, root, tip, ends, share, lambda s: h * wavy(s))
    full = [k for a, b in zip(keys[:-1], keys[1:]) for k in ([(a[0] + (b[0] - a[0]) * u, *(np.array(a[1:]) + (np.array(b[1:]) - a[1:]) * (3 * u * u - 2 * u ** 3))) for u in np.linspace(0, 1, 9)[:-1]] if a[1:] != b[1:] else [a])] + [keys[-1]]; carry = np.array([shape(b, r, h)[0].reshape(-1, 3) for _, b, r, h in full]); at = shape(0, 0, 0)[1]
    C = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(carry[0].reshape(ns, na, 3).mean(1), axis=0), axis=1))]); a = np.arange(na) * 2 * np.pi / na; R = np.stack([cut(at)[:, None] * np.cos(a), np.broadcast_to(C[:, None] * slack, (ns, na)), cut(at)[:, None] * np.sin(a)], -1).reshape(-1, 3); held = np.concatenate([np.arange(2 * na) if strap is None else np.arange(ns * na)[np.repeat(np.abs(at - strap) < .0045, na)], np.arange((ns - 2) * na, ns * na)])
    lo, hi = carry.min((0, 1)) - .012, carry.max((0, 1)) + .012; field = np.stack([grid(limb(b, root, tip, flesh, knob), lo, hi, voxel) for _, b, _, _ in full]); F = tube(ns, na); print(name, ns, 'x', na, 'corners,', len(full), 'keys, field', field.shape, '%.0f s' % (time.time() - t0), flush=True)
    def soft(E): d = np.abs(E[:, 0] - E[:, 1]); straight = (d == na) | (d == 1) | (d == na - 1); return np.where(straight, 3e-4, 4e-3)      # warp and weft hold, on the bias it gives
    V = sew(name, F, R, start=carry[0], carry=carry, key=[k[0] for k in full], field=field, skey=[k[0] for k in full], box=(lo, voxel), shots=shots, held=held, stretch=soft, stiff=np.broadcast_to(stiff(np.arange(na)[None] / na, at[:, None]), (ns, na)).ravel().copy(), down=down, calm=60., rub=.9, thick=.0012, **kw).reshape(len(shots), ns, na, 3); np.savez(os.path.join(WORK, name + '.npz'), V=V, at=at); print('%s %.0f s' % (name, time.time() - t0), flush=True); return V


def sleeve():
    """from the loose hem over the glove to the shoulder, drawn together by a strap behind the wrist, with a zip along the forearm that does not bend as the cloth does; first the arm hanging, then as it holds the toggles"""
    cut = lambda s: np.interp(s, (-.256, -.222, -.12, 0, .12, .275), (.0455, .0485, .0560, .0615, .0665, .0720)); drawn = lambda s: np.where(np.abs(s - STRAP) < .009, .0352, 9.)
    stiff = lambda a, s: 1.3e-5 + 2.4e-4 * np.exp(-((a - ZIP[0]) * .36 / .0075) ** 2) * ss(ZIP[1] - .006, ZIP[1] + .002, s) * ss(ZIP[2] + .006, ZIP[2] - .002, s) + 5e-5 * ss(-.246, -.250, s)
    return garment('sleeve', UPPER, FORE, (.93, .978), (.0540, .0420, .0425, .28, .0272), (.018, .0265), cut, drawn, roll_share, [(0, 6, 0, 0), (.10, 6, 0, 0), (.5, 6, 0, 1), (1., LONG, 0, 1), (1.2, LONG, 0, 1), (1.9, BENT, ROLL, 1), (2.15, BENT, ROLL, 1)], (1.18, 2.13), 9.81 * np.array([.58, .32, -.75]), 230, 156, 1.10, stiff, weight=.20, self_=.0023, strap=STRAP)


def leg():
    """from the hem over the boot to the hip, the knee a little bent, hanging"""
    cut = lambda s: np.interp(s, (-.37, -.30, -.12, 0, .15, .38), (.0640, .0700, .0800, .0840, .0960, .1120)); hem = lambda s: np.interp(s, (-.37, -.36, -.335), (.0600, .0605, .0700)) + 9 * (s > -.33)
    return garment('leg', THIGH, SHIN, (.90, .93), (.0940, .0640, .0600, .34, .0440), None, cut, hem, lambda s: 0 * s, [(0, -5, 0, 0), (.1, -5, 0, 0), (.4, -5, 0, 1), (1.1, KNEE, 0, 1), (1.5, KNEE, 0, 1)], (1.48,), np.array([0, 9.4, -2.6]), 224, 184, 1.085, lambda a, s: 1.6e-5 + 0 * a * s, voxel=.007, weight=.24, self_=.0029)


WHAT = dict(sleeve=sleeve, leg=leg)


if __name__ == '__main__': [WHAT[n]() for n in sys.argv[1:] or WHAT]
