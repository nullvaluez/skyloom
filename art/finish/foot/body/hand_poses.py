"""The poses of the glove and its bones, without Blender: hand.py grows it from them, skin.py paints it, gear.py ties things to it. lib/fly/finish/foot/kit/arms.js has the same numbers."""
import numpy as np
from glove import ORDER

# flex at the three joints of every finger and its spread, degrees; of the thumb: bend at two joints, across the palm, out. The game bends between them
BIND = dict(thumb=(12, 18, 30, 50), index=(32, 42, 24, 6), middle=(38, 48, 28, 1), ring=(34, 44, 26, -5), small=(40, 48, 28, -11))      # spread: no two fingers touch, or the skin would grow together
FIST = dict(thumb=(14, 50, 64, 42), index=(60, 86, 46), middle=(64, 90, 50), ring=(68, 92, 52), small=(72, 90, 50))
OPEN = dict(thumb=(6, 8, 18, 44), index=(6, 10, 6, 3), middle=(5, 11, 6), ring=(8, 13, 7, -3), small=(10, 14, 8, -7))
BONES = ['palm'] + [f'{n}{i}' for n in ORDER for i in (1, 2, 3)]


def frames(h):
    """every bone as (turn, place) in the space of the hand"""
    return {n: (np.eye(3), np.zeros(3)) if n == 'palm' else (h.bones[n][1], h.bones[n][0]) for n in BONES}


def skinned(V, A, B, k, bind, pose, more=0.):
    """V carried from one pose to another by its two bones"""
    out = np.zeros_like(V); V = V + more
    for ids, w in ((A, k), (B, 1 - k)):
        for i, n in enumerate(BONES):
            m = ids == i
            if m.any(): (R0, p0), (R1, p1) = bind[n], pose[n]; out[m] += w[m, None] * (((V[m] - p0) @ R0) @ R1.T + p1)
    return out


def carried(D, A, B, k, bind, pose):
    """ways in the bent pose, told in the space the skin was made in: the turn of the mixed bones undone"""
    M = np.zeros((len(D), 3, 3))
    for ids, w in ((A, k), (B, 1 - k)):
        for i, n in enumerate(BONES):
            m = ids == i
            if m.any(): M[m] += w[m, None, None] * (pose[n][0] @ bind[n][0].T)
    return np.linalg.solve(M, D[..., None])[..., 0]
