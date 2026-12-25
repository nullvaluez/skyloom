"""What a cabin takes from its aircraft: sill, wall, arch, nose and glass, read from <id>_shell.json (shell_from_aircraft.py)."""
import json, os
from parts import *


class Shell:
    def __init__(self, name, wall=([.018, .055, .075, .150, .300, .62], [.031, .036, .040, .046, .056, .070])):
        self.data = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), name + '_shell.json'))); self.line = np.array(self.data['sill']); self.wall = wall      # the wall: depth below the sill, distance in from it

    def sill(self, f):
        """half width and height at f metres ahead of the eye"""
        return tuple(float(np.interp(f, self.line[:, 0], self.line[:, i])) for i in (1, 2))

    def inset(self, d): return float(np.interp(d, *self.wall))

    def rail_path(self, q, a=1.52, b=-1.46, n=64, inset=.014, dz=0.): return [(q * (self.sill(f)[0] - inset), float(f), self.sill(f)[1] + dz) for f in np.linspace(a, b, n)]

    def wall_frame(self, K, q, f, dz):
        """A frame on the wall: x toward the reader's right, y up, z into the cabin."""
        return K.frame((q * (self.sill(f)[0] - self.inset(-dz) - .006), f, self.sill(f)[1] + dz), (R(86), 0, R(-90 * q)))

    def skin(self, q):
        """the wall as a surface: u is forward, v is metres below the sill"""
        return lambda f, d: ((q * (self.sill(f)[0] - self.inset(d)), f, self.sill(f)[1] - d), (-q, 0, .06))

    def rails(self, K, ribs=(.93, .745, .555, .205, .03, -.17, -.37), hooks=(.90, .60, .30, .0, -.30, -.60), a=1.36, b=-1.40, blind=True, mat='wall', rail='frame'):
        """sill, seal, canopy hooks, side wall with pressed frames, lap joint and conduit"""
        sill, inset, rail_path = self.sill, self.inset, self.rail_path
        for q in (-1, 1):
            K.sweep(rail, rail_path(q, a + .16, b - .06), [(-.017, -.022), (-.0175, -.004), (-.015, .003), (-.010, .006), (.010, .008), (.015, .005), (.017, -.004), (.017, -.022)])
            K.tube('rubber', rail_path(q, a + .16, b - .06, inset=.002, dz=.010), .0055, 8); K.tube('alloy', rail_path(q, a + .16, b - .06, inset=.0325, dz=.0005), .0016, 6)
            for f in np.arange(.86, -1.3, -.085): K.frame((q * (sill(f)[0] - .017), float(f), sill(f)[1] + .0068), (0, R(q * 4), 0)).screw(0, 0, 0, .0034)
            for f in hooks:          # canopy hooks
                H = K.frame((q * (sill(f)[0] - .012), f, sill(f)[1] + .010)); H.box('steel', (0, 0, .004), (.015, .040, .012), .002, None, 2)
                H.box('alloy', (-q * .003, 0, .0125), (.009, .016, .006), .0018); H.cyl('steel', (0, .012, .010), .0030, .018, 10, (1, 0, 0))
            K.loft(mat, [[(q * (sill(f)[0] - i), float(f), sill(f)[1] - d) for f in np.linspace(a, b, 47)] for d, i in zip(*self.wall)], sheet=True)
            for f in ribs: # pressed frames with rivets; the profile's second axis points out of the cabin
                K.sweep(mat, [(q * (sill(f)[0] - inset(d) - .001), f, sill(f)[1] - d) for d in (.022, .055, .075, .150, .300, .55)],
                        [(-.023, .001), (-.023, -.0012), (-.0095, -.0014), (-.0070, -.0072), (-.0055, -.0082), (.0055, -.0082), (.0070, -.0072), (.0095, -.0014), (.023, -.0012), (.023, .001)], (q, 0, 0))
                for e in (-.0165, .0165):
                    for d in np.arange(.030, .30, .0160): K.lathe(mat, (q * (sill(f)[0] - inset(d) - .0020), f + e, sill(f)[1] - float(d)), [(.0024, 0), (.0020, .0009), (0, .0013)], 7, (-q, 0, .05), wear=0)
            # a lap joint with flush rivets, a conduit under the rail, quarter-turn fasteners
            K.sweep(mat, [(q * (sill(f)[0] - inset(.066) - .0008), float(f), sill(f)[1] - .066) for f in np.linspace(.96, -1.2, 40)], [(-q * .0006, -.007), (q * .0010, -.007), (q * .0010, .007), (-q * .0006, .007)], (0, 0, 1))
            K.cable([(q * (sill(f)[0] - inset(.030) - .0050), float(f), sill(f)[1] - .030) for f in np.linspace(.95, -1.0, 40)], .0040, range(2, 39, 3), 'rubber')
            for f in (.700, .600, .270, .115, -.05) if blind else (): self.wall_frame(K, q, f, -.128 if f < .3 else -.150).screw(0, 0, .0012, .0052)

    def coaming(self, K, prof, welt=.684, seams=(-.70, -.33, .33, .70), least=.69):
        """a sewn glareshield. prof: (forward, up) from under the lip to the far edge; welt: where the long seam runs. Returns its surface."""
        wide = lambda y: self.sill(y)[0] - .012
        foot = self.data['glass'][0][len(self.data['glass'][0]) // 2]; prof = np.array(list(prof) + ([(foot[1] - .012, foot[2] + .004)] if foot[1] > prof[-1][0] + .05 else []))      # on to the foot of the glass
        d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))]); top = int(np.argmin(prof[:, 0])); self.along = lambda y: float(np.interp(y, prof[top:, 0], d[top:])); welt = self.along(welt)      # along: how far down the profile the top lies at y

        def at(u, s):
            """u -1..1 across, s metres along the profile from under the lip; sewn panels swell between their seams"""
            y, z = float(np.interp(s, d, prof[:, 0])), float(np.interp(s, d, prof[:, 1])); w = max(.012, wide(max(y, least))); up = min(1, max(0, (s - .012) / .02)); h = 0
            for c in seams: e = abs(u - c) * w; h += -.0022 * math.exp(-(e / .0030) ** 2) - .0014 * math.exp(-(e / .020) ** 2) + .00045 * math.sin(s * 2 * math.pi / .0085 + c * 9) * math.exp(-(e / .009) ** 2)
            e = abs(s - welt); h += (-.0018 * math.exp(-(e / .0030) ** 2) - .0010 * math.exp(-(e / .016) ** 2) + .0004 * math.sin(u * w * 2 * math.pi / .0085) * math.exp(-(e / .008) ** 2)) + .0009 * math.sin(u * 23 + s * 31) * math.sin(s * 44 - u * 9)
            return (u * w, y - .040 * abs(u) ** 3, z - .010 * u ** 2 - .020 * u ** 6 + h * up)
        us = np.unique(np.concatenate([np.linspace(-1, 1, 97)] + [c + np.array([-.030, -.018, -.010, -.005, -.0025, 0, .0025, .005, .010, .018, .030]) for c in seams])); ss = np.unique(np.concatenate([np.linspace(0, .09, 34), welt + np.array([-.012, -.007, -.004, -.002, 0, .002, .004, .007, .012]), np.linspace(.09, .16, 22), np.linspace(.16, d[-1], 40)]))
        K.loft('vinyl', [[at(u, s) for u in us] for s in ss], sheet=True)
        for off in (-.0062, .0062):                            # two rows of stitches either side of every seam
            runs = [[at(u, welt + off) for u in np.linspace(-.985, .985, 190)]] + [[at(c + off / .40, s) for s in np.arange(welt + .010, min(.46, d[-1] - .10), .0043)] for c in seams]
            for p in runs:
                for a, b in zip(p[::1], p[1::1]):
                    a, e = Vector(a), Vector(b) - Vector(a); K.lathe('webbing', a + Vector((0, 0, .0003)), [(.0003, 0), (.00065, .0005), (.0006, e.length * .62)], 4, e.normalized(), wear=0)
        K.tube('vinyl', [tuple(Vector(at(u, welt)) + Vector((0, 0, .0010))) for u in np.linspace(-.985, .985, 97)], .0015, 6)
        return at

    def canopy(self, K):
        """AIRCRAFT's own glass, with metres on it (across from the crown, aft from the bow) and how far the seal is"""
        G = np.array(self.data['glass']); m, n = G.shape[:2]; arc = np.concatenate([np.zeros((m, 1)), np.cumsum(np.linalg.norm(np.diff(G, axis=1), axis=2), 1)], 1); arc -= arc[:, n // 2:n // 2 + 1]
        aft = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(G[:, n // 2], axis=0), axis=1))]); rim = np.concatenate([G[:, 0], G[:, -1], G[0], G[-1]]); far = np.array([np.linalg.norm(rim - p, axis=1).min() for p in G.reshape(-1, 3)])
        bm = bmesh.new(); lay = bm.loops.layers.uv.new('u'); V = [[bm.verts.new(p) for p in r] for r in G]
        for i in range(m - 1):
            for j in range(n - 1):
                f = bm.faces.new((V[i][j], V[i][j + 1], V[i + 1][j + 1], V[i + 1][j]))
                for l, (a, b) in zip(f.loops, ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))): l[lay].uv = (arc[a, b] + 1, aft[a])
        K.add(bm, 'canopy'); K.clear[-1]['extra'] = [[min(1, d / .6), 0] for d in far]
