"""The gloved left hand of the pilot out of his aircraft, for Blender: one skin hung on sixteen bones, bent half way so that neither the fist nor the open hand is far;
what a fist and an open hand look like is measured on the field of that pose (glove.py) and kept as a way each corner goes.   writes work/body/hand.npz, and hand-fine.npz for glove_sew.py

  slot.cjs blender -- ecores.sh blender --background --factory-startup -t 8 --python hand.py -- [faces]"""
import os, sys
import bmesh, bpy
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
from glove import FINGERS, ORDER, THUMB, Hand, ss
from hand_poses import BIND, BONES, FIST, OPEN, carried, frames, skinned
WORK = os.path.join(HERE, '..', 'work', 'body'); os.makedirs(WORK, exist_ok=True)
FACES = int((sys.argv[sys.argv.index('--') + 1:] + ['7400'])[0]) if '--' in sys.argv else 7400


def solid(field, lo, hi, voxel):
    """the skin of a distance field as an object of Blender"""
    import openvdb as vdb
    k = 4; n = np.ceil((hi - lo) / (voxel * k)).astype(int) + 1
    c = np.stack(np.meshgrid(*[lo[i] + np.arange(n[i]) * voxel * k for i in range(3)], indexing='ij'), -1).reshape(-1, 3); d0 = field(c).reshape(n); big = np.repeat(np.repeat(np.repeat(d0, k, 0), k, 1), k, 2); at = np.argwhere(np.abs(big) < voxel * k * 1.6 + .002); big = np.clip(big, -voxel * 3, voxel * 3)
    for i in range(0, len(at), 400000): q = at[i:i + 400000]; big[tuple(q.T)] = np.clip(field(lo + q * voxel), -voxel * 3, voxel * 3)
    g = vdb.FloatGrid(voxel * 3); g.copyFromArray(big.astype(np.float32)); P, T, Q = g.convertToPolygons(isovalue=0., adaptivity=0.); P = lo + P * voxel
    me = bpy.data.meshes.new('h'); me.from_pydata(P.tolist(), [], [list(map(int, q)) for q in Q] + [list(map(int, t)) for t in T]); me.update(); o = bpy.data.objects.new('h', me); bpy.context.scene.collection.objects.link(o); return o, P


def thinned(o, faces, keep=None, smooth=2):
    """as few triangles, more of them where `keep` is large"""
    m = o.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = smooth; m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, faces / max(1, sum(len(p.vertices) - 2 for p in o.data.polygons))); m.use_collapse_triangulate = True
    if keep is not None:
        vg = o.vertex_groups.new(name='keep'); m.vertex_group = 'keep'; m.vertex_group_factor = 1.
        for i, w in enumerate(np.clip(keep, 0, 1)): vg.add([i], float(w), 'REPLACE')
    m2 = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); return m2


def meshed(h, voxel=.0009, faces=FACES):
    """the hand as a mesh, finer where a joint folds"""
    J = np.array([b[0] for b in h.bones.values()] + [b[0] + b[1][:, 1] * b[2] for b in h.bones.values()] + [(0, -.012, 0), (.03, 0, 0), (-.03, 0, 0)]); o, P = solid(h.field, J.min(0) - .024, J.max(0) + .024, voxel); _, A, B, k_ = h.weights(P); fold = 1 - np.abs(2 * k_ - 1); tip = np.zeros(len(P))
    for n in ORDER: o3, M, L, r1, r2 = h.bones[n + '3']; q = (P - o3) @ M; tip = np.maximum(tip, ss(.45, .8, q[:, 1] / L) * (np.linalg.norm(q[:, ::2], axis=1) < .013))
    return thinned(o, faces, .25 + .6 * fold + .35 * tip)


