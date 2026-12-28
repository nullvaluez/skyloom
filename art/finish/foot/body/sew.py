"""Jobs for sew.c: a sheet of cloth, what carries it and what it cannot get into -> how it lies. Compiles sew.c with the build tools of Visual Studio when it is newer than its program.
The cloth is told in numbers one can look up: grammes a square metre, and its stiffness against bending (cotton twill about 1e-5 N m, webbing a hundred times that)."""
import os, subprocess, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); WORK = os.path.join(HERE, '..', 'work', 'sew'); os.makedirs(WORK, exist_ok=True)
TOOLS = r'C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat'


def compiled(name='sew'):
    src, EXE = os.path.join(HERE, name + '.c'), os.path.join(WORK, name + '.exe')
    if not os.path.exists(EXE) or os.path.getmtime(EXE) < os.path.getmtime(src):
        bat = os.path.join(WORK, name + '.bat'); open(bat, 'w').write(f'@echo off\r\ncall "{TOOLS}" >nul 2>&1\r\ncl /nologo /O2 /arch:AVX2 /fp:fast /openmp /D_CRT_SECURE_NO_WARNINGS /Fo"{WORK}\\{name}.obj" /Fe"{EXE}" "{src}"\r\n'); r = subprocess.run(['cmd.exe', '/c', bat], capture_output=True, text=True)
        if r.returncode: sys.exit(r.stdout + r.stderr)
    return EXE


def edges(F):
    """every thread between two corners once, and for each that two triangles share the two corners across it"""
    E = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); far = np.concatenate([F[:, 2], F[:, 0], F[:, 1]]); o = np.lexsort((E[:, 1], E[:, 0])); E, far = E[o], far[o]; same = (E[1:] == E[:-1]).all(1); first = np.concatenate([[True], ~same]); i = np.flatnonzero(same); return E[first], np.concatenate([E[i], far[i, None], far[i + 1, None]], 1)


def bends(R, B, stiff):
    """a bend over the thread 0-1 between the triangles 0-1-2 and 0-1-3: its four shares and how soft it is; stiff: N m, one number or one a corner"""
    a, b, c, d = (R[B[:, i]] for i in range(4)); cot = lambda u, v: np.sum(u * v, 1) / np.maximum(np.linalg.norm(np.cross(u, v), axis=1), 1e-12); e = b - a; c01, c02, c03, c04 = cot(e, c - a), cot(e, d - a), cot(-e, c - b), cot(-e, d - b); area = (np.linalg.norm(np.cross(e, c - a), axis=1) + np.linalg.norm(np.cross(e, d - a), axis=1)) / 2
    D = stiff[B].mean(1) if np.ndim(stiff) else np.full(len(B), float(stiff)); return np.stack([c03 + c04, c01 + c02, -c01 - c03, -c02 - c04, area / (3 * D)], 1)


