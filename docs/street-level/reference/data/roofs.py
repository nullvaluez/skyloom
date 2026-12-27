"""Step 4 of a street pack: the measured faces of each roof closed to one roof without gaps, with straight edges.
  python roofs.py <street.json> <scan.npz> <roofs.json>
1 straighten: faces turn to the nearest wall direction within 6 degrees, pitches that differ by less than 1.5 degrees become one; undone where the scan disagrees.
2 draw every line on which an edge can lie: where two faces meet, where a face ends, the walls of the outline carried on inside.
3 these lines cut the outline into pieces; each piece takes the face its scan points lie on, with a price for each metre of edge and more for a step.
Writes for each house pieces {face: [a, b, c], ring, holes}, z = a x + b y + c above the house's ground. Needs numpy, scipy, shapely 2.1."""
import json, math, sys, time
import numpy as np, shapely
from scipy.interpolate import LinearNDInterpolator, NearestNDInterpolator
from shapely.geometry import LineString, Polygon
from shapely.ops import polygonize, unary_union

d, Z = json.load(open(sys.argv[1])), np.load(sys.argv[2]); P, kind = Z['points'].astype(float), Z['kind']; low = kind == 2; P = P[~low]; base = d['sea_level']; t0 = time.time()
EDGE, STEP, NEAR = .35, 1.1, .35   # price of a metre of edge, of a metre of step a metre high; lines closer than this (m) are one

def straight(F, p, r):
    """Direction of the outline (mod 90 degrees), and the faces turned to it."""
    e = np.roll(r, -1, 0)-r; L, t = np.hypot(*e.T), np.arctan2(e[:, 1], e[:, 0]); main = math.atan2((L*np.sin(4*t)).sum(), (L*np.cos(4*t)).sum())/4
    F = np.array([[f['a'], f['b'], f['c']] for f in F]); res = abs(p[:, :2]@F[:, :2].T+F[:, 2]-p[:, 2:3]); own = res.argmin(1); own[res.min(1) > .25] = -1
    wall = t[L > 2]; s, az, n = np.hypot(F[:, 0], F[:, 1]), np.arctan2(F[:, 1], F[:, 0]), np.array([(own == k).sum() for k in range(len(F))])+1; pit = np.degrees(np.arctan(s)); one = pit.copy()
    for _ in range(4): one = np.array([np.average(pit, weights=n*(abs(pit-q) < 1.5)+1e-9) if q > 5 else q for q in one])
    G = F.copy()
    for k in range(len(F)):
        if pit[k] < 5: continue
        q = (az[k]-(wall if len(wall) else np.array([main]))+math.pi/4) % (math.pi/2)-math.pi/4; q = q[abs(q).argmin()]; turn = az[k]-q if abs(math.degrees(q)) < 6 else az[k]; a = math.tan(math.radians(one[k])); g = np.array([a*math.cos(turn), a*math.sin(turn)]); m = own == k
        if m.sum() < 8: continue
        c = np.median(p[m, 2]-p[m, :2]@g)
        if (abs(p[m, :2]@g+c-p[m, 2]) < .15).mean() > (res[m, k] < .15).mean()-.06: G[k] = [*g, c]
    return main, G, own

def lines(F, p, own, r, main, mid):
    """Every line on which an edge can lie, as (nx, ny, d) with nx x + ny y = d, the sure ones first."""
    out = []
    def add(nx, ny, w):
        L = math.hypot(nx, ny)
        if L < 1e-6: return
        nx, ny, w = nx/L, ny/L, w/L
        if ny < -1e-9 or (abs(ny) <= 1e-9 and nx < 0): nx, ny, w = -nx, -ny, -w
        for a, b, c in out:
            if abs(a*ny-b*nx) < .06 and abs((a*mid[0]+b*mid[1]-c)-(nx*mid[0]+ny*mid[1]-w)*(1 if a*nx+b*ny > 0 else -1)) < NEAR: return
        out.append((nx, ny, w))
    hull = [p[own == k, :2] for k in range(len(F))]
    for i in range(len(F)):
        for j in range(i):
            n = F[i]-F[j]; L = math.hypot(n[0], n[1])
            if L < .08 or not len(hull[i]) or not len(hull[j]): continue
            if min(abs(hull[i]@n[:2]+n[2]).min(), 9e9)/L < 1.2 and abs(hull[j]@n[:2]+n[2]).min()/L < 1.2: add(n[0], n[1], -n[2])
    for a, b in zip(r, np.roll(r, -1, 0)):
        if math.hypot(*(b-a)) > 1: n = np.array([a[1]-b[1], b[0]-a[0]]); add(*n, n@a)
    for q in hull:
        if len(q) < 6: continue
        for t in (main, main+math.pi/2):
            n = np.array([math.cos(t), math.sin(t)]); u = q@n; lo, hi = np.percentile(u, [1.5, 98.5]); add(*n, lo-.2); add(*n, hi+.2)
    return out

