"""work/films.f32 -> public/finish/foot/canopy.bin: every film as a mean, a few shapes and how much of each a picture holds (PCA). Undone by
lib/fly/finish/foot/kit/films.js. Needs numpy.   python pack.py"""
import gzip, json, os, struct
for k in ('OPENBLAS_NUM_THREADS', 'OMP_NUM_THREADS'): os.environ[k] = '4'
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); WORK = os.path.join(HERE, 'work'); OUT = os.path.join(HERE, '../../../public/finish/foot/canopy.bin')
KEEP = dict(fly=48, brake=48, dive=40, open=62, fall=32, rest=12)   # shapes a film
STEP, UNIT = .0008, 1 / 1600   # m: the finest step of a shape and of a place


def split(a):
    """16 bit numbers as low bytes, then high bytes, the sign in the lowest bit"""
    a = a.astype(np.int32); z = ((a << 1) ^ (a >> 31)).astype(np.uint16).ravel(); return (z & 255).astype(np.uint8).tobytes() + (z >> 8).astype(np.uint8).tobytes()


J = json.load(open(os.path.join(WORK, 'films.json'))); N = J['nodes']; F = np.fromfile(os.path.join(WORK, 'films.f32'), np.float32).reshape(-1, N * 3); at, body, told = 0, [], []
for name, f in J['films'].items():
    X = F[at:at + f['n']].astype(np.float64); at += f['n']
    mean = np.round(X.mean(0) / UNIT); U, S, V = np.linalg.svd(X - mean * UNIT, full_matrices=False); k = min(KEEP[name], len(S)); root = np.sqrt(len(X))
    shapes = np.round(V[:k] * S[:k, None] / root / STEP); shares = U[:, :k] * root
    scale = np.abs(shares).max(0) / 16000   # half the range: the step from one picture to the next must fit too
    q = np.round(shares / scale)
    body += [split(mean), split(shapes.reshape(k, N, 3).transpose(0, 2, 1)), split(np.diff(q, axis=0, prepend=0).T)]
    f.update(k=k, scale=[float('%.6g' % (v * STEP)) for v in scale])
    e = np.linalg.norm((X - (q * scale) @ (shapes * STEP) - mean * UNIT).reshape(-1, N, 3), axis=2) * 1000
    told.append('%s %d shapes, off by %.1f mm, 99 of 100 under %.0f' % (name, k, e.mean(), np.quantile(e, .99)))
head = json.dumps(dict(unit=UNIT, **J), separators=(',', ':')).encode()
packed = gzip.compress(struct.pack('<II', 0x4b495431, len(head)) + head + b''.join(body), 9, mtime=0)
os.makedirs(os.path.dirname(OUT), exist_ok=True); open(OUT, 'wb').write(packed); print('%d kB; %s' % (len(packed) // 1024, '; '.join(told)))