def fine(h, voxel=.00105, rounds=10):
    """the same skin with a corner on every millimetre, as even as a net of cloth has to be: what glove_sew.py pulls over the hand"""
    J = np.array([b[0] for b in h.bones.values()] + [b[0] + b[1][:, 1] * b[2] for b in h.bones.values()] + [(0, -.012, 0), (.03, 0, 0), (-.03, 0, 0)]); o, P = solid(h.field, J.min(0) - .024, J.max(0) + .024, voxel); F = np.array([t for p in o.data.polygons for t in ([p.vertices[:]] if len(p.vertices) == 3 else [(p.vertices[0], p.vertices[1], p.vertices[2]), (p.vertices[0], p.vertices[2], p.vertices[3])])]); bpy.data.objects.remove(o)
    if np.einsum('ij,ij->', P[F[:, 0]], np.cross(P[F[:, 1]], P[F[:, 2]])) < 0: F = F[:, ::-1]
    E = np.unique(np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1), axis=0); c = np.bincount(E.ravel(), minlength=len(P))[:, None]
    for _ in range(rounds):
        S = np.stack([np.bincount(E[:, 0], P[E[:, 1], a], len(P)) + np.bincount(E[:, 1], P[E[:, 0], a], len(P)) for a in range(3)], 1); D = (S / np.maximum(c, 1) - P) * .55; f = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); n = np.stack([sum(np.bincount(F[:, i], f[:, a], len(P)) for i in range(3)) for a in range(3)], 1); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12); P = P + D - n * (D * n).sum(1, keepdims=True); P = P - n * np.clip(h.field(P), -.001, .001)[:, None]
    A, B, k = hung(h, P, F, 60); return P, F, A, B, k


def hung(h, V, F, rounds=14):
    """the two bones of every corner and the share of the first; where a finger or the ball of the thumb leaves the palm the shares run into each other"""
    _, A, B, k = h.weights(V); n = len(V); W = np.zeros((n, len(BONES))); W[np.arange(n), A] += k; W[np.arange(n), B] += 1 - k; d, who, along, _, _ = h.field(V, parts=True); E = np.unique(np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1), axis=0)
    # how freely: wide round the thumb's root, narrow between the fingers, not at all along them
    free = np.where(who == 1, ss(.034, .012, along), np.where(who == 0, .35, ss(.012, -.004, along) * .5)); p, y, _ = [h.bones['thumb1'][0], h.bones['thumb1'][1][:, 1], 0]; near = ss(.050, .022, np.linalg.norm(V - (p + y * .018), axis=1)); free = np.maximum(free, near)
    for _ in range(rounds):
        S = np.zeros_like(W); c = np.zeros(n); [(np.add.at(S, E[:, i], W[E[:, j]]), np.add.at(c, E[:, i], 1)) for i, j in ((0, 1), (1, 0))]; W = W + (S / np.maximum(c, 1)[:, None] - W) * free[:, None] * .8
    o = np.argsort(-W, 1); A, B = o[:, 0], o[:, 1]; a, b = W[np.arange(n), A], W[np.arange(n), B]; return A, B, a / np.maximum(a + b, 1e-9)


def unwrapped(me, h):
    """cut along the sides of the fingers and round the edge of the hand, where a glove is sewn: back and palm lie flat"""
    o = bpy.data.objects.new('u', me); bpy.context.scene.collection.objects.link(o); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; me.uv_layers.new(name='u')
    V = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3).astype(float); d, who, along, side, _ = h.field(V, parts=True); up = side > np.where(who == 1, .1, 0)
    bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table()
    # a face belongs to the back or to the palm of one finger or of the hand; between two such parts lies a seam
    part = {}
    for f in bm.faces: i = [v.index for v in f.verts]; w = np.bincount(who[i], minlength=6).argmax(); part[f.index] = (int(w), bool(up[i].mean() > .5))
    for _ in range(12):
        new = {}
        for f in bm.faces: near = [part[g.index] for e in f.edges for g in e.link_faces if g is not f]; best = max(set(near), key=near.count) if near else part[f.index]; new[f.index] = best if near.count(best) >= 2 else part[f.index]
        part = new
    for e in bm.edges: e.seam = len(e.link_faces) != 2 or part[e.link_faces[0].index] != part[e.link_faces[1].index]
    bm.to_mesh(me); bm.free()
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=.0); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=.008, rotate=True); bpy.ops.object.mode_set(mode='OBJECT')
    F = np.array([p.vertices[:] for p in me.polygons]); u = np.empty(len(me.loops) * 2, np.float32); me.uv_layers['u'].data.foreach_get('uv', u); bpy.data.objects.remove(o); return V, F, u.reshape(-1, 3, 2)


