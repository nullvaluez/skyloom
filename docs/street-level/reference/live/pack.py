"""Step 5: everything in one file that opens with a double click, without a server.
  python pack.py <folder> street-test.html [folder of three.js]
Numbers are stored coarser (places to a 65,000th of the mesh, light to 1 %), blades of grass as six numbers each; unpack.js builds the arrays of export.py from them again."""
import sys, os, json, zlib, base64, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); D, OUT = sys.argv[1], sys.argv[2]; THREE = sys.argv[3] if len(sys.argv) > 3 else os.path.join(HERE, '../../../../node_modules/three')
info = json.load(open(os.path.join(D, 'scene.json'))); raw = np.memmap(os.path.join(D, 'scene.bin'), np.uint8, 'r'); TYPE = dict(pos=np.float32, nor=np.int8, tone=np.uint8, tri=np.uint32, sky=np.uint16, bounce=np.uint16)
get = lambda m, k: np.frombuffer(raw[m[k][0]:m[k][0]+m[k][1]*TYPE[k]().nbytes].tobytes(), TYPE[k])
parts = []
def planes(a):
    """Bytes of the same weight side by side: they are alike and pack well."""
    b = np.ascontiguousarray(a).view(np.uint8).reshape(a.size, a.itemsize).T; parts.append(b.tobytes())
def places(p, lo, hi):
    q = np.round((p-lo)/np.maximum(hi-lo, 1e-6)*65535).astype(np.uint16)
    for c in range(3): planes(np.diff(q[:, c], prepend=np.uint16(0)).astype(np.uint16))
light = lambda h: ((h.astype(np.uint32)+4) & 0xfff8).astype(np.uint16)              # 7 bits behind the point are enough
head, seen = {}, {}
for name, m in info['meshes'].items():
    if name == 'grass':
        P, t, tone = get(m, 'pos').reshape(-1, 3), get(m, 'tri').reshape(-1, 15), get(m, 'tone').reshape(-1, 4); a, b, tip = P[t[:, 0]], P[t[:, 1]], P[t[:, 14]]; root = (a+b)/2; s = (b-a)[:, :2]; w = np.linalg.norm(s, axis=1); s /= w[:, None]
        d = np.stack([s[:, 1], -s[:, 0]], 1); lean = ((tip-root)[:, :2]*d).sum(1); H = np.sqrt((tip-root)[:, 2]**2+.6*lean**2); lean /= H; turn = np.arctan2(d[:, 1], d[:, 0]) % (2*np.pi)
        cell = (np.floor((root[:, 0]+28)/4)*16+np.floor((root[:, 1]+14)/4)).astype(int); o = np.lexsort((root[:, 0], cell)); lo, hi = root.min(0)-.001, root.max(0)+.001; places(root[o], lo, hi)
        for v in (H/.25*255, 32*np.log2(np.maximum(w, .001)/.001), lean/1.2*255, turn/(2*np.pi)*256 % 256, tone[t[:, 0], 0]): planes(np.clip(np.round(v[o]), 0, 255).astype(np.uint8))
        _, n = np.unique(cell[o], return_counts=True); head[name] = dict(blades=len(t), lo=lo.tolist(), hi=hi.tolist(), cells=n.tolist()); continue
    n = m['points']; key = m['pos'][0]; e = dict(points=n, corners=m['tri'][1])
    if key in seen: order, e['like'] = seen[key]
    else:
        tri = get(m, 'tri').astype(np.int64); _, first = np.unique(tri, return_index=True); order = tri[np.sort(first)]; assert len(order) == n, name; back = np.empty(n, np.int64); back[order] = np.arange(n); tri = back[tri]; top = np.maximum.accumulate(tri); code = np.concatenate([[0], top[:-1]+1])-tri
        P = get(m, 'pos').reshape(-1, 3)[order]; lo, hi = P.min(0), P.max(0); e.update(lo=lo.tolist(), hi=hi.tolist()); places(P, lo, hi); nor, tone = get(m, 'nor').reshape(-1, 4)[order], get(m, 'tone').reshape(-1, 4)[order]
        for c in range(3): planes(nor[:, c])
        for c in range(2): planes(tone[:, c])
        planes(code.astype(np.uint32)); seen[key] = (order, name)
    if 'sky' in m:
        e['light'] = 1
        for k in ('sky', 'bounce'):
            q = light(get(m, k)).reshape(-1, 3)[order]
            for c in range(3): planes(q[:, c])
    head[name] = e

