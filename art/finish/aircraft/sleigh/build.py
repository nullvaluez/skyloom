"""build.py <work dir> : reindeer, sleigh, Santa and the gallop, checked against the limit and written as one file for the game: public/finish/aircraft/sleigh.bin
A header of JSON, then the arrays; positions as floats, everything else as bytes that the shader reads as 0..1 or -1..1. f forward becomes z = -f."""
import json, os, struct, sys, time
import numpy as np
import deer, gallop, santa, sled
from forms import ROOT, Set

W = sys.argv[1]; t0 = time.time(); step = lambda s: print('%5.1f s  %s' % (time.time() - t0, s), flush=True)
herd, _ = deer.build(); step('reindeer: %d triangles' % len(herd['T']))
S, at, T = sled.build(); lines = sum(len(q['T']) for q in S.q[at:]); step('sleigh: %d triangles, %d of them lines' % (sum(len(q['T']) for q in S.q), lines)); before = sum(len(q['T']) for q in S.q)
own = np.concatenate([np.tile([15, 15, 0], (sum(len(q['V']) for q in S.q[:at]), 1)), np.concatenate(T)]); santa.build(S); ride = S.join(); own = np.concatenate([own, np.tile([15, 15, 0], (len(ride['V']) - len(own), 1))]); step('Santa: %d triangles' % (len(ride['T']) - before))
print('all: %d triangles' % (9 * len(herd['T']) + len(ride['T'])))
np.savez(W + '/deer.npz', **herd); np.savez(W + '/ride.npz', **ride, own=own); C = gallop.clip(); np.save(W + '/clip.npy', C)
flip = np.array([1, 1, -1.]); blob, parts = b'', {}
def put(name, a):
    global blob
    blob += b'\0' * (-len(blob) % 4); parts[name] = [len(blob), a.size, a.dtype.name]; blob += a.tobytes()
u8 = lambda a, k=255: np.clip(np.round(np.asarray(a) * k), 0, 255).astype(np.uint8)
for name, m in (('deer', herd), ('ride', ride)):
    n = len(m['V']); w = m['B'].shape[1]; B, Wt = (np.concatenate([m[k], np.zeros((n, 3 - w))], 1)[:, :3] for k in 'BW'); put(name + '.position', (m['V'] * flip).astype(np.float32)); put(name + '.normal', np.clip(np.round(np.concatenate([m['N'] * flip, np.zeros((n, 1))], 1) * 127), -127, 127).astype(np.int8))
    put(name + '.paint', u8(np.concatenate([np.sqrt(np.clip(m['C'], 0, 1)), m['O'][:, None]], 1))); put(name + '.kind', u8(np.concatenate([m['R'][:, None], m['M'][:, None], m['K'][:, None] / 8, np.zeros((n, 1))], 1))); put(name + '.bones', np.concatenate([B, np.zeros((n, 1))], 1).astype(np.uint8)); put(name + '.share', u8(np.concatenate([Wt, np.zeros((n, 1))], 1))); put(name + '.index', m['T'][:, ::-1].astype(np.uint16).ravel())
put('ride.line', np.concatenate([own[:, :2], own[:, 2:] * 255, np.zeros((len(own), 1))], 1).astype(np.uint8)); put('clip', C.astype(np.float32))
head = json.dumps(dict(parts=parts, bones=len(deer.BONES), chest=deer.BONES.index('chest'), frames=gallop.FRAMES, team=[[round(x, 3), round(-f, 3)] for x, f in sled.TEAM], lamps=[[x, y, -f] for x, y, f in sled.LAMPS], joints=dict(neck=[0, 1.46, .01], hat=[0, 1.845, .17], shoulder=[.235, 1.335, .040], elbow=[.385, 1.085, -.110], hand=[.090, 1.050, -.420]), nose=[0, round(float((deer.hd(0, .400, .010))[1]), 3), -round(float((deer.hd(0, .400, .010))[2]), 3)]), separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4)
out = os.path.join(ROOT, 'public/finish/aircraft/sleigh.bin'); open(out, 'wb').write(struct.pack('<I', len(head)) + head + blob); step('%.0f KB' % (os.path.getsize(out) / 1024))
