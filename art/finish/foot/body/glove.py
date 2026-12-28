"""A gloved hand as a distance field: bones, flesh, leather and cloth in numbers. Pure numpy: Blender takes the mesh from it, the painter its folds, seams and stitches.
Own space, metres: x toward the thumb, y along the fingers, z out of the back of the hand; the wrist is the origin. A left hand as it is, a right one mirrored.
Copied from art/finish/cockpit/v2/glove.py of branch finish/cockpit2 (27d64221, not in main): our own work, the hand the pilot has in his seat."""
import numpy as np

# base joint, lengths, half breadth at the joints and at the tip, spread in degrees
FINGERS = dict(index=((.0280, .0905, .0010), (.0430, .0258, .0192), (.0112, .0104, .0095, .0081), 2.5), middle=((.0078, .0950, .0036), (.0465, .0290, .0197), (.0115, .0107, .0098, .0083), .5),
               ring=((-.0122, .0905, .0022), (.0432, .0272, .0194), (.0110, .0102, .0093, .0079), -1.5), small=((-.0304, .0805, -.0018), (.0345, .0202, .0174), (.0100, .0092, .0084, .0072), -4.))
THUMB = ((.0215, .0165, -.0125), (.0450, .0345, .0272), (.0172, .0134, .0121, .0097))
ORDER = ('thumb', 'index', 'middle', 'ring', 'small')
# colours (linear) of a pair of gloves: the painter looks them up by name, so they can change after a bake
LOOKS = dict(green=dict(look='green', back=(.092, .107, .071), palm=(.068, .064, .056), thread=(.150, .160, .115)), black=dict(look='black', back=(.0165, .0170, .0180), palm=(.0240, .0225, .0210), thread=(.050, .050, .052)), hide=dict(look='hide', back=(.098, .058, .032), palm=(.085, .050, .028), thread=(.30, .24, .15)))


def turn(axis, a):
    x, y, z = np.asarray(axis, float) / np.linalg.norm(axis); c, s = np.cos(a), np.sin(a); C = 1 - c
    return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])


