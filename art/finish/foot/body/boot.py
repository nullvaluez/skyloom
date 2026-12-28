"""A flyer's boot as a distance field, like the glove: suede over a rubber sole with a heel and lugs, a toe cap, quarters that close over a padded tongue, the creases of a boot that has been walked in; the laces and their
eyelets lie on it as things of their own (laces). Space of the foot: the ankle at the origin, y toward the toes, z up; the left one, its inner side is +x. Run in Blender it writes work/body/boot.npz

  slot.cjs blender -- ecores.sh blender --background --factory-startup -t 8 --python boot.py -- [faces]"""
import os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
from glove import bell, cone, smin, ss
SOLE = -.092      # m: what stands on the ground, under the ankle
at = lambda y, X, Y: np.interp(y, X, Y)
# along the foot: half breadth outside and inside, height of the upper over the welt
YS = (-.079, -.074, -.064, -.040, .000, .040, .085, .125, .160, .185, .204, .218, .227, .232); OUT = (.001, .016, .028, .036, .036, .038, .046, .051, .050, .045, .037, .027, .014, -.008); IN = (.001, .016, .028, .034, .031, .032, .041, .048, .050, .048, .042, .032, .018, -.006); TOP = (.085, .097, .101, .104, .104, .098, .082, .067, .059, .054, .050, .045, .037, .020)
STEP = np.array([(.122, -.036), (.100, -.026), (.082, -.012), (.066, .001), (.052, .015), (.041, .031), (.034, .049), (.031, .068), (.030, .092)])      # up the instep, where it is laced: y, z
UP = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(STEP, axis=0), axis=1))]); ROWS = np.linspace(.016, .118, 6)      # m along it; the eyelets


def outline(p, more=0.):
    """distance to the edge of the sole seen from above, below 0 inside"""
    x, y = p[:, 0], p[:, 1]; h = np.where(x > 0, at(y, YS, IN), at(y, YS, OUT)) + more; d = (np.abs(x) - h) * .93; return np.maximum(d, np.maximum(-.0795 - more - y, y - .2300 - more))


def instep(p):
    """where a place is on the laced part: m up it (below 0 before its lower end), and how far from its middle line"""
    q = p[:, 1:]; best = np.full(len(p), 9.); u = np.zeros(len(p))
    for a, b, u0 in zip(STEP[:-1], STEP[1:], UP): v = b - a; L = np.linalg.norm(v); t = np.clip((q - a) @ v / (L * L), 0 if u0 else -9, 1); d = np.linalg.norm(q - a - v * t[:, None], axis=1); m = d < best; best = np.where(m, d, best); u = np.where(m, u0 + t * L, u)
    return u, best


def gap(x, u): w = .0085 + .0105 * ss(0, .11, u); return np.where(u > 0, np.abs(x) - w, np.sqrt(x ** 2 + (u * .8) ** 2) - .0085)      # m outside the opening between the two quarters


def boot(p, parts=False, plain=False):
    """distance; plain: without creases and seams, as the net has it that carries them; parts: also which stuff (0 suede, 1 rubber, 2 cloth), how much of a seam lies there, creases, m beside the row of stitches that runs round the opening and along it"""
    p = np.asarray(p, float); x, y, z = p.T; up = z - (SOLE + .030)      # over the welt
    # the upper: rings of a last, leaning in toward the top, open where the shaft stands
    a = np.maximum(np.where(x > 0, at(y, YS, IN), at(y, YS, OUT)) - .0035, .004); top = np.interp(y, YS, TOP); t = np.clip(up / np.maximum(top, .01), 0, 1.2); lean = 1 - .30 * t ** 1.8 - .10 * (y > .06) * t; e = (np.abs(x / np.maximum(a * lean, .003)) ** 2.5 + np.clip(up / np.maximum(top, .006), 0, 9) ** 2.7) ** (1 / 2.6); d = (e - 1) * np.minimum(a * lean, top) * .72; d = np.maximum(d, np.maximum(-.075 - y, y - .196) * .9); toe = np.stack([(x - .001) / .0465, (y - .174) / .0540, np.maximum(up, 0) / .0560], 1); d = smin(d, (np.linalg.norm(toe, axis=1) - 1) * .046, .014); d = np.maximum(d, -up - .010)
    # the shaft
    cy = at(z, (-.05, 0, .06, .12), (-.012, -.010, -.004, -.004)); rx, ry = at(z, (-.06, -.02, .02, .07, .12), (.034, .034, .037, .043, .047)), at(z, (-.06, -.02, .02, .07, .12), (.058, .056, .052, .053, .055)); q = np.sqrt((x / rx) ** 2 + ((y - cy) / ry) ** 2); shaft = np.maximum((q - 1) * np.minimum(rx, ry), np.maximum(z - .092, -z - .060)); d = smin(d, shaft, .022)
    u, far = instep(p); front = ss(.030, .016, far) * (z < .090); g = gap(x, u); lip = ss(-.0011, .0011, g); inside = front * (1 - lip)
    q = 0. if plain else 1.      # how much of the small things there is
    # it has been walked in: creases across the ball and round the ankle
    w = .0035 * np.sin(x * 95) + .002 * np.sin(x * 210 + 1); soft = ss(.012, .030, up) * (np.abs(y - .135) < .05); crease = sum(k * bell(y - c - w, .0024) for c, k in ((.122, .6), (.133, 1.), (.145, .8), (.157, .4))) * soft
    side = np.abs(np.arctan2(x, y - cy)); fold = sum(k * bell(z - c - .006 * np.cos(side) - .0015 * np.sin(side * 7), .0028) for c, k in ((-.014, 1.), (.000, .8), (.014, .9), (.029, .5))) * ss(-.030, -.018, z) * (1 - front); d = d + q * (.0013 * crease + .0012 * fold - .0005 * np.sin(z * 150 + side * 4) * ss(.02, .05, z) * (1 - front))
    # seams: the toe cap, the counter at the heel, the quarters over the vamp and round the opening
    cap = y - .172 - .55 * x ** 2 / .05 + .10 * up; heel = -y - .022 + .35 * np.clip(up - .02, 0, 1); seam = np.maximum(bell(cap, .0009) * (y > .09), bell(heel, .0009) * (up < .058)); d = d - q * (.0011 * ss(-.0006, .0006, cap) * (up > 0) + .0010 * ss(-.0006, .0006, heel) * (up < .058))
    d = d - q * .0016 * front * lip * ss(.0150, .0135, g) + inside * (.0022 - .0016 * bell(x, .009)) - q * .0005 * front * bell(g - .0016, .0010); seam = np.maximum(seam, front * np.maximum(bell(g - .0132, .0008), .8 * bell(g, .0010)))
    kind = np.where(inside > .5, 2, 0)
    # sole: midsole, heel, lugs cut into its edge
    lift = at(y, (-.079, -.020, -.012, .040, .052, .165, .232), (0, 0, .011, .011, 0, 0, .009)); lug = q * .0024 * ((np.sin(y * 420) > .2) & (z < SOLE + .013)); sole = np.maximum(outline(p, .0042) + lug, np.maximum(SOLE + lift - z, z - SOLE - .030)); sole = sole + q * (.0010 * bell(z - SOLE - .0215, .0010) + .0010 * bell(z - SOLE - .0165, .0008)); kind = np.where(sole < d, 1, kind); d = np.minimum(d, sole)
    return (d, kind, np.clip(seam, 0, 1), np.clip(crease + fold, 0, 1), np.where(front > .5, g, np.where(up < .058, np.where(np.abs(cap) < np.abs(heel), cap, heel), 1.)), np.where(front > .5, u, x + up)) if parts else d