def close(h):
    r = np.array(h['ring']); w = shapely.contains_xy(Polygon(r).buffer(.05), P[:, 0], P[:, 1]); p = P[w]-[0, 0, base+h['ground']]; p = p[p[:, 2] > 1.8]
    if len(p) < 30 or not h.get('faces'): return None
    main, F, own = straight(h['faces'], p, r); mid = r.mean(0); body = Polygon(r); R = np.ptp(r, axis=0).max()*2+5
    cuts = [LineString([(a*c-b*0+(-b)*s*R+(mid[0]-(a*mid[0]+b*mid[1])*a), b*c+a*s*R+(mid[1]-(a*mid[0]+b*mid[1])*b)) for s in (-1, 1)]) for a, b, c in lines(F, p, own, r, main, mid)]
    cells = [c for c in polygonize(unary_union([body.exterior]+[body.intersection(c) for c in cuts])) if body.covers(c.representative_point()) and c.area > 1e-4]; K = len(F); D = np.zeros((len(cells), K)); at = lambda k, x, y: F[k, 0]*x+F[k, 1]*y+F[k, 2]
    miss = np.stack([abs(at(k, p[:, 0], p[:, 1])-p[:, 2]) for k in range(K)], 1); rho = np.minimum(miss, .5)/.12+.15*np.minimum(miss, 8)/.12; home = np.full(len(p), -1)
    for i, c in enumerate(cells): m = shapely.contains_xy(c, p[:, 0], p[:, 1]); home[m] = i; D[i] = rho[m].sum(0)
    top = np.percentile(p[:, 2], 99.5)+.4   # nothing is higher than what the laser saw: a face carried on past its ridge would stick up like a fin
    for i, c in enumerate(cells): q = np.array(c.exterior.coords); D[i] += 40*c.area*np.array([at(k, q[:, 0], q[:, 1]).max() > top for k in range(K)])
    edges = {}
    for i, c in enumerate(cells):
        q = np.round(np.array(c.exterior.coords), 4)
        for a, b in zip(q[:-1], q[1:]): edges.setdefault(tuple(sorted((tuple(a), tuple(b)))), []).append(i)
    pair = [(v[0], v[1], e) for e, v in edges.items() if len(v) == 2]; nb = [[] for _ in cells]
    for i, j, (a, b) in pair:
        L = math.dist(a, b); z = np.array([[at(k, *a), at(k, *b), (at(k, *a)+at(k, *b))/2] for k in range(K)]); V = L*(EDGE+STEP*np.minimum(abs(z[:, None]-z[None]).mean(2), 1.5)); np.fill_diagonal(V, 0); nb[i].append((j, V)); nb[j].append((i, V))
    lab = D.argmin(1); empty = D.sum(1) == 0; lab[empty] = -1
    while (lab < 0).any():   # pieces without a point start as their neighbour
        for i in np.where(lab < 0)[0]:
            q = [lab[j] for j, _ in nb[i] if lab[j] >= 0]
            if q: lab[i] = q[0]
        if all(lab[j] < 0 for i in np.where(lab < 0)[0] for j, _ in nb[i]): lab[lab < 0] = 0
    def price(i, k): return D[i, k]+sum(V[k, lab[j]] for j, V in nb[i])
    for _ in range(30):
        old = lab.copy()
        for i in range(len(cells)): lab[i] = min(range(K), key=lambda k: price(i, k))
        seen = np.zeros(len(cells), bool)   # whole patches change together: one piece alone cannot leave a wrong patch
        for i in range(len(cells)):
            if seen[i]: continue
            patch, stack = {i}, [i]
            while stack:
                for j, _ in nb[stack.pop()]:
                    if lab[j] == lab[i] and j not in patch: patch.add(j); stack.append(j)
            seen[list(patch)] = True; near = {lab[j] for a in patch for j, _ in nb[a] if j not in patch}
            total = lambda k: sum(D[a, k] for a in patch)+sum(V[k, lab[j]] for a in patch for j, V in nb[a] if j not in patch)
            best = min(near | {lab[i]}, key=total)
            if near and (sum(cells[a].area for a in patch) < 1.5 or unary_union([cells[a] for a in patch]).buffer(-.3).is_empty): best = min(near, key=total)   # a scrap, or a strip narrower than 0.6 m: no roofer builds that
            lab[list(patch)] = best
        if (lab == old).all(): break
    parts = []
    for k in set(lab.tolist()):
        u = unary_union([cells[i].buffer(1e-4, join_style='mitre') for i in range(len(cells)) if lab[i] == k])
        for g in shapely.get_parts(shapely.make_valid(u.simplify(.02))):
            if g.geom_type != 'Polygon' or g.area < .05: continue
            parts.append(dict(face=[round(float(v), 4) for v in F[k]], ring=np.round(g.exterior.coords[:-1], 3).tolist(), holes=[np.round(q.coords[:-1], 3).tolist() for q in g.interiors]))
    ok = home >= 0; got = miss[np.where(ok)[0], lab[home[ok]]]; corner = np.concatenate([at(lab[i], *np.array(c.exterior.coords).T) for i, c in enumerate(cells)]); jump = [(math.dist(a, b), abs((at(lab[i], *a)+at(lab[i], *b)-at(lab[j], *a)-at(lab[j], *b))/2)) for i, j, (a, b) in pair if lab[i] != lab[j]]
    return parts, dict(right=(got < .15).mean(), best=(miss.min(1) < .15).mean(), ridge=float(corner.max())-float(np.percentile(p[:, 2], 99.5)), parts=len(parts), corners=sum(len(q['ring']) for q in parts), meet=sum(L for L, j in jump if j < .3), step=sum(L for L, j in jump if j >= .3), cells=len(cells), area=sum(Polygon(q['ring'], q['holes']).area for q in parts)/body.area)

out, R = [], []
for h in d['houses']:
    c = close(h) if h['area'] >= 60 else None
    out.append(dict(id=h['id'], ground=h['ground'], pieces=c[0] if c else None))
    if c: R.append(c[1])
q = lambda k: [round(float(a), 2) for a in np.percentile([e[k] for e in R], [10, 50, 90])]
print(json.dumps(dict(houses=len(R), seconds=round(time.time()-t0, 1), points_within_15cm=q('right'), the_best_any_face_could_do=q('best'), top_against_scan_m=q('ridge'), pieces=q('parts'), corners=q('corners'), ridge_hip_valley_m=q('meet'), step_m=q('step'), cells=q('cells'), area_covered=q('area')), indent=1))
json.dump(out, open(sys.argv[3], 'w'), separators=(',', ':'))