def smin(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
bell = lambda x, w: np.exp(-(x / w) ** 2)


def wave(p, f, seed):
    """a cheap smooth noise, -1..1"""
    q = p * f + seed * 1.37; return (np.sin(q[:, 0] * 1.0 + 1.7 * np.sin(q[:, 1] * .9 + seed)) * np.sin(q[:, 1] * 1.13 + 1.3 * np.sin(q[:, 2] * 1.21 + 2 * seed)) + .5 * np.sin(q[:, 2] * 2.3 + q[:, 0] * 1.9 + 1.1 * np.sin(q[:, 1] * 2.7))) / 1.5


def cone(p, a, b, r1, r2):
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; t = np.clip((p - a) @ d / (d @ d), 0, 1); return np.linalg.norm(p - a - d * t[:, None], axis=1) - (r1 + (r2 - r1) * t)


# over the back of a bare hand: from between the knuckles the veins join on their way to the wrist (x toward the thumb, centimetres)
VEINS = (((1.65, 8.6), (1.30, 7.3), (1.70, 6.0), (1.40, 4.6), (1.90, 3.1), (1.55, 1.5), (1.95, 0), (1.55, -2.2), (1.90, -5.5)), ((-.50, 8.6), (-.60, 7.2), (-.10, 6.0), (-.35, 4.9), (.35, 3.8), (1.00, 2.9), (1.75, 2.3)), ((-2.55, 7.9), (-2.10, 6.6), (-2.35, 5.2), (-1.70, 3.9), (-1.95, 2.5), (-1.30, 1.0), (-1.60, -.6), (-1.15, -2.6)), ((-.20, 5.6), (-1.00, 4.9), (-1.80, 4.3)), ((2.90, 6.6), (2.60, 5.3), (2.00, 4.0)))


def veins(p):
    """how much of a vein stands out at places on the back, 0..1"""
    L = np.concatenate([np.stack([np.interp(np.linspace(0, 1, 40), np.linspace(0, 1, len(v)), np.array(v)[:, k]) for k in (0, 1)], 1) for v in VEINS]) * .01; L += .0011 * np.sin(L[:, ::-1] * (420, 510)); out = np.zeros(len(p)); at = np.flatnonzero((p[:, 2] > -.004) & (p[:, 1] < .09))
    for i in range(0, len(at), 20000): q = at[i:i + 20000]; out[q] = np.exp(-((p[q, None, :2] - L[None]) ** 2).sum(2).min(1) / .0017 ** 2)
    return out * ss(-.004, .006, p[:, 2]) * (.55 + .45 * np.sin(p[:, 0] * 130 + p[:, 1] * 90))


class Hand:
    """pose: name -> (flex at the three joints, spread), degrees; for the thumb (bend at two joints, how far it stands across the palm, how far it swings out)"""
    def __init__(h, pose):
        h.pose = pose; h.bones = {}; h.bare = bool(pose.get('bare'))      # bare: skin, a millimetre slimmer, with nails, veins and creases instead of cloth
        for n, (o, L, r, spread) in FINGERS.items():
            fx, sp = pose[n][:3], (pose[n][3] if len(pose[n]) > 3 else 0) + spread; M = turn((0, 0, 1), -np.radians(sp)); at = np.array(o)
            for i in range(3): M = M @ turn((1, 0, 0), -np.radians(fx[i])); h.bones[f'{n}{i + 1}'] = (at, M, L[i], r[i], r[i + 1]); at = at + M[:, 1] * L[i]
        o, L, r = THUMB; b1, b2, across, out = pose['thumb']; at = np.array(o); y = np.array([np.sin(np.radians(out)), np.cos(np.radians(out)), 0]); y = turn((0, 1, 0), np.radians(across)) @ y; back = np.array([.55, 0., .84]); back = turn((0, 1, 0), np.radians(across)) @ back; back -= y * (back @ y); back /= np.linalg.norm(back); M = np.stack([np.cross(y, back), y, back], 1)
        for i, a in enumerate((0, b1, b2)): M = M @ turn((1, 0, 0), -np.radians(a)); h.bones[f'thumb{i + 1}'] = (at, M, L[i], r[i], r[i + 1]); at = at + M[:, 1] * L[i]
        h.flex = {**{f'{n}{i + 1}': pose[n][i] for n in FINGERS for i in range(3)}, 'thumb1': 0, 'thumb2': b1, 'thumb3': b2}

    def finger(h, n, p, fine):
        """distance to one finger, and the place on it: metres along, height over its middle plane in radii, how much a joint is folded there"""
        J = np.array([h.bones[f'{n}{i}'][0] for i in (1, 2, 3)] + [h.bones[n + '3'][0] + h.bones[n + '3'][1][:, 1] * h.bones[n + '3'][2]]); c = (J.min(0) + J.max(0)) / 2; near = (np.abs(p - c) < (J.max(0) - J.min(0)) / 2 + .030).all(1); full = [np.full(len(p), 9.), np.zeros(len(p)), np.zeros(len(p)), np.zeros(len(p))]
        if near.any():
            for a, b in zip(full, h.finger_(n, p[near], fine)): a[near] = b
        return full

    def finger_(h, n, p, fine):
        """A finger in its glove is no hose: flat on the back and boxy where the strips between front and back are sewn in, full pads below, a waist between joints, a knuckle that stands out the more it bends."""
        d = np.full(len(p), 9.); along = np.zeros(len(p)); side = np.zeros(len(p)); crease = np.zeros(len(p)); s0 = 0.; T = n == 'thumb'
        for i in (1, 2, 3):
            o, M, L, r1, r2 = h.bones[f'{n}{i}']; q = (p - o) @ M; y = q[:, 1]; t = np.clip(y / L, 0, 1); mid = np.sin(np.pi * t); a = (r1 + (r2 - r1) * t) * (1 - .015 * mid) - .0009 * h.bare; up = q[:, 2] > 0; f = np.radians(h.flex[f'{n}{i}'])
            b = np.where(up, a * (.90 - .02 * mid - (.10 * t if i == 3 else 0)), a * (.94 + .10 * mid)); k = 2.12 if h.bare else 2.35 if i < 3 else 2.2; e = (np.abs(q[:, 0] / a) ** k + np.abs(q[:, 2] / b) ** k) ** (1 / k) * a; o2 = y - t * L; e = np.sqrt(e ** 2 + (o2 * (1.12 if i == 3 else 1.)) ** 2) - a; hi = q[:, 2] / a
            if i == 3: e = e - .0009 * ss(.35, .75, t) * ss(1.25, .8, t) * ss(.1, -.7, hi)      # the pad of the tip
            if i == 3 and h.bare:                          # the nail: a plate that stands a little proud, its bed round it
                x = np.abs(q[:, 0]) / a; u = np.maximum(x / .74, np.abs(t - .70) / .30); e = e + ss(.2, .5, hi) * (.00045 * bell(u - 1.06, .07) - .00030 * ss(1., .93, u))
            if h.bare and (i > 1 or not T):                # two creases inside a joint, fine wrinkles over it
                low = ss(.30, -.40, hi); fold = bell(y, .0008) + .6 * bell(y - .0032 - .0006 * np.sin(q[:, 0] * 300), .0007); e = e + .0006 * fold * low; crease = np.maximum(crease, .8 * fold * low * (e < .004))
                if fine and i > 1: s = sum(bell(y - c + .0005 * np.sin(q[:, 0] * 520 + i), .0006) for c in (-.0052, -.0034, -.0016, .0004, .0022, .0040)); e = e + .00026 * s * ss(.1, .7, hi) * np.clip(1.25 - f, .2, 1)
            elif i > 1 or not T:                           # the glove folds inside a bend; over the knuckle it lies tight
                w = .0010 * np.sin(q[:, 0] * 430 + i * 2) + .0008 * np.sin(q[:, 0] * 170 + i); deep = np.clip(f, .2, 1.3); fold = sum(g * bell(y - c + w, v) for c, v, g in ((-.0066, .0012, .5), (-.0030, .0013, .9), (.0012, .0014, 1.), (.0058, .0013, .8), (.0100, .0012, .45))); low = ss(.35, -.45, hi)
                e = e + .0011 * fold * low * deep; crease = np.maximum(crease, fold * low * (e < .004))
                if fine: s = sum(bell(y - c + 1.4 * w, .0008) for c in (-.0062, -.0038, .0040, .0066)); e = e + .00042 * s * ss(.0, .7, hi) * np.clip(1.15 - f, .1, 1)
            near = e < d; along = np.where(near, s0 + np.clip(y, -.02, L + .02), along); w = np.clip(.5 + (d - e) / .012, 0, 1); side = side * (1 - w) + hi * w if i > 1 else hi; d = smin(d, e, .0030)
            if i > 1 or T:                                 # head of the bone behind it
                M0 = h.bones[f'{n}{i - 1}'][1] if i > 1 else M; z = M0[:, 2] + M[:, 2]; z = z / np.linalg.norm(z); g = np.sin(min(f, 1.7) / 2); c = o + z * (r1 * .17 + .0016 * g); v = p - c; v = np.stack([v @ M[:, 0] / 1.06, v @ np.cross(z, M[:, 0]), v @ z], 1); k1 = np.linalg.norm(v, axis=1) - r1 * .86; d = smin(d, k1, .0062)
            s0 += L
        v = 0 * d if h.bare else np.sin(along * 330 + side * 2.2 + 2.1 * np.sin(along * 61 + len(n))); d = d - .00042 * np.maximum(v, 0) ** 3 * (np.abs(side) < 1.6)      # slack between the joints: long folds that run slantwise round the finger
        return d, along, side, crease

    def field(h, p, fine=False, parts=False):
        """distance to the glove; parts: also whose finger it is, metres along it, height over its middle, folds"""
        p = np.asarray(p, float); B = h.bones; V = lambda *c: np.array(c, float); y = p[:, 1]; T1, Tm = B['thumb1'][0], B['thumb1'][1][:, 1]
        palm = np.full(len(p), 9.)                         # four bones of the palm, each with a back of its own; under them the flesh
        for n, wx, wz, r1, r2 in (('index', .0135, .0002, .0124, .0102), ('middle', .0040, .0018, .0128, .0104), ('ring', -.0062, .0010, .0124, .0101), ('small', -.0150, -.0014, .0116, .0092)): palm = smin(palm, cone(p, V(wx, .008, wz), B[n + '1'][0] - V(0, .003, .0012), r1, r2), .0080)
        palm = smin(palm, cone(p, V(.0120, .058, -.0085), V(-.0160, .054, -.0085), .0120, .0110), .0110)      # hollow of the hand
        palm = smin(palm, cone(p, V(.0240, .080, -.0095), V(-.0270, .0725, -.0095), .0088, .0082), .0070)      # the pad below the fingers
        heel = smin(cone(p, V(-.0130, .0060, -.0128), V(-.0262, .0560, -.0098), .0168, .0112), cone(p, V(.0120, .0060, -.0135), T1 + Tm * .034, .0160, .0138), .0060); palm = smin(palm, heel, .0065)
        web = cone(p, T1 + Tm * .030, V(.0232, .0740, -.0030), .0078, .0070); palm = smin(palm, web, .0120)
        q = (p - V(0, 0, -.0025)) * V(1 / .0282, 0, 1 / .0206); w = (np.sqrt(q[:, 0] ** 2 + q[:, 2] ** 2) - 1) * .0238; palm = smin(palm, np.maximum(w, np.abs(y + .024) - .0325 if h.bare else np.abs(y + .008) - .0165), .0100); palm = palm + .0022 * ss(.0065, .0020, y)      # the wrist, narrow
        for n in FINGERS:                                  # knuckles
            o, M, L, r1, _ = B[n + '1']; z = V(0, 0, 1) + M[:, 2]; z = z / np.linalg.norm(z); g = np.sin(np.radians(min(h.flex[n + '1'], 95)) / 2); c = o + z * (.0020 + .0036 * g); v = p - c; v = np.stack([v[:, 0] * .98, v @ np.cross(z, V(1., 0, 0)) * .86, v @ z], 1); palm = smin(palm, np.linalg.norm(v, axis=1) - r1 * .90, .0060)
        back = ss(-.003, .008, p[:, 2])
        for x0, x1, a in ((.0265, .0125, 1.), (.0078, .0030, .8), (-.0125, -.0060, .8), (-.0295, -.0140, .7)): t = np.clip((.088 - y) / .080, 0, 1); palm = palm - .0009 * a * bell(p[:, 0] - x0 - (x1 - x0) * t, .0034) * back * ss(.008, .030, y) * ss(.086, .070, y)      # sinews
        if h.bare: palm = palm + .0009 - .00055 * veins(p) * (1 if fine else .8); return h.join(p, palm, y, fine, parts)
        a = np.arctan2(p[:, 2] + .002, p[:, 0]); gather = ss(.008, .013, y) * ss(.030, .014, y)
        palm = palm - .0009 * gather * np.sin(a * 21 + 1.5 * np.sin(a * 3) + y * 60) * ss(-.9, .4, np.sin(a)) + .0009 * bell(y - .0135 + .0020 * np.sin(a * 4 + 1), .0020) * back      # gathers of the elastic, two folds where the wrist bends
        # folds that fan out of the web of the thumb
        c = V(.0300, .0600, .0); v = p - c; r = np.hypot(v[:, 0], v[:, 1]); a = np.arctan2(v[:, 1], -v[:, 0]); palm = palm - .0011 * np.maximum(np.sin(a * 7.5 + 1.2 * np.sin(r * 160)), 0) ** 2 * ss(.004, .012, r) * ss(.044, .022, r) * ss(-.004, .004, p[:, 2])
        return h.join(p, palm, y, fine, parts)

    def join(h, p, palm, y, fine, parts):
        d = palm + .0; who = np.zeros(len(p), int); along, side, crease = y.copy(), np.clip(p[:, 2] / .016, -2, 2), np.zeros(len(p))
        for i, n in enumerate(ORDER):
            e, a, s, c = h.finger(n, p, fine); near = e < palm - .001 if i else e < palm + .001; near &= e < d + .0005; who = np.where(near, i + 1, who); along = np.where(near, a, along); side = np.where(near, s, side); crease = np.maximum(crease, c * near); d = smin(d, e, .0050 if i else .0100)
        if not h.bare: d = d - .00045 * wave(p, 95., 1.) - .00036 * wave(p, 230., 4.)
        if fine and not h.bare:                                           # what the painter sees: the broad folds a third weaker than the mesh has them, the fine ones only at knuckles, joints and wrist
            L = np.array([[9., 9.]] + [[t[1][0], t[1][0] + t[1][1]] for t in (THUMB, *(FINGERS[n] for n in ORDER[1:]))])[who]; at = np.where(who == 0, ss(.034, .016, y) + bell(y - .086, .012) * (p[:, 2] > 0), np.maximum(bell(along - L[:, 0], .0085), bell(along - L[:, 1], .0075))); d = d + .00015 * wave(p, 95., 1.) + .00014 * wave(p, 230., 4.) - np.clip(at, 0, 1) * (.00018 * wave(p, 520., 2.) + .00008 * wave(p, 980., 7.))
        return (d, who, along, side, crease) if parts else d

    def normal(h, p, e=.00025):
        g = np.stack([h.field(p + np.eye(3)[i] * e, True) - h.field(p - np.eye(3)[i] * e, True) for i in range(3)], 1); return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)

    def weights(h, V):
        """two bones a corner and how much it follows the first: (name, name, share)"""
        d, who, along, _, _ = h.field(V, parts=True); names = ['palm'] + [f'{n}{i}' for n in ORDER for i in (1, 2, 3)]; at = {n: i for i, n in enumerate(names)}; A, B, k = np.zeros(len(V), int), np.zeros(len(V), int), np.ones(len(V))
        for j, n in enumerate(ORDER):
            m = who == j + 1; L = [h.bones[f'{n}{i}'][2] for i in (1, 2, 3)]; s = along; c = [0, L[0], L[0] + L[1]]; z = .008
            for i in range(3):
                lo = c[i]; hi = c[i + 1] if i < 2 else 9; inn = m & (s >= lo - z) & (s < hi - z); A[inn] = at[f'{n}{i + 1}']; B[inn] = at[f'{n}{i}'] if i else 0; k[inn] = ss(lo - z, lo + z, s[inn])
            low = m & (s < -z); A[low] = 0
        return names, A, B, k


