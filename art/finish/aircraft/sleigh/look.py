"""look.py <mesh.npz> <out.jpg> <view,view> [width] : the mesh in peek.py's light, without Blender or a card. A view is ex:ey:ez/tx:ty:tz/degrees[@golden], metres, f forward."""
import math, os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import peek

class Look(peek.Scene):
    def take(s, m):
        flip = np.array([1, 1, -1.]); s.V, s.N, s.F = m['V'] * flip, m['N'] * flip, m['T'][:, ::-1].astype(np.int64); s.col, s.rm = m['C'].astype(np.float32), np.stack([m['R'], m['M'], m['O']], 1).astype(np.float32); s.maps = {}; s.glass = np.zeros(len(s.F), bool); s.c, s.r = (s.V.max(0) + s.V.min(0)) / 2, np.linalg.norm(np.ptp(s.V, axis=0)) / 2; return s
    def paint(s, F, bc):
        w = np.stack([1 - bc[:, 0] - bc[:, 1], bc[:, 0], bc[:, 1]], 1)[..., None]; mix = lambda A: (A[s.F[F]] * w).sum(1); q = mix(s.rm); return mix(s.V), peek.unit(mix(s.N)), np.clip(mix(s.col), 0, 1), q[:, 0], q[:, 1], q[:, 2], np.zeros(len(F), np.float32)

def shots(m, views, W=800, aspect=9 / 16):
    out = []; scenes = {}
    for v in views:
        light = 'golden' if v.endswith('@golden') else 'noon'; p = v.split('@')[0].split('/'); eye, tgt = (np.array([float(q) for q in e.split(':')]) * [1, 1, -1] for e in p[:2]); s = scenes.setdefault(light, Look(light).take(m)); out.append(s.shot(eye, tgt, float(p[2]), W, int(W * aspect)))
    return out

def sheet(pics, cols, file): h, w = pics[0].shape[:2]; S = np.zeros((h * math.ceil(len(pics) / cols), w * cols, 3), np.uint8); [S.__setitem__((slice(i // cols * h, i // cols * h + h), slice(i % cols * w, i % cols * w + w)), a) for i, a in enumerate(pics)]; Image.fromarray(S).save(file, quality=90)

if __name__ == '__main__':
    v = sys.argv[3].split(','); sheet(shots(dict(np.load(sys.argv[1])), v, int(sys.argv[4]) if len(sys.argv) > 4 else 800), min(2, len(v)), sys.argv[2])