# ---- where one can stand: height of the ground and what is in the way, 10 cm a cell
X0, Y0, NX, NY, C = -12., -21.6, 420, 246, .1; floor = np.full((NX, NY), -9., np.float32); wall = np.zeros((NX, NY), bool); hits = []
def sample(mesh, at, step=.045):
    m = info['meshes'][mesh]; P = get(m, 'pos').reshape(-1, 3); A = np.array(at).reshape(4, 4).T; P = P@A[:3, :3].T+A[:3, 3]; t = get(m, 'tri').reshape(-1, 3); a, b, c = P[t[:, 0]], P[t[:, 1]], P[t[:, 2]]; lo, hi = np.minimum(np.minimum(a, b), c), np.maximum(np.maximum(a, b), c)
    k = (hi[:, 0] > X0) & (lo[:, 0] < X0+NX*C) & (hi[:, 1] > Y0) & (lo[:, 1] < Y0+NY*C) & (lo[:, 2] < 2.6); a, b, c = a[k], b[k], c[k]; size = np.maximum(np.linalg.norm(b-a, axis=1), np.linalg.norm(c-a, axis=1)); n = np.clip(np.ceil(size/step).astype(int), 1, 90)
    for v in np.unique(n):
        q = n == v; i, j = np.meshgrid(np.arange(v+1), np.arange(v+1), indexing='ij'); ok = i+j <= v; u, w = (i[ok]/v)[None, :, None], (j[ok]/v)[None, :, None]; yield (a[q][:, None]*(1-u-w)+b[q][:, None]*u+c[q][:, None]*w).reshape(-1, 3)
def cells(p): i, j = np.floor((p[:, 0]-X0)/C).astype(int), np.floor((p[:, 1]-Y0)/C).astype(int); k = (i >= 0) & (i < NX) & (j >= 0) & (j < NY); return i[k], j[k], p[k, 2]
FLOOR = ('soil', 'drive', 'walk', 'road', 'kerb', 'hero-conc', 'next-conc', 'bed', 'mat'); SOFT = ('grass', 'leaves', 'chips', 'crown', 'clump', 'no', 'tar', 'under', 'far lawn', 'stalk', 'pumpkin', 'hero-room', 'next-room')
for p in info['places']:
    if p['mesh'] in FLOOR:
        for s in sample(p['mesh'], p['at']): i, j, z = cells(s); np.maximum.at(floor, (i, j), z)
for _ in range(3):
    q = np.pad(floor, 1, mode='edge'); near = np.max([q[1+a:NX+1+a, 1+b:NY+1+b] for a in (-1, 0, 1) for b in (-1, 0, 1)], 0); floor = np.where(floor < -5, near, floor)
for p in info['places']:
    if p['mesh'] not in FLOOR and not p['mesh'].startswith(SOFT):
        for s in sample(p['mesh'], p['at']): i, j, z = cells(s); h = z-floor[i, j]; k = (h > .3) & (h < 1.75); wall[i[k], j[k]] = True
r = 3; q = np.pad(wall, r); fat = np.any([q[r+a:NX+r+a, r+b:NY+r+b] for a in range(-r, r+1) for b in range(-r, r+1) if a*a+b*b <= 7], 0); y = Y0+(np.arange(NY)+.5)*C; x = X0+(np.arange(NX)+.5)*C
fat |= ((y > -1.)[None, :] & ((x > -.6) & (x < 16.6))[:, None]); fat[0] = fat[-1] = True; fat[:, 0] = fat[:, -1] = True      # the panes' mirror stands at y = -0.72: the eye stays in front of it
planes(np.round(floor*1000).astype(np.int16)); planes(fat.astype(np.uint8))

sky = np.fromfile(os.path.join(D, 'sky.bin'), np.float32); planes(light(np.minimum(sky, 60).astype(np.float16).view(np.uint16))); tone = np.fromfile(os.path.join(D, 'tone.bin'), np.float32); planes(np.round(np.clip(tone, 0, 1)*65535).astype(np.uint16))
body = b''.join(parts); z = zlib.compressobj(9, zlib.DEFLATED, 31); packed = z.compress(body)+z.flush(); b64 = lambda b: base64.b64encode(b).decode()
J = dict({k: info[k] for k in ('places', 'sun', 'eye', 'aim', 'lens', 'profile')}, meshes=head, stand=dict(x=X0, y=Y0, nx=NX, ny=NY, cell=C), sky=len(sky), tone=len(tone), bytes=len(body))
js = lambda s: 'data:text/javascript;base64,'+b64(s.encode()); text = lambda *p: open(os.path.join(*p), encoding='utf-8').read(); mod = text(THREE, 'build', 'three.module.js'); assert './three.core.js' in mod
MAP = json.dumps(dict(imports={'three': js(mod.replace('./three.core.js', 'three-core')), 'three-core': js(text(THREE, 'build', 'three.core.js')), 'unpack': js(text(HERE, 'unpack.js')), 'bench': js(text(HERE, 'bench.js'))}))
page = text(HERE, 'page.html'); a = page.index('<script type="importmap">')
open(OUT, 'w', encoding='utf-8').write(page[:a]+f'<script type="importmap">{MAP}</script>\n<script id="scene" type="application/json">{json.dumps(J)}</script>\n<script id="data" type="text/plain">{b64(packed)}</script>\n<script type="module">await (await import("unpack")).unpack(); await import("bench");</script>\n')
print('unpacked', len(body)//10**6, 'MB, packed', len(packed)//10**6, 'MB, file', os.path.getsize(OUT)//10**6, 'MB; can stand on', round(float((~fat).mean())*100), '% of', NX*C, 'by', round(NY*C, 1), 'm')
