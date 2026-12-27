"""Step 2 of a street pack, United States: the points of one square of the public USGS laser scans.
  python scan_us.py <lat> <lon> <half side in m> <out.npz> [scan name]
Without a name the newest scan that covers the place is taken. x, y: metres of the street east and north of the middle, z: metres above sea level as the scan has it.
Needs numpy, laspy, lazrs."""
import concurrent.futures as cf, io, json, math, os, re, sys, time, urllib.request
import laspy, numpy as np

lat, lon, half, out = float(sys.argv[1]), float(sys.argv[2]), float(sys.argv[3]), sys.argv[4]
R = 6378137.; k = 1/math.cos(math.radians(lat)); X0, Y0 = math.radians(lon)*R, math.asinh(math.tan(math.radians(lat)))*R; H = half*k; box = (X0-H, Y0-H, X0+H, Y0+H)

def get(url, tries=4):
    for i in range(tries):
        try:
            with urllib.request.urlopen(url, timeout=60) as r: return r.read()
        except OSError:
            if i == tries-1: raise
            time.sleep(1+i)

def within(x, y, ring):
    odd = False
    for (ax, ay), (bx, by) in zip(ring, ring[1:]):
        if (ay > y) != (by > y) and x < (bx-ax)*(y-ay)/(by-ay)+ax: odd = not odd
    return odd

def scans_at(lat, lon, cache='scans.geojson'):
    """Names of the scans whose outline holds the place, newest first. The list weighs 9 MB and is kept."""
    if not os.path.exists(cache): open(cache, 'wb').write(get('https://raw.githubusercontent.com/hobuinc/usgs-lidar/master/boundaries/resources.geojson'))   # the same list as usgs.entwine.io, which turns Python away
    names = []
    for f in json.load(open(cache))['features']:
        g = f['geometry']; polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
        if any(within(lon, lat, [q[:2] for q in p[0]]) for p in polys): names.append(f['properties']['name'])
    def year(n):  # 'OH_Delaware_2018_LAS_2019': flown 2018, published 2019; 'OH_StatewideP3_5_B21': ordered 2021
        flown = [int(y) for y in re.findall(r'(?<!\d)((?:19|20)\d\d)(?!\d)', re.sub(r'LAS_(19|20)\d\d', '', n))]; short = re.search(r'_[A-Z](\d\d)$', n)
        return max(flown + ([2000+int(short[1])] if short else []) or [0])
    return sorted(names, key=year, reverse=True)

def read(name):
    base = f'https://s3-us-west-2.amazonaws.com/usgs-lidar-public/{name}/'
    ept = json.loads(get(base+'ept.json')); B = ept['bounds']; size = B[3]-B[0]
    # the octree: a node 'd-x-y-z' is the cube of side size/2^d at x, y, z; -1 in a page: that part has a page of its own
    pages, stack, nodes = json.loads(get(base+'ept-hierarchy/0-0-0-0.json')), ['0-0-0-0'], []
    while stack:
        key = stack.pop(); d, x, y, z = map(int, key.split('-')); s = size/2**d; x0, y0 = B[0]+x*s, B[1]+y*s
        if key not in pages or not (x0 < box[2] and x0+s > box[0] and y0 < box[3] and y0+s > box[1]): continue
        if pages[key] == -1: pages.update(json.loads(get(base+f'ept-hierarchy/{key}.json')))
        if pages.get(key, 0) > 0: nodes.append(key)
        stack += [f'{d+1}-{2*x+(i & 1)}-{2*y+(i >> 1 & 1)}-{2*z+(i >> 2 & 1)}' for i in range(8)]
    def load(key):
        raw = get(base+f'ept-data/{key}.laz'); q = laspy.read(io.BytesIO(raw)); x, y = np.asarray(q.x), np.asarray(q.y); m = (x > box[0]) & (x < box[2]) & (y > box[1]) & (y < box[3])
        return len(raw), np.c_[(x[m]-X0)/k, (y[m]-Y0)/k, np.asarray(q.z)[m]], np.asarray(q.classification)[m], np.asarray(q.return_number)[m]
    with cf.ThreadPoolExecutor(12) as pool: parts = list(pool.map(load, nodes))
    P, kind, nth = (np.concatenate([p[i] for p in parts]) for i in (1, 2, 3)); good = (kind != 7) & (kind != 18)  # noise
    return P[good], kind[good], nth[good], sum(p[0] for p in parts)

t0 = time.time(); found = [sys.argv[5]] if len(sys.argv) > 5 else scans_at(lat, lon); empty = []
for name in found:  # the outlines are coarse: a scan can hold a place on the list and have no point there
    P, kind, nth, size = read(name)
    if len(P) > (2*half)**2: break
    empty.append(name)
else: sys.exit(f'no public scan has points here (listed: {found})')
np.savez_compressed(out, points=P.astype(np.float32), kind=kind.astype(np.uint8), nth=nth.astype(np.uint8), half=half)
print(json.dumps(dict(scan=name, listed_but_empty=empty, megabytes=round(size/1e6, 1), seconds=round(time.time()-t0, 1), points=len(P), per_m2=round(len(P)/(2*half)**2, 1), ground_points=int((kind == 2).sum()), building_points=int((kind == 6).sum())), indent=1))