def on_top(x, u, over=0.):
    """the place of the upper at x beside the middle and u up the instep, so many metres over it"""
    q = np.array([np.interp(u, UP, STEP[:, 0]), np.interp(u, UP, STEP[:, 1])]); v = np.array([np.interp(u + .004, UP, STEP[:, k]) - np.interp(u - .004, UP, STEP[:, k]) for k in (0, 1)]); n = np.array([0, v[1], -v[0]]); n = n / np.linalg.norm(n); n = n if n[2] + n[1] > 0 else -n; p = np.array([x, *q]) + n * .03
    for _ in range(40): p = p - n * float(boot(p[None])[0]) * .8
    return p + n * over, n


def laces():
    """eyelets and the lace that goes to and fro through them, as gear.py parts on the bone of the foot"""
    from gear import BLACK, BLOCK, lathe, smooth, tube
    out = []; E = []
    for u in ROWS:
        w = .0085 + .0105 * ss(0, .11, u) + .0068; E.append([on_top(s * w, u, .0002) for s in (-1, 1)])
    for i, (l, r) in enumerate(E):
        for s, (c, n) in zip((-1, 1), (l, r)): a = np.cross(n, (0, 1, 0)); n = n + s * np.array([.55, 0, 0]); n /= np.linalg.norm(n); a = np.cross(n, (0, 1, .3)); out.append(lathe([(.0043, .0001), (.0034, .0013), (.0018, .0003)], BLACK, 'foot', c, a, np.cross(n, a), 7, hard=80))
        if i + 1 < len(E):
            for k, (a, b) in enumerate(((l, E[i + 1][1]), (r, E[i + 1][0]))): m, n = on_top(0., (ROWS[i] + ROWS[i + 1]) / 2, .0030 + .0034 * k); P = [a[0] + a[1] * .0006, a[0] * .72 + m * .28 + n * .0030, m, b[0] * .72 + m * .28 + n * .0030, b[0] + b[1] * .0006]; out.append(tube(smooth(P, 6), .0019, BLOCK, 'foot', 4))
        else: m, n = on_top(0., ROWS[i], .0032); out.append(tube(smooth([l[0], m, r[0]], 5), .0019, BLOCK, 'foot', 4))
    m, n = on_top(0., ROWS[0], .0030); out.append(tube(smooth([E[0][0][0], m, E[0][1][0]], 5), .0019, BLOCK, 'foot', 4)); return out


def main():
    import bpy
    from hand import WORK, joined, solid, thinned
    faces = int((sys.argv[sys.argv.index('--') + 1:] + ['2000'])[0]) if '--' in sys.argv else 2000; o, P = solid(lambda p: boot(p, plain=True), np.array([-.064, -.092, -.100]), np.array([.064, .245, .100]), .0011); me = thinned(o, faces, None, 3); o = bpy.data.objects.new('u', me); bpy.context.scene.collection.objects.link(o); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; me.uv_layers.new(name='u')
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=np.radians(74), island_margin=.008, area_weight=.4); bpy.ops.object.mode_set(mode='OBJECT')
    V = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3).astype(float); F = np.array([p.vertices[:] for p in me.polygons]); u = np.empty(len(me.loops) * 2, np.float32); me.uv_layers['u'].data.foreach_get('uv', u); U = u.reshape(-1, 3, 2)
    if np.einsum('ij,ij->', V[F[:, 0]], np.cross(V[F[:, 1]], V[F[:, 2]])) < 0: F, U = F[:, ::-1], U[:, ::-1]
    of, F, uv = joined(V, F, U); np.savez(os.path.join(WORK, 'boot.npz'), V=V[of], F=F, uv=uv); print('LOG boot', len(F), 'triangles', len(of), 'corners')


if __name__ == '__main__': main()
