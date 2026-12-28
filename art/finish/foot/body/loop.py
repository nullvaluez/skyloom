"""The loop of webbing the pilot steers with, as it runs round his closed glove: laid by hand, then pulled taut over what glove_sew.py has made of the fist.   writes work/body/loop.npz: P its middle, X the way across it, in the space of
the toggle (bone toggle of lib/fly/finish/foot/kit/arms.js)      ecores.sh python loop.py"""
import os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
from sew import nearest, sew
WORK = os.path.join(HERE, '..', 'work', 'body')
R = np.array([[.9996, .0290, 0], [-.0276, .9497, -.3121], [-.0091, .3119, .9501]]); O = np.array([0, .066, -.030])      # the toggle in the space of the hand, as arms.js tied() holds it under the wing
LAID = [(0, .1240, .0011, .0011), (0, .1120, .0016, .0013), (1, .0995, .0076, .0020), (1, .0790, .0195, .0030), (1, .0600, .0345, .0030), (1, .0460, .0460, .0020), (1, .0320, .0500, .0006), (1, .0215, .0470, 0), (2, .0185, .0370, 0), (2, .0185, .0200, 0), (2, .0185, 0, 0), (2, .0140, -.0200, .0010), (2, .0105, -.0370, .0010), (1, .0130, -.0480, .0004), (1, .0240, -.0510, -.0006), (1, .0390, -.0470, -.0018), (1, .0570, -.0345, -.0028), (1, .0780, -.0198, -.0030), (1, .0990, -.0078, -.0020), (0, .1120, -.0016, -.0012), (0, .1240, -.0011, -.0011)]      # held at the tongue 0, free 1, in the crook of the fingers 2; y, x, z
WIDE, ACROSS, ALONG = .025, 7, 150


def main():
    from gear import smooth
    A = np.array(LAID); P = A[:, [2, 1, 3]]; C = smooth(P, ALONG); l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); at = np.linspace(0, l[-1], ALONG); kind = A[np.abs(at[:, None] - l[None]).argmin(1), 0]; T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); a = np.array([0, .03, 1.]); X = a - T * (T @ a)[:, None]; X /= np.linalg.norm(X, axis=1, keepdims=True); u = np.linspace(-.5, .5, ACROSS)
    V = (C[:, None] + X[:, None] * u[None, :, None] * WIDE).reshape(-1, 3); F = np.array([t for i in range(ALONG - 1) for j in range(ACROSS - 1) for p, q, r, s in [(i * ACROSS + j, i * ACROSS + j + 1, (i + 1) * ACROSS + j + 1, (i + 1) * ACROSS + j)] for t in (((p, q, r), (p, r, s)) if (i + j) % 2 else ((p, q, s), (q, r, s)))])
    cut = np.stack([np.tile(u * WIDE, ALONG), np.repeat(np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]), ACROSS), np.zeros(ALONG * ACROSS)], 1)      # flat, as it comes off the roll
    D = np.load(os.path.join(WORK, 'glove-worn.npz'))['fist']; G = np.load(os.path.join(WORK, 'hand-fine.npz'))['F']; hand = (D - O) @ R; lo, hi, voxel = V.min(0) - .010, V.max(0) + .010, .0022; n = np.ceil((hi - lo) / voxel).astype(int) + 1; z, y, x = np.meshgrid(*[lo[k] + np.arange(n[k]) * voxel for k in (2, 1, 0)], indexing='ij'); Q = np.stack([x.ravel(), y.ravel(), z.ravel()], 1)
    t, w, far = nearest(hand, G, Q, .3); N = np.cross(hand[G[:, 1]] - hand[G[:, 0]], hand[G[:, 2]] - hand[G[:, 0]]); S = np.stack([sum(np.bincount(G[:, i], N[:, k], len(hand)) for i in range(3)) for k in range(3)], 1); q = sum(hand[G[t, i]] * w[:, i, None] for i in range(3)); m = sum(S[G[t, i]] * w[:, i, None] for i in range(3)); field = (far * np.where(np.sum((Q - q) * m, 1) < 0, -1, 1)).reshape(x.shape)
    held = np.repeat(kind != 1, ACROSS); V = sew('loop', F, cut, start=V, field=field[None], box=(lo, voxel), sec=1.6, held=held, slack=np.where(held, 1., .972), weight=.9, stiff=1.6e-3, stretch=2e-5, dt=1e-4, calm=25., thick=.0011, rub=.08, heavy=4.)[0].reshape(ALONG, ACROSS, 3)
    C = V[:, ACROSS // 2]; X = V[:, -1] - V[:, 0]; X /= np.linalg.norm(X, axis=1, keepdims=True); np.savez(os.path.join(WORK, 'loop.npz'), P=C, X=X, kind=kind); print('the loop goes out to %.1f and %.1f cm beside the middle of the fist' % (100 * C[:, 0].max(), 100 * C[:, 0].min()))


if __name__ == '__main__': main()
