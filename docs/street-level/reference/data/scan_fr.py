"""Step 2 of a street pack, France: the national laser scan (IGN LiDAR HD) as two height pictures of half a metre.
  python scan_fr.py <lat> <lon> <half side in m> <out.npz>
Written in the shape scan_us.py writes: every cell of the surface is a point, every cell of the bare ground a ground point. Needs numpy, pyproj."""
import json, math, sys, time, urllib.parse, urllib.request
import numpy as np
from pyproj import Transformer

lat, lon, half, out = float(sys.argv[1]), float(sys.argv[2]), float(sys.argv[3]), sys.argv[4]; STEP = .5; t0 = time.time()
to = Transformer.from_crs(4326, 2154, always_xy=True); cx, cy = to.transform(lon, lat); pad = half+15; n = int(2*pad/STEP); got = 0
def heights(layer):
    """MNS: the surface with houses and trees, MNT: the ground without them. 32-bit floats, first row in the north."""
    global got
    q = dict(SERVICE='WMS', VERSION='1.3.0', REQUEST='GetMap', LAYERS=f'IGNF_LIDAR-HD_{layer}_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93', STYLES='', CRS='EPSG:2154', BBOX=f'{cx-pad},{cy-pad},{cx+pad},{cy+pad}', WIDTH=n, HEIGHT=n, FORMAT='image/x-bil;bits=32')
    raw = urllib.request.urlopen('https://data.geopf.fr/wms-r/wms?'+urllib.parse.urlencode(q), timeout=60).read(); got += len(raw)
    if len(raw) != n*n*4: sys.exit('not a height picture: '+raw[:300].decode('latin1'))
    a = np.frombuffer(raw, '<f4').reshape(n, n).copy(); a[a < -500] = np.nan; return a
top, low = heights('MNS'), heights('MNT')
e, s = np.meshgrid(cx-pad+(np.arange(n)+.5)*STEP, cy+pad-(np.arange(n)+.5)*STEP)
# metres of the street: the national grid is turned a little against north and measured in its own metres
back = Transformer.from_crs(2154, 4326, always_xy=True); lo, la = back.transform(e, s); R = 6378137.; k = 1/math.cos(math.radians(lat)); my = lambda v: np.arcsinh(np.tan(np.radians(v)))*R
x, y = (np.radians(lo)-math.radians(lon))*R/k, (my(la)-my(np.float64(lat)))/k; m = (abs(x) < half) & (abs(y) < half)
def points(h, kind): q = m & ~np.isnan(h); return np.c_[x[q], y[q], h[q]], np.full(q.sum(), kind)
a, ka = points(top, 1); b, kb = points(low, 2); P, kind = np.concatenate([a, b]), np.concatenate([ka, kb])
np.savez_compressed(out, points=P.astype(np.float32), kind=kind.astype(np.uint8), nth=np.ones(len(P), np.uint8), half=half)
print(json.dumps(dict(scan='IGN LiDAR HD', megabytes=round(got/1e6, 2), seconds=round(time.time()-t0, 1), points=len(P), per_m2=round(len(a)/(2*half)**2, 1), ground_points=len(b), building_points=0), indent=1))
