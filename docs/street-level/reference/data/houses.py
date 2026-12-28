"""Step 3 of a street pack: what stands on the square, measured. Joins the map (street-map.mjs) with the scan (scan_us.py, scan_fr.py).
  python houses.py <map.json> <scan.npz> <street.json>
Metres of the street: x east, y north, z above the lowest ground of the square. Needs numpy, scipy."""
import json, math, re, sys, time
import numpy as np
from scipy import ndimage
from scipy.interpolate import LinearNDInterpolator, NearestNDInterpolator
from scipy.spatial import ConvexHull

t0 = time.time(); town, Z, out = json.load(open(sys.argv[1])), np.load(sys.argv[2]), sys.argv[3]; half = float(Z['half']); P, kind = Z['points'].astype(float), Z['kind']; rng = np.random.default_rng(1)
low = kind == 2; g = P[low]; ground = LinearNDInterpolator(g[:, :2], g[:, 2]); far = NearestNDInterpolator(g[:, :2], g[:, 2])
def gz(x, y): v = np.atleast_1d(ground(x, y)); m = np.isnan(v); v[m] = far(np.atleast_1d(x)[m], np.atleast_1d(y)[m]); return v
base = float(np.percentile(g[:, 2], .1)); x, y, z = P[~low].T; h = z-gz(x, y)

def inside(ring, px, py):
    a = np.asarray(ring); odd = np.zeros(len(px), bool)
    for p, q in zip(a, np.roll(a, 1, 0)):
        if p[1] != q[1]: odd ^= ((p[1] > py) != (q[1] > py)) & (px < (q[0]-p[0])*(py-p[1])/(q[1]-p[1])+p[0])
    return odd
area = lambda r: .5*float(np.sum(r[:, 0]*np.roll(r[:, 1], -1)-r[:, 1]*np.roll(r[:, 0], -1)))
clean = lambda r: np.asarray(r[:-1] if r[0] == r[-1] else r, float)

def snapped(ring):
    """Outlines drawn from photographs lie up to a few metres beside the house. The shift (m) that puts most roof and least ground inside."""
    c, r = ring.mean(0), np.ptp(ring, axis=0).max()/2+4; near = (abs(x-c[0]) < r) & (abs(y-c[1]) < r); X, Y, up = x[near], y[near], np.where(h[near] > 2, 1., -1.); best = (-1e9, 0., 0.)
    for step, reach, around in ((.75, 3, (0, 0)), (.25, .5, None)):
        o = around or best[1:]
        for dx in np.arange(-reach, reach+.01, step):
            for dy in np.arange(-reach, reach+.01, step): s = up[inside(ring+[o[0]+dx, o[1]+dy], X, Y)].sum()-.02*len(X)*math.hypot(o[0]+dx, o[1]+dy)/3; best = max(best, (s, o[0]+dx, o[1]+dy))
    return np.array(best[1:])

def planes(p):
    """The flat faces of a roof: p is n x 3 with z over the ground. RANSAC, 250 tries a face, 12 cm."""
    left, found = np.ones(len(p), bool), []
    while len(found) < 8:
        q = p[left]
        if len(q) < max(12, .05*len(p)): break
        i = np.stack([rng.permutation(len(q))[:3] for _ in range(250)]); a, b, c = q[i[:, 0]], q[i[:, 1]], q[i[:, 2]]; n = np.cross(b-a, c-a); ok = (abs(n[:, 2]) > 1.5) & (np.hypot(n[:, 0], n[:, 1]) < 1.6*abs(n[:, 2]))
        if not ok.any(): break
        n, a = n[ok], a[ok]; A, B = -n[:, 0]/n[:, 2], -n[:, 1]/n[:, 2]; C = a[:, 2]-A*a[:, 0]-B*a[:, 1]; off = abs(q[:, 0:1]*A+q[:, 1:2]*B+C-q[:, 2:3]) < .12; j = off.sum(0).argmax()
        if off[:, j].sum() < max(12, .05*len(p)): break
        s = q[off[:, j]]; co = np.linalg.lstsq(np.c_[s[:, :2], np.ones(len(s))], s[:, 2], rcond=None)[0]; w = np.where(left)[0][abs(q[:, :2]@co[:2]+co[2]-q[:, 2]) < .15]; left[w] = False; s = p[w]
        try: hull = s[ConvexHull(s[:, :2]).vertices, :2]
        except Exception: continue
        found.append(dict(a=round(float(co[0]), 4), b=round(float(co[1]), 4), c=round(float(co[2]), 3), pitch=round(math.degrees(math.atan(math.hypot(*co[:2]))), 1), faces=round(math.degrees(math.atan2(-co[0], -co[1])) % 360), share=round(len(w)/len(p), 3), hull=np.round(hull, 2).tolist()))
    return found, 1-left.mean()

