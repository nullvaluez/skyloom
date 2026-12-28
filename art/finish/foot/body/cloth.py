"""Clothes that fall by themselves: a tube of cloth is pulled over a limb, the limb bends into its place, and the folds are what
Blender's own cloth makes of that. A garment takes a minute, so it is kept in work/cloth. Kit axes: x right, y forward, z up, metres.
Copied from art/finish/cockpit/cloth.py of branch finish/cockpit2 (27d64221, not in main): our own work. New here: `air`, the wind that stands in a sleeve, or the cloth falls in on the arm; `down`; `begin`, how far the limb is bent already when the cloth is let go: an arm that swings through a right angle leaves its sleeve behind."""
import hashlib, inspect, math, os
import bmesh, bpy
import numpy as np

FOLDER = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'work', 'cloth')
unit = lambda v: v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True))


def curve(P, m):
    """m points at even distances on a smooth line through P"""
    P = np.array(P, float); Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); out = []
    for i in range(1, len(Q) - 2):
        a, b, c, d = Q[i - 1:i + 3]; t = np.linspace(0, 1, 40, endpoint=False)[:, None]; out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    L = np.vstack([*out, P[-1:]]); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]); return np.stack([np.interp(np.linspace(0, s[-1], m), s, L[:, k]) for k in range(3)], 1), s[-1]


def rings(C, r, n, twist=0., first=(0, 0, 1)):
    """rings of n points round a line, carried from its far end to its near one without turning: the end at the body stands still while the limb bends. twist: radians each ring is turned; r: radius per ring, or (across, up)"""
    T = unit(np.gradient(C, axis=0)); X = np.zeros_like(C); X[-1] = unit(np.cross(T[-1], first))
    for i in range(len(C) - 2, -1, -1): X[i] = unit(X[i + 1] - T[i] * (X[i + 1] @ T[i]))
    Y = np.cross(T, X); a = np.arange(n)[None] * 2 * math.pi / n + np.broadcast_to(np.asarray(twist, float), (len(C),))[:, None]; r = np.asarray(r, float).reshape(len(C), -1); rx, ry = r[:, 0], r[:, -1]
    return C[:, None] + X[:, None] * (np.cos(a) * rx[:, None])[..., None] + Y[:, None] * (np.sin(a) * ry[:, None])[..., None]


def bent(P, joint, t):
    """the limb's control points on their way: everything before the joint swings from straight (t 0) to where it belongs (t 1)"""
    P = np.array(P, float); E = P[joint]; a, b = unit(P[max(0, joint - 2)] - E), unit(P[joint + 1] - E); ax = unit(np.cross(a, b)); whole = math.pi - math.acos(np.clip(a @ b, -1, 1)); w = -(1 - t) * whole * .92; c, s = math.cos(w), math.sin(w); Q = P.copy()
    for i in range(joint): v = P[i] - E; Q[i] = E + v * c + np.cross(ax, v) * s + ax * (ax @ v) * (1 - c)
    return Q


