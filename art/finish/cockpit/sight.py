"""Which triangles can the pilot see although all their corners are covered? A bake keeps what has a corner in sight; the middle of a
display behind its frame has none. numpy and Blender's ray tree only."""
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

INSIDE = np.array([[1 / 3, 1 / 3, 1 / 3], [.6, .2, .2], [.2, .6, .2], [.2, .2, .6], [.46, .46, .08], [.46, .08, .46], [.08, .46, .46]])


def covered_but_seen(P, T, asked, eye, head):
    """P: corners (xyz), T: triangles, asked: which of them to look at. eye, head: middle and size of the box the eyes move in. -> bool per triangle"""
    A = P[T][:, :, :3]; n = np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]); mid = A.mean(1); eye = np.asarray(eye, float); side = np.linalg.norm(A - np.roll(A, 1, 1), axis=2).max(1)
    cand = np.flatnonzero(asked & (side > .010) & ((n * (eye - mid)).sum(1) > 0) & (np.linalg.norm(mid - eye, axis=1) < 3)); out = np.zeros(len(T), bool)
    tree = BVHTree.FromPolygons(P[:, :3].tolist(), T.tolist(), all_triangles=True); h = np.asarray(head, float) * .45
    eyes = [Vector(eye + h * d) for d in ((0, 0, 0), (1, 0, .6), (-1, 0, .6), (0, 0, -1), (0, 1, .3))]; pts = np.einsum('ki,tij->tkj', INSIDE, A[cand])
    for i, q in zip(cand, pts):
        for p in q:
            if any(clear(tree, e, Vector(p)) for e in eyes): out[i] = True; break
    return out


def clear(tree, e, p):
    d = p - e; l = d.length; return tree.ray_cast(e, d / l, l - .0015)[0] is None


def not_there_yet(P, T, asked, Q, I):
    """Of the triangles asked for, those that no triangle of the finished mesh (Q, I) covers: a bake that was refined has the same faces in smaller pieces."""
    tree = BVHTree.FromPolygons(Q.tolist(), I.tolist(), all_triangles=True); out = asked.copy()
    for i in np.flatnonzero(asked):
        a, b, c = P[T[i], :3]; n = np.cross(b - a, c - a); n = n / max(np.linalg.norm(n), 1e-12); hit = tree.find_nearest(Vector((a + b + c) / 3), .0006)
        if hit[0] is not None and np.dot(n, hit[1]) > .95: out[i] = False
    return out