# the cuff: metres behind the wrist, half breadth, half height, depth of the folds, how much of them is wide
CUFF = ((.0060, .0284, .0210, 0, 0), (.0046, .0304, .0230, 0, 0), (.0030, .0311, .0237, 0, 0), (.0006, .0311, .0237, .0002, 0), (-.0012, .0302, .0228, .0006, 0), (-.0095, .0295, .0221, .0010, 0), (-.0140, .0296, .0222, .0010, 0), (-.0185, .0306, .0234, .0011, 0), (-.0240, .0326, .0258, .0014, .3), (-.0320, .0352, .0290, .0018, .7), (-.0420, .0378, .0321, .0022, 1), (-.0530, .0397, .0345, .0024, 1), (-.0640, .0409, .0360, .0023, 1), (-.0720, .0414, .0366, .0019, 1))


def cuff(seed=1, n=60):
    """rings of the gauntlet that goes over the sleeve, outside, then the hem, then a way in: own space"""
    r = np.random.default_rng(seed); a = np.linspace(0, 2 * np.pi, n, endpoint=False); C = np.array(CUFF); y = np.unique(np.concatenate([[.0060, .0046, .0030, .0006, -.0012, -.0050, -.0095, -.0140], np.linspace(-.0185, -.0560, 11), [-.0578, -.0595, -.0635, -.0680, -.0705, -.0716]]))[::-1]; ph = r.uniform(0, 6.28, 6); fine = np.sin(a * 23 + 1.6 * np.sin(a * 4 + ph[0])); wide = lambda t: .55 * np.sin(5 * a + ph[1] + 9 * t) + .40 * np.sin(8 * a + ph[2] - 12 * t) + .30 * np.sin(3 * a + ph[3]); rows = []
    for t in y:
        A, B, d, k = (np.interp(-t, -C[:, 0], C[:, i]) for i in (1, 2, 3, 4)); w = d * ((1 - k) * fine * (.6 + .4 * np.sin(a)) + k * wide(t)) + .0007 * ss(-.0580, -.0595, t) - .0005 * bell(t + .0580, .0008); rows.append(np.stack([(A + w) * np.cos(a), np.full(n, t), (B + w) * np.sin(a) - .0025 - .006 * ss(-.03, -.08, t)], 1))
    last = rows[-1]; c = last.mean(0)
    for s, dy in ((.980, -.0009), (.955, -.0004), (.940, .0030), (.900, .0180), (.84, .0340)): q = c + (last - c) * s; q[:, 1] = last[:, 1] + dy; rows.append(q)
    return rows