plain = lambda s: re.sub(r'\b(ROAD|STREET|DRIVE|COURT|LANE|PLACE|AVENUE|CIRCLE|BOULEVARD|RUE|RD|ST|DR|CT|LN|PL|AVE|CIR|BLVD)\b', '', re.sub(r'[^A-Z0-9 ]', '', re.sub(r'[-\u2019\']', ' ', s or '').upper().translate(str.maketrans('ÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ', 'AAAEEEEIIOOUUUC')))).split()
def way(at, line):
    """Nearest point of a line, and how far."""
    a = np.asarray(line, float); p, q = a[:-1], a[1:]; d = q-p; t = np.clip(((at-p)*d).sum(1)/np.maximum((d*d).sum(1), 1e-9), 0, 1); c = p+d*t[:, None]; r = np.hypot(*(c-at).T); i = r.argmin(); return c[i], float(r[i])

houses, roof = [], np.zeros(len(x), bool)
for b in town['buildings']:
    ring = clean(b['ring'])
    if abs(ring).max() > half or abs(area(ring)) < 12: continue
    if area(ring) < 0: ring = ring[::-1]
    move = snapped(ring); ring = ring+move; near = (x > ring[:, 0].min()-.6) & (x < ring[:, 0].max()+.6) & (y > ring[:, 1].min()-.6) & (y < ring[:, 1].max()+.6); w = np.where(near)[0]; w = w[inside(ring, x[w], y[w])]; roof[w] = True; w = w[h[w] > 1.8]
    e = dict(id=b['id'], ring=np.round(ring, 2).tolist(), moved=[round(float(v), 2) for v in move], area=round(abs(area(ring)), 1), ground=round(float(np.median(gz(ring[:, 0], ring[:, 1])))-base, 2), slope=round(float(np.ptp(gz(ring[:, 0], ring[:, 1]))), 2), points=len(w), height_on_map=b['height'])
    if len(w) >= 30:
        top = z[w]-base-e['ground']   # over ONE height, the house's ground: over the ground under each point a flat roof on a slope comes out bent
        faces, known = planes(np.c_[x[w], y[w], top]); e |= dict(ridge=round(float(np.percentile(top, 98)), 2), eave=round(float(np.percentile(top, 6)), 2), faces=faces, known=round(float(known), 2))
    houses.append(e)

# numbers: inside the outline, or beside it when only one house is near (an entrance on the wall)
rings, free = [np.array(q['ring']) for q in houses], []
def gap(at, r): return 0. if inside(r, np.array([at[0]]), np.array([at[1]]))[0] else way(np.array(at), np.r_[r, r[:1]])[1]
for a in town['addresses']:
    if max(map(abs, a['at'])) > half: continue
    d = sorted((gap(np.array(a['at']), r), i) for i, r in enumerate(rings)); one = len(d) and (d[0][0] < 1.5 or (d[0][0] < 8 and (len(d) < 2 or d[1][0] > 2*d[0][0])))
    if not one: free.append(a); continue
    houses[d[0][1]].setdefault('numbers', []).append({q: a[q] for q in ('number', 'street', 'unit', 'at') if a.get(q)})