def joined(V, F, U):
    """corners of the mesh split only where the unwrapping is"""
    key = np.concatenate([F.reshape(-1, 1).astype(float), np.round(U.reshape(-1, 2) * 65535)], 1); q, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True); of = F.reshape(-1)[first]; return of, back.reshape(-1, 3), U.reshape(-1, 2)[first]


def settle(h, V, most=.0035):
    """each corner goes to the skin of this pose, a few millimetres at most; what lies pressed against the palm stays"""
    P = V.copy()
    for _ in range(5): d = h.field(P); n = np.stack([h.field(P + np.eye(3)[i] * .0004) - h.field(P - np.eye(3)[i] * .0004) for i in range(3)], 1); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); P = P - n * np.clip(d, -.0015, .0015)[:, None]
    D = P - V; l = np.linalg.norm(D, axis=1); deep = h.field(V) < -.0032; k = np.where(deep, 0., np.minimum(1, most / np.maximum(l, 1e-9))); return D * k[:, None]


def main():
    h = Hand(BIND); me = meshed(h); V, F, U = unwrapped(me, h); A, B, k = hung(h, V, F); bind = frames(h); ways = {}
    vol = np.einsum('ij,ij->', V[F[:, 0]], np.cross(V[F[:, 1]], V[F[:, 2]])) / 6; F, U = (F, U) if vol > 0 else (F[:, ::-1], U[:, ::-1])
    P = V.copy()      # back on the skin the decimation has cut across
    for _ in range(3): d = h.field(P); n = h.normal(P, .0004); P -= n * np.clip(d, -.001, .001)[:, None]
    for name, pose in (('fist', FIST), ('open', OPEN)):
        g = Hand(pose); to = frames(g); X = skinned(P, A, B, k, bind, to); D = settle(g, X)
        for _ in range(3): e = np.zeros(len(P)); s = np.zeros((len(P), 3)); [(np.add.at(s, F[:, i], D[F[:, (i + 1) % 3]]), np.add.at(e, F[:, i], 1)) for i in range(3)]; D = .5 * D + .5 * s / np.maximum(e, 1)[:, None]
        ways[name] = carried(D, A, B, k, bind, to); print('LOG', name, 'ways of up to %.1f mm, in the mean %.2f' % (1000 * np.linalg.norm(D, axis=1).max(), 1000 * np.linalg.norm(D, axis=1).mean()))
    of, F, uv = joined(P, F, U); area = np.linalg.norm(np.cross(P[of][F[:, 1]] - P[of][F[:, 0]], P[of][F[:, 2]] - P[of][F[:, 0]]), axis=1).sum() / 2; flat = np.abs(np.cross(uv[F[:, 1]] - uv[F[:, 0]], uv[F[:, 2]] - uv[F[:, 0]])).sum() / 2
    f = fine(h); np.savez(os.path.join(WORK, 'hand-fine.npz'), V=f[0], F=f[1], A=f[2], B=f[3], k=f[4]); e = np.linalg.norm(f[0][f[1][:, 0]] - f[0][f[1][:, 1]], axis=1); print('LOG fine', len(f[0]), 'corners', len(f[1]), 'triangles, threads of %.2f to %.2f mm' % tuple(1000 * np.percentile(e, (2, 98))))
    np.savez(os.path.join(WORK, 'hand.npz'), V=P[of], F=F, uv=uv, A=A[of], B=B[of], k=k[of], of=of, fist=ways['fist'][of], open=ways['open'][of], bones=np.array(BONES)); print('LOG', len(F), 'triangles', len(of), 'corners', len(P), 'places', 'uv filled %.2f' % flat, 'area %.0f cm2' % (area * 1e4), 'turned' if vol < 0 else '')


if __name__ == '__main__': main()