OPEN = dict(thumb=(10, 8, 20, 38), index=(18, 22, 12), middle=(20, 24, 14), ring=(22, 26, 14), small=(24, 26, 14))


def thumb_line(v):
    """joints, directions and backs of the thumb's three bones for its four angles, as Hand builds them: a bend turns y toward -z round x"""
    b1, b2, across, out = np.radians(v); c, s = np.cos(across), np.sin(across); y = np.array([np.sin(out) * c, np.cos(out), -np.sin(out) * s]); z = np.array([.55 * c + .84 * s, 0., .84 * c - .55 * s]); z = z - y * (z @ y); z /= np.sqrt(z @ z); at = np.array(THUMB[0]); out_ = []
    for L, b in zip(THUMB[1], (0., b1, b2)): y, z = y * np.cos(b) - z * np.sin(b), z * np.cos(b) + y * np.sin(b); out_.append((at, y, z)); at = at + y * L
    return out_


def reach_thumb(pose, near, aim=None, rounds=300):
    """the thumb laid on a place (own space), or without one wherever it meets the thing in a natural bend: tries its four angles; near(points) gives how far each is from the thing held, below 0 inside"""
    best, out = 9e9, None; rng = np.random.default_rng(3); lo, hi = np.array([-8., -12., -35., -5.]), np.array([55., 70., 120., 75.]); natural = np.array([12., 22., 40., 35.]); ways = [np.linspace(.45, 1, 5)[:, None], np.linspace(0, 1, 5)[:, None], np.linspace(0, 1, 5)[:, None]]; r = THUMB[2]; R_ = np.concatenate([r[i] + (r[i + 1] - r[i]) * t[:, 0] for i, t in enumerate(ways)]) * .93
    def cost(v, tell=False):
        B = thumb_line(v); o, y, z = B[2]; pad = o + y * (THUMB[1][2] * .72) - z * r[3] * .95; d = near(np.concatenate([a + b * L * t for (a, b, _), L, t in zip(B, THUMB[1], ways)] + [pad[None]])); deep = np.maximum(R_ - d[:-1], 0); w = pad - aim if aim is not None else None; miss = np.sqrt(w @ w) if aim is not None else abs(d[-1])
        return (miss, deep.max()) if tell else miss + 3. * deep.sum() + 9. * deep.max() + (.00006 if aim is not None else .00022) * np.abs(v - natural).sum()
    for q in ((10., 25., 20., 35.), (15., 30., 70., 60.), (25., 45., 45., 10.), (5., 10., 95., 40.), (30., 10., 60., 25.)):      # from natural poses
        q = np.array(q); mine = cost(q); step = np.array([18., 22., 34., 24.])
        for _ in range(rounds):
            v = np.clip(q + rng.standard_normal(4) * step, lo, hi); c = cost(v)
            if c < mine: mine, q = c, v
            step *= .985
        if mine < best: best, out = mine, q
    return [round(float(x), 2) for x in out], cost(out, True)