def sew(name, F, R, start=None, carry=None, key=None, field=None, skey=None, box=(np.zeros(3), .01), shots=(), sec=None, held=None, goes=1., slack=1., weight=.22, stiff=1.2e-5, stretch=3e-4, dt=4e-4, calm=6., down=(0, 0, 0), thick=.0008, rub=.35, self_=0., selfrub=.3, push=0., heavy=12., most=1.5, threads=10, every=16):
    """F: triangles; R: the cloth as it is cut, corners in metres; start: where they are when it begins; carry (keys, corners, 3) and key: where they would go if they were skin; field (keys, gz, gy, gx), skey, box (corner, voxel): how far a place is from the body; held: corners that go exactly where carry says; slack: how
    much longer than cut (number, or one a corner); stretch: m/N of a thread, or what says it of pairs of corners; heavy: so many times its weight in its inertia, for longer steps: only how it lies in the end counts. -> (shots, corners, 3)"""
    F = np.asarray(F, np.int32); N = len(R); start = R if start is None else start; carry = start[None] if carry is None else carry; key = np.zeros(1) if key is None else np.asarray(key, float); field = np.full((1, 2, 2, 2), 9., np.float32) if field is None else field; skey = np.zeros(1) if skey is None else np.asarray(skey, float); sec = sec or key[-1]; shots = list(shots) or [sec - dt]
    E, B = edges(F); area = np.zeros(N); a = np.linalg.norm(np.cross(R[F[:, 1]] - R[F[:, 0]], R[F[:, 2]] - R[F[:, 0]]), axis=1) / 6; [np.add.at(area, F[:, i], a) for i in range(3)]; w = 1 / np.maximum(area * weight * heavy, 1e-9)
    if held is not None: w[held] = 0
    s = np.broadcast_to(np.asarray(slack, float), (N,)); L = np.linalg.norm(R[E[:, 0]] - R[E[:, 1]], axis=1) * (s[E[:, 0]] + s[E[:, 1]]) / 2; g = np.asarray(down, float) / heavy; gz, gy, gx = field.shape[1:]; shots = np.asarray(shots, float); job, out = os.path.join(WORK, name + '.job'), os.path.join(WORK, name + '.out')
    head = np.zeros(16, np.int32); head[:11] = 0x534557, N, len(E), len(B), len(key), gx, gy, gz, len(shots), len(skey), len(F); par = np.zeros(32, np.float32); par[:18] = sec, dt, calm, *g, thick, rub, box[1], *box[0], self_, every, push, selfrub, threads, most
    with open(job, 'wb') as o: [o.write(np.ascontiguousarray(a, t).tobytes()) for a, t in ((head, np.int32), (par, np.float32), (start, np.float32), (R, np.float32), (w, np.float32), (np.broadcast_to(np.asarray(goes, float), (N,)), np.float32), (E, np.int32), (np.stack([L, stretch(E) if callable(stretch) else np.full(len(E), stretch)], 1), np.float32), (B, np.int32), (bends(R, B, stiff), np.float32), (F, np.int32), (key, np.float32), (carry, np.float32), (skey, np.float32), (field, np.float32), (shots, np.float32))]
    r = subprocess.run([compiled(), job, out], stderr=subprocess.PIPE, text=True); print(r.stderr.strip().replace('\n', '\n  '), flush=True)
    if r.returncode: sys.exit('sew.exe %d' % r.returncode)
    V = np.fromfile(out, np.float32).reshape(-1, N, 3).astype(float); os.remove(job); os.remove(out); return V


def _near(what, V, F, Q, N=None, reach=.05, lift=.0002, rays=96, threads=10):
    tag = '%d-%d' % (os.getpid(), what); job, out = os.path.join(WORK, f'near-{tag}.job'), os.path.join(WORK, f'near-{tag}.out')
    with open(job, 'wb') as o: [o.write(np.ascontiguousarray(a, t).tobytes()) for a, t in ((np.array([0x4e4541, what, len(V), len(F), len(Q), rays, threads, 0]), np.int32), (np.array([reach, lift, 0, 0]), np.float32), (V, np.float32), (F, np.int32), (Q, np.float32), *(((N, np.float32),) if what else ()))]
    if subprocess.run([compiled('near'), job, out]).returncode: sys.exit('near.exe failed')
    raw = open(out, 'rb').read(); os.remove(job); os.remove(out); return raw


def nearest(V, F, Q, reach=.05):
    """of every place in Q the nearest one on the mesh: triangle (-1: none in reach), shares of its three corners, distance"""
    a = np.frombuffer(_near(0, V, F, Q, reach=reach), np.float32).reshape(-1, 4); t = np.frombuffer(a.tobytes(), np.int32).reshape(-1, 4)[:, 0]; return t, np.stack([1 - a[:, 1] - a[:, 2], a[:, 1], a[:, 2]], 1).astype(float), a[:, 3].astype(float)


def daylight(V, F, Q, N, reach=.05, lift=.0003, rays=96):
    """how much of the light from all sides gets to places Q that look along N, past the mesh: 0..1"""
    return np.frombuffer(_near(1, V, F, Q, N, reach, lift, rays), np.float32).astype(float)