# the front: the wall that looks at the street the address names; else at the nearest one people live on
roads = [r for r in town['roads'] if (r['name'] or r['kind'] not in ('footway', 'path', 'steps', 'cycleway', 'track', 'unknown')) and len(r['line']) > 1]  # in an old town a named footway is a street
for e, r in zip(houses, rings):
    if not e.get('numbers') and e['area'] < 60: continue
    c = r.mean(0); want = plain(e['numbers'][0].get('street')) if e.get('numbers') else None; named = [q for q in roads if want and plain(q['name']) == want]; pick = min(((way(c, q['line']), q) for q in (named or roads)), key=lambda v: v[0][1], default=None)
    if not pick or pick[0][1] > 90: continue
    (at, dist), road = pick; to = (at-c)/max(dist, .1); a, b = r, np.roll(r, -1, 0); n = np.c_[(b-a)[:, 1], -(b-a)[:, 0]]; L = np.hypot(*n.T); n = n/np.maximum(L, 1e-9)[:, None]; look = n@to; m = (a+b)/2; score = np.where((look > .5) & (L > 1.2), (m-c)@to+.25*np.minimum(L, 8), -1e9)
    door = np.array(e['numbers'][0]['at']) if e.get('numbers') else None; by = np.array([way(door, [p, q])[1] for p, q in zip(a, b)]) if door is not None else np.full(len(a), 99.)
    if by.min() < 1.5: score = np.where((by < 1.5) & (L > 1.2), 1e3-by*100+look*50, score)  # the point stands at an entrance: that wall is the front
    i = int(score.argmax())
    if score[i] > -1e8: e['front'] = dict(wall=i, turn=round(math.degrees(math.atan2(n[i, 0], n[i, 1])) % 360, 1), length=round(float(L[i]), 2), to_road=round(way(m[i], road['line'])[1], 1), street=road['name'], by='entrance' if by.min() < 1.5 else 'name' if named else 'nearest')

# trees: tops of what is high and no house
cell = .5; n = int(2*half/cell); H = np.zeros((n, n)); o = (~roof) & (h > 2) & (h < 45); np.maximum.at(H, (np.clip(((y[o]+half)/cell).astype(int), 0, n-1), np.clip(((x[o]+half)/cell).astype(int), 0, n-1)), h[o]); S = ndimage.gaussian_filter(ndimage.maximum_filter(H, 3), 2.); top = (S == ndimage.maximum_filter(S, 13)) & (S > 3); trees = []
marks, m = ndimage.label(top); basin = ndimage.watershed_ift((255-np.clip(S*8, 0, 255)).astype(np.uint8), marks.astype(np.int32)); basin[S < 2] = 0
for i, (r, c) in enumerate(ndimage.center_of_mass(top, marks, range(1, m+1)), 1): size = (basin == i).sum()*cell*cell; trees.append(dict(at=[round((c+.5)*cell-half, 1), round((r+.5)*cell-half, 1)], h=round(float(H[max(0, int(r)-1):int(r)+2, max(0, int(c)-1):int(c)+2].max()), 1), r=round(math.sqrt(size/math.pi), 1)))
xs = np.arange(-half, half+.01, 2.); G = gz(*(v.ravel() for v in np.meshgrid(xs, xs)))-base
json.dump(dict(made=town['made'], sea_level=round(base, 2), houses=houses, trees=trees, roads=town['roads'], numbers_without_house=free, ground=dict(step=2, n=len(xs), cm=np.round(G*100).astype(int).tolist())), open(out, 'w'))
big = [q for q in houses if q['area'] >= 60]; ok = [q for q in big if q.get('faces')]; med = lambda v: round(float(np.median(v)), 2) if len(v) else None
print(json.dumps(dict(seconds=round(time.time()-t0, 1), kB=round(len(json.dumps(houses))/1e3), buildings=len(houses), house_sized=len(big), with_roof=len(ok), with_number=sum('numbers' in q for q in big), numbers_without_house=len(free), with_front=sum('front' in q for q in big), front_known_by={w: sum(q.get('front', {}).get('by') == w for q in big) for w in ('entrance', 'name', 'nearest')}, outline_moved_m=med([math.hypot(*q['moved']) for q in ok]), ridge_m=med([q['ridge'] for q in ok]), eave_m=med([q['eave'] for q in ok]), pitch_deg=med([max(q['faces'], key=lambda f: f['share'])['pitch'] for q in ok]), faces=med([len(q['faces']) for q in ok]), roof_points_on_faces=med([q['known'] for q in ok]), front_to_road_m=med([q['front']['to_road'] for q in big if 'front' in q]), trees=len(trees), ground_from_to_m=[round(float(G.min()), 1), round(float(G.max()), 1)]), indent=1))