def grid_mesh(name, V):
    ns, na = V.shape[:2]; me = bpy.data.meshes.new(name); F = [(i * na + j, i * na + (j + 1) % na, (i + 1) * na + (j + 1) % na, (i + 1) * na + j) for i in range(ns - 1) for j in range(na)]; me.from_pydata(V.reshape(-1, 3).tolist(), [], F); me.update(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o


def keyed(o, shapes):
    o.shape_key_add(name='k0')
    for i, S in enumerate(shapes[1:], 1): shape(o, 'k%d' % i, S)


def shape(o, name, V):
    k = o.shape_key_add(name=name); k.data.foreach_set('co', V.astype(np.float32).ravel()); k.value = 0.; return k


def drape(P, joint, body, cloth, slack=1.10, twist=0., ns=112, na=72, pin=(.05, .94), move=44, rest=34, stiff=(18., 12., .9), weight=.34, fric=8., more=(), first=(0, 0, 1), air=0., down=(0, 0, -9.81), begin=0.):
    """P: control points from the hand (or foot) to the body, bent at P[joint]. body, cloth: radii along the limb, 0..1. slack: how much longer the cloth is than the limb. first: a direction the limb does not run in at its far end. Returns the grid (ns, na, 3)."""
    key = hashlib.md5(repr((np.round(np.array(P, float), 4).tolist(), joint, body, cloth, slack, twist, ns, na, pin, move, rest, stiff, weight, fric, more, first, air, down, begin, *[inspect.getsource(f) for f in (drape, bent, rings, curve)])).encode()).hexdigest()[:12]; path = os.path.join(FOLDER, key + '.npy')
    if os.path.exists(path): return np.load(path)
    K, s = 10, np.linspace(0, 1, ns); at = lambda r, m: np.stack([np.interp(np.linspace(0, 1, m), np.linspace(0, 1, len(r)), c) for c in np.array(r, float).reshape(len(r), -1).T], 1); way = lambda k: begin + (1 - begin) * k / K; lines = [curve(bent(P, joint, way(k)), ns) for k in range(K + 1)];
    turn = lambda k: twist * (k / K) * (1 - s / s[int(ns * .45)]).clip(0, 1); hose = [rings(C, at(cloth, ns), na, turn(k), first) for k, (C, _) in enumerate(lines)]; limb = [rings(curve(bent(P, joint, way(k)), 64)[0], at(body, 64), 24, 0., first) for k in range(K + 1)]
    was = bpy.context.scene; sc = bpy.data.scenes.new('cloth'); bpy.context.window.scene = sc; sc.gravity = down; sc.frame_start, sc.frame_end = 1, move + rest; objects = []
    B = grid_mesh('limb', limb[0]); keyed(B, limb); objects.append(B); solid = [B]
    for (x, y, z, sx, sy, sz) in more: bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); me = bpy.data.meshes.new('block'); bm.to_mesh(me); bm.free(); b = bpy.data.objects.new('block', me); b.location, b.scale = (x, y, z), (sx, sy, sz); sc.collection.objects.link(b); solid.append(b); objects.append(b)
    for b in solid: b.modifiers.new('c', 'COLLISION'); b.collision.thickness_outer = .0015; b.collision.thickness_inner = .02; b.collision.cloth_friction = fric; b.collision.damping = .4
    O = grid_mesh('hose', hose[0]); keyed(O, hose); objects.append(O); L = lines[-1][1]; line = np.stack([np.zeros(ns), s * L * slack, np.zeros(ns)], 1); pattern = shape(O, 'pattern', rings(line, at(cloth, ns) * 1.02, na, 0.))
    g = O.vertex_groups.new(name='pin'); hold = [i * na + j for i in range(ns) if s[i] <= pin[0] or s[i] >= pin[1] for j in range(na)]; g.add(hold, 1., 'REPLACE'); c = O.modifiers.new('cloth', 'CLOTH'); q = c.settings; q.quality = 9; q.mass = weight * (L / ns) * .3 / na * 30; q.air_damping = 2.
    q.tension_stiffness, q.compression_stiffness, q.bending_stiffness = stiff; q.shear_stiffness = 6.; q.tension_damping = q.compression_damping = 8.; q.shear_damping = 6.; q.bending_damping = .6; q.vertex_group_mass = 'pin'; q.pin_stiffness = 1.; q.rest_shape_key = pattern
    if air: q.use_pressure = True; q.uniform_pressure_force = air
    h = c.collision_settings; h.collision_quality = 4; h.distance_min = .0025; h.friction = fric; h.use_self_collision = True; h.self_distance_min = .0024; h.self_friction = 4.
    # Real key frames: a value that a script changes from frame to frame makes the cloth begin anew.
    bpy.context.preferences.edit.keyframe_new_interpolation_type = 'LINEAR'
    for f in range(1, move + 6):
        t = min(1., max(0., (f - 4) / move)); t = t * t * (3 - 2 * t) * K; i = min(K - 1, int(t))
        for o in (B, O):
            for k in range(1, K + 1): kb = o.data.shape_keys.key_blocks['k%d' % k]; kb.value = (1 - (t - i)) if k == i else (t - i) if k == i + 1 else 0.; kb.keyframe_insert('value', frame=f)
    for f in range(1, move + rest + 1): sc.frame_set(f)
    me = O.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); V = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(ns, na, 3)
    for o in objects: bpy.data.objects.remove(o)
    bpy.context.window.scene = was; bpy.data.scenes.remove(sc)
    os.makedirs(FOLDER, exist_ok=True); np.save(path, V); return V
