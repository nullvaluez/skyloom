"""Makes roof-scans.json.gz: laser scans nobody has flown, for scripts/finish/verify-roof-scan.mjs. Points out of a dice, packed by laspy 2.7 with lazrs 0.8, who also
say what is in them: the check holds our own reader (lib/fly/finish/numbers/laser/laz.js) against their count and their SHA-256 of every byte of every point.
  uv venv v && uv pip install --python v "laspy[lazrs]" && v/Scripts/python -I roof-scans.py roof-scans.json.gz
files: every kind of point the open store may hold, with every case its clock, colours and steps know, in short chunks; one long chunk so dull that its models count over, one with an angle of its own for either way of the mirror.
shelf: two surveys of a town in the middle of the Atlantic, laid out like the open store. The new one ends in the middle of a house, the old one has all of the town."""
import base64, gzip, hashlib, io, json, math, struct, sys
import laspy, lazrs, numpy as np
import laspy._compression.lazrsbackend as backend

dice = np.random.default_rng(20261227)

class Short:  # the packer of laspy, with chunks of our own length
    long = 50000
    def __new__(cls, record): return lazrs.LazVlr(record)
    @staticmethod
    def new_for_compression(form, extra):
        r = bytearray(lazrs.LazVlr.new_for_compression(form, extra).record_data()); struct.pack_into('<I', r, 12, Short.long); return lazrs.LazVlr(bytes(r))
backend.lazrs = type('lazrs', (), {**{k: getattr(lazrs, k) for k in dir(lazrs) if not k.startswith('__')}, 'LazVlr': Short})

def pack(points, form, extra=(), chunk=50000, scale=.01, offset=(0, 0, 0)):
    """points: columns by the names of LAS, X Y Z as whole numbers. Returns the file and what laspy reads out of it again."""
    h = laspy.LasHeader(version='1.2', point_format=form); h.scales = [scale] * 3; h.offsets = list(offset)
    h.vlrs.append(laspy.VLR(user_id='LASF_Projection', record_id=34735, description='invented', record_data=b'\x01\x00' * 8))
    for name, kind in extra: h.add_extra_dim(laspy.ExtraBytesParams(name=name, type=kind))
    las = laspy.LasData(h)
    n = len(points['X']); las.points = laspy.ScaleAwarePointRecord.zeros(n, header=h)
    for k, v in points.items(): las.points.array[k] = v
    Short.long = chunk; f = io.BytesIO(); las.write(f, do_compress=True, laz_backend=laspy.LazBackend.Lazrs); data = f.getvalue()
    back = laspy.read(io.BytesIO(data)).points.array.tobytes(); assert back == las.points.array.tobytes()
    return data, back

