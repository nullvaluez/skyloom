"""The glove as it is worn: the skin hand.py has grown is cut a little larger than the hand, knitted cloth on the back that gives, leather in the palm that does not, and then the hand closes and opens in it (sew.c). What
folds that makes is what one sees between thumb and forefinger, inside the joints and behind the knuckles.   writes work/body/glove-worn.npz: fist, open: the corners of hand-fine.npz in those poses

  ecores.sh python glove_sew.py [fist open]"""
import os, sys, time
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
from glove import Hand, ss
from hand_poses import BIND, FIST, OPEN, frames, skinned
WORK = os.path.join(HERE, '..', 'work', 'body'); VOXEL = .0014


def between(a, b, k): return {n: tuple(x + (y - x) * k for x, y in zip((*a[n], *([0] * (4 - len(a[n])))), (*b[n], *([0] * (4 - len(b[n])))))) for n in a}


def flesh(job):
    """how far the places of a grid are from the hand itself, a millimetre inside its glove"""
    pose, lo, n = job; h = Hand({**pose, 'bare': True}); z, y, x = np.meshgrid(*[lo[k] + np.arange(n[k]) * VOXEL for k in (2, 1, 0)], indexing='ij'); return h.field(np.stack([x.ravel(), y.ravel(), z.ravel()], 1)).reshape(x.shape).astype(np.float32)


def leather(job): from skin import glove_at; return glove_at(job)[2]


def close(name, pose, pool, D, lea, move=.7, rest=.5, keys=18):
    V, F, A, B, k = D['V'], D['F'], D['A'], D['B'], D['k']; h0 = Hand(BIND); bind = frames(h0); t = np.linspace(0, 1, keys); way = 3 * t ** 2 - 2 * t ** 3; poses = [between(BIND, pose, w) for w in way]; carry = np.array([skinned(V, A, B, k, bind, frames(Hand(p))) for p in poses]); lo, hi = carry.min((0, 1)) - .008, carry.max((0, 1)) + .008; n = np.ceil((hi - lo) / VOXEL).astype(int) + 1
    from sew import sew
    field = np.stack(list(pool.map(flesh, [(p, lo, n) for p in poses]))); key = .05 + t * move; wrist = V[:, 1] < -.0165; band = np.exp(-((V[:, 1] - .0100) / .0050) ** 2) * ss(-.004, .006, V[:, 2])      # the elastic over the back of the wrist
    slack = 1 + .10 * (1 - lea) + .055 * lea - .24 * band; stiff = 6e-6 * (1 - lea) + 4e-5 * lea; give = lambda E: (lambda l: 1.6e-3 * (1 - l) + 4e-4 * l)(lea[E].mean(1))
    return sew('glove-' + name, F, V, start=carry[0], carry=np.concatenate([carry[:1], carry, carry[-1:]]), key=np.concatenate([[0], key, [key[-1] + rest]]), field=np.concatenate([field[:1], field, field[-1:]]), skey=np.concatenate([[0], key, [key[-1] + rest]]), box=(lo, VOXEL), sec=key[-1] + rest, held=wrist, slack=slack, weight=.25, stiff=stiff, stretch=give, dt=2.5e-4, calm=60., thick=.0007, rub=.6, self_=.00095, selfrub=.5, heavy=14., threads=10)[0]


if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    t0 = time.time(); D = np.load(os.path.join(WORK, 'hand-fine.npz')); f = os.path.join(WORK, 'glove-worn.npz'); out = dict(np.load(f)) if os.path.exists(f) else {}; want = sys.argv[1:] or ['fist', 'open']
    with ProcessPoolExecutor(8) as pool:
        lea = np.concatenate(list(pool.map(leather, [(p, .0003) for p in np.array_split(D['V'], 24)]))); print('[%.0f s] leather %.2f' % (time.time() - t0, lea.mean()), flush=True)
        for n in want: out[n] = close(n, dict(fist=FIST, open=OPEN)[n], pool, D, lea); print('[%.0f s] %s' % (time.time() - t0, n), flush=True)
    np.savez(f, **out, leather=lea) if 'leather' not in out else np.savez(f, **{**out, 'leather': lea})