def wild(n, form, extra, calm):
    """Every column, each keeping its value with the chance `calm`; steps from none to the whole range."""
    def some(what, first=0):
        v, out = first, []
        for new, w in zip(dice.random(n) > calm, what): v = w if new else v; out.append(int(v))
        return out
    sizes = np.where(dice.random((n, 3)) < .06, 2. ** dice.uniform(8, 31.9, (n, 3)), 2. ** dice.uniform(0, 8, (n, 3))); steps = (sizes * dice.choice([-1, 0, 1], (n, 3), p=[.45, .1, .45])).astype(np.int64); steps[n // 2] = -2 ** 31
    xyz = (np.cumsum(steps, 0) + 2 ** 31) % 2 ** 32 - 2 ** 31
    p = dict(X=xyz[:, 0], Y=xyz[:, 1], Z=xyz[:, 2], intensity=some(dice.integers(0, 65536, n)), bit_fields=some(dice.integers(0, 256, n)), raw_classification=some(dice.integers(0, 256, n)), scan_angle_rank=some(dice.integers(-128, 128, n)), user_data=some(dice.integers(0, 256, n)), point_source_id=some(dice.integers(0, 65536, n)))
    if form in (1, 3):  # up to six flights in turn, for the reader remembers four; whole numbers, for the packer sees only the bits of a time
        at = [int(0x41A8000000000000) + int(v) for v in dice.integers(0, 2 ** 44, 6)]; usual = [int(v) for v in dice.integers(30, 9000, 6)]; f, out = 0, []
        for _ in range(n):
            if dice.random() < .1: f = int(dice.integers(0, 6 if dice.random() < .3 else 3))
            u = usual[f]; s = dice.random(); times = 0 if s < .1 else 1 if s < .5 else int(dice.integers(2, 10)) if s < .6 else int(dice.integers(10, 500)) if s < .68 else int(dice.integers(500, 4000)) if s < .78 else -int(dice.integers(1, 10)) if s < .85 else -int(dice.integers(10, 900)) if s < .93 else None
            at[f] += int(dice.integers(1, max(2, u // 3))) if times is None else u * times + (int(dice.integers(-3, 4)) if times else 0); out.append(at[f])
        p['gps_time'] = np.array(out, np.int64).view(np.float64)
    if form in (2, 3):
        grey = dice.random(n) < .3; c = np.array([some(dice.integers(0, 65536, n)) for _ in range(3)]); c[1][grey] = c[0][grey]; c[2][grey] = c[0][grey]; low = dice.random(n) < .3; c[:, low] &= 255
        p.update(red=c[0], green=c[1], blue=c[2])
    for name, kind in extra: p[name] = np.array(some(dice.integers(0, 256 if kind == 'uint8' else 2 ** 31, n)))
    return p

files = {}
def add(name, points, form, extra=(), chunk=50000):
    data, back = pack(points, form, extra, chunk); files[name] = dict(n=len(points['X']), long=len(back) // len(points['X']), sha=hashlib.sha256(back).hexdigest(), laz=base64.b64encode(data).decode())
E = [('ClassFlags', 'uint8'), ('OriginId', 'uint32')]
for name, n, form, extra, chunk, calm in [('plain', 260, 0, E[1:], 100, .7), ('clock', 900, 1, E, 400, .8), ('colour', 260, 2, [], 130, .6), ('both', 700, 3, E[:1], 350, .8), ('last alone', 101, 1, E, 100, .8), ('one', 1, 1, E, 100, .8)]: add(name, wild(n, form, extra, calm), form, extra, chunk)
n = 2400; g = dice.integers(0, 3, (4, n)); add('few kinds', dict(X=np.cumsum(g[0]), Y=np.cumsum(g[1]), Z=g[2], intensity=np.full(n, 7), bit_fields=np.array([9, 17, 18])[g[0]], raw_classification=np.array([1, 2, 5])[g[3]], scan_angle_rank=np.zeros(n, int), user_data=g[1], point_source_id=np.ones(n, int)), 0, [], 1200)  # each value often enough for its own model to learn, in two chunks
n = 42000; i = np.arange(n); add('dull', dict(X=i * 7, Y=i * 3 % 1000, Z=i // 1000, intensity=9 + (i % 5000 == 0), bit_fields=i * 0 + 9, raw_classification=i * 0 + 2, scan_angle_rank=i * 0, user_data=i * 0, point_source_id=i * 0 + 1, gps_time=(0x41A8000000000000 + i * 64).view(np.float64)), 1)

# ---- the town: 40 degrees north, 30 west, where nobody lives. Map metres as in EPSG:3857; heights in metres
R = 6378137; LAT, LON = math.radians(40), math.radians(-30); X0, Y0 = round(LON * R), round(math.log(math.tan(math.pi / 4 + LAT / 2)) * R); K = 1 / math.cos(LAT); LAND = 100.
houses = [dict(x=-158. + 50 * j, y=[-26., 24.][j % 2], w=[14., 11., 17.][j % 3], d=[9., 8., 10.][j % 3], turn=[0., .3, 1.2][j % 3], eave=[3., 5.6, 6.2][j % 3], ridge=[5.2, 8.1, 9.4][j % 3]) for j in range(7)]  # x y: true metres east and north of the middle; w along the ridge, turned against the clock
def land(x, y): return LAND + .02 * x + .05 * y
def heights(x, y):
    z = land(x, y); roof = np.zeros(len(x), bool)
    for h in houses:
        c, s = math.cos(h['turn']), math.sin(h['turn']); u, v = (x - h['x']) * c + (y - h['y']) * s, -(x - h['x']) * s + (y - h['y']) * c; on = (abs(u) < h['w'] / 2) & (abs(v) < h['d'] / 2)
        z = np.where(on, land(h['x'], h['y']) + h['ridge'] - (h['ridge'] - h['eave']) * abs(v) / (h['d'] / 2), z); roof |= on
    return z, roof
shelf = {}
def survey(name, side, span, many, levels, most, seed, west=None):
    """many: points a true m2 near a house, times 60,000; levels: which share of the points each depth has; most: after so many depths the index goes on in a page of its own; west: nothing beyond."""
    g = np.random.default_rng(seed); x, y = g.uniform(-200, 200, many), g.uniform(-75, 75, many); near = np.zeros(many, bool)
    for h in houses: near |= (abs(x - h['x']) < 14) & (abs(y - h['y']) < 14)
    keep = near | (g.random(many) < 400 / many); keep &= x < west if west is not None else True; x, y = x[keep], y[keep]; z, roof = heights(x, y); z = z + g.normal(0, .03, len(z)); d = g.choice(len(levels), len(x), p=levels)
    kind = np.where(roof, 1, 2); odd = g.random(len(x)); kind = np.select([odd < .015, odd < .03, odd < .045, odd < .06, odd < .09, odd < .12], [7, 7 + 32, 18, 18 + 32, kind + 128, kind + 64], kind); z = np.where(odd < .09, z + g.uniform(20, 60, len(z)), z)  # birds, some of them with a mark on top (32), and what was taken back (128); 64: a point others hang on, as good as any
    b = [X0 - side / 2 + 37, Y0 - side / 2 - 21, LAND - side / 2]; X, Y = X0 + x * K, Y0 + y * K; at = [np.stack([(X - b[0]) // (side / 2 ** q), (Y - b[1]) // (side / 2 ** q), (z - b[2]) // (side / 2 ** q)], 1).astype(int) for q in range(len(levels))]; counts = {}
    for q in range(len(levels) - 1):  # whoever has something below him has something himself
        for c in np.unique(at[q][d > q], axis=0):
            here = (at[q] == c).all(1)
            if not (here & (d == q)).any(): d[np.flatnonzero(here & (d == d[here].max()))[0]] = q
    for depth in range(len(levels)):
        s = side / 2 ** depth
        for q in np.unique(at[depth][d == depth], axis=0):
            m = (d == depth) & (at[depth] == q).all(1); k = int(m.sum()); c = [round(v) for v in (b[0] + side / 2, b[1] + side / 2, b[2] + side / 2)]; t = np.sort(g.integers(0, 2 ** 38, k))
            p = dict(X=np.round((X[m] - c[0]) * 100).astype(int), Y=np.round((Y[m] - c[1]) * 100).astype(int), Z=np.round((z[m] - c[2]) * 100).astype(int), intensity=g.integers(20, 90, k), bit_fields=np.full(k, 9), raw_classification=kind[m], scan_angle_rank=g.integers(-9, 9, k), user_data=np.zeros(k, int), point_source_id=g.integers(1, 3, k), gps_time=(0x41A8000000000000 + t).view(np.float64), OriginId=np.zeros(k, int))
            key = '-'.join(map(str, [depth, *q])); shelf[f'{name}/ept-data/{key}.laz'] = base64.b64encode(pack(p, 1, E[1:], offset=c)[0]).decode(); counts[key] = k
    pages = {}
    for key, k in counts.items():
        dd, *q = map(int, key.split('-')); top = dd - dd % most; home = '-'.join(map(str, [top, *[v >> (dd - top) for v in q]])); pages.setdefault(home, {})[key] = k
        if dd and dd % most == 0: up = '-'.join(map(str, [dd - most, *[v >> most for v in q]])); pages.setdefault(up, {})[key] = -1
    for home, page in pages.items(): shelf[f'{name}/ept-hierarchy/{home}.json'] = json.dumps(page)
    lo, hi = [float(v.min()) for v in (X, Y, z)], [float(v.max()) for v in (X, Y, z)]
    shelf[f'{name}/ept.json'] = json.dumps(dict(bounds=[*b, *[v + side for v in b]], boundsConforming=[*lo, *hi], dataType='laszip', hierarchyType='json', points=int(len(x)), schema=[dict(name=k, offset=c, scale=.01, size=4, type='signed') for k, c in zip('XYZ', [b[0] + side / 2, b[1] + side / 2, b[2] + side / 2])], span=span, srs=dict(authority='EPSG', horizontal='3857', wkt=''), version='1.1.0'))
survey('XX_Invented_2019', 2048, 128, 21000, [.01, .02, .04, .23, .7], 2, 1, west=42)  # through the middle of a house
survey('XX_Invented_2008', 4096, 256, 15000, [.01, .02, .03, .04, .45, .45], 3, 2)

# The angle has two models, one for each way the mirror moves, and a model of 256 signs learns for the first time after 131 of them: only a long chunk in which either way has angles of its own shows that there are two.
g = np.random.default_rng(3); n = 1600; i = np.arange(n); way = g.integers(0, 2, n); add('two ways', dict(X=i * 5, Y=i * 3 % 700, Z=i // 40, intensity=i * 0 + 7, bit_fields=9 + 64 * way, raw_classification=i * 0 + 1, scan_angle_rank=np.where(way == 1, g.integers(-3, 4, n), g.integers(-90, 90, n)), user_data=i * 0, point_source_id=i * 0 + 1, gps_time=(0x41A8000000000000 + i * 64).view(np.float64)), 1)

out = json.dumps(dict(made='scripts/finish/fixtures/roof-scans.py: invented points, no survey', files=files, middle=dict(x=X0, y=Y0, k=K, land=LAND, slope=[.02, .05]), houses=houses, shelf=shelf), separators=(',', ':')).encode()
with open(sys.argv[1], 'wb') as f:
    with gzip.GzipFile(filename='', mode='wb', fileobj=f, mtime=0, compresslevel=9) as z: z.write(out)
print({k: (v['n'], v['long'], len(v['laz']) * 3 // 4) for k, v in files.items()}); print(len(shelf), 'things on the shelf', sum(map(len, shelf.values())) // 1024, 'KB;', len(out) // 1024, 'KB unpacked')
